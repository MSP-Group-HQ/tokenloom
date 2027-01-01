import crypto from 'node:crypto';
import {
  discoverProviderModels,
  executeChatCompletion,
  type ChatCompletionRequest,
} from './adapters';
import { verifyApiKeyHash } from './crypto';
import {
  parseModelIdentifier,
  prioritizeCandidatesWithCooldowns,
  resolveRoutingCandidates,
} from './routing';
import { isStatelessMode } from './runtime';
import { readStore, recordUsageAndLog, updateStore } from './store';
import type { ApiKeyRecord, DiscoveredModel, ProviderConfig, RoutingStrategy } from './types';

interface ModelsCacheEntry {
  expiresAt: number;
  models: DiscoveredModel[];
}

const MODELS_CACHE_TTL_MS = 5 * 60 * 1000;
export const ROUTE_COOLDOWN_MS = 60 * 1000;
let modelsCache: ModelsCacheEntry | null = null;
const routeCooldowns = new Map<string, number>();

export function invalidateModelsCache(): void {
  modelsCache = null;
}

/** Clear in-memory auto-route cooldowns (used by tests). */
export function clearRouteCooldowns(): void {
  routeCooldowns.clear();
}

export function getRouteCooldownUntil(fullId: string, now = Date.now()): number | null {
  const until = routeCooldowns.get(fullId);
  if (typeof until !== 'number') return null;
  if (until <= now) {
    routeCooldowns.delete(fullId);
    return null;
  }
  return until;
}

export function authenticateGatewayRequest(authHeader: string | null): ApiKeyRecord | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return null;
  const rawKey = match[1].trim();
  if (!rawKey.startsWith('sk-tl-')) return null;

  const store = readStore();
  for (const record of store.apiKeys) {
    if (verifyApiKeyHash(rawKey, record.keyHash)) {
      if (!isStatelessMode()) {
        const now = new Date().toISOString();
        updateStore((curr) => ({
          ...curr,
          apiKeys: curr.apiKeys.map((k) =>
            k.id === record.id ? { ...k, lastUsedAt: now } : k,
          ),
        }));
      }
      return record;
    }
  }
  return null;
}

export async function getAggregatedModels(forceRefresh = false): Promise<DiscoveredModel[]> {
  const now = Date.now();
  if (!forceRefresh && modelsCache && modelsCache.expiresAt > now) {
    return modelsCache.models;
  }

  const store = readStore();
  const enabledProviders = store.providers.filter((p) => p.enabled);
  const aggregated: DiscoveredModel[] = [];

  for (const p of enabledProviders) {
    if (!forceRefresh && p.models && p.models.length > 0) {
      aggregated.push(...p.models);
      continue;
    }
    if (p.apiKey || p.type === 'ollama' || p.type === 'lmstudio') {
      const discovery = await discoverProviderModels(p);
      if (discovery.models.length > 0) {
        aggregated.push(...discovery.models);
        if (!isStatelessMode()) {
          updateStore((curr) => ({
            ...curr,
            providers: curr.providers.map((item) =>
              item.id === p.id
                ? {
                    ...item,
                    status: discovery.status,
                    models: discovery.models,
                    lastTestedAt: new Date().toISOString(),
                    lastTestMessage: discovery.message,
                  }
                : item,
            ),
          }));
        }
      }
    }
  }

  modelsCache = {
    expiresAt: now + MODELS_CACHE_TTL_MS,
    models: aggregated,
  };
  return aggregated;
}

export async function runUnifiedChatCompletion(params: {
  body: ChatCompletionRequest;
  providers: ProviderConfig[];
  strategy: RoutingStrategy;
  manualModel?: string;
  persistTelemetry: boolean;
}): Promise<{
  ok: boolean;
  statusCode: number;
  requestId: string;
  resolvedModel?: string;
  providerId?: string;
  providerName?: string;
  tier?: ProviderConfig['tier'];
  routingReason?: string;
  stream?: ReadableStream<Uint8Array>;
  json?: Record<string, unknown>;
  errorSummary?: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}> {
  const { body, providers, strategy, manualModel, persistTelemetry } = params;
  const requestId = `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;

  const decision = resolveRoutingCandidates({
    requestedModel: body.model,
    strategy,
    manualModel,
    providers,
  });

  if (decision.candidates.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      requestId,
      errorSummary: decision.strategyNote,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
    };
  }

  const isAutoRoute = parseModelIdentifier(body.model, providers).isAuto;
  let candidates = decision.candidates;
  if (isAutoRoute) {
    const now = Date.now();
    const activeCooldowns: Record<string, number> = {};
    for (const [fullId, until] of routeCooldowns) {
      if (until > now) activeCooldowns[fullId] = until;
      else routeCooldowns.delete(fullId);
    }
    candidates = prioritizeCandidatesWithCooldowns(candidates, activeCooldowns, now);
  }

  let lastFailure: {
    statusCode: number;
    errorSummary: string;
    candidate: (typeof decision.candidates)[number];
    latencyMs: number;
  } | null = null;

  for (const candidate of candidates) {
    const result = await executeChatCompletion({
      provider: candidate.provider,
      modelId: candidate.modelId,
      body,
      requestId,
      onStreamUsage: ({ inputTokens, outputTokens, latencyMs }) => {
        if (persistTelemetry) {
          const ts = new Date().toISOString();
          recordUsageAndLog(
            {
              ts,
              providerId: candidate.provider.id,
              tier: candidate.provider.tier,
              model: candidate.modelId,
              inputTokens,
              outputTokens,
              latencyMs,
              ok: true,
            },
            {
              id: requestId,
              ts,
              requestedModel: body.model,
              resolvedModel: candidate.fullId,
              providerId: candidate.provider.id,
              providerName: candidate.provider.name,
              tier: candidate.provider.tier,
              status: 'success',
              statusCode: 200,
              inputTokens,
              outputTokens,
              totalTokens: inputTokens + outputTokens,
              latencyMs,
            },
          );
        }
      },
    });

    if (result.ok) {
      if (isAutoRoute) routeCooldowns.delete(candidate.fullId);
      if (!result.stream && persistTelemetry) {
        const ts = new Date().toISOString();
        recordUsageAndLog(
          {
            ts,
            providerId: candidate.provider.id,
            tier: candidate.provider.tier,
            model: candidate.modelId,
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
            latencyMs: result.latencyMs,
            ok: true,
          },
          {
            id: requestId,
            ts,
            requestedModel: body.model,
            resolvedModel: candidate.fullId,
            providerId: candidate.provider.id,
            providerName: candidate.provider.name,
            tier: candidate.provider.tier,
            status: 'success',
            statusCode: result.statusCode,
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
            totalTokens: result.inputTokens + result.outputTokens,
            latencyMs: result.latencyMs,
          },
        );
      }

      return {
        ok: true,
        statusCode: result.statusCode,
        requestId,
        resolvedModel: candidate.fullId,
        providerId: candidate.provider.id,
        providerName: candidate.provider.name,
        tier: candidate.provider.tier,
        routingReason: candidate.reason,
        stream: result.stream,
        json: result.json,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        latencyMs: result.latencyMs,
      };
    }

    lastFailure = {
      statusCode: result.statusCode,
      errorSummary: result.errorSummary || `Upstream HTTP ${result.statusCode}`,
      candidate,
      latencyMs: result.latencyMs,
    };

    if (isAutoRoute && result.statusCode === 429) {
      routeCooldowns.set(candidate.fullId, Date.now() + ROUTE_COOLDOWN_MS);
    }

    // Only retry the next candidate when routing automatically under free-first/cost-saver
    if (!isAutoRoute || decision.candidates.length === 1) {
      break;
    }
  }

  if (lastFailure && persistTelemetry) {
    const ts = new Date().toISOString();
    recordUsageAndLog(
      {
        ts,
        providerId: lastFailure.candidate.provider.id,
        tier: lastFailure.candidate.provider.tier,
        model: lastFailure.candidate.modelId,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: lastFailure.latencyMs,
        ok: false,
      },
      {
        id: requestId,
        ts,
        requestedModel: body.model,
        resolvedModel: lastFailure.candidate.fullId,
        providerId: lastFailure.candidate.provider.id,
        providerName: lastFailure.candidate.provider.name,
        tier: lastFailure.candidate.provider.tier,
        status: 'error',
        statusCode: lastFailure.statusCode,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        latencyMs: lastFailure.latencyMs,
        errorSummary: lastFailure.errorSummary,
      },
    );
  }

  return {
    ok: false,
    statusCode: lastFailure?.statusCode ?? 502,
    requestId,
    resolvedModel: lastFailure?.candidate.fullId,
    providerId: lastFailure?.candidate.provider.id,
    providerName: lastFailure?.candidate.provider.name,
    tier: lastFailure?.candidate.provider.tier,
    errorSummary: lastFailure?.errorSummary ?? 'Upstream request failed.',
    inputTokens: 0,
    outputTokens: 0,
    latencyMs: lastFailure?.latencyMs ?? 0,
  };
}

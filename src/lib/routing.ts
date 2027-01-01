import type { DiscoveredModel, PlanTier, ProviderConfig, RoutingStrategy } from './types';

export interface ParsedModelRef {
  isAuto: boolean;
  providerId?: string;
  modelId: string;
}

export interface RoutingCandidate {
  provider: ProviderConfig;
  modelId: string;
  fullId: string;
  reason: string;
}

export interface RoutingDecision {
  candidates: RoutingCandidate[];
  strategyNote: string;
  pricingAvailable: boolean;
}

/**
 * Push candidates that are cooling down after a rate-limit response to the end
 * of an automatic fallback chain. If every candidate is cooling down, the one
 * closest to recovery is tried first. Explicit model requests never call this.
 */
export function prioritizeCandidatesWithCooldowns(
  candidates: RoutingCandidate[],
  cooldowns: Record<string, number>,
  now = Date.now(),
): RoutingCandidate[] {
  const ready: RoutingCandidate[] = [];
  const cooling: RoutingCandidate[] = [];
  for (const candidate of candidates) {
    const until = cooldowns[candidate.fullId];
    if (typeof until === 'number' && until > now) cooling.push(candidate);
    else ready.push(candidate);
  }
  cooling.sort(
    (a, b) => (cooldowns[a.fullId] ?? 0) - (cooldowns[b.fullId] ?? 0),
  );
  return [...ready, ...cooling];
}

const TIER_PRIORITY_FREE_FIRST: Record<PlanTier, number> = {
  free: 0,
  local: 1,
  paid: 2,
};

export function parseModelIdentifier(
  rawModel: string,
  providers: ProviderConfig[],
): ParsedModelRef {
  const trimmed = (rawModel || '').trim();
  if (!trimmed || trimmed === 'auto' || trimmed === 'tokenloom/auto') {
    return { isAuto: true, modelId: 'auto' };
  }

  const slashIdx = trimmed.indexOf('/');
  if (slashIdx > 0) {
    const prefix = trimmed.slice(0, slashIdx);
    const rest = trimmed.slice(slashIdx + 1);
    const directProvider = providers.find((p) => p.id === prefix);
    if (directProvider) {
      return {
        isAuto: false,
        providerId: directProvider.id,
        modelId: rest,
      };
    }
    // Check if prefix matches a provider type when exactly one of that type exists
    const byType = providers.filter((p) => p.type === prefix);
    if (byType.length === 1) {
      return {
        isAuto: false,
        providerId: byType[0].id,
        modelId: rest,
      };
    }
  }

  // Fallback: see if a connected/enabled provider explicitly lists this model id
  for (const p of providers) {
    if (!p.enabled) continue;
    const found = (p.models ?? []).find((m) => m.id === trimmed || m.fullId === trimmed);
    if (found) {
      return {
        isAuto: false,
        providerId: p.id,
        modelId: found.id,
      };
    }
  }

  // Still return split if provider prefix was provided so caller gets clear "provider not found" error
  if (slashIdx > 0) {
    return {
      isAuto: false,
      providerId: trimmed.slice(0, slashIdx),
      modelId: trimmed.slice(slashIdx + 1),
    };
  }

  return { isAuto: false, modelId: trimmed };
}

function getModelCost(m: DiscoveredModel): number | null {
  if (
    typeof m.inputCostPer1M === 'number' &&
    typeof m.outputCostPer1M === 'number'
  ) {
    return m.inputCostPer1M + m.outputCostPer1M;
  }
  if (typeof m.inputCostPer1M === 'number') {
    return m.inputCostPer1M;
  }
  return null;
}

export function resolveRoutingCandidates(params: {
  requestedModel: string;
  strategy: RoutingStrategy;
  manualModel?: string;
  providers: ProviderConfig[];
}): RoutingDecision {
  const { requestedModel, strategy, manualModel, providers } = params;
  const enabledProviders = providers.filter((p) => p.enabled);
  const parsed = parseModelIdentifier(requestedModel, providers);

  // Explicit providerId/modelId always routes directly without silent fallback
  if (!parsed.isAuto) {
    if (!parsed.providerId) {
      return {
        candidates: [],
        strategyNote: `No provider specified or matched for model "${requestedModel}". Use providerId/modelId.`,
        pricingAvailable: false,
      };
    }
    const target = providers.find((p) => p.id === parsed.providerId);
    if (!target) {
      return {
        candidates: [],
        strategyNote: `Provider "${parsed.providerId}" is not configured.`,
        pricingAvailable: false,
      };
    }
    if (!target.enabled) {
      return {
        candidates: [],
        strategyNote: `Provider "${target.name}" (${target.id}) is disabled.`,
        pricingAvailable: false,
      };
    }
    return {
      candidates: [
        {
          provider: target,
          modelId: parsed.modelId,
          fullId: `${target.id}/${parsed.modelId}`,
          reason: 'Explicitly requested provider/model',
        },
      ],
      strategyNote: `Direct route to ${target.id}/${parsed.modelId}`,
      pricingAvailable: false,
    };
  }

  // Auto routing
  if (strategy === 'manual') {
    const chosen = (manualModel || '').trim();
    if (!chosen) {
      return {
        candidates: [],
        strategyNote: 'Manual routing strategy is active, but no manual model is selected.',
        pricingAvailable: false,
      };
    }
    return resolveRoutingCandidates({
      requestedModel: chosen,
      strategy: 'manual',
      providers,
    });
  }

  const allModels: Array<{ provider: ProviderConfig; model: DiscoveredModel }> = [];
  for (const provider of enabledProviders) {
    for (const model of provider.models ?? []) {
      if (model.available) {
        allModels.push({ provider, model });
      }
    }
  }

  if (allModels.length === 0) {
    return {
      candidates: [],
      strategyNote: 'No available models found across enabled providers. Connect and test a provider first.',
      pricingAvailable: false,
    };
  }

  if (strategy === 'cost-saver') {
    const priced = allModels.filter(({ model }) => getModelCost(model) !== null);
    if (priced.length > 0) {
      const sorted = [...allModels].sort((a, b) => {
        const ca = getModelCost(a.model);
        const cb = getModelCost(b.model);
        if (ca !== null && cb !== null) return ca - cb;
        if (ca !== null) return -1;
        if (cb !== null) return 1;
        return TIER_PRIORITY_FREE_FIRST[a.provider.tier] - TIER_PRIORITY_FREE_FIRST[b.provider.tier];
      });
      return {
        candidates: sorted.map(({ provider, model }) => {
          const cost = getModelCost(model);
          return {
            provider,
            modelId: model.id,
            fullId: `${provider.id}/${model.id}`,
            reason:
              cost !== null
                ? `Cost saver: configured cost ${cost.toFixed(2)} per 1M combined tokens`
                : `Cost saver fallback (${provider.tier} tier; pricing unavailable)`,
          };
        }),
        strategyNote: 'Cost saver selected models with lowest configured price metadata first.',
        pricingAvailable: true,
      };
    }

    // Pricing metadata absent: do NOT claim actual cheapest route
    const sortedNoPrice = [...allModels].sort(
      (a, b) => TIER_PRIORITY_FREE_FIRST[a.provider.tier] - TIER_PRIORITY_FREE_FIRST[b.provider.tier],
    );
    return {
      candidates: sortedNoPrice.map(({ provider, model }) => ({
        provider,
        modelId: model.id,
        fullId: `${provider.id}/${model.id}`,
        reason: `Cost saver (${provider.tier} tier; provider pricing metadata not configured)`,
      })),
      strategyNote:
        'Provider pricing metadata is unavailable; ordered by tier (Free and Local before Paid) without claiming cheapest cost.',
      pricingAvailable: false,
    };
  }

  // Default: free-first fallback
  const sortedFreeFirst = [...allModels].sort(
    (a, b) => TIER_PRIORITY_FREE_FIRST[a.provider.tier] - TIER_PRIORITY_FREE_FIRST[b.provider.tier],
  );
  return {
    candidates: sortedFreeFirst.map(({ provider, model }) => ({
      provider,
      modelId: model.id,
      fullId: `${provider.id}/${model.id}`,
      reason: `Free-first fallback (${provider.tier} tier)`,
    })),
    strategyNote: 'Free-first fallback: prefers Free models first, then Local, then Paid.',
    pricingAvailable: false,
  };
}

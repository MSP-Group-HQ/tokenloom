import { NextRequest, NextResponse } from 'next/server';
import type { ChatCompletionRequest } from '@/lib/adapters';
import { runUnifiedChatCompletion } from '@/lib/gateway';
import { normalizeBaseUrl } from '@/lib/providers';
import { isStatelessMode } from '@/lib/runtime';
import { readStore } from '@/lib/store';
import type { ProviderConfig, RoutingStrategy } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const stateless = isStatelessMode();
  const body = (await req.json()) as {
    model?: string;
    messages?: ChatCompletionRequest['messages'];
    temperature?: number;
    max_tokens?: number;
    routingStrategy?: RoutingStrategy;
    manualModel?: string;
    byokProviders?: ProviderConfig[];
  };

  if (!body.messages || body.messages.length === 0) {
    return NextResponse.json(
      { error: 'At least one message is required.' },
      { status: 400 },
    );
  }

  const store = readStore();
  const providers: ProviderConfig[] = stateless
    ? (body.byokProviders ?? []).map((p) => ({
        ...p,
        baseUrl: normalizeBaseUrl(p.baseUrl || ''),
      }))
    : store.providers;

  const strategy = body.routingStrategy || store.settings.routingStrategy || 'free-first';
  const manualModel = body.manualModel || store.settings.manualModel;
  const requestedModel = (body.model || 'auto').trim();

  const result = await runUnifiedChatCompletion({
    body: {
      model: requestedModel,
      messages: body.messages,
      temperature: body.temperature,
      max_tokens: body.max_tokens,
      stream: false,
    },
    providers,
    strategy,
    manualModel,
    persistTelemetry: !stateless,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        requestId: result.requestId,
        resolvedModel: result.resolvedModel,
        providerId: result.providerId,
        providerName: result.providerName,
        tier: result.tier,
        statusCode: result.statusCode,
        latencyMs: result.latencyMs,
        error: result.errorSummary || 'Request failed.',
      },
      { status: result.statusCode >= 400 ? result.statusCode : 502 },
    );
  }

  const choices = (result.json?.choices as Array<{ message?: { content?: string } }>) ?? [];
  const content = choices[0]?.message?.content ?? '';

  return NextResponse.json({
    ok: true,
    requestId: result.requestId,
    requestedModel,
    resolvedModel: result.resolvedModel,
    providerId: result.providerId,
    providerName: result.providerName,
    tier: result.tier,
    routingReason: result.routingReason,
    statusCode: result.statusCode,
    content,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    totalTokens: result.inputTokens + result.outputTokens,
    latencyMs: result.latencyMs,
  });
}

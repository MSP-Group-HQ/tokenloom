import { NextRequest, NextResponse } from 'next/server';
import { discoverProviderModels } from '@/lib/adapters';
import { invalidateModelsCache } from '@/lib/gateway';
import { normalizeBaseUrl, sanitizeProviderForClient } from '@/lib/providers';
import { isStatelessMode } from '@/lib/runtime';
import { readStore, upsertProviderInStore } from '@/lib/store';
import type { PlanTier, ProviderConfig, ProviderType } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const stateless = isStatelessMode();

  let body: {
    type?: ProviderType;
    name?: string;
    tier?: PlanTier;
    baseUrl?: string;
    apiKey?: string;
    enabled?: boolean;
  } = {};

  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const store = readStore();
  const existing = stateless ? undefined : store.providers.find((p) => p.id === id);

  const candidate: ProviderConfig | null = existing
    ? {
        ...existing,
        ...(typeof body.name === 'string' && body.name.trim() ? { name: body.name.trim() } : {}),
        ...(body.tier ? { tier: body.tier } : {}),
        ...(typeof body.baseUrl === 'string' && body.baseUrl.trim()
          ? { baseUrl: normalizeBaseUrl(body.baseUrl) }
          : {}),
        ...(typeof body.apiKey === 'string' && body.apiKey.trim()
          ? { apiKey: body.apiKey.trim() }
          : {}),
        ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
      }
    : body.baseUrl
      ? {
          id,
          type: body.type || 'custom',
          name: (body.name || id).trim(),
          tier: body.tier || 'paid',
          baseUrl: normalizeBaseUrl(body.baseUrl),
          apiKey: (body.apiKey || '').trim(),
          enabled: body.enabled ?? true,
          status: 'testing',
          models: [],
          createdAt: new Date().toISOString(),
        }
      : null;

  if (!candidate) {
    return NextResponse.json(
      { error: 'Provider configuration not found. Provide baseUrl and credentials to test.' },
      { status: 404 },
    );
  }

  const result = await discoverProviderModels(candidate);
  const now = new Date().toISOString();

  const updated: ProviderConfig = {
    ...candidate,
    status: result.status,
    lastTestedAt: now,
    lastTestMessage: result.message,
    models: result.models,
    updatedAt: now,
  };

  if (!stateless) {
    upsertProviderInStore(updated);
    invalidateModelsCache();
  }

  return NextResponse.json({
    ok: result.status === 'connected' || result.status === 'partial',
    status: result.status,
    message: result.message,
    provider: sanitizeProviderForClient(updated),
  });
}

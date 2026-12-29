import { NextRequest, NextResponse } from 'next/server';
import { invalidateModelsCache } from '@/lib/gateway';
import {
  getPresetByType,
  normalizeBaseUrl,
  sanitizeProviderForClient,
  slugifyProviderId,
} from '@/lib/providers';
import { isStatelessMode } from '@/lib/runtime';
import { readStore, upsertProviderInStore } from '@/lib/store';
import type { PlanTier, ProviderConfig, ProviderType } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (isStatelessMode()) {
    return NextResponse.json({
      stateless: true,
      providers: [],
    });
  }
  const store = readStore();
  return NextResponse.json({
    stateless: false,
    providers: store.providers.map(sanitizeProviderForClient),
  });
}

export async function POST(req: NextRequest) {
  if (isStatelessMode()) {
    return NextResponse.json(
      {
        error:
          'Stateless mode is active. Provider configurations are saved in your browser localStorage only.',
      },
      { status: 400 },
    );
  }

  const body = (await req.json()) as {
    id?: string;
    type?: ProviderType;
    name?: string;
    tier?: PlanTier;
    baseUrl?: string;
    apiKey?: string;
    enabled?: boolean;
  };

  const type: ProviderType = body.type || 'custom';
  const preset = getPresetByType(type);
  const name = (body.name || preset?.name || 'Custom Provider').trim();
  const baseUrl = normalizeBaseUrl(body.baseUrl || preset?.defaultBaseUrl || '');

  if (!baseUrl) {
    return NextResponse.json(
      { error: 'Base URL is required.' },
      { status: 400 },
    );
  }

  const store = readStore();
  const requestedId = (body.id || '').trim();
  let id = requestedId || (type === 'custom' ? slugifyProviderId(name) : type);
  const existing = store.providers.find((p) => p.id === id);

  if (!requestedId && existing && type === 'custom') {
    id = `${id}-${Date.now().toString(36).slice(-4)}`;
  }

  const now = new Date().toISOString();
  const tier: PlanTier = body.tier || existing?.tier || preset?.defaultTier || 'paid';
  const apiKey =
    typeof body.apiKey === 'string' && body.apiKey.length > 0
      ? body.apiKey.trim()
      : existing?.apiKey ?? '';

  const provider: ProviderConfig = {
    id,
    type,
    name,
    tier,
    baseUrl,
    apiKey,
    enabled: typeof body.enabled === 'boolean' ? body.enabled : existing?.enabled ?? true,
    status: existing?.status ?? 'not_connected',
    lastTestedAt: existing?.lastTestedAt,
    lastTestMessage: existing?.lastTestMessage,
    models: existing?.models ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  upsertProviderInStore(provider);
  invalidateModelsCache();

  return NextResponse.json(
    { provider: sanitizeProviderForClient(provider) },
    { status: existing ? 200 : 201 },
  );
}

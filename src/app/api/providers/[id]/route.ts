import { NextRequest, NextResponse } from 'next/server';
import { invalidateModelsCache } from '@/lib/gateway';
import { normalizeBaseUrl, sanitizeProviderForClient } from '@/lib/providers';
import { isStatelessMode } from '@/lib/runtime';
import { readStore, updateStore } from '@/lib/store';
import type { PlanTier } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (isStatelessMode()) {
    return NextResponse.json(
      { error: 'Server-side provider updates are disabled in stateless mode.' },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const body = (await req.json()) as {
    name?: string;
    tier?: PlanTier;
    baseUrl?: string;
    apiKey?: string;
    enabled?: boolean;
  };

  const store = readStore();
  const existing = store.providers.find((p) => p.id === id);
  if (!existing) {
    return NextResponse.json({ error: 'Provider not found.' }, { status: 404 });
  }

  const updated = {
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
    updatedAt: new Date().toISOString(),
  };

  updateStore((curr) => ({
    ...curr,
    providers: curr.providers.map((p) => (p.id === id ? updated : p)),
  }));
  invalidateModelsCache();

  return NextResponse.json({ provider: sanitizeProviderForClient(updated) });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (isStatelessMode()) {
    return NextResponse.json(
      { error: 'Server-side provider deletion is disabled in stateless mode.' },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const store = readStore();
  const exists = store.providers.some((p) => p.id === id);
  if (!exists) {
    return NextResponse.json({ error: 'Provider not found.' }, { status: 404 });
  }

  updateStore((curr) => ({
    ...curr,
    providers: curr.providers.filter((p) => p.id !== id),
  }));
  invalidateModelsCache();

  return NextResponse.json({ ok: true, id });
}

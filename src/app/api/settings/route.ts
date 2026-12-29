import { NextRequest, NextResponse } from 'next/server';
import { isStatelessMode } from '@/lib/runtime';
import { readStore, updateSettingsInStore } from '@/lib/store';
import type { RoutingStrategy } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const store = readStore();
  return NextResponse.json({
    stateless: isStatelessMode(),
    settings: store.settings,
  });
}

export async function PATCH(req: NextRequest) {
  if (isStatelessMode()) {
    return NextResponse.json(
      {
        error:
          'Settings are stored in browser localStorage in Vercel stateless mode.',
      },
      { status: 400 },
    );
  }
  const body = (await req.json()) as {
    routingStrategy?: RoutingStrategy;
    manualModel?: string;
    timezone?: string;
  };
  const next = updateSettingsInStore({
    ...(body.routingStrategy ? { routingStrategy: body.routingStrategy } : {}),
    ...(typeof body.manualModel === 'string'
      ? { manualModel: body.manualModel }
      : {}),
    ...(typeof body.timezone === 'string' && body.timezone.trim()
      ? { timezone: body.timezone.trim() }
      : {}),
  });
  return NextResponse.json({ settings: next.settings });
}

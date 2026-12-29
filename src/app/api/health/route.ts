import { NextResponse } from 'next/server';
import {
  APP_VERSION,
  getConfiguredPort,
  getRuntimeMode,
  getStorePath,
  isStatelessMode,
} from '@/lib/runtime';
import { readStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const stateless = isStatelessMode();
  const mode = getRuntimeMode();
  const store = readStore();

  return NextResponse.json({
    ok: true,
    version: APP_VERSION,
    mode,
    stateless,
    port: getConfiguredPort(),
    storeStatus: stateless
      ? 'stateless-browser-byok'
      : store.providers.length > 0 || store.apiKeys.length > 0
        ? 'ready'
        : 'initialized-empty',
    storePath: stateless ? null : getStorePath(),
    providersCount: store.providers.length,
    keysCount: store.apiKeys.length,
    timestamp: new Date().toISOString(),
  });
}

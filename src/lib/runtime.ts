import os from 'node:os';
import path from 'node:path';
import type { RuntimeMode } from './types';

export const APP_VERSION = '0.1.0';
export const DEFAULT_LOCAL_PORT = 3141;
export const DEFAULT_LOCAL_HOST = '127.0.0.1';

export function isStatelessMode(): boolean {
  return (
    process.env.VERCEL === '1' ||
    process.env.VERCEL === 'true' ||
    process.env.TOKENLOOM_STATELESS === '1' ||
    process.env.TOKENLOOM_STATELESS === 'true'
  );
}

export function getRuntimeMode(): RuntimeMode {
  return isStatelessMode() ? 'vercel-demo' : 'local';
}

export function getConfiguredPort(): number {
  const raw = process.env.TOKENLOOM_PORT || process.env.PORT;
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_LOCAL_PORT;
}

export function getStorePath(): string {
  if (process.env.TOKENLOOM_STORE_PATH) {
    return path.resolve(process.env.TOKENLOOM_STORE_PATH);
  }
  return path.join(os.homedir(), '.tokenloom', 'store.json');
}

export function getDefaultTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

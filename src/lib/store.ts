import fs from 'node:fs';
import path from 'node:path';
import { getDefaultTimezone, getStorePath, isStatelessMode, DEFAULT_LOCAL_PORT } from './runtime';
import type {
  ApiKeyRecord,
  DailyRollup,
  ProviderConfig,
  RequestLogEntry,
  SanitizedApiKey,
  StoreData,
  StoreSettings,
  UsageEvent,
} from './types';

const MAX_RAW_USAGE_EVENTS = 50000;
const RAW_RETENTION_DAYS = 30;
const MAX_REQUEST_LOGS = 500;

export function createEmptyStore(): StoreData {
  return {
    version: 1,
    settings: {
      defaultPort: DEFAULT_LOCAL_PORT,
      timezone: getDefaultTimezone(),
      routingStrategy: 'free-first',
    },
    providers: [],
    apiKeys: [],
    usageEvents: [],
    dailyRollups: [],
    requestLogs: [],
  };
}

function normalizeStore(raw: Partial<StoreData> | null | undefined): StoreData {
  const base = createEmptyStore();
  if (!raw || typeof raw !== 'object') return base;
  return {
    version: typeof raw.version === 'number' ? raw.version : 1,
    settings: {
      ...base.settings,
      ...(raw.settings ?? {}),
    },
    providers: Array.isArray(raw.providers) ? raw.providers : [],
    apiKeys: Array.isArray(raw.apiKeys) ? raw.apiKeys : [],
    usageEvents: Array.isArray(raw.usageEvents) ? raw.usageEvents : [],
    dailyRollups: Array.isArray(raw.dailyRollups) ? raw.dailyRollups : [],
    requestLogs: Array.isArray(raw.requestLogs) ? raw.requestLogs : [],
  };
}

export function ensureStoreExists(): { path: string; created: boolean } {
  if (isStatelessMode()) {
    return { path: '', created: false };
  }
  const storePath = getStorePath();
  if (fs.existsSync(storePath)) {
    return { path: storePath, created: false };
  }
  const initial = createEmptyStore();
  writeStore(initial);
  return { path: storePath, created: true };
}

export function readStore(): StoreData {
  if (isStatelessMode()) {
    return createEmptyStore();
  }
  const storePath = getStorePath();
  if (!fs.existsSync(storePath)) {
    return createEmptyStore();
  }
  try {
    const rawText = fs.readFileSync(storePath, 'utf8');
    if (!rawText.trim()) return createEmptyStore();
    return normalizeStore(JSON.parse(rawText) as Partial<StoreData>);
  } catch {
    return createEmptyStore();
  }
}

export function compactStoreEvents(store: StoreData, now = new Date()): StoreData {
  const cutoffMs = now.getTime() - RAW_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const kept: UsageEvent[] = [];
  const rollupMap = new Map<string, DailyRollup>();

  for (const r of store.dailyRollups ?? []) {
    const key = `${r.date}::${r.providerId}`;
    rollupMap.set(key, { ...r });
  }

  for (const ev of store.usageEvents ?? []) {
    const evTime = Date.parse(ev.ts);
    if (!Number.isNaN(evTime) && evTime < cutoffMs) {
      const date = ev.ts.slice(0, 10);
      const key = `${date}::${ev.providerId}`;
      const existing = rollupMap.get(key) ?? {
        date,
        providerId: ev.providerId,
        tier: ev.tier,
        requests: 0,
        errors: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalLatencyMs: 0,
      };
      existing.requests += 1;
      if (!ev.ok) existing.errors += 1;
      existing.inputTokens += ev.inputTokens || 0;
      existing.outputTokens += ev.outputTokens || 0;
      existing.totalLatencyMs += ev.latencyMs || 0;
      rollupMap.set(key, existing);
    } else {
      kept.push(ev);
    }
  }

  // Cap raw usageEvents at MAX_RAW_USAGE_EVENTS, rolling over oldest into dailyRollups
  if (kept.length > MAX_RAW_USAGE_EVENTS) {
    const overflow = kept.slice(0, kept.length - MAX_RAW_USAGE_EVENTS);
    const tail = kept.slice(kept.length - MAX_RAW_USAGE_EVENTS);
    for (const ev of overflow) {
      const date = (ev.ts || now.toISOString()).slice(0, 10);
      const key = `${date}::${ev.providerId}`;
      const existing = rollupMap.get(key) ?? {
        date,
        providerId: ev.providerId,
        tier: ev.tier,
        requests: 0,
        errors: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalLatencyMs: 0,
      };
      existing.requests += 1;
      if (!ev.ok) existing.errors += 1;
      existing.inputTokens += ev.inputTokens || 0;
      existing.outputTokens += ev.outputTokens || 0;
      existing.totalLatencyMs += ev.latencyMs || 0;
      rollupMap.set(key, existing);
    }
    return {
      ...store,
      usageEvents: tail,
      dailyRollups: Array.from(rollupMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      requestLogs: (store.requestLogs ?? []).slice(0, MAX_REQUEST_LOGS),
    };
  }

  return {
    ...store,
    usageEvents: kept,
    dailyRollups: Array.from(rollupMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    requestLogs: (store.requestLogs ?? []).slice(0, MAX_REQUEST_LOGS),
  };
}

export function writeStore(store: StoreData): void {
  if (isStatelessMode()) {
    return;
  }
  const storePath = getStorePath();
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }

  const compacted = compactStoreEvents(store);
  const tmpPath = `${storePath}.tmp.${process.pid}.${Date.now()}`;
  const serialized = JSON.stringify(compacted, null, 2);

  fs.writeFileSync(tmpPath, serialized, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, storePath);

  if (process.platform !== 'win32') {
    try {
      fs.chmodSync(storePath, 0o600);
    } catch {
      // Ignore chmod issues on filesystems without POSIX permissions
    }
  }
}

export function updateStore(mutator: (current: StoreData) => StoreData): StoreData {
  const current = readStore();
  const updated = mutator(current);
  writeStore(updated);
  return updated;
}

export function sanitizeApiKey(record: ApiKeyRecord): SanitizedApiKey {
  return {
    id: record.id,
    name: record.name,
    prefix: record.prefix,
    last4: record.last4,
    masked: `${record.prefix}••••••••${record.last4}`,
    createdAt: record.createdAt,
    lastUsedAt: record.lastUsedAt,
  };
}

export function upsertProviderInStore(provider: ProviderConfig): StoreData {
  return updateStore((store) => {
    const idx = store.providers.findIndex((p) => p.id === provider.id);
    const nextProviders = [...store.providers];
    if (idx >= 0) {
      nextProviders[idx] = provider;
    } else {
      nextProviders.push(provider);
    }
    return { ...store, providers: nextProviders };
  });
}

export function updateSettingsInStore(patch: Partial<StoreSettings>): StoreData {
  return updateStore((store) => ({
    ...store,
    settings: {
      ...store.settings,
      ...patch,
    },
  }));
}

export function recordUsageAndLog(event: UsageEvent, logEntry: RequestLogEntry): void {
  if (isStatelessMode()) return;
  updateStore((store) => ({
    ...store,
    usageEvents: [...store.usageEvents, event],
    requestLogs: [logEntry, ...store.requestLogs].slice(0, MAX_REQUEST_LOGS),
  }));
}

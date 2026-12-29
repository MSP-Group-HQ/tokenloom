'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { computeAnalytics } from '@/lib/analytics';
import { buildDemoStore } from '@/lib/demo-data';
import type {
  AnalyticsRangeSummary,
  ProviderConfig,
  RequestLogEntry,
  RoutingStrategy,
  RuntimeMode,
  SanitizedApiKey,
  SanitizedProvider,
  StoreData,
  UsageEvent,
} from '@/lib/types';

export interface HealthInfo {
  ok: boolean;
  version: string;
  mode: RuntimeMode;
  stateless: boolean;
  port: number;
  storeStatus: string;
  storePath: string | null;
}

interface ByokBrowserState {
  providers: ProviderConfig[];
  usageEvents: UsageEvent[];
  requestLogs: RequestLogEntry[];
  routingStrategy: RoutingStrategy;
  manualModel?: string;
  timezone: string;
}

const BYOK_STORAGE_KEY = 'tokenloom-byok-v1';
const THEME_STORAGE_KEY = 'tokenloom-theme';
const DEMO_TOGGLE_KEY = 'tokenloom-demo-mode';

function sanitizeBrowserProvider(p: ProviderConfig): SanitizedProvider {
  const key = (p.apiKey || '').trim();
  const masked =
    key.length === 0
      ? ''
      : key.length <= 8
        ? '••••••••'
        : `${key.slice(0, 4)}••••${key.slice(-4)}`;
  return {
    id: p.id,
    type: p.type,
    name: p.name,
    tier: p.tier,
    baseUrl: p.baseUrl,
    hasApiKey: key.length > 0,
    maskedKey: masked,
    enabled: p.enabled,
    status: p.status,
    lastTestedAt: p.lastTestedAt,
    lastTestMessage: p.lastTestMessage,
    models: p.models ?? [],
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function getDefaultByokState(): ByokBrowserState {
  let tz = 'UTC';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    tz = 'UTC';
  }
  return {
    providers: [],
    usageEvents: [],
    requestLogs: [],
    routingStrategy: 'free-first',
    timezone: tz,
  };
}

export interface TokenLoomContextValue {
  loading: boolean;
  health: HealthInfo | null;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  origin: string;
  hostLabel: string;
  baseUrl: string;
  isStateless: boolean;
  isDemo: boolean;
  setIsDemo: (val: boolean) => void;
  providers: SanitizedProvider[];
  rawByokProviders: ProviderConfig[];
  keys: SanitizedApiKey[];
  routingStrategy: RoutingStrategy;
  manualModel: string;
  timezone: string;
  analyticsRange: '24h' | '7d' | '30d' | 'all';
  setAnalyticsRange: (r: '24h' | '7d' | '30d' | 'all') => void;
  analytics: AnalyticsRangeSummary | null;
  logs: RequestLogEntry[];
  refreshAll: () => Promise<void>;
  saveProvider: (input: {
    id?: string;
    type: ProviderConfig['type'];
    name: string;
    tier: ProviderConfig['tier'];
    baseUrl: string;
    apiKey?: string;
    enabled?: boolean;
  }) => Promise<SanitizedProvider>;
  testProvider: (
    id: string,
    override?: {
      type?: ProviderConfig['type'];
      name?: string;
      tier?: ProviderConfig['tier'];
      baseUrl?: string;
      apiKey?: string;
    },
  ) => Promise<{ ok: boolean; status: string; message: string; provider?: SanitizedProvider }>;
  deleteProvider: (id: string) => Promise<void>;
  updateRouting: (strategy: RoutingStrategy, manualModel?: string) => Promise<void>;
  generateKey: (name: string, rotateId?: string) => Promise<{ key: SanitizedApiKey; secretKey: string }>;
  revokeKey: (id: string) => Promise<void>;
  recordByokRequest: (event: UsageEvent, log: RequestLogEntry) => void;
  announcement: string;
  announce: (msg: string) => void;
}

const TokenLoomContext = createContext<TokenLoomContextValue | null>(null);

export function TokenLoomProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [origin, setOrigin] = useState<string>('');
  const [hostLabel, setHostLabel] = useState<string>('localhost:3141');
  const [isDemo, setIsDemoState] = useState<boolean>(false);
  const [analyticsRange, setAnalyticsRange] = useState<'24h' | '7d' | '30d' | 'all'>('24h');

  const [serverProviders, setServerProviders] = useState<SanitizedProvider[]>([]);
  const [serverKeys, setServerKeys] = useState<SanitizedApiKey[]>([]);
  const [serverAnalytics, setServerAnalytics] = useState<AnalyticsRangeSummary | null>(null);
  const [serverLogs, setServerLogs] = useState<RequestLogEntry[]>([]);
  const [serverRouting, setServerRouting] = useState<RoutingStrategy>('free-first');
  const [serverManualModel, setServerManualModel] = useState<string>('');
  const [serverTimezone, setServerTimezone] = useState<string>('UTC');

  const [byokState, setByokState] = useState<ByokBrowserState>(getDefaultByokState);
  const [announcement, setAnnouncement] = useState<string>('');

  const announce = useCallback((msg: string) => {
    setAnnouncement('');
    requestAnimationFrame(() => setAnnouncement(msg));
  }, []);

  // Initialize theme & host dynamically from window
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setOrigin(window.location.origin);
    setHostLabel(window.location.host);

    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    const initialTheme: 'light' | 'dark' =
      savedTheme === 'dark' || savedTheme === 'light'
        ? savedTheme
        : window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    setTheme(initialTheme);
    document.documentElement.setAttribute('data-theme', initialTheme);

    try {
      const rawByok = window.localStorage.getItem(BYOK_STORAGE_KEY);
      if (rawByok) {
        const parsed = JSON.parse(rawByok) as Partial<ByokBrowserState>;
        setByokState((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // Ignore corrupt localStorage
    }
  }, []);

  const persistByok = useCallback((next: ByokBrowserState) => {
    setByokState(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const setIsDemo = useCallback((val: boolean) => {
    setIsDemoState(val);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DEMO_TOGGLE_KEY, val ? '1' : '0');
    }
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const healthRes = await fetch('/api/health', { cache: 'no-store' });
      const healthJson = (await healthRes.json()) as HealthInfo;
      setHealth(healthJson);

      let demoFlag = false;
      if (typeof window !== 'undefined') {
        const savedDemo = window.localStorage.getItem(DEMO_TOGGLE_KEY);
        if (healthJson.stateless) {
          demoFlag = savedDemo === null ? true : savedDemo === '1';
        } else {
          demoFlag = savedDemo === '1';
        }
      }
      setIsDemoState(demoFlag);

      if (!healthJson.stateless) {
        const [provRes, keysRes, settingsRes, analyticsRes, logsRes] = await Promise.all([
          fetch('/api/providers', { cache: 'no-store' }),
          fetch('/api/keys', { cache: 'no-store' }),
          fetch('/api/settings', { cache: 'no-store' }),
          fetch(`/api/analytics?range=${analyticsRange}${demoFlag ? '&demo=1' : ''}`, {
            cache: 'no-store',
          }),
          fetch(`/api/logs${demoFlag ? '?demo=1' : ''}`, { cache: 'no-store' }),
        ]);

        const provJson = (await provRes.json()) as { providers?: SanitizedProvider[] };
        const keysJson = (await keysRes.json()) as { keys?: SanitizedApiKey[] };
        const settingsJson = (await settingsRes.json()) as {
          settings?: { routingStrategy: RoutingStrategy; manualModel?: string; timezone: string };
        };
        const analyticsJson = (await analyticsRes.json()) as AnalyticsRangeSummary;
        const logsJson = (await logsRes.json()) as { logs?: RequestLogEntry[] };

        setServerProviders(provJson.providers ?? []);
        setServerKeys(keysJson.keys ?? []);
        if (settingsJson.settings) {
          setServerRouting(settingsJson.settings.routingStrategy);
          setServerManualModel(settingsJson.settings.manualModel || '');
          setServerTimezone(settingsJson.settings.timezone || 'UTC');
        }
        setServerAnalytics(analyticsJson);
        setServerLogs(logsJson.logs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [analyticsRange]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const isStateless = Boolean(health?.stateless);

  // Re-fetch analytics & logs when range or demo changes in local mode
  useEffect(() => {
    if (!health || health.stateless) return;
    let cancelled = false;
    (async () => {
      const [aRes, lRes] = await Promise.all([
        fetch(`/api/analytics?range=${analyticsRange}${isDemo ? '&demo=1' : ''}`, {
          cache: 'no-store',
        }),
        fetch(`/api/logs${isDemo ? '?demo=1' : ''}`, { cache: 'no-store' }),
      ]);
      if (cancelled) return;
      setServerAnalytics((await aRes.json()) as AnalyticsRangeSummary);
      const lJson = (await lRes.json()) as { logs?: RequestLogEntry[] };
      setServerLogs(lJson.logs ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [analyticsRange, isDemo, health]);

  const demoStore = useMemo(() => buildDemoStore(), []);

  const computedByokAnalytics = useMemo(() => {
    if (!isStateless) return null;
    if (isDemo) {
      return computeAnalytics({
        store: demoStore,
        range: analyticsRange,
        mode: 'vercel-demo',
        isDemo: true,
      });
    }
    const store: StoreData = {
      version: 1,
      settings: {
        defaultPort: 3141,
        timezone: byokState.timezone,
        routingStrategy: byokState.routingStrategy,
        manualModel: byokState.manualModel,
      },
      providers: byokState.providers,
      apiKeys: [],
      usageEvents: byokState.usageEvents,
      dailyRollups: [],
      requestLogs: byokState.requestLogs,
    };
    return computeAnalytics({
      store,
      range: analyticsRange,
      mode: 'vercel-demo',
      isDemo: false,
    });
  }, [isStateless, isDemo, demoStore, analyticsRange, byokState]);

  const providers = useMemo(() => {
    if (isDemo && isStateless) {
      return demoStore.providers.map(sanitizeBrowserProvider);
    }
    if (isStateless) {
      return byokState.providers.map(sanitizeBrowserProvider);
    }
    return serverProviders;
  }, [isDemo, isStateless, demoStore, byokState.providers, serverProviders]);

  const analytics = isStateless ? computedByokAnalytics : serverAnalytics;
  const logs = useMemo(() => {
    if (isStateless) {
      return isDemo ? demoStore.requestLogs : byokState.requestLogs;
    }
    return serverLogs;
  }, [isStateless, isDemo, demoStore.requestLogs, byokState.requestLogs, serverLogs]);

  const saveProvider: TokenLoomContextValue['saveProvider'] = useCallback(
    async (input) => {
      if (isStateless) {
        const now = new Date().toISOString();
        const id = input.id || (input.type === 'custom' ? `custom-${Date.now().toString(36)}` : input.type);
        const existing = byokState.providers.find((p) => p.id === id);
        const nextProvider: ProviderConfig = {
          id,
          type: input.type,
          name: input.name,
          tier: input.tier,
          baseUrl: input.baseUrl.replace(/\/+$/, ''),
          apiKey:
            typeof input.apiKey === 'string' && input.apiKey.length > 0
              ? input.apiKey
              : existing?.apiKey ?? '',
          enabled: input.enabled ?? existing?.enabled ?? true,
          status: existing?.status ?? 'not_connected',
          lastTestedAt: existing?.lastTestedAt,
          lastTestMessage: existing?.lastTestMessage,
          models: existing?.models ?? [],
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        const nextList = existing
          ? byokState.providers.map((p) => (p.id === id ? nextProvider : p))
          : [...byokState.providers, nextProvider];
        persistByok({ ...byokState, providers: nextList });
        return sanitizeBrowserProvider(nextProvider);
      }

      const res = await fetch('/api/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as { provider?: SanitizedProvider; error?: string };
      if (!res.ok || !data.provider) {
        throw new Error(data.error || 'Failed to save provider.');
      }
      await refreshAll();
      return data.provider;
    },
    [isStateless, byokState, persistByok, refreshAll],
  );

  const testProvider: TokenLoomContextValue['testProvider'] = useCallback(
    async (id, override) => {
      const existingByok = isStateless ? byokState.providers.find((p) => p.id === id) : undefined;
      const payload = isStateless
        ? {
            type: override?.type || existingByok?.type || 'custom',
            name: override?.name || existingByok?.name || id,
            tier: override?.tier || existingByok?.tier || 'paid',
            baseUrl: override?.baseUrl || existingByok?.baseUrl || '',
            apiKey:
              typeof override?.apiKey === 'string' && override.apiKey.length > 0
                ? override.apiKey
                : existingByok?.apiKey || '',
          }
        : override ?? {};

      const res = await fetch(`/api/providers/${encodeURIComponent(id)}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok: boolean;
        status: ProviderConfig['status'];
        message: string;
        provider?: SanitizedProvider;
        error?: string;
      };

      if (isStateless) {
        const now = new Date().toISOString();
        const merged: ProviderConfig = {
          id,
          type: (payload as { type?: ProviderConfig['type'] }).type || existingByok?.type || 'custom',
          name: (payload as { name?: string }).name || existingByok?.name || id,
          tier: (payload as { tier?: ProviderConfig['tier'] }).tier || existingByok?.tier || 'paid',
          baseUrl: ((payload as { baseUrl?: string }).baseUrl || existingByok?.baseUrl || '').replace(/\/+$/, ''),
          apiKey: (payload as { apiKey?: string }).apiKey ?? existingByok?.apiKey ?? '',
          enabled: existingByok?.enabled ?? true,
          status: data.status || 'failed',
          lastTestedAt: now,
          lastTestMessage: data.message || data.error || 'Test completed.',
          models: data.provider?.models ?? [],
          createdAt: existingByok?.createdAt ?? now,
          updatedAt: now,
        };
        const exists = byokState.providers.some((p) => p.id === id);
        persistByok({
          ...byokState,
          providers: exists
            ? byokState.providers.map((p) => (p.id === id ? merged : p))
            : [...byokState.providers, merged],
        });
      } else {
        await refreshAll();
      }

      announce(data.message || data.error || 'Connection test finished.');
      return {
        ok: Boolean(data.ok),
        status: data.status || 'failed',
        message: data.message || data.error || 'Connection test failed.',
        provider: data.provider,
      };
    },
    [isStateless, byokState, persistByok, refreshAll, announce],
  );

  const deleteProvider = useCallback(
    async (id: string) => {
      if (isStateless) {
        persistByok({
          ...byokState,
          providers: byokState.providers.filter((p) => p.id !== id),
        });
        return;
      }
      await fetch(`/api/providers/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshAll();
    },
    [isStateless, byokState, persistByok, refreshAll],
  );

  const updateRouting = useCallback(
    async (strategy: RoutingStrategy, manualModel?: string) => {
      if (isStateless) {
        persistByok({
          ...byokState,
          routingStrategy: strategy,
          manualModel: manualModel ?? byokState.manualModel,
        });
        return;
      }
      await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routingStrategy: strategy, manualModel }),
      });
      await refreshAll();
    },
    [isStateless, byokState, persistByok, refreshAll],
  );

  const generateKey = useCallback(
    async (name: string, rotateId?: string) => {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, rotateId }),
      });
      const data = (await res.json()) as {
        key?: SanitizedApiKey;
        secretKey?: string;
        error?: string;
      };
      if (!res.ok || !data.key || !data.secretKey) {
        throw new Error(data.error || 'Failed to generate unified key.');
      }
      await refreshAll();
      return { key: data.key, secretKey: data.secretKey };
    },
    [refreshAll],
  );

  const revokeKey = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/keys/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || 'Failed to revoke key.');
      }
      await refreshAll();
    },
    [refreshAll],
  );

  const recordByokRequest = useCallback(
    (event: UsageEvent, log: RequestLogEntry) => {
      if (!isStateless) return;
      persistByok({
        ...byokState,
        usageEvents: [...byokState.usageEvents, event],
        requestLogs: [log, ...byokState.requestLogs].slice(0, 200),
      });
    },
    [isStateless, byokState, persistByok],
  );

  const fallbackPort = health?.port || 3141;
  const resolvedOrigin = origin || `http://localhost:${fallbackPort}`;
  const baseUrl = `${resolvedOrigin}/v1`;

  return (
    <TokenLoomContext.Provider
      value={{
        loading,
        health,
        theme,
        toggleTheme,
        origin: resolvedOrigin,
        hostLabel,
        baseUrl,
        isStateless,
        isDemo,
        setIsDemo,
        providers,
        rawByokProviders: byokState.providers,
        keys: serverKeys,
        routingStrategy: isStateless ? byokState.routingStrategy : serverRouting,
        manualModel: (isStateless ? byokState.manualModel : serverManualModel) || '',
        timezone: isStateless ? byokState.timezone : serverTimezone,
        analyticsRange,
        setAnalyticsRange,
        analytics,
        logs,
        refreshAll,
        saveProvider,
        testProvider,
        deleteProvider,
        updateRouting,
        generateKey,
        revokeKey,
        recordByokRequest,
        announcement,
        announce,
      }}
    >
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </TokenLoomContext.Provider>
  );
}

export function useTokenLoom(): TokenLoomContextValue {
  const ctx = useContext(TokenLoomContext);
  if (!ctx) {
    throw new Error('useTokenLoom must be used inside TokenLoomProvider');
  }
  return ctx;
}

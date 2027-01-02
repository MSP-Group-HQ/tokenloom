export type PlanTier = 'free' | 'paid' | 'local';

export type ProviderType =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'meta'
  | 'xai'
  | 'groq'
  | 'openrouter'
  | 'mistral'
  | 'deepseek'
  | 'github-models'
  | 'ollama'
  | 'lmstudio'
  | 'custom';

export type ConnectionStatus =
  | 'not_connected'
  | 'testing'
  | 'connected'
  | 'failed'
  | 'partial';

export type RoutingStrategy = 'free-first' | 'cost-saver' | 'manual';

export type RuntimeMode = 'local' | 'vercel-demo';

export interface DiscoveredModel {
  id: string;
  fullId: string;
  providerId: string;
  providerName: string;
  tier: PlanTier;
  contextWindow?: number;
  /** Optional capability metadata used for model selection hints. */
  maxOutputTokens?: number;
  supportsTools?: boolean;
  supportsReasoning?: boolean;
  supportsVision?: boolean;
  openWeights?: boolean;
  available: boolean;
  inputCostPer1M?: number;
  outputCostPer1M?: number;
}

export interface ProviderConfig {
  id: string;
  type: ProviderType;
  name: string;
  tier: PlanTier;
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
  status: ConnectionStatus;
  lastTestedAt?: string;
  lastTestMessage?: string;
  models: DiscoveredModel[];
  createdAt: string;
  updatedAt?: string;
}

export interface SanitizedProvider {
  id: string;
  type: ProviderType;
  name: string;
  tier: PlanTier;
  baseUrl: string;
  hasApiKey: boolean;
  maskedKey: string;
  enabled: boolean;
  status: ConnectionStatus;
  lastTestedAt?: string;
  lastTestMessage?: string;
  models: DiscoveredModel[];
  createdAt: string;
  updatedAt?: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  last4: string;
  keyHash: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface SanitizedApiKey {
  id: string;
  name: string;
  prefix: string;
  last4: string;
  masked: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface UsageEvent {
  ts: string;
  providerId: string;
  tier: PlanTier;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  ok: boolean;
}

export interface DailyRollup {
  date: string;
  providerId: string;
  tier: PlanTier;
  requests: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
  totalLatencyMs: number;
}

export interface RequestLogEntry {
  id: string;
  ts: string;
  requestedModel: string;
  resolvedModel: string;
  providerId: string;
  providerName: string;
  tier: PlanTier;
  status: 'success' | 'error';
  statusCode: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  errorSummary?: string;
}

export interface StoreSettings {
  defaultPort: number;
  timezone: string;
  routingStrategy: RoutingStrategy;
  manualModel?: string;
}

export interface StoreData {
  version: number;
  settings: StoreSettings;
  providers: ProviderConfig[];
  apiKeys: ApiKeyRecord[];
  usageEvents: UsageEvent[];
  dailyRollups: DailyRollup[];
  requestLogs: RequestLogEntry[];
}

export interface AnalyticsRangeSummary {
  mode: RuntimeMode;
  isDemo: boolean;
  range: '24h' | '7d' | '30d' | 'all';
  timezone: string;
  updatedAt: string;
  connectedProviders: {
    total: number;
    enabled: number;
    connected: number;
  };
  planSplit: Record<
    PlanTier,
    {
      providers: number;
      requests: number;
      tokens: number;
    }
  >;
  totals: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    totalTokensMillions: string;
  };
  peakUsage: {
    providerId: string;
    providerName: string;
    hourLocal: number;
    requests: number;
    tokens: number;
  } | null;
  byProvider: Array<{
    providerId: string;
    name: string;
    tier: PlanTier;
    status: ConnectionStatus;
    requests: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    errors: number;
    avgLatencyMs: number;
    peakHourLocal: number | null;
    peakHourRequests: number;
  }>;
  hourlyByProvider: Record<string, number[]>;
  hourlyTokensByProvider: Record<string, number[]>;
  dailySeries: Array<{
    date: string;
    requests: number;
    totalTokens: number;
    byProviderTokens: Record<string, number>;
    byProviderRequests: Record<string, number>;
  }>;
}

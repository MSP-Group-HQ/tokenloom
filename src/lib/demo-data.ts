import type { RequestLogEntry, StoreData, UsageEvent } from './types';

function getBrowserOrNodeTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function buildDemoStore(now = new Date()): StoreData {
  const isoHour = (hoursAgo: number) =>
    new Date(now.getTime() - hoursAgo * 60 * 60 * 1000).toISOString();

  const providers: StoreData['providers'] = [
    {
      id: 'gemini',
      type: 'gemini',
      name: 'Google (Gemini AI Studio)',
      tier: 'free',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      apiKey: 'demo-not-real-key',
      enabled: true,
      status: 'connected',
      lastTestedAt: isoHour(1),
      lastTestMessage: 'Demo connection · 4 models available',
      createdAt: isoHour(72),
      models: [
        {
          id: 'gemini-2.5-flash',
          fullId: 'gemini/gemini-2.5-flash',
          providerId: 'gemini',
          providerName: 'Google (Gemini AI Studio)',
          tier: 'free',
          contextWindow: 1048576,
          available: true,
        },
        {
          id: 'gemini-2.5-pro',
          fullId: 'gemini/gemini-2.5-pro',
          providerId: 'gemini',
          providerName: 'Google (Gemini AI Studio)',
          tier: 'free',
          contextWindow: 1048576,
          available: true,
        },
      ],
    },
    {
      id: 'groq',
      type: 'groq',
      name: 'Groq',
      tier: 'free',
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: 'demo-not-real-key',
      enabled: true,
      status: 'connected',
      lastTestedAt: isoHour(1),
      lastTestMessage: 'Demo connection · 3 models available',
      createdAt: isoHour(72),
      models: [
        {
          id: 'llama-3.3-70b-versatile',
          fullId: 'groq/llama-3.3-70b-versatile',
          providerId: 'groq',
          providerName: 'Groq',
          tier: 'free',
          contextWindow: 131072,
          available: true,
        },
      ],
    },
    {
      id: 'anthropic',
      type: 'anthropic',
      name: 'Anthropic (Claude)',
      tier: 'paid',
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'demo-not-real-key',
      enabled: true,
      status: 'connected',
      lastTestedAt: isoHour(2),
      lastTestMessage: 'Demo connection · 2 models available',
      createdAt: isoHour(72),
      models: [
        {
          id: 'claude-sonnet-4-20250514',
          fullId: 'anthropic/claude-sonnet-4-20250514',
          providerId: 'anthropic',
          providerName: 'Anthropic (Claude)',
          tier: 'paid',
          contextWindow: 200000,
          available: true,
        },
      ],
    },
    {
      id: 'openai',
      type: 'openai',
      name: 'OpenAI (ChatGPT)',
      tier: 'paid',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'demo-not-real-key',
      enabled: true,
      status: 'connected',
      lastTestedAt: isoHour(2),
      lastTestMessage: 'Demo connection · 2 models available',
      createdAt: isoHour(72),
      models: [
        {
          id: 'gpt-4.1-mini',
          fullId: 'openai/gpt-4.1-mini',
          providerId: 'openai',
          providerName: 'OpenAI (ChatGPT)',
          tier: 'paid',
          contextWindow: 1047576,
          available: true,
        },
      ],
    },
    {
      id: 'ollama',
      type: 'ollama',
      name: 'Ollama Local',
      tier: 'local',
      baseUrl: 'http://localhost:11434/v1',
      apiKey: '',
      enabled: true,
      status: 'connected',
      lastTestedAt: isoHour(3),
      lastTestMessage: 'Demo local example · Local CLI required for real localhost access',
      createdAt: isoHour(72),
      models: [
        {
          id: 'llama3.2',
          fullId: 'ollama/llama3.2',
          providerId: 'ollama',
          providerName: 'Ollama Local',
          tier: 'local',
          available: true,
        },
      ],
    },
  ];

  // Deterministic synthetic usage across last 24h & 7d totaling ~1.42M tokens
  const usageEvents: UsageEvent[] = [];
  const pattern: Array<{
    hoursAgo: number;
    providerId: string;
    tier: 'free' | 'paid' | 'local';
    model: string;
    count: number;
    inTok: number;
    outTok: number;
    latency: number;
  }> = [
    { hoursAgo: 1, providerId: 'groq', tier: 'free', model: 'llama-3.3-70b-versatile', count: 14, inTok: 12400, outTok: 4800, latency: 380 },
    { hoursAgo: 2, providerId: 'gemini', tier: 'free', model: 'gemini-2.5-flash', count: 18, inTok: 18500, outTok: 6200, latency: 610 },
    { hoursAgo: 3, providerId: 'anthropic', tier: 'paid', model: 'claude-sonnet-4-20250514', count: 10, inTok: 19200, outTok: 7800, latency: 920 },
    { hoursAgo: 5, providerId: 'openai', tier: 'paid', model: 'gpt-4.1-mini', count: 12, inTok: 11400, outTok: 4100, latency: 540 },
    { hoursAgo: 7, providerId: 'ollama', tier: 'local', model: 'llama3.2', count: 8, inTok: 9800, outTok: 3400, latency: 420 },
    { hoursAgo: 10, providerId: 'gemini', tier: 'free', model: 'gemini-2.5-flash', count: 12, inTok: 14200, outTok: 4900, latency: 590 },
    { hoursAgo: 14, providerId: 'groq', tier: 'free', model: 'llama-3.3-70b-versatile', count: 9, inTok: 10800, outTok: 3900, latency: 360 },
    { hoursAgo: 29, providerId: 'anthropic', tier: 'paid', model: 'claude-sonnet-4-20250514', count: 8, inTok: 16200, outTok: 6100, latency: 890 },
    { hoursAgo: 52, providerId: 'gemini', tier: 'free', model: 'gemini-2.5-flash', count: 10, inTok: 15100, outTok: 4800, latency: 605 },
  ];

  for (const p of pattern) {
    for (let i = 0; i < p.count; i++) {
      usageEvents.push({
        ts: isoHour(p.hoursAgo + i * 0.02),
        providerId: p.providerId,
        tier: p.tier,
        model: p.model,
        inputTokens: p.inTok,
        outputTokens: p.outTok,
        latencyMs: p.latency,
        ok: true,
      });
    }
  }

  const requestLogs: RequestLogEntry[] = [
    {
      id: 'demo_req_01',
      ts: isoHour(0.2),
      requestedModel: 'auto',
      resolvedModel: 'gemini/gemini-2.5-flash',
      providerId: 'gemini',
      providerName: 'Google (Gemini AI Studio)',
      tier: 'free',
      status: 'success',
      statusCode: 200,
      inputTokens: 1420,
      outputTokens: 485,
      totalTokens: 1905,
      latencyMs: 612,
    },
    {
      id: 'demo_req_02',
      ts: isoHour(1.1),
      requestedModel: 'anthropic/claude-sonnet-4-20250514',
      resolvedModel: 'anthropic/claude-sonnet-4-20250514',
      providerId: 'anthropic',
      providerName: 'Anthropic (Claude)',
      tier: 'paid',
      status: 'success',
      statusCode: 200,
      inputTokens: 2840,
      outputTokens: 910,
      totalTokens: 3750,
      latencyMs: 934,
    },
    {
      id: 'demo_req_03',
      ts: isoHour(2.4),
      requestedModel: 'groq/llama-3.3-70b-versatile',
      resolvedModel: 'groq/llama-3.3-70b-versatile',
      providerId: 'groq',
      providerName: 'Groq',
      tier: 'free',
      status: 'error',
      statusCode: 429,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      latencyMs: 215,
      errorSummary: 'Upstream 429: Rate limit reached for requests per minute (RPM).',
    },
  ];

  return {
    version: 1,
    settings: {
      defaultPort: 3141,
      timezone: getBrowserOrNodeTimezone(),
      routingStrategy: 'free-first',
    },
    providers,
    apiKeys: [],
    usageEvents,
    dailyRollups: [],
    requestLogs,
  };
}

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
      lastTestMessage: 'Demo connection · 3 models available',
      createdAt: isoHour(720),
      models: [
        {
          id: 'gemini-2.5-flash',
          fullId: 'gemini/gemini-2.5-flash',
          providerId: 'gemini',
          providerName: 'Google (Gemini AI Studio)',
          tier: 'free',
          contextWindow: 1048576,
          maxOutputTokens: 65536,
          supportsTools: true,
          supportsReasoning: true,
          supportsVision: true,
          available: true,
        },
        {
          id: 'gemini-2.5-pro',
          fullId: 'gemini/gemini-2.5-pro',
          providerId: 'gemini',
          providerName: 'Google (Gemini AI Studio)',
          tier: 'free',
          contextWindow: 1048576,
          maxOutputTokens: 65536,
          supportsTools: true,
          supportsReasoning: true,
          supportsVision: true,
          available: true,
        },
        {
          id: 'gemini-2.0-flash',
          fullId: 'gemini/gemini-2.0-flash',
          providerId: 'gemini',
          providerName: 'Google (Gemini AI Studio)',
          tier: 'free',
          contextWindow: 1048576,
          maxOutputTokens: 8192,
          supportsTools: true,
          supportsReasoning: false,
          supportsVision: true,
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
      lastTestedAt: isoHour(1.2),
      lastTestMessage: 'Demo connection · 3 models available',
      createdAt: isoHour(720),
      models: [
        {
          id: 'llama-3.3-70b-versatile',
          fullId: 'groq/llama-3.3-70b-versatile',
          providerId: 'groq',
          providerName: 'Groq',
          tier: 'free',
          contextWindow: 131072,
          maxOutputTokens: 32768,
          supportsTools: true,
          supportsReasoning: false,
          supportsVision: false,
          openWeights: true,
          available: true,
        },
        {
          id: 'llama-3.1-8b-instant',
          fullId: 'groq/llama-3.1-8b-instant',
          providerId: 'groq',
          providerName: 'Groq',
          tier: 'free',
          contextWindow: 131072,
          maxOutputTokens: 8192,
          supportsTools: true,
          supportsReasoning: false,
          supportsVision: false,
          openWeights: true,
          available: true,
        },
        {
          id: 'qwen/qwen3-32b',
          fullId: 'groq/qwen/qwen3-32b',
          providerId: 'groq',
          providerName: 'Groq',
          tier: 'free',
          contextWindow: 131072,
          maxOutputTokens: 32768,
          supportsTools: true,
          supportsReasoning: true,
          supportsVision: false,
          openWeights: true,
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
      createdAt: isoHour(720),
      models: [
        {
          id: 'claude-sonnet-4-20250514',
          fullId: 'anthropic/claude-sonnet-4-20250514',
          providerId: 'anthropic',
          providerName: 'Anthropic (Claude)',
          tier: 'paid',
          contextWindow: 200000,
          maxOutputTokens: 64000,
          supportsTools: true,
          supportsReasoning: true,
          supportsVision: true,
          available: true,
        },
        {
          id: 'claude-3-5-haiku-20241022',
          fullId: 'anthropic/claude-3-5-haiku-20241022',
          providerId: 'anthropic',
          providerName: 'Anthropic (Claude)',
          tier: 'paid',
          contextWindow: 200000,
          maxOutputTokens: 8192,
          supportsTools: true,
          supportsReasoning: false,
          supportsVision: true,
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
      lastTestedAt: isoHour(2.3),
      lastTestMessage: 'Demo connection · 2 models available',
      createdAt: isoHour(720),
      models: [
        {
          id: 'gpt-4.1-mini',
          fullId: 'openai/gpt-4.1-mini',
          providerId: 'openai',
          providerName: 'OpenAI (ChatGPT)',
          tier: 'paid',
          contextWindow: 1047576,
          maxOutputTokens: 32768,
          supportsTools: true,
          supportsReasoning: false,
          supportsVision: true,
          available: true,
        },
        {
          id: 'gpt-4.1',
          fullId: 'openai/gpt-4.1',
          providerId: 'openai',
          providerName: 'OpenAI (ChatGPT)',
          tier: 'paid',
          contextWindow: 1047576,
          maxOutputTokens: 32768,
          supportsTools: true,
          supportsReasoning: false,
          supportsVision: true,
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
      createdAt: isoHour(720),
      models: [
        {
          id: 'llama3.2',
          fullId: 'ollama/llama3.2',
          providerId: 'ollama',
          providerName: 'Ollama Local',
          tier: 'local',
          contextWindow: 131072,
          maxOutputTokens: 8192,
          supportsTools: true,
          supportsReasoning: false,
          supportsVision: false,
          openWeights: true,
          available: true,
        },
        {
          id: 'qwen2.5-coder:7b',
          fullId: 'ollama/qwen2.5-coder:7b',
          providerId: 'ollama',
          providerName: 'Ollama Local',
          tier: 'local',
          contextWindow: 32768,
          maxOutputTokens: 8192,
          supportsTools: true,
          supportsReasoning: false,
          supportsVision: false,
          openWeights: true,
          available: true,
        },
        {
          id: 'deepseek-r1:8b',
          fullId: 'ollama/deepseek-r1:8b',
          providerId: 'ollama',
          providerName: 'Ollama Local',
          tier: 'local',
          contextWindow: 131072,
          maxOutputTokens: 32768,
          supportsTools: false,
          supportsReasoning: true,
          supportsVision: false,
          openWeights: true,
          available: true,
        },
      ],
    },
  ];

  // Deterministic synthetic usage across the last 30 days.
  const usageEvents: UsageEvent[] = [];
  const recentPattern: Array<{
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
    { hoursAgo: 19, providerId: 'gemini', tier: 'free', model: 'gemini-2.0-flash', count: 11, inTok: 11800, outTok: 3600, latency: 270 },
    { hoursAgo: 23, providerId: 'anthropic', tier: 'paid', model: 'claude-3-5-haiku-20241022', count: 6, inTok: 7200, outTok: 2600, latency: 620 },
    { hoursAgo: 29, providerId: 'anthropic', tier: 'paid', model: 'claude-sonnet-4-20250514', count: 8, inTok: 16200, outTok: 6100, latency: 890 },
    { hoursAgo: 52, providerId: 'gemini', tier: 'free', model: 'gemini-2.5-flash', count: 10, inTok: 15100, outTok: 4800, latency: 605 },
  ];

  for (const p of recentPattern) {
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

  const historicalProfiles: Array<{
    providerId: string;
    tier: 'free' | 'paid' | 'local';
    model: string;
    count: number;
    inTok: number;
    outTok: number;
    latency: number;
  }> = [
    { providerId: 'gemini', tier: 'free', model: 'gemini-2.5-flash', count: 14, inTok: 10400, outTok: 3600, latency: 590 },
    { providerId: 'groq', tier: 'free', model: 'llama-3.3-70b-versatile', count: 12, inTok: 8200, outTok: 2800, latency: 350 },
    { providerId: 'anthropic', tier: 'paid', model: 'claude-sonnet-4-20250514', count: 7, inTok: 13600, outTok: 4500, latency: 880 },
    { providerId: 'openai', tier: 'paid', model: 'gpt-4.1-mini', count: 9, inTok: 9400, outTok: 3200, latency: 520 },
    { providerId: 'ollama', tier: 'local', model: 'llama3.2', count: 6, inTok: 7600, outTok: 2500, latency: 410 },
  ];

  for (let daysAgo = 3; daysAgo <= 29; daysAgo++) {
    const dayFactor =
      0.72 +
      0.26 * Math.sin((daysAgo + 1) * 0.68) +
      0.14 * Math.cos(daysAgo * 0.31 + 0.8);
    historicalProfiles.forEach((p, idx) => {
      const providerFactor =
        0.88 + 0.16 * Math.sin(daysAgo * 1.27 + idx * 1.9);
      const count = Math.max(
        2,
        Math.round(p.count * dayFactor * providerFactor),
      );
      for (let i = 0; i < count; i++) {
        const hoursAgo = daysAgo * 24 + 1 + (i / count) * 11;
        usageEvents.push({
          ts: isoHour(hoursAgo),
          providerId: p.providerId,
          tier: p.tier,
          model: p.model,
          inputTokens: Math.round(p.inTok * dayFactor * providerFactor),
          outputTokens: Math.round(p.outTok * dayFactor * providerFactor),
          latencyMs: Math.round(p.latency * (0.9 + 0.2 * dayFactor)),
          ok: true,
        });
      }
    });
  }

  const requestLogs: RequestLogEntry[] = [
    {
      id: 'demo_req_01',
      ts: isoHour(0.12),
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
      ts: isoHour(0.65),
      requestedModel: 'auto',
      resolvedModel: 'openai/gpt-4.1-mini',
      providerId: 'openai',
      providerName: 'OpenAI (ChatGPT)',
      tier: 'paid',
      status: 'success',
      statusCode: 200,
      inputTokens: 1640,
      outputTokens: 530,
      totalTokens: 2170,
      latencyMs: 548,
    },
    {
      id: 'demo_req_03',
      ts: isoHour(1.35),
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
      id: 'demo_req_04',
      ts: isoHour(2.1),
      requestedModel: 'auto',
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
    {
      id: 'demo_req_05',
      ts: isoHour(3.4),
      requestedModel: 'auto',
      resolvedModel: 'gemini/gemini-2.5-pro',
      providerId: 'gemini',
      providerName: 'Google (Gemini AI Studio)',
      tier: 'free',
      status: 'success',
      statusCode: 200,
      inputTokens: 3120,
      outputTokens: 1180,
      totalTokens: 4300,
      latencyMs: 1240,
    },
    {
      id: 'demo_req_06',
      ts: isoHour(4.8),
      requestedModel: 'auto',
      resolvedModel: 'ollama/llama3.2',
      providerId: 'ollama',
      providerName: 'Ollama Local',
      tier: 'local',
      status: 'success',
      statusCode: 200,
      inputTokens: 980,
      outputTokens: 340,
      totalTokens: 1320,
      latencyMs: 418,
    },
    {
      id: 'demo_req_07',
      ts: isoHour(6.4),
      requestedModel: 'anthropic/claude-3-5-haiku-20241022',
      resolvedModel: 'anthropic/claude-3-5-haiku-20241022',
      providerId: 'anthropic',
      providerName: 'Anthropic (Claude)',
      tier: 'paid',
      status: 'success',
      statusCode: 200,
      inputTokens: 1210,
      outputTokens: 410,
      totalTokens: 1620,
      latencyMs: 602,
    },
    {
      id: 'demo_req_08',
      ts: isoHour(9.2),
      requestedModel: 'auto',
      resolvedModel: 'gemini/gemini-2.0-flash',
      providerId: 'gemini',
      providerName: 'Google (Gemini AI Studio)',
      tier: 'free',
      status: 'error',
      statusCode: 503,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      latencyMs: 1840,
      errorSummary: 'Upstream 503: The model is overloaded. Please try again later.',
    },
    {
      id: 'demo_req_09',
      ts: isoHour(13.7),
      requestedModel: 'auto',
      resolvedModel: 'openai/gpt-4.1',
      providerId: 'openai',
      providerName: 'OpenAI (ChatGPT)',
      tier: 'paid',
      status: 'success',
      statusCode: 200,
      inputTokens: 2100,
      outputTokens: 760,
      totalTokens: 2860,
      latencyMs: 715,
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

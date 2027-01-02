import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import { discoverProviderModels, executeChatCompletion } from '../src/lib/adapters';
import { computeAnalytics, formatMillions } from '../src/lib/analytics';
import {
  generateUnifiedKey,
  hashApiKey,
  redactText,
  verifyApiKeyHash,
} from '../src/lib/crypto';
import {
  clearRouteCooldowns,
  getRouteCooldownUntil,
  ROUTE_COOLDOWN_MS,
  runUnifiedChatCompletion,
} from '../src/lib/gateway';
import {
  prioritizeCandidatesWithCooldowns,
  resolveRoutingCandidates,
} from '../src/lib/routing';
import {
  compactStoreEvents,
  createEmptyStore,
  ensureStoreExists,
  readStore,
  writeStore,
} from '../src/lib/store';
import type { ProviderConfig } from '../src/lib/types';

function makeTempStorePath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokenloom-test-'));
  return { dir, file: path.join(dir, 'store.json') };
}

describe('TokenLoom core crypto & redaction', () => {
  it('generates sk-tl- keys, hashes with SHA-256, and verifies securely', () => {
    const generated = generateUnifiedKey();
    assert.ok(generated.key.startsWith('sk-tl-'));
    assert.equal(generated.keyHash.length, 64);
    assert.equal(generated.keyHash, hashApiKey(generated.key));
    assert.equal(verifyApiKeyHash(generated.key, generated.keyHash), true);
    assert.equal(verifyApiKeyHash('sk-tl-wrong', generated.keyHash), false);
  });

  it('redacts sensitive tokens and bearer headers', () => {
    const dirty =
      'Authorization: Bearer sk-tl-abcdef1234567890 failed with key AIzaSyDummyKey1234567890abcdef and gsk_1234567890abcdef1234';
    const clean = redactText(dirty);
    assert.ok(!clean.includes('sk-tl-abcdef'));
    assert.ok(!clean.includes('AIzaSyDummyKey'));
    assert.ok(!clean.includes('gsk_12345678'));
    assert.ok(clean.includes('[REDACTED]'));
  });
});

describe('TokenLoom store & stateless isolation', () => {
  it('writes and reads store.json atomically and compacts old events', () => {
    const { dir, file } = makeTempStorePath();
    const prevPath = process.env.TOKENLOOM_STORE_PATH;
    const prevVercel = process.env.VERCEL;
    delete process.env.VERCEL;
    process.env.TOKENLOOM_STORE_PATH = file;

    try {
      const init = ensureStoreExists();
      assert.equal(init.created, true);
      assert.equal(fs.existsSync(file), true);

      const store = createEmptyStore();
      const oldDate = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
      const recentDate = new Date().toISOString();
      store.usageEvents.push(
        {
          ts: oldDate,
          providerId: 'groq',
          tier: 'free',
          model: 'llama-3.3-70b-versatile',
          inputTokens: 1000,
          outputTokens: 500,
          latencyMs: 300,
          ok: true,
        },
        {
          ts: recentDate,
          providerId: 'groq',
          tier: 'free',
          model: 'llama-3.3-70b-versatile',
          inputTokens: 200,
          outputTokens: 100,
          latencyMs: 250,
          ok: true,
        },
      );

      writeStore(store);
      const readBack = readStore();
      assert.equal(readBack.usageEvents.length, 1);
      assert.equal(readBack.dailyRollups.length, 1);
      assert.equal(readBack.dailyRollups[0].inputTokens, 1000);

      const compacted = compactStoreEvents(readBack);
      assert.equal(compacted.dailyRollups.length, 1);
    } finally {
      if (prevPath === undefined) delete process.env.TOKENLOOM_STORE_PATH;
      else process.env.TOKENLOOM_STORE_PATH = prevPath;
      if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('never reads or writes store.json when VERCEL=1', () => {
    const { dir, file } = makeTempStorePath();
    const prevPath = process.env.TOKENLOOM_STORE_PATH;
    const prevVercel = process.env.VERCEL;
    process.env.TOKENLOOM_STORE_PATH = file;
    process.env.VERCEL = '1';

    try {
      const init = ensureStoreExists();
      assert.equal(init.created, false);
      writeStore(createEmptyStore());
      assert.equal(fs.existsSync(file), false);
    } finally {
      if (prevPath === undefined) delete process.env.TOKENLOOM_STORE_PATH;
      else process.env.TOKENLOOM_STORE_PATH = prevPath;
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('TokenLoom routing & analytics', () => {
  const providers: ProviderConfig[] = [
    {
      id: 'openai',
      type: 'openai',
      name: 'OpenAI',
      tier: 'paid',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      enabled: true,
      status: 'connected',
      createdAt: '2026-12-29T00:00:00.000Z',
      models: [
        {
          id: 'gpt-4.1-mini',
          fullId: 'openai/gpt-4.1-mini',
          providerId: 'openai',
          providerName: 'OpenAI',
          tier: 'paid',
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
      apiKey: 'gsk_test',
      enabled: true,
      status: 'connected',
      createdAt: '2026-12-29T00:00:00.000Z',
      models: [
        {
          id: 'llama-3.3-70b-versatile',
          fullId: 'groq/llama-3.3-70b-versatile',
          providerId: 'groq',
          providerName: 'Groq',
          tier: 'free',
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
      createdAt: '2026-12-29T00:00:00.000Z',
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

  it('orders Free before Local before Paid in free-first mode', () => {
    const decision = resolveRoutingCandidates({
      requestedModel: 'auto',
      strategy: 'free-first',
      providers,
    });
    assert.deepEqual(
      decision.candidates.map((c) => c.fullId),
      ['groq/llama-3.3-70b-versatile', 'ollama/llama3.2', 'openai/gpt-4.1-mini'],
    );
  });

  it('routes explicit providerId/modelId directly without silent fallback', () => {
    const decision = resolveRoutingCandidates({
      requestedModel: 'openai/gpt-4.1-mini',
      strategy: 'free-first',
      providers,
    });
    assert.equal(decision.candidates.length, 1);
    assert.equal(decision.candidates[0].fullId, 'openai/gpt-4.1-mini');
  });

  it('reports pricingAvailable=false honestly in cost-saver without pricing data', () => {
    const decision = resolveRoutingCandidates({
      requestedModel: 'auto',
      strategy: 'cost-saver',
      providers,
    });
    assert.equal(decision.pricingAvailable, false);
    assert.ok(decision.strategyNote.includes('unavailable'));
  });

  it('moves cooling candidates behind ready ones without dropping fallbacks', () => {
    const decision = resolveRoutingCandidates({
      requestedModel: 'auto',
      strategy: 'free-first',
      providers,
    });
    const now = 1_000;
    const reordered = prioritizeCandidatesWithCooldowns(
      decision.candidates,
      {
        'groq/llama-3.3-70b-versatile': now + ROUTE_COOLDOWN_MS,
        'ollama/llama3.2': now + ROUTE_COOLDOWN_MS + 5_000,
      },
      now,
    );
    assert.deepEqual(
      reordered.map((c) => c.fullId),
      [
        'openai/gpt-4.1-mini',
        'groq/llama-3.3-70b-versatile',
        'ollama/llama3.2',
      ],
    );
    const allCooling = prioritizeCandidatesWithCooldowns(
      decision.candidates,
      {
        'groq/llama-3.3-70b-versatile': now + 20_000,
        'ollama/llama3.2': now + 10_000,
        'openai/gpt-4.1-mini': now + 30_000,
      },
      now,
    );
    assert.deepEqual(
      allCooling.map((c) => c.fullId),
      [
        'ollama/llama3.2',
        'groq/llama-3.3-70b-versatile',
        'openai/gpt-4.1-mini',
      ],
    );
  });

  it('computes Millions total, plan split, and peak hour', () => {
    const store = createEmptyStore();
    store.providers = providers;
    const now = new Date('2026-12-29T14:30:00.000Z');
    store.usageEvents = [
      {
        ts: '2026-12-29T14:10:00.000Z',
        providerId: 'groq',
        tier: 'free',
        model: 'llama-3.3-70b-versatile',
        inputTokens: 900_000,
        outputTokens: 300_000,
        latencyMs: 400,
        ok: true,
      },
      {
        ts: '2026-12-29T14:15:00.000Z',
        providerId: 'groq',
        tier: 'free',
        model: 'llama-3.3-70b-versatile',
        inputTokens: 200_000,
        outputTokens: 20_000,
        latencyMs: 300,
        ok: true,
      },
      {
        ts: '2026-12-29T12:00:00.000Z',
        providerId: 'openai',
        tier: 'paid',
        model: 'gpt-4.1-mini',
        inputTokens: 50_000,
        outputTokens: 30_000,
        latencyMs: 500,
        ok: true,
      },
    ];
    store.settings.timezone = 'UTC';

    const summary = computeAnalytics({
      store,
      range: '24h',
      mode: 'local',
      isDemo: false,
      now,
    });
    assert.equal(summary.totals.totalTokens, 1_500_000);
    assert.equal(summary.totals.totalTokensMillions, formatMillions(1_500_000));
    assert.equal(summary.totals.totalTokensMillions, '1.50M');
    assert.equal(summary.planSplit.free.tokens, 1_420_000);
    assert.equal(summary.planSplit.paid.tokens, 80_000);
    assert.equal(summary.peakUsage?.providerId, 'groq');
    assert.equal(summary.peakUsage?.hourLocal, 14);
  });
});

describe('TokenLoom upstream adapters with mock HTTP server', () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/v1/models' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            object: 'list',
            data: [{ id: 'mock-model-1', context_window: 32768 }],
          }),
        );
        return;
      }

      if (req.url === '/v1/chat/completions' && req.method === 'POST') {
        let raw = '';
        req.on('data', (chunk) => (raw += chunk));
        req.on('end', () => {
          const parsed = JSON.parse(raw) as { stream?: boolean; model?: string };
          if (parsed.stream) {
            res.writeHead(200, { 'Content-Type': 'text/event-stream' });
            res.write(
              `data: ${JSON.stringify({
                id: 'chatcmpl_1',
                object: 'chat.completion.chunk',
                model: parsed.model,
                choices: [{ index: 0, delta: { role: 'assistant', content: 'Hello ' }, finish_reason: null }],
              })}\n\n`,
            );
            res.write(
              `data: ${JSON.stringify({
                id: 'chatcmpl_1',
                object: 'chat.completion.chunk',
                model: parsed.model,
                choices: [{ index: 0, delta: { content: 'world' }, finish_reason: 'stop' }],
                usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
              })}\n\n`,
            );
            res.write('data: [DONE]\n\n');
            res.end();
            return;
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              id: 'chatcmpl_json_1',
              object: 'chat.completion',
              model: parsed.model,
              choices: [
                { index: 0, message: { role: 'assistant', content: 'Mock OpenAI reply' }, finish_reason: 'stop' },
              ],
              usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
            }),
          );
        });
        return;
      }

      if (req.url === '/v1/messages' && req.method === 'POST') {
        let raw = '';
        req.on('data', (chunk) => (raw += chunk));
        req.on('end', () => {
          const parsed = JSON.parse(raw) as { system?: string; model?: string };
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              id: 'msg_1',
              type: 'message',
              model: parsed.model,
              content: [{ type: 'text', text: `Anthropic reply (sys=${parsed.system ?? ''})` }],
              stop_reason: 'end_turn',
              usage: { input_tokens: 14, output_tokens: 7 },
            }),
          );
        });
        return;
      }

      res.writeHead(404);
      res.end('Not found');
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}/v1`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('discovers models from mock OpenAI-compatible server', async () => {
    const provider: ProviderConfig = {
      id: 'mock-openai',
      type: 'custom',
      name: 'Mock OpenAI',
      tier: 'free',
      baseUrl,
      apiKey: 'sk-mock',
      enabled: true,
      status: 'not_connected',
      models: [],
      createdAt: new Date().toISOString(),
    };
    const res = await discoverProviderModels(provider);
    assert.equal(res.status, 'connected');
    assert.equal(res.models.length, 1);
    assert.equal(res.models[0].fullId, 'mock-openai/mock-model-1');
  });

  it('forwards JSON and SSE chat completions and translates Anthropic messages', async () => {
    const openaiProvider: ProviderConfig = {
      id: 'mock-openai',
      type: 'custom',
      name: 'Mock OpenAI',
      tier: 'free',
      baseUrl,
      apiKey: 'sk-mock',
      enabled: true,
      status: 'connected',
      models: [],
      createdAt: new Date().toISOString(),
    };

    const jsonRes = await executeChatCompletion({
      provider: openaiProvider,
      modelId: 'mock-model-1',
      requestId: 'req_test_1',
      body: {
        model: 'mock-openai/mock-model-1',
        messages: [{ role: 'user', content: 'Hi' }],
      },
    });
    assert.equal(jsonRes.ok, true);
    assert.equal(jsonRes.inputTokens, 10);
    assert.equal(jsonRes.outputTokens, 5);

    let streamUsage = { inputTokens: 0, outputTokens: 0 };
    const streamRes = await executeChatCompletion({
      provider: openaiProvider,
      modelId: 'mock-model-1',
      requestId: 'req_test_2',
      body: {
        model: 'mock-openai/mock-model-1',
        messages: [{ role: 'user', content: 'Hi' }],
        stream: true,
      },
      onStreamUsage: (u) => {
        streamUsage = u;
      },
    });
    assert.equal(streamRes.ok, true);
    assert.ok(streamRes.stream);
    const reader = streamRes.stream!.getReader();
    let collected = '';
    const dec = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      collected += dec.decode(value, { stream: true });
    }
    assert.ok(collected.includes('mock-openai/mock-model-1'));
    assert.ok(collected.includes('[DONE]'));
    assert.equal(streamUsage.inputTokens, 12);
    assert.equal(streamUsage.outputTokens, 4);

    const anthropicProvider: ProviderConfig = {
      id: 'anthropic',
      type: 'anthropic',
      name: 'Anthropic',
      tier: 'paid',
      baseUrl,
      apiKey: 'sk-ant-mock',
      enabled: true,
      status: 'connected',
      models: [],
      createdAt: new Date().toISOString(),
    };
    const antRes = await executeChatCompletion({
      provider: anthropicProvider,
      modelId: 'claude-sonnet-4-20250514',
      requestId: 'req_test_3',
      body: {
        model: 'anthropic/claude-sonnet-4-20250514',
        messages: [
          { role: 'system', content: 'Be brief' },
          { role: 'user', content: 'Hi' },
        ],
      },
    });
    assert.equal(antRes.ok, true);
    assert.equal(antRes.inputTokens, 14);
    assert.equal(antRes.outputTokens, 7);
    const antChoice = (antRes.json?.choices as Array<{ message?: { content?: string } }>)[0];
    assert.equal(antChoice.message?.content, 'Anthropic reply (sys=Be brief)');
  });
});

describe('TokenLoom auto-route rate-limit cooldown', () => {
  const cooldownProviders: ProviderConfig[] = [
    {
      id: 'free-provider',
      type: 'custom',
      name: 'Free Example',
      tier: 'free',
      baseUrl: 'https://free.example/v1',
      apiKey: 'sk-free',
      enabled: true,
      status: 'connected',
      createdAt: '2026-12-29T00:00:00.000Z',
      models: [
        {
          id: 'free-model',
          fullId: 'free-provider/free-model',
          providerId: 'free-provider',
          providerName: 'Free Example',
          tier: 'free',
          available: true,
        },
      ],
    },
    {
      id: 'paid-provider',
      type: 'custom',
      name: 'Paid Example',
      tier: 'paid',
      baseUrl: 'https://paid.example/v1',
      apiKey: 'sk-paid',
      enabled: true,
      status: 'connected',
      createdAt: '2026-12-29T00:00:00.000Z',
      models: [
        {
          id: 'paid-model',
          fullId: 'paid-provider/paid-model',
          providerId: 'paid-provider',
          providerName: 'Paid Example',
          tier: 'paid',
          available: true,
        },
      ],
    },
  ];

  it('cools a rate-limited model for auto routes, skips it while healthy fallback exists, and never blocks explicit model requests', async () => {
    const originalFetch = globalThis.fetch;
    const calls: string[] = [];
    clearRouteCooldowns();

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('free.example')) {
        return new Response(
          JSON.stringify({ error: { message: 'Rate limit reached for requests per minute' } }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          id: 'chatcmpl_fallback',
          object: 'chat.completion',
          model: 'paid-model',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: 'Fallback reply' },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const first = await runUnifiedChatCompletion({
        body: { model: 'auto', messages: [{ role: 'user', content: 'Hi' }] },
        providers: cooldownProviders,
        strategy: 'free-first',
        persistTelemetry: false,
      });
      assert.equal(first.ok, true);
      assert.equal(first.providerId, 'paid-provider');
      assert.deepEqual(calls, [
        'https://free.example/v1/chat/completions',
        'https://paid.example/v1/chat/completions',
      ]);

      const cooldownUntil = getRouteCooldownUntil('free-provider/free-model');
      assert.ok(cooldownUntil && cooldownUntil > Date.now());

      calls.length = 0;
      const second = await runUnifiedChatCompletion({
        body: { model: 'auto', messages: [{ role: 'user', content: 'Again' }] },
        providers: cooldownProviders,
        strategy: 'free-first',
        persistTelemetry: false,
      });
      assert.equal(second.ok, true);
      assert.equal(second.providerId, 'paid-provider');
      assert.deepEqual(calls, ['https://paid.example/v1/chat/completions']);

      calls.length = 0;
      const explicit = await runUnifiedChatCompletion({
        body: {
          model: 'free-provider/free-model',
          messages: [{ role: 'user', content: 'Explicit' }],
        },
        providers: cooldownProviders,
        strategy: 'free-first',
        persistTelemetry: false,
      });
      assert.equal(explicit.ok, false);
      assert.equal(explicit.statusCode, 429);
      assert.equal(calls.length, 1);
      assert.ok(calls[0].includes('free.example'));
    } finally {
      globalThis.fetch = originalFetch;
      clearRouteCooldowns();
    }
  });
});

describe('TokenLoom streaming adapters', () => {
  it('does not drop a final SSE line that has no trailing newline', async () => {
    const cases: Array<{
      provider: ProviderConfig;
      modelId: string;
      payload: string;
      expectInStream: string;
    }> = [
      {
        provider: {
          id: 'mock-openai',
          type: 'custom',
          name: 'Mock OpenAI',
          tier: 'free',
          baseUrl: 'http://127.0.0.1:9/v1',
          apiKey: '',
          enabled: true,
          status: 'connected',
          models: [],
          createdAt: new Date().toISOString(),
        },
        modelId: 'mock-model-1',
        // No trailing newline after the final (usage-bearing) chunk.
        payload: `data: ${JSON.stringify({
          id: 'chatcmpl_1',
          object: 'chat.completion.chunk',
          model: 'mock-model-1',
          choices: [{ index: 0, delta: { content: 'tail' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
        })}`,
        expectInStream: 'tail',
      },
      {
        provider: {
          id: 'anthropic',
          type: 'anthropic',
          name: 'Anthropic',
          tier: 'paid',
          baseUrl: 'http://127.0.0.1:9/v1',
          apiKey: '',
          enabled: true,
          status: 'connected',
          models: [],
          createdAt: new Date().toISOString(),
        },
        modelId: 'claude-sonnet-4-20250514',
        payload:
          `data: ${JSON.stringify({
            type: 'message_start',
            message: { usage: { input_tokens: 12, output_tokens: 1 } },
          })}\n\n` +
          `data: ${JSON.stringify({
            type: 'message_delta',
            delta: { stop_reason: 'end_turn' },
            usage: { output_tokens: 4 },
          })}`,
        expectInStream: '"finish_reason":"stop"',
      },
      {
        provider: {
          id: 'gemini',
          type: 'gemini',
          name: 'Gemini',
          tier: 'free',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
          apiKey: '',
          enabled: true,
          status: 'connected',
          models: [],
          createdAt: new Date().toISOString(),
        },
        modelId: 'gemini-2.5-flash',
        payload: `data: ${JSON.stringify({
          candidates: [
            { content: { parts: [{ text: 'tail' }] }, finishReason: 'STOP' },
          ],
          usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 4 },
        })}`,
        expectInStream: 'tail',
      },
    ];

    for (const { provider, modelId, payload, expectInStream } of cases) {
      let streamUsage = { inputTokens: 0, outputTokens: 0 };
      const res = await executeChatCompletion({
        provider,
        modelId,
        requestId: 'req_tail',
        body: {
          model: `${provider.id}/${modelId}`,
          messages: [{ role: 'user', content: 'Hi' }],
          stream: true,
        },
        onStreamUsage: (u) => {
          streamUsage = u;
        },
        fetchFn: async () =>
          new Response(payload, {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream' },
          }),
      });
      assert.equal(res.ok, true, provider.id);
      assert.ok(res.stream, provider.id);
      const collected = await new Response(res.stream).text();
      assert.ok(
        collected.includes(expectInStream),
        `${provider.id}: final chunk missing from stream: ${collected}`,
      );
      assert.equal(streamUsage.inputTokens, 12, provider.id);
      assert.equal(streamUsage.outputTokens, 4, provider.id);
    }
  });
});

describe('TokenLoom CLI status command', () => {
  it('runs bin/tokenloom.js status cleanly in local and stateless modes', () => {
    const cliPath = path.resolve(process.cwd(), 'bin', 'tokenloom.js');
    const localOut = execFileSync(process.execPath, [cliPath, 'status'], {
      env: {
        ...process.env,
        VERCEL: '',
        TOKENLOOM_STATELESS: '',
        TOKENLOOM_STORE_PATH: path.join(os.tmpdir(), 'nonexistent-tl-store.json'),
      },
      encoding: 'utf8',
    });
    assert.ok(localOut.includes('Mode:        local'));
    assert.ok(localOut.includes('3141'));

    const vercelOut = execFileSync(process.execPath, [cliPath, 'status'], {
      env: {
        ...process.env,
        VERCEL: '1',
      },
      encoding: 'utf8',
    });
    assert.ok(vercelOut.includes('vercel-demo (stateless)'));
  });
});

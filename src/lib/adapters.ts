import { redactText } from './redact';
import { isLocalProvider, normalizeBaseUrl } from './providers';
import { isStatelessMode } from './runtime';
import type { ConnectionStatus, DiscoveredModel, ProviderConfig } from './types';

export interface DiscoveryResult {
  status: ConnectionStatus;
  message: string;
  models: DiscoveredModel[];
}

export interface ChatCompletionRequest {
  model: string;
  messages: Array<{
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string | Array<{ type: string; text?: string }>;
    name?: string;
    tool_call_id?: string;
  }>;
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
  tools?: unknown[];
  tool_choice?: unknown;
  top_p?: number;
}

export interface CompletionExecutionResult {
  ok: boolean;
  statusCode: number;
  stream?: ReadableStream<Uint8Array>;
  json?: Record<string, unknown>;
  errorSummary?: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

function buildAuthHeaders(provider: ProviderConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (provider.type === 'anthropic') {
    if (provider.apiKey) headers['x-api-key'] = provider.apiKey;
    headers['anthropic-version'] = '2023-06-01';
    return headers;
  }
  if (provider.apiKey) {
    headers['Authorization'] = `Bearer ${provider.apiKey}`;
  }
  if (provider.type === 'openrouter') {
    headers['HTTP-Referer'] = 'https://github.com/sahilpatel-xyz/tokenloom';
    headers['X-Title'] = 'TokenLoom';
  }
  return headers;
}

function isNativeGeminiBaseUrl(baseUrl: string): boolean {
  const norm = normalizeBaseUrl(baseUrl);
  return norm.includes('generativelanguage.googleapis.com') && !norm.endsWith('/openai');
}

function extractMessageText(
  content: string | Array<{ type: string; text?: string }> | undefined,
): string {
  if (!content) return '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part.text ?? ''))
      .filter(Boolean)
      .join('\n');
  }
  return String(content);
}

async function safeReadErrorSummary(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return `Upstream returned HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(text) as {
        error?: { message?: string } | string;
        message?: string;
      };
      const rawMsg =
        typeof parsed.error === 'string'
          ? parsed.error
          : parsed.error?.message || parsed.message || text;
      return redactText(`HTTP ${res.status}: ${rawMsg}`).slice(0, 320);
    } catch {
      return redactText(`HTTP ${res.status}: ${text}`).slice(0, 320);
    }
  } catch {
    return `Upstream returned HTTP ${res.status}`;
  }
}

export async function discoverProviderModels(
  provider: ProviderConfig,
  fetchFn: typeof fetch = fetch,
): Promise<DiscoveryResult> {
  if (isStatelessMode() && isLocalProvider(provider)) {
    return {
      status: 'failed',
      message:
        'Local endpoints (localhost) cannot be reached from the hosted Vercel server. Run the local TokenLoom CLI (`npx tokenloom start`) to connect local models.',
      models: [],
    };
  }

  const baseUrl = normalizeBaseUrl(provider.baseUrl);
  if (!baseUrl) {
    return {
      status: 'failed',
      message: 'Base URL is required.',
      models: [],
    };
  }

  const headers = buildAuthHeaders(provider);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    // Native Gemini REST discovery
    if (provider.type === 'gemini' && isNativeGeminiBaseUrl(baseUrl)) {
      const url = `${baseUrl}/models?key=${encodeURIComponent(provider.apiKey)}`;
      const res = await fetchFn(url, { method: 'GET', signal: controller.signal });
      if (!res.ok) {
        return {
          status: 'failed',
          message: await safeReadErrorSummary(res),
          models: [],
        };
      }
      const data = (await res.json()) as {
        models?: Array<{ name?: string; inputTokenLimit?: number }>;
      };
      const models: DiscoveredModel[] = (data.models ?? [])
        .map((m) => {
          const id = (m.name ?? '').replace(/^models\//, '');
          return {
            id,
            fullId: `${provider.id}/${id}`,
            providerId: provider.id,
            providerName: provider.name,
            tier: provider.tier,
            contextWindow: typeof m.inputTokenLimit === 'number' ? m.inputTokenLimit : undefined,
            available: true,
          };
        })
        .filter((m) => m.id.length > 0);
      return {
        status: models.length > 0 ? 'connected' : 'partial',
        message:
          models.length > 0
            ? `Connection successful. ${models.length} models found.`
            : 'Connected, but no models were returned by the provider.',
        models,
      };
    }

    // Standard OpenAI-compatible / Anthropic /models endpoint
    const modelsUrl = `${baseUrl}/models`;
    const res = await fetchFn(modelsUrl, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    if (res.ok) {
      const payload = (await res.json()) as {
        data?: Array<{
          id?: string;
          context_length?: number;
          context_window?: number;
        }>;
      };
      const items = Array.isArray(payload.data) ? payload.data : [];
      const models: DiscoveredModel[] = items
        .filter((item) => typeof item.id === 'string' && item.id.trim().length > 0)
        .map((item) => {
          const id = item.id!.trim();
          const ctx =
            typeof item.context_length === 'number'
              ? item.context_length
              : typeof item.context_window === 'number'
                ? item.context_window
                : undefined;
          return {
            id,
            fullId: `${provider.id}/${id}`,
            providerId: provider.id,
            providerName: provider.name,
            tier: provider.tier,
            contextWindow: ctx,
            available: true,
          };
        });

      return {
        status: models.length > 0 ? 'connected' : 'partial',
        message:
          models.length > 0
            ? `Connection successful. ${models.length} models found.`
            : 'Connected · model discovery unavailable (provider returned an empty model list).',
        models,
      };
    }

    // Ollama fallback to /api/tags when /v1/models returns 404
    if (provider.type === 'ollama' && res.status === 404) {
      const rootUrl = baseUrl.replace(/\/v1$/, '');
      const tagsRes = await fetchFn(`${rootUrl}/api/tags`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (tagsRes.ok) {
        const tagsJson = (await tagsRes.json()) as {
          models?: Array<{ name?: string }>;
        };
        const models: DiscoveredModel[] = (tagsJson.models ?? [])
          .filter((m) => typeof m.name === 'string' && m.name.trim().length > 0)
          .map((m) => {
            const id = m.name!.trim();
            return {
              id,
              fullId: `${provider.id}/${id}`,
              providerId: provider.id,
              providerName: provider.name,
              tier: provider.tier,
              available: true,
            };
          });
        return {
          status: models.length > 0 ? 'connected' : 'partial',
          message:
            models.length > 0
              ? `Connection successful. ${models.length} models found.`
              : 'Connected to Ollama, but no pulled models were found (`ollama pull <model>`).',
          models,
        };
      }
    }

    // If /models returned 404/405 on a custom OpenAI-compatible server that doesn't implement /models
    if (res.status === 404 || res.status === 405) {
      return {
        status: 'partial',
        message:
          'Connected · model discovery unavailable (endpoint does not expose /models; you can still route using providerId/modelId).',
        models: provider.models ?? [],
      };
    }

    return {
      status: 'failed',
      message: await safeReadErrorSummary(res),
      models: [],
    };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Connection timed out after 12s. Verify the base URL and network access.'
        : err instanceof Error
          ? redactText(err.message)
          : 'Network connection failed.';
    return {
      status: 'failed',
      message: msg,
      models: [],
    };
  } finally {
    clearTimeout(timeout);
  }
}

function buildAnthropicPayload(modelId: string, body: ChatCompletionRequest) {
  const systemParts: string[] = [];
  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  for (const msg of body.messages ?? []) {
    const text = extractMessageText(msg.content);
    if (msg.role === 'system') {
      if (text) systemParts.push(text);
    } else if (msg.role === 'assistant') {
      messages.push({ role: 'assistant', content: text });
    } else {
      messages.push({ role: 'user', content: text });
    }
  }

  const payload: Record<string, unknown> = {
    model: modelId,
    max_tokens: typeof body.max_tokens === 'number' ? body.max_tokens : 4096,
    messages,
    stream: Boolean(body.stream),
  };
  if (systemParts.length > 0) {
    payload.system = systemParts.join('\n\n');
  }
  if (typeof body.temperature === 'number') {
    payload.temperature = body.temperature;
  }
  if (typeof body.top_p === 'number') {
    payload.top_p = body.top_p;
  }
  return payload;
}

function mapAnthropicStopReason(reason: string | null | undefined): string {
  if (reason === 'end_turn' || reason === 'stop_sequence') return 'stop';
  if (reason === 'max_tokens') return 'length';
  if (reason === 'tool_use') return 'tool_calls';
  return 'stop';
}

function createAnthropicToOpenAIStream(params: {
  upstreamBody: ReadableStream<Uint8Array>;
  fullModelId: string;
  requestId: string;
  onComplete: (usage: { inputTokens: number; outputTokens: number }) => void;
}): ReadableStream<Uint8Array> {
  const { upstreamBody, fullModelId, requestId, onComplete } = params;
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  let buffer = '';
  let inputTokens = 0;
  let outputTokens = 0;
  let finished = false;
  const created = Math.floor(Date.now() / 1000);

  const emitChunk = (
    controller: ReadableStreamDefaultController<Uint8Array>,
    delta: Record<string, unknown>,
    finishReason: string | null,
    usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number },
  ) => {
    const chunk: Record<string, unknown> = {
      id: requestId,
      object: 'chat.completion.chunk',
      created,
      model: fullModelId,
      choices: [
        {
          index: 0,
          delta,
          finish_reason: finishReason,
        },
      ],
    };
    if (usage) chunk.usage = usage;
    controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
  };

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstreamBody.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const dataStr = line.slice(5).trim();
            if (!dataStr || dataStr === '[DONE]') continue;
            try {
              const ev = JSON.parse(dataStr) as {
                type?: string;
                message?: { usage?: { input_tokens?: number; output_tokens?: number } };
                delta?: { type?: string; text?: string; stop_reason?: string };
                usage?: { output_tokens?: number };
              };
              if (ev.type === 'message_start') {
                inputTokens = ev.message?.usage?.input_tokens ?? inputTokens;
                outputTokens = ev.message?.usage?.output_tokens ?? outputTokens;
                emitChunk(controller, { role: 'assistant', content: '' }, null);
              } else if (ev.type === 'content_block_delta' && ev.delta?.text) {
                emitChunk(controller, { content: ev.delta.text }, null);
              } else if (ev.type === 'message_delta') {
                if (typeof ev.usage?.output_tokens === 'number') {
                  outputTokens = ev.usage.output_tokens;
                }
                const finishReason = mapAnthropicStopReason(ev.delta?.stop_reason);
                emitChunk(controller, {}, finishReason, {
                  prompt_tokens: inputTokens,
                  completion_tokens: outputTokens,
                  total_tokens: inputTokens + outputTokens,
                });
              } else if (ev.type === 'message_stop') {
                finished = true;
                controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              }
            } catch {
              // Ignore unparseable SSE event lines
            }
          }
        }
        if (!finished) {
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        }
      } finally {
        onComplete({ inputTokens, outputTokens });
        controller.close();
      }
    },
  });
}

function buildNativeGeminiPayload(body: ChatCompletionRequest) {
  const systemParts: string[] = [];
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  for (const msg of body.messages ?? []) {
    const text = extractMessageText(msg.content);
    if (msg.role === 'system') {
      if (text) systemParts.push(text);
    } else {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text }],
      });
    }
  }

  const generationConfig: Record<string, unknown> = {};
  if (typeof body.temperature === 'number') generationConfig.temperature = body.temperature;
  if (typeof body.max_tokens === 'number') generationConfig.maxOutputTokens = body.max_tokens;
  if (typeof body.top_p === 'number') generationConfig.topP = body.top_p;

  const payload: Record<string, unknown> = {
    contents,
    generationConfig,
  };
  if (systemParts.length > 0) {
    payload.systemInstruction = { parts: [{ text: systemParts.join('\n\n') }] };
  }
  return payload;
}

function createGeminiToOpenAIStream(params: {
  upstreamBody: ReadableStream<Uint8Array>;
  fullModelId: string;
  requestId: string;
  onComplete: (usage: { inputTokens: number; outputTokens: number }) => void;
}): ReadableStream<Uint8Array> {
  const { upstreamBody, fullModelId, requestId, onComplete } = params;
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  let inputTokens = 0;
  let outputTokens = 0;
  let sentRole = false;
  const created = Math.floor(Date.now() / 1000);

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstreamBody.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const raw = line.slice(5).trim();
            if (!raw) continue;
            try {
              const ev = JSON.parse(raw) as {
                candidates?: Array<{
                  content?: { parts?: Array<{ text?: string }> };
                  finishReason?: string;
                }>;
                usageMetadata?: {
                  promptTokenCount?: number;
                  candidatesTokenCount?: number;
                };
              };
              if (ev.usageMetadata) {
                inputTokens = ev.usageMetadata.promptTokenCount ?? inputTokens;
                outputTokens = ev.usageMetadata.candidatesTokenCount ?? outputTokens;
              }
              const text = ev.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
              const finish = ev.candidates?.[0]?.finishReason ? 'stop' : null;
              if (!sentRole) {
                sentRole = true;
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      id: requestId,
                      object: 'chat.completion.chunk',
                      created,
                      model: fullModelId,
                      choices: [{ index: 0, delta: { role: 'assistant', content: text }, finish_reason: finish }],
                    })}\n\n`,
                  ),
                );
              } else if (text || finish) {
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      id: requestId,
                      object: 'chat.completion.chunk',
                      created,
                      model: fullModelId,
                      choices: [{ index: 0, delta: text ? { content: text } : {}, finish_reason: finish }],
                      ...(finish
                        ? {
                            usage: {
                              prompt_tokens: inputTokens,
                              completion_tokens: outputTokens,
                              total_tokens: inputTokens + outputTokens,
                            },
                          }
                        : {}),
                    })}\n\n`,
                  ),
                );
              }
            } catch {
              // Ignore non-JSON chunk
            }
          }
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      } finally {
        onComplete({ inputTokens, outputTokens });
        controller.close();
      }
    },
  });
}

function createOpenAIUsageTrackingStream(params: {
  upstreamBody: ReadableStream<Uint8Array>;
  fullModelId: string;
  onComplete: (usage: { inputTokens: number; outputTokens: number }) => void;
}): ReadableStream<Uint8Array> {
  const { upstreamBody, fullModelId, onComplete } = params;
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  let inputTokens = 0;
  let outputTokens = 0;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstreamBody.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (!line.startsWith('data:')) {
              controller.enqueue(encoder.encode(`${line}\n`));
              continue;
            }
            const raw = line.slice(5).trim();
            if (raw === '[DONE]') {
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              continue;
            }
            try {
              const parsed = JSON.parse(raw) as {
                model?: string;
                usage?: { prompt_tokens?: number; completion_tokens?: number };
              };
              if (parsed.usage) {
                inputTokens = parsed.usage.prompt_tokens ?? inputTokens;
                outputTokens = parsed.usage.completion_tokens ?? outputTokens;
              }
              parsed.model = fullModelId;
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(parsed)}\n\n`));
            } catch {
              controller.enqueue(encoder.encode(`${line}\n`));
            }
          }
        }
      } finally {
        onComplete({ inputTokens, outputTokens });
        controller.close();
      }
    },
  });
}

export async function executeChatCompletion(params: {
  provider: ProviderConfig;
  modelId: string;
  body: ChatCompletionRequest;
  requestId: string;
  onStreamUsage?: (usage: { inputTokens: number; outputTokens: number; latencyMs: number }) => void;
  fetchFn?: typeof fetch;
}): Promise<CompletionExecutionResult> {
  const { provider, modelId, body, requestId, onStreamUsage, fetchFn = fetch } = params;
  const startedAt = Date.now();
  const fullModelId = `${provider.id}/${modelId}`;

  if (isStatelessMode() && isLocalProvider(provider)) {
    return {
      ok: false,
      statusCode: 400,
      errorSummary:
        'Local model endpoints (localhost) cannot be reached from Vercel stateless mode. Run `npx tokenloom start` locally.',
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: Date.now() - startedAt,
    };
  }

  const baseUrl = normalizeBaseUrl(provider.baseUrl);
  const headers = buildAuthHeaders(provider);
  const isStream = Boolean(body.stream);

  try {
    // Anthropic adapter
    if (provider.type === 'anthropic') {
      const anthropicBody = buildAnthropicPayload(modelId, body);
      const res = await fetchFn(`${baseUrl}/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify(anthropicBody),
      });

      if (!res.ok) {
        return {
          ok: false,
          statusCode: res.status,
          errorSummary: await safeReadErrorSummary(res),
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
        };
      }

      if (isStream && res.body) {
        const stream = createAnthropicToOpenAIStream({
          upstreamBody: res.body,
          fullModelId,
          requestId,
          onComplete: ({ inputTokens, outputTokens }) => {
            onStreamUsage?.({ inputTokens, outputTokens, latencyMs: Date.now() - startedAt });
          },
        });
        return {
          ok: true,
          statusCode: 200,
          stream,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
        };
      }

      const data = (await res.json()) as {
        id?: string;
        content?: Array<{ type?: string; text?: string }>;
        stop_reason?: string;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const inputTokens = data.usage?.input_tokens ?? 0;
      const outputTokens = data.usage?.output_tokens ?? 0;
      const text = (data.content ?? [])
        .filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join('');

      return {
        ok: true,
        statusCode: 200,
        inputTokens,
        outputTokens,
        latencyMs: Date.now() - startedAt,
        json: {
          id: data.id || requestId,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: fullModelId,
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: text,
              },
              finish_reason: mapAnthropicStopReason(data.stop_reason),
            },
          ],
          usage: {
            prompt_tokens: inputTokens,
            completion_tokens: outputTokens,
            total_tokens: inputTokens + outputTokens,
          },
        },
      };
    }

    // Native Gemini REST adapter (when user configures generativelanguage.googleapis.com/v1beta without /openai)
    if (provider.type === 'gemini' && isNativeGeminiBaseUrl(baseUrl)) {
      const geminiBody = buildNativeGeminiPayload(body);
      const endpoint = isStream
        ? `${baseUrl}/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(provider.apiKey)}`
        : `${baseUrl}/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;

      const res = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(geminiBody),
      });

      if (!res.ok) {
        return {
          ok: false,
          statusCode: res.status,
          errorSummary: await safeReadErrorSummary(res),
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
        };
      }

      if (isStream && res.body) {
        const stream = createGeminiToOpenAIStream({
          upstreamBody: res.body,
          fullModelId,
          requestId,
          onComplete: ({ inputTokens, outputTokens }) => {
            onStreamUsage?.({ inputTokens, outputTokens, latencyMs: Date.now() - startedAt });
          },
        });
        return {
          ok: true,
          statusCode: 200,
          stream,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
        };
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
          finishReason?: string;
        }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
        };
      };
      const inputTokens = data.usageMetadata?.promptTokenCount ?? 0;
      const outputTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
      const text =
        data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';

      return {
        ok: true,
        statusCode: 200,
        inputTokens,
        outputTokens,
        latencyMs: Date.now() - startedAt,
        json: {
          id: requestId,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: fullModelId,
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: text },
              finish_reason: 'stop',
            },
          ],
          usage: {
            prompt_tokens: inputTokens,
            completion_tokens: outputTokens,
            total_tokens: inputTokens + outputTokens,
          },
        },
      };
    }

    // Standard OpenAI-compatible forwarding (including Gemini /openai compat endpoint)
    const forwardBody: Record<string, unknown> = {
      ...body,
      model: modelId,
    };
    if (isStream && provider.type !== 'ollama') {
      forwardBody.stream_options = { include_usage: true };
    }

    const res = await fetchFn(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(forwardBody),
    });

    if (!res.ok) {
      return {
        ok: false,
        statusCode: res.status,
        errorSummary: await safeReadErrorSummary(res),
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: Date.now() - startedAt,
      };
    }

    if (isStream && res.body) {
      const stream = createOpenAIUsageTrackingStream({
        upstreamBody: res.body,
        fullModelId,
        onComplete: ({ inputTokens, outputTokens }) => {
          onStreamUsage?.({ inputTokens, outputTokens, latencyMs: Date.now() - startedAt });
        },
      });
      return {
        ok: true,
        statusCode: 200,
        stream,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: Date.now() - startedAt,
      };
    }

    const data = (await res.json()) as {
      id?: string;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      [key: string]: unknown;
    };
    const inputTokens = data.usage?.prompt_tokens ?? 0;
    const outputTokens = data.usage?.completion_tokens ?? 0;

    return {
      ok: true,
      statusCode: 200,
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - startedAt,
      json: {
        ...data,
        id: data.id || requestId,
        model: fullModelId,
      },
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      errorSummary:
        err instanceof Error ? redactText(err.message) : 'Failed to reach upstream provider.',
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: Date.now() - startedAt,
    };
  }
}

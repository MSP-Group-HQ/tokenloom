import { NextRequest, NextResponse } from 'next/server';
import type { ChatCompletionRequest } from '@/lib/adapters';
import { authenticateGatewayRequest, runUnifiedChatCompletion } from '@/lib/gateway';
import { isStatelessMode } from '@/lib/runtime';
import { readStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (isStatelessMode()) {
    return NextResponse.json(
      {
        error: {
          message:
            'The /v1/chat/completions gateway requires a local TokenLoom instance (`npx tokenloom start`). Vercel mode is stateless BYOK/demo only.',
          type: 'stateless_mode_error',
        },
      },
      { status: 501 },
    );
  }

  const auth = authenticateGatewayRequest(req.headers.get('authorization'));
  if (!auth) {
    return NextResponse.json(
      {
        error: {
          message: 'Invalid or missing TokenLoom unified key. Pass Authorization: Bearer sk-tl-...',
          type: 'invalid_request_error',
          code: 'invalid_api_key',
        },
      },
      { status: 401 },
    );
  }

  let body: ChatCompletionRequest;
  try {
    body = (await req.json()) as ChatCompletionRequest;
  } catch {
    return NextResponse.json(
      {
        error: {
          message: 'Request body must be valid JSON.',
          type: 'invalid_request_error',
        },
      },
      { status: 400 },
    );
  }

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json(
      {
        error: {
          message: '`messages` must be a non-empty array.',
          type: 'invalid_request_error',
        },
      },
      { status: 400 },
    );
  }

  const store = readStore();
  const result = await runUnifiedChatCompletion({
    body: {
      ...body,
      model: body.model || 'auto',
    },
    providers: store.providers,
    strategy: store.settings.routingStrategy || 'free-first',
    manualModel: store.settings.manualModel,
    persistTelemetry: true,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: {
          message: result.errorSummary || 'Upstream completion failed.',
          type: 'upstream_error',
          provider: result.providerId,
          model: result.resolvedModel,
          request_id: result.requestId,
        },
      },
      { status: result.statusCode >= 400 ? result.statusCode : 502 },
    );
  }

  if (result.stream) {
    return new Response(result.stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-TokenLoom-Request-Id': result.requestId,
        ...(result.resolvedModel ? { 'X-TokenLoom-Model': result.resolvedModel } : {}),
      },
    });
  }

  return NextResponse.json(result.json, {
    status: 200,
    headers: {
      'X-TokenLoom-Request-Id': result.requestId,
      ...(result.resolvedModel ? { 'X-TokenLoom-Model': result.resolvedModel } : {}),
    },
  });
}

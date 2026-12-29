import { NextRequest, NextResponse } from 'next/server';
import { authenticateGatewayRequest, getAggregatedModels } from '@/lib/gateway';
import { isStatelessMode } from '@/lib/runtime';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (isStatelessMode()) {
    return NextResponse.json(
      {
        error: {
          message:
            'The /v1/models gateway requires a local TokenLoom instance (`npx tokenloom start`). Vercel mode is stateless BYOK/demo only.',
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

  const { searchParams } = new URL(req.url);
  const refresh = searchParams.get('refresh') === '1';
  const models = await getAggregatedModels(refresh);
  const created = Math.floor(Date.now() / 1000);

  return NextResponse.json({
    object: 'list',
    data: models.map((m) => ({
      id: m.fullId,
      object: 'model',
      created,
      owned_by: m.providerId,
      tokenloom: {
        provider: m.providerId,
        tier: m.tier,
        ...(typeof m.contextWindow === 'number' ? { context_window: m.contextWindow } : {}),
      },
    })),
  });
}

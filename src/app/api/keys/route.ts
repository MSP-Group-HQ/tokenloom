import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { generateUnifiedKey } from '@/lib/crypto';
import { isStatelessMode } from '@/lib/runtime';
import { readStore, sanitizeApiKey, updateStore } from '@/lib/store';
import type { ApiKeyRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (isStatelessMode()) {
    return NextResponse.json({
      stateless: true,
      keys: [],
    });
  }
  const store = readStore();
  return NextResponse.json({
    stateless: false,
    keys: store.apiKeys.map(sanitizeApiKey),
  });
}

export async function POST(req: NextRequest) {
  if (isStatelessMode()) {
    return NextResponse.json(
      {
        error:
          'Unified gateway keys require the local TokenLoom server (`npx tokenloom start`). Vercel mode is stateless BYOK/demo only.',
      },
      { status: 400 },
    );
  }

  let body: { name?: string; rotateId?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const generated = generateUnifiedKey();
  const now = new Date().toISOString();
  const id = `key_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
  const name = (body.name || 'Unified Key').trim().slice(0, 64);

  const record: ApiKeyRecord = {
    id,
    name,
    prefix: generated.prefix,
    last4: generated.last4,
    keyHash: generated.keyHash,
    createdAt: now,
  };

  updateStore((store) => {
    const remaining = body.rotateId
      ? store.apiKeys.filter((k) => k.id !== body.rotateId)
      : store.apiKeys;
    return {
      ...store,
      apiKeys: [record, ...remaining],
    };
  });

  return NextResponse.json(
    {
      key: sanitizeApiKey(record),
      secretKey: generated.key,
      rotated: Boolean(body.rotateId),
    },
    { status: 201 },
  );
}

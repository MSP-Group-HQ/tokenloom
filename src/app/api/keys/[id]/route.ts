import { NextRequest, NextResponse } from 'next/server';
import { isStatelessMode } from '@/lib/runtime';
import { readStore, updateStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (isStatelessMode()) {
    return NextResponse.json(
      { error: 'Key revocation is not applicable in stateless mode.' },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const store = readStore();
  const exists = store.apiKeys.some((k) => k.id === id);
  if (!exists) {
    return NextResponse.json({ error: 'API key not found.' }, { status: 404 });
  }

  updateStore((curr) => ({
    ...curr,
    apiKeys: curr.apiKeys.filter((k) => k.id !== id),
  }));

  return NextResponse.json({ ok: true, id });
}

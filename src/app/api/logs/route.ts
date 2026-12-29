import { NextRequest, NextResponse } from 'next/server';
import { buildDemoStore } from '@/lib/demo-data';
import { isStatelessMode } from '@/lib/runtime';
import { readStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const statusFilter = searchParams.get('status');
  const providerFilter = searchParams.get('providerId');
  const useDemo = isStatelessMode() || searchParams.get('demo') === '1';

  const store = useDemo ? buildDemoStore() : readStore();
  let logs = store.requestLogs ?? [];

  if (statusFilter === 'success' || statusFilter === 'error') {
    logs = logs.filter((l) => l.status === statusFilter);
  }
  if (providerFilter && providerFilter !== 'all') {
    logs = logs.filter((l) => l.providerId === providerFilter);
  }

  return NextResponse.json({
    isDemo: useDemo,
    logs,
  });
}

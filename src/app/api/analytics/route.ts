import { NextRequest, NextResponse } from 'next/server';
import { computeAnalytics } from '@/lib/analytics';
import { buildDemoStore } from '@/lib/demo-data';
import { getRuntimeMode, isStatelessMode } from '@/lib/runtime';
import { readStore } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawRange = searchParams.get('range');
  const range: '24h' | '7d' | '30d' | 'all' =
    rawRange === '7d' || rawRange === '30d' || rawRange === 'all' ? rawRange : '24h';

  const forceDemo = searchParams.get('demo') === '1';
  const stateless = isStatelessMode();
  const mode = getRuntimeMode();
  const useDemo = stateless || forceDemo;

  const store = useDemo ? buildDemoStore() : readStore();
  const summary = computeAnalytics({
    store,
    range,
    mode,
    isDemo: useDemo,
  });

  return NextResponse.json(summary);
}

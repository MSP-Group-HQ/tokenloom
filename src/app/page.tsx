'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpDown, Terminal } from 'lucide-react';
import { ConnectionBadge, PlanBadge } from '@/components/StatusPrimitives';
import { useTokenLoom } from '@/components/TokenLoomContext';
import { UsageChart } from '@/components/UsageChart';
import { formatTokensCompact } from '@/lib/analytics';

type SortKey = 'name' | 'tier' | 'totalTokens' | 'requests' | 'peakHourLocal' | 'status';

export default function OverviewPage() {
  const {
    loading,
    analytics,
    analyticsRange,
    setAnalyticsRange,
    isDemo,
    isStateless,
  } = useTokenLoom();

  const [sortKey, setSortKey] = useState<SortKey>('totalTokens');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'tier' || key === 'status' ? 'asc' : 'desc');
    }
  };

  const sortedProviders = useMemo(() => {
    if (!analytics) return [];
    const list = [...analytics.byProvider];
    list.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'tier':
          cmp = a.tier.localeCompare(b.tier);
          break;
        case 'status':
          cmp = a.status.localeCompare(b.status);
          break;
        case 'requests':
          cmp = a.requests - b.requests;
          break;
        case 'peakHourLocal':
          cmp = (a.peakHourLocal ?? -1) - (b.peakHourLocal ?? -1);
          break;
        case 'totalTokens':
        default:
          cmp = a.totalTokens - b.totalTokens;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [analytics, sortKey, sortDir]);

  const totalTokens = analytics?.totals.totalTokens ?? 0;
  const freeTokens = analytics?.planSplit.free.tokens ?? 0;
  const paidTokens = analytics?.planSplit.paid.tokens ?? 0;
  const localTokens = analytics?.planSplit.local.tokens ?? 0;
  const splitDenom = Math.max(freeTokens + paidTokens + localTokens, 1);

  const freePct = Math.round((freeTokens / splitDenom) * 100);
  const paidPct = Math.round((paidTokens / splitDenom) * 100);
  const localPct = totalTokens > 0 ? Math.max(0, 100 - freePct - paidPct) : 0;

  return (
    <>
      <div className="tl-page-header">
        <div>
          <h1 className="tl-page-title">Overview</h1>
          <p className="tl-page-subtitle">
            See provider health, token use, and routing activity in one place.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link href="/providers" className="tl-btn tl-btn-secondary">
            Connect provider
          </Link>
          <Link href="/playground" className="tl-btn tl-btn-primary">
            Send request
          </Link>
        </div>
      </div>

      {/* Demo vs Live Banner */}
      {isDemo ? (
        <div className="tl-banner tl-banner-demo" role="status">
          <div>
            <strong>Demo data</strong> · These values are examples and do not reflect provider activity.
            {isStateless && (
              <span className="tl-muted">
                {' '}Switch to BYOK Live in the top bar or run locally with{' '}
                <code>npx tokenloom start</code>.
              </span>
            )}
          </div>
          <Link href="/install" className="tl-btn tl-btn-secondary tl-btn-sm">
            <Terminal size={13} aria-hidden="true" />
            <span>Install locally</span>
          </Link>
        </div>
      ) : (
        <div className="tl-banner tl-banner-live" role="status">
          <div>
            <strong>Live data</strong> · Usage reflects requests recorded by this TokenLoom instance.
            {analytics?.updatedAt && (
              <span className="tl-muted">
                {' '}· Last updated {new Date(analytics.updatedAt).toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>
      )}

      {/* KPI Row */}
      <section className="tl-kpi-grid" aria-label="Key usage metrics">
        <article className="tl-card">
          <div className="tl-kpi-label">
            <span>Connected providers</span>
          </div>
          <div className="tl-kpi-value">
            {loading && !analytics ? '—' : analytics?.connectedProviders.connected ?? 0}
          </div>
          <div className="tl-kpi-sub">
            of {analytics?.connectedProviders.total ?? 0} configured (
            {analytics?.connectedProviders.enabled ?? 0} enabled)
          </div>
        </article>

        <article className="tl-card">
          <div className="tl-kpi-label">
            <span>Tokens used ({analyticsRange === 'all' ? 'All time' : analyticsRange})</span>
          </div>
          <div
            className="tl-kpi-value"
            title={`${totalTokens.toLocaleString()} exact tokens`}
            aria-label={`${analytics?.totals.totalTokensMillions ?? '0.00M'} tokens used, ${totalTokens.toLocaleString()} exact tokens`}
          >
            {loading && !analytics ? '—' : analytics?.totals.totalTokensMillions ?? '0.00M'}
          </div>
          <div className="tl-kpi-sub">
            {totalTokens.toLocaleString()} exact · In{' '}
            {formatTokensCompact(analytics?.totals.inputTokens ?? 0)} / Out{' '}
            {formatTokensCompact(analytics?.totals.outputTokens ?? 0)}
          </div>
        </article>

        <article className="tl-card">
          <div className="tl-kpi-label">
            <span>Token share (Free vs Paid vs Local)</span>
          </div>
          <div className="tl-kpi-value" style={{ fontSize: 20 }}>
            {totalTokens > 0
              ? `${freePct}% Free · ${paidPct}% Paid`
              : 'No tokens yet'}
          </div>
          <div
            aria-hidden="true"
            style={{
              height: 8,
              borderRadius: 999,
              overflow: 'hidden',
              background: 'var(--surface-subtle)',
              display: 'flex',
              marginTop: 10,
            }}
          >
            {totalTokens > 0 && (
              <>
                <div style={{ width: `${freePct}%`, background: 'var(--free-text)' }} />
                <div style={{ width: `${paidPct}%`, background: 'var(--paid-text)' }} />
                <div style={{ width: `${localPct}%`, background: 'var(--local-text)' }} />
              </>
            )}
          </div>
          <div className="tl-kpi-sub">
            Free {formatTokensCompact(freeTokens)} · Paid {formatTokensCompact(paidTokens)} · Local{' '}
            {formatTokensCompact(localTokens)}
          </div>
        </article>

        <article className="tl-card">
          <div className="tl-kpi-label">
            <span>Peak usage</span>
          </div>
          <div className="tl-kpi-value" style={{ fontSize: 22 }}>
            {analytics?.peakUsage
              ? `${String(analytics.peakUsage.hourLocal).padStart(2, '0')}:00`
              : 'No peak yet'}
          </div>
          <div className="tl-kpi-sub">
            {analytics?.peakUsage
              ? `${analytics.peakUsage.providerName} · ${analytics.peakUsage.requests} req (${formatTokensCompact(analytics.peakUsage.tokens)} tok)`
              : 'Send requests to identify busiest hour'}
          </div>
        </article>
      </section>

      {/* Usage Chart */}
      <UsageChart
        analytics={analytics}
        range={analyticsRange}
        onRangeChange={setAnalyticsRange}
      />

      {/* Provider usage table */}
      <section className="tl-card" aria-labelledby="provider-usage-heading">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 id="provider-usage-heading" className="tl-section-title">
              Provider usage
            </h2>
            <p className="tl-meta" style={{ margin: '2px 0 0' }}>
              Requests, input/output tokens, peak hour, and connection health per provider.
            </p>
          </div>
        </div>

        {sortedProviders.length === 0 ? (
          <div style={{ padding: '24px 0', textAlign: 'center' }}>
            <p className="tl-muted" style={{ margin: '0 0 12px' }}>
              No providers configured yet. Connect a provider to start routing requests.
            </p>
            <Link href="/providers" className="tl-btn tl-btn-primary">
              Connect provider
            </Link>
          </div>
        ) : (
          <>
            <div className="tl-table-wrap tl-desktop-table">
              <table className="tl-table">
                <thead>
                  <tr>
                    <th aria-sort={sortKey === 'name' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className="tl-sort-btn" onClick={() => toggleSort('name')}>
                        <span>Provider</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th aria-sort={sortKey === 'tier' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className="tl-sort-btn" onClick={() => toggleSort('tier')}>
                        <span>Type</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th aria-sort={sortKey === 'totalTokens' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className="tl-sort-btn" onClick={() => toggleSort('totalTokens')}>
                        <span>Tokens</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th aria-sort={sortKey === 'requests' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className="tl-sort-btn" onClick={() => toggleSort('requests')}>
                        <span>Requests</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th aria-sort={sortKey === 'peakHourLocal' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className="tl-sort-btn" onClick={() => toggleSort('peakHourLocal')}>
                        <span>Peak time</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th aria-sort={sortKey === 'status' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className="tl-sort-btn" onClick={() => toggleSort('status')}>
                        <span>Connection</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedProviders.map((row) => (
                    <tr key={row.providerId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{row.name}</div>
                        <div className="tl-meta mono">{row.providerId}</div>
                      </td>
                      <td>
                        <PlanBadge tier={row.tier} />
                      </td>
                      <td className="mono" title={`${row.totalTokens.toLocaleString()} exact tokens`}>
                        <div>{formatTokensCompact(row.totalTokens)}</div>
                        <div className="tl-meta">
                          In {formatTokensCompact(row.inputTokens)} · Out {formatTokensCompact(row.outputTokens)}
                        </div>
                      </td>
                      <td className="mono">
                        <div>{row.requests}</div>
                        <div className="tl-meta">
                          {row.errors > 0 ? `${row.errors} err` : `${row.avgLatencyMs} ms avg`}
                        </div>
                      </td>
                      <td className="mono">
                        {row.peakHourLocal !== null
                          ? `${String(row.peakHourLocal).padStart(2, '0')}:00 (${row.peakHourRequests})`
                          : '—'}
                      </td>
                      <td>
                        <ConnectionBadge status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards */}
            <div className="tl-mobile-cards">
              {sortedProviders.map((row) => (
                <div key={row.providerId} className="tl-card-compact">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <strong>{row.name}</strong>
                    <PlanBadge tier={row.tier} />
                  </div>
                  <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span className="tl-meta">Tokens</span>
                    <span className="mono">{formatTokensCompact(row.totalTokens)}</span>
                  </div>
                  <div style={{ marginTop: 4, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span className="tl-meta">Requests / Errors</span>
                    <span className="mono">
                      {row.requests} / {row.errors}
                    </span>
                  </div>
                  <div style={{ marginTop: 4, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span className="tl-meta">Peak time</span>
                    <span className="mono">
                      {row.peakHourLocal !== null
                        ? `${String(row.peakHourLocal).padStart(2, '0')}:00`
                        : '—'}
                    </span>
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <ConnectionBadge status={row.status} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}

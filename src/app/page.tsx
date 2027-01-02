'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  ArrowUpDown,
  Coins,
  Download,
  PlugZap,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { ConnectionBadge, PlanBadge } from '@/components/StatusPrimitives';
import { ProviderLogo } from '@/components/ProviderLogo';
import { useTokenLoom } from '@/components/TokenLoomContext';
import { UsageChart } from '@/components/UsageChart';
import { formatTokensCompact } from '@/lib/analytics';

type SortKey = 'name' | 'tier' | 'totalTokens' | 'requests' | 'peakHourLocal' | 'status';

function formatRelativeTime(isoTs: string): string {
  const timestamp = Date.parse(isoTs);
  if (Number.isNaN(timestamp)) return '—';
  const diffMs = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

function shortModelName(resolvedModel: string): string {
  const slashIndex = resolvedModel.indexOf('/');
  return slashIndex >= 0 ? resolvedModel.slice(slashIndex + 1) : resolvedModel;
}

function csvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export default function OverviewPage() {
  const {
    loading,
    analytics,
    analyticsRange,
    setAnalyticsRange,
    isDemo,
    isStateless,
    logs,
  } = useTokenLoom();

  const [sortKey, setSortKey] = useState<SortKey>('totalTokens');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [requestSearch, setRequestSearch] = useState('');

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

  const recentLogs = useMemo(() => {
    const query = requestSearch.trim().toLowerCase();
    const ordered = [...logs].sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
    const filtered = query
      ? ordered.filter((log) =>
          [log.resolvedModel, log.requestedModel, log.providerName, log.status, String(log.statusCode)]
            .join(' ')
            .toLowerCase()
            .includes(query),
        )
      : ordered;
    return filtered.slice(0, 5);
  }, [logs, requestSearch]);

  const totalTokens = analytics?.totals.totalTokens ?? 0;
  const totalRequests = analytics?.totals.requests ?? 0;
  const totalErrors = analytics?.byProvider.reduce((sum, provider) => sum + provider.errors, 0) ?? 0;
  const freeTokens = analytics?.planSplit.free.tokens ?? 0;
  const paidTokens = analytics?.planSplit.paid.tokens ?? 0;
  const localTokens = analytics?.planSplit.local.tokens ?? 0;
  const splitDenom = Math.max(freeTokens + paidTokens + localTokens, 1);

  const freePct = totalTokens > 0 ? Math.round((freeTokens / splitDenom) * 100) : 0;
  const paidPct = totalTokens > 0 ? Math.round((paidTokens / splitDenom) * 100) : 0;
  const localPct = totalTokens > 0 ? Math.max(0, 100 - freePct - paidPct) : 0;

  const rangeLabel =
    analyticsRange === 'all'
      ? 'All time'
      : analyticsRange === '24h'
        ? 'Last 24 hours'
        : analyticsRange === '7d'
          ? 'Last 7 days'
          : 'Last 30 days';

  const handleExport = () => {
    if (!sortedProviders.length) return;
    const header = [
      'Provider',
      'Provider ID',
      'Tier',
      'Connection',
      'Requests',
      'Errors',
      'Input tokens',
      'Output tokens',
      'Total tokens',
      'Peak hour (local)',
      'Avg latency (ms)',
    ];
    const rows = sortedProviders.map((row) => [
      row.name,
      row.providerId,
      row.tier,
      row.status,
      row.requests,
      row.errors,
      row.inputTokens,
      row.outputTokens,
      row.totalTokens,
      row.peakHourLocal !== null ? `${String(row.peakHourLocal).padStart(2, '0')}:00` : '',
      row.avgLatencyMs,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => csvCell(cell)).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tokenloom-usage-${analyticsRange}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="tl-welcome">
        <div className="tl-welcome-copy">
          <h1 className="tl-welcome-title">Welcome back!</h1>
          <p className="tl-welcome-sub">
            Here&apos;s what&apos;s happening across your AI providers today.
          </p>
          <div className="tl-welcome-meta">
            {isDemo ? (
              <>
                <span className="tl-badge tl-badge-warning">Demo data</span>
                <span>Sample values only — not real provider activity.</span>
                {isStateless && (
                  <Link href="/install" className="tl-inline-link">
                    Switch to live or install locally <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                )}
              </>
            ) : (
              <>
                <span className="tl-badge tl-badge-success">
                  {isStateless ? 'Live · Browser BYOK' : 'Live data'}
                </span>
                <span>
                  Usage recorded by this TokenLoom instance
                  {analytics?.updatedAt
                    ? ` · Updated ${new Date(analytics.updatedAt).toLocaleTimeString()}`
                    : ''}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="tl-welcome-actions">
          <button
            type="button"
            className="tl-btn tl-btn-secondary"
            onClick={handleExport}
            disabled={!sortedProviders.length}
          >
            <Download size={15} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <Link href="/playground" className="tl-btn tl-btn-primary">
            <Plus size={15} aria-hidden="true" />
            <span>Send request</span>
          </Link>
        </div>
      </div>

      <section className="tl-kpi-grid" aria-label="Key usage metrics">
        <article className="tl-card tl-kpi-card">
          <div className="tl-kpi-copy">
            <div className="tl-kpi-label">Connected providers</div>
            <div className="tl-kpi-value">
              {loading && !analytics ? '—' : analytics?.connectedProviders.connected ?? 0}
            </div>
            <div className="tl-kpi-sub">
              of {analytics?.connectedProviders.total ?? 0} configured ·{' '}
              {analytics?.connectedProviders.enabled ?? 0} enabled
            </div>
          </div>
          <div className="tl-kpi-icon tone-indigo" aria-hidden="true">
            <PlugZap size={18} />
          </div>
        </article>

        <article className="tl-card tl-kpi-card">
          <div className="tl-kpi-copy">
            <div className="tl-kpi-label">Tokens used</div>
            <div
              className="tl-kpi-value"
              title={`${totalTokens.toLocaleString()} exact tokens`}
              aria-label={`${formatTokensCompact(totalTokens)} tokens used, ${totalTokens.toLocaleString()} exact tokens`}
            >
              {loading && !analytics ? '—' : formatTokensCompact(totalTokens)}
            </div>
            <div className="tl-kpi-sub">
              {rangeLabel} · In {formatTokensCompact(analytics?.totals.inputTokens ?? 0)} / Out{' '}
              {formatTokensCompact(analytics?.totals.outputTokens ?? 0)}
            </div>
          </div>
          <div className="tl-kpi-icon tone-blue" aria-hidden="true">
            <Coins size={18} />
          </div>
        </article>

        <article className="tl-card tl-kpi-card">
          <div className="tl-kpi-copy">
            <div className="tl-kpi-label">Requests</div>
            <div className="tl-kpi-value">
              {loading && !analytics ? '—' : totalRequests.toLocaleString()}
            </div>
            <div className="tl-kpi-sub">
              {rangeLabel} · {totalErrors} error{totalErrors === 1 ? '' : 's'} ·{' '}
              {analytics?.peakUsage
                ? `Peak ${String(analytics.peakUsage.hourLocal).padStart(2, '0')}:00`
                : 'No peak yet'}
            </div>
          </div>
          <div className="tl-kpi-icon tone-green" aria-hidden="true">
            <Activity size={18} />
          </div>
        </article>

        <article className="tl-card tl-kpi-card">
          <div className="tl-kpi-copy">
            <div className="tl-kpi-label">Free token share</div>
            <div className="tl-kpi-value">{totalTokens > 0 ? `${freePct}%` : '—'}</div>
            <div
              className="tl-split-bar"
              aria-hidden="true"
              title={`Free ${freePct}% · Paid ${paidPct}% · Local ${localPct}%`}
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
              {totalTokens > 0
                ? `Free ${formatTokensCompact(freeTokens)} · Paid ${formatTokensCompact(paidTokens)} · Local ${formatTokensCompact(localTokens)}`
                : 'Send a request to see your plan split'}
            </div>
          </div>
          <div className="tl-kpi-icon tone-amber" aria-hidden="true">
            <Sparkles size={18} />
          </div>
        </article>
      </section>

      <div className="tl-dashboard-grid">
        <UsageChart
          analytics={analytics}
          range={analyticsRange}
          onRangeChange={setAnalyticsRange}
        />

        <section className="tl-card tl-recent-card" aria-labelledby="recent-requests-heading">
          <div className="tl-recent-head">
            <div>
              <h2 id="recent-requests-heading" className="tl-section-title">
                Recent requests
              </h2>
              <p className="tl-meta" style={{ margin: '3px 0 0' }}>
                Latest routed traffic across providers
              </p>
            </div>
            <Link href="/playground" className="tl-inline-link">
              View all <ArrowRight size={12} aria-hidden="true" />
            </Link>
          </div>

          <div className="tl-recent-search">
            <Search size={14} aria-hidden="true" />
            <label htmlFor="overview-request-search" className="sr-only">
              Search recent requests
            </label>
            <input
              id="overview-request-search"
              type="search"
              placeholder="Search requests…"
              value={requestSearch}
              onChange={(event) => setRequestSearch(event.target.value)}
            />
          </div>

          {recentLogs.length === 0 ? (
            <div className="tl-recent-empty">
              <p style={{ margin: 0, fontWeight: 600 }}>
                {requestSearch.trim() ? 'No matching requests' : 'No requests yet'}
              </p>
              <p className="tl-muted" style={{ margin: 0 }}>
                {requestSearch.trim()
                  ? 'Try a different model, provider, or status.'
                  : 'Send a request from the Playground to see it here.'}
              </p>
            </div>
          ) : (
            <div className="tl-recent-list">
              {recentLogs.map((log) => (
                <div className="tl-recent-row" key={log.id}>
                  <div className="tl-recent-logo">
                    <ProviderLogo
                      providerId={log.providerId}
                      name={log.providerName}
                      size={32}
                    />
                  </div>
                  <div className="tl-recent-main">
                    <div className="tl-recent-model mono" title={log.resolvedModel}>
                      {shortModelName(log.resolvedModel)}
                    </div>
                    <div className="tl-recent-sub">
                      {log.providerName} · {formatRelativeTime(log.ts)}
                    </div>
                  </div>
                  <div className="tl-recent-side">
                    <div className="tl-recent-tokens mono">
                      {formatTokensCompact(log.totalTokens)}
                    </div>
                    <div className={`tl-recent-status ${log.status}`}>
                      <span className="tl-status-dot" aria-hidden="true" />
                      <span>{log.status === 'success' ? '200 OK' : log.statusCode}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section aria-labelledby="connected-providers-heading">
        <div className="tl-section-head">
          <div>
            <h2 id="connected-providers-heading" className="tl-section-title">
              Connected providers
            </h2>
            <p className="tl-meta" style={{ margin: '3px 0 0' }}>
              Logos, plan tiers, and routing health at a glance.
            </p>
          </div>
          <Link href="/providers" className="tl-btn tl-btn-secondary tl-btn-sm">
            <span>Manage providers</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>

        {sortedProviders.length === 0 ? (
          <div className="tl-card tl-empty-state" style={{ padding: 28 }}>
            <p style={{ margin: 0, fontWeight: 600 }}>No providers configured yet</p>
            <p className="tl-muted" style={{ margin: 0 }}>
              Connect a provider to start routing requests and tracking usage.
            </p>
            <Link href="/providers" className="tl-btn tl-btn-primary">
              Connect provider
            </Link>
          </div>
        ) : (
          <div className="tl-provider-strip">
            {sortedProviders.map((row) => (
              <article className="tl-card tl-provider-tile" key={row.providerId}>
                <div className="tl-provider-tile-head">
                  <ProviderLogo providerId={row.providerId} name={row.name} size={38} />
                  <div className="tl-provider-tile-name">
                    <div className="tl-provider-name" title={row.name}>
                      {row.name}
                    </div>
                    <div className="tl-provider-meta-row">
                      <span className="tl-meta mono">{row.providerId}</span>
                      <PlanBadge tier={row.tier} />
                    </div>
                  </div>
                </div>

                <div className="tl-provider-tile-stats">
                  <div>
                    <span className="tl-stat-label">Requests</span>
                    <strong className="mono">{row.requests.toLocaleString()}</strong>
                  </div>
                  <div>
                    <span className="tl-stat-label">Tokens</span>
                    <strong className="mono">{formatTokensCompact(row.totalTokens)}</strong>
                  </div>
                  <div>
                    <span className="tl-stat-label">Avg latency</span>
                    <strong className="mono">
                      {row.avgLatencyMs > 0 ? `${row.avgLatencyMs} ms` : '—'}
                    </strong>
                  </div>
                </div>

                <div className="tl-provider-tile-foot">
                  <ConnectionBadge status={row.status} />
                  <Link href="/providers" className="tl-btn tl-btn-secondary tl-btn-sm">
                    Configure
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="tl-card" aria-labelledby="provider-usage-heading">
        <div className="tl-section-head" style={{ marginBottom: 12 }}>
          <div>
            <h2 id="provider-usage-heading" className="tl-section-title">
              Provider usage details
            </h2>
            <p className="tl-meta" style={{ margin: '2px 0 0' }}>
              Requests, input/output tokens, peak hour, and connection health per provider.
            </p>
          </div>
        </div>

        {sortedProviders.length === 0 ? (
          <div className="tl-empty-state" style={{ padding: '20px 0 8px' }}>
            <p className="tl-muted" style={{ margin: 0 }}>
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
                        <span>Plan</span>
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
                        <div className="tl-provider-cell">
                          <ProviderLogo providerId={row.providerId} name={row.name} size={30} />
                          <div>
                            <div style={{ fontWeight: 600 }}>{row.name}</div>
                            <div className="tl-meta mono">{row.providerId}</div>
                          </div>
                        </div>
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

            <div className="tl-mobile-cards">
              {sortedProviders.map((row) => (
                <div key={row.providerId} className="tl-card-compact">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <div className="tl-provider-cell">
                      <ProviderLogo providerId={row.providerId} name={row.name} size={28} />
                      <strong>{row.name}</strong>
                    </div>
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

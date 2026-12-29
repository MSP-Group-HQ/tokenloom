'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { formatTokensCompact } from '@/lib/analytics';
import type { AnalyticsRangeSummary } from '@/lib/types';

// Color-blind-safe Okabe-Ito-inspired palette
const SERIES_COLORS = [
  '#0072B2',
  '#009E73',
  '#E69F00',
  '#CC79A7',
  '#56B4E9',
  '#D55E00',
];

export function UsageChart({
  analytics,
  range,
  onRangeChange,
}: {
  analytics: AnalyticsRangeSummary | null;
  range: '24h' | '7d' | '30d' | 'all';
  onRangeChange: (r: '24h' | '7d' | '30d' | 'all') => void;
}) {
  const [granularity, setGranularity] = useState<'hourly' | 'daily'>('hourly');
  const [stacked, setStacked] = useState(true);
  const [hiddenProviders, setHiddenProviders] = useState<Set<string>>(new Set());

  const activeProviders = useMemo(() => {
    if (!analytics) return [];
    return analytics.byProvider.filter((p) => p.requests > 0 || p.totalTokens > 0);
  }, [analytics]);

  const toggleProvider = (id: string) => {
    setHiddenProviders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const buckets = useMemo(() => {
    if (!analytics) return [];
    const visibleProviders = activeProviders.filter((p) => !hiddenProviders.has(p.providerId));

    if (granularity === 'hourly') {
      return Array.from({ length: 24 }, (_, hour) => {
        const segments = visibleProviders.map((p, idx) => {
          const val = analytics.hourlyTokensByProvider[p.providerId]?.[hour] ?? 0;
          const color = SERIES_COLORS[activeProviders.findIndex((x) => x.providerId === p.providerId) % SERIES_COLORS.length] || SERIES_COLORS[idx % SERIES_COLORS.length];
          return { providerId: p.providerId, name: p.name, value: val, color };
        });
        const total = segments.reduce((sum, s) => sum + s.value, 0);
        return {
          label: `${String(hour).padStart(2, '0')}:00`,
          shortLabel: hour % 3 === 0 ? `${String(hour).padStart(2, '0')}h` : '',
          total,
          segments,
        };
      });
    }

    return analytics.dailySeries.map((day) => {
      const segments = visibleProviders.map((p, idx) => {
        const val = day.byProviderTokens[p.providerId] ?? 0;
        const color = SERIES_COLORS[activeProviders.findIndex((x) => x.providerId === p.providerId) % SERIES_COLORS.length] || SERIES_COLORS[idx % SERIES_COLORS.length];
        return { providerId: p.providerId, name: p.name, value: val, color };
      });
      const total = segments.reduce((sum, s) => sum + s.value, 0);
      return {
        label: day.date,
        shortLabel: day.date.slice(5),
        total,
        segments,
      };
    });
  }, [analytics, activeProviders, hiddenProviders, granularity]);

  const maxVal = useMemo(() => {
    const m = Math.max(0, ...buckets.map((b) => b.total));
    return m > 0 ? m : 1;
  }, [buckets]);

  const hasData = Boolean(analytics && analytics.totals.requests > 0);

  return (
    <section className="tl-card" aria-labelledby="usage-chart-heading">
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <div>
          <h2 id="usage-chart-heading" className="tl-section-title">
            Usage & peak timing
          </h2>
          <p className="tl-meta" style={{ margin: '4px 0 0' }}>
            Timezone: <span className="mono">{analytics?.timezone || 'UTC'}</span> ·{' '}
            {granularity === 'hourly'
              ? 'Hourly distribution (00:00–23:00)'
              : 'Daily token totals'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="tl-segmented" role="group" aria-label="Chart granularity">
            <button
              type="button"
              className="tl-segmented-btn"
              aria-pressed={granularity === 'hourly'}
              onClick={() => setGranularity('hourly')}
            >
              Hourly
            </button>
            <button
              type="button"
              className="tl-segmented-btn"
              aria-pressed={granularity === 'daily'}
              onClick={() => setGranularity('daily')}
            >
              Daily
            </button>
          </div>

          <div className="tl-segmented" role="group" aria-label="Chart stacking">
            <button
              type="button"
              className="tl-segmented-btn"
              aria-pressed={stacked}
              onClick={() => setStacked(true)}
            >
              Stacked
            </button>
            <button
              type="button"
              className="tl-segmented-btn"
              aria-pressed={!stacked}
              onClick={() => setStacked(false)}
            >
              Total
            </button>
          </div>

          <div className="tl-segmented" role="group" aria-label="Time range">
            {(['24h', '7d', '30d', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                className="tl-segmented-btn"
                aria-pressed={range === r}
                onClick={() => onRangeChange(r)}
              >
                {r === 'all' ? 'All' : r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!hasData ? (
        <div
          style={{
            border: '1px dashed var(--border-strong)',
            borderRadius: 10,
            padding: '32px 20px',
            textAlign: 'center',
          }}
        >
          <p style={{ margin: '0 0 6px', fontWeight: 600 }}>No usage recorded for this period</p>
          <p className="tl-muted" style={{ margin: '0 0 16px' }}>
            Send a request through the Playground or your unified API key to populate live provider metrics and peak hours.
          </p>
          <Link href="/playground" className="tl-btn tl-btn-primary">
            Send a test request
          </Link>
        </div>
      ) : (
        <>
          {/* Legend toggles */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            {activeProviders.map((p, idx) => {
              const color = SERIES_COLORS[idx % SERIES_COLORS.length];
              const isHidden = hiddenProviders.has(p.providerId);
              return (
                <button
                  key={p.providerId}
                  type="button"
                  onClick={() => toggleProvider(p.providerId)}
                  className="tl-btn tl-btn-secondary tl-btn-sm"
                  aria-pressed={!isHidden}
                  style={{ opacity: isHidden ? 0.5 : 1 }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 3,
                      background: color,
                      display: 'inline-block',
                    }}
                  />
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>

          <div style={{ width: '100%', overflowX: 'auto' }}>
            <svg
              viewBox="0 0 760 220"
              role="img"
              aria-labelledby="usage-svg-title usage-svg-desc"
              style={{ width: '100%', minWidth: 480, height: 220, display: 'block' }}
            >
              <title id="usage-svg-title">
                Token usage by {granularity === 'hourly' ? 'hour of day' : 'date'}
              </title>
              <desc id="usage-svg-desc">
                {analytics?.peakUsage
                  ? `Peak usage was at ${String(analytics.peakUsage.hourLocal).padStart(2, '0')}:00 on ${analytics.peakUsage.providerName} with ${analytics.peakUsage.requests} requests.`
                  : 'Token distribution across configured providers.'}
              </desc>

              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = 180 - frac * 150;
                return (
                  <g key={frac}>
                    <line
                      x1={52}
                      x2={744}
                      y1={y}
                      y2={y}
                      stroke="var(--border)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={46}
                      y={y + 4}
                      textAnchor="end"
                      fontSize={10}
                      fill="var(--text-muted)"
                    >
                      {formatTokensCompact(Math.round(maxVal * frac))}
                    </text>
                  </g>
                );
              })}

              <line x1={52} x2={744} y1={180} y2={180} stroke="var(--border-strong)" />

              {buckets.map((bucket, idx) => {
                const slotW = (744 - 56) / Math.max(buckets.length, 1);
                const barW = Math.max(6, Math.min(28, slotW * 0.68));
                const x = 56 + idx * slotW + (slotW - barW) / 2;

                let yOffset = 180;
                return (
                  <g key={bucket.label}>
                    {stacked ? (
                      bucket.segments.map((seg) => {
                        const h = (seg.value / maxVal) * 150;
                        if (h <= 0) return null;
                        yOffset -= h;
                        return (
                          <rect
                            key={seg.providerId}
                            x={x}
                            y={yOffset}
                            width={barW}
                            height={Math.max(1, h)}
                            rx={2}
                            fill={seg.color}
                          >
                            <title>{`${bucket.label} · ${seg.name}: ${seg.value.toLocaleString()} tokens`}</title>
                          </rect>
                        );
                      })
                    ) : (
                      <rect
                        x={x}
                        y={180 - (bucket.total / maxVal) * 150}
                        width={barW}
                        height={bucket.total > 0 ? Math.max(2, (bucket.total / maxVal) * 150) : 0}
                        rx={2}
                        fill="var(--accent)"
                      >
                        <title>{`${bucket.label}: ${bucket.total.toLocaleString()} tokens`}</title>
                      </rect>
                    )}

                    {bucket.shortLabel && (
                      <text
                        x={x + barW / 2}
                        y={198}
                        textAnchor="middle"
                        fontSize={10}
                        fill="var(--text-muted)"
                      >
                        {bucket.shortLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </>
      )}
    </section>
  );
}

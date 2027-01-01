'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { TrendingUp } from 'lucide-react';
import { formatTokensCompact } from '@/lib/analytics';
import type { AnalyticsRangeSummary } from '@/lib/types';

const CHART_WIDTH = 760;
const CHART_HEIGHT = 260;
const MARGIN = { top: 18, right: 48, bottom: 36, left: 56 };
const PLOT_WIDTH = CHART_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = CHART_HEIGHT - MARGIN.top - MARGIN.bottom;
const PLOT_BOTTOM = MARGIN.top + PLOT_HEIGHT;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

interface ChartBucket {
  label: string;
  shortLabel: string;
  tokens: number;
  requests: number;
}

interface Point {
  x: number;
  y: number;
}

function buildSmoothPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const clampY = (value: number) =>
    Math.max(MARGIN.top, Math.min(PLOT_BOTTOM, value));
  const tension = 0.16;
  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;

    const c1x = p1.x + (p2.x - p0.x) * tension;
    const c1y = clampY(p1.y + (p2.y - p0.y) * tension);
    const c2x = p2.x - (p3.x - p1.x) * tension;
    const c2y = clampY(p2.y - (p3.y - p1.y) * tension);

    path += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  return path;
}

function formatDayShort(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map((part) => Number(part));
  if (!year || !month || !day) return isoDate;
  return `${MONTHS[Math.min(11, Math.max(0, month - 1))]} ${day}`;
}

export function UsageChart({
  analytics,
  range,
  onRangeChange,
}: {
  analytics: AnalyticsRangeSummary | null;
  range: '24h' | '7d' | '30d' | 'all';
  onRangeChange: (r: '24h' | '7d' | '30d' | 'all') => void;
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const isHourly = range === '24h';

  const buckets = useMemo<ChartBucket[]>(() => {
    if (!analytics) return [];

    if (isHourly) {
      return Array.from({ length: 24 }, (_, hour) => {
        const tokens = Object.values(analytics.hourlyTokensByProvider).reduce(
          (sum, series) => sum + (series[hour] ?? 0),
          0,
        );
        const requests = Object.values(analytics.hourlyByProvider).reduce(
          (sum, series) => sum + (series[hour] ?? 0),
          0,
        );
        const label = `${String(hour).padStart(2, '0')}:00`;
        return { label, shortLabel: label, tokens, requests };
      });
    }

    return analytics.dailySeries.map((day) => ({
      label: day.date,
      shortLabel: formatDayShort(day.date),
      tokens: day.totalTokens,
      requests: day.requests,
    }));
  }, [analytics, isHourly]);

  const maxTokens = useMemo(() => {
    const max = Math.max(0, ...buckets.map((bucket) => bucket.tokens));
    return max > 0 ? max : 1;
  }, [buckets]);

  const maxRequests = useMemo(() => {
    const max = Math.max(0, ...buckets.map((bucket) => bucket.requests));
    return max > 0 ? max : 1;
  }, [buckets]);

  const xFor = (index: number) => {
    if (buckets.length <= 1) return MARGIN.left + PLOT_WIDTH / 2;
    return MARGIN.left + (index / (buckets.length - 1)) * PLOT_WIDTH;
  };
  const yForTokens = (value: number) =>
    MARGIN.top + PLOT_HEIGHT - (value / maxTokens) * PLOT_HEIGHT;
  const yForRequests = (value: number) =>
    MARGIN.top + PLOT_HEIGHT - (value / maxRequests) * PLOT_HEIGHT;

  const tokenPoints = useMemo(
    () => buckets.map((bucket, index) => ({ x: xFor(index), y: yForTokens(bucket.tokens) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buckets, maxTokens],
  );
  const requestPoints = useMemo(
    () => buckets.map((bucket, index) => ({ x: xFor(index), y: yForRequests(bucket.requests) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buckets, maxRequests],
  );

  const tokenPath = useMemo(() => buildSmoothPath(tokenPoints), [tokenPoints]);
  const requestPath = useMemo(() => buildSmoothPath(requestPoints), [requestPoints]);
  const tokenAreaPath = useMemo(() => {
    if (tokenPoints.length === 0) return '';
    const first = tokenPoints[0];
    const last = tokenPoints[tokenPoints.length - 1];
    return `${tokenPath} L ${last.x.toFixed(2)} ${PLOT_BOTTOM} L ${first.x.toFixed(2)} ${PLOT_BOTTOM} Z`;
  }, [tokenPoints, tokenPath]);

  const tickIndices = useMemo(() => {
    const count = buckets.length;
    if (count === 0) return [];
    if (count <= 8) return buckets.map((_, index) => index);
    const step = Math.ceil(count / 7);
    const indices: number[] = [];
    for (let index = 0; index < count; index += step) indices.push(index);
    const last = count - 1;
    if (indices[indices.length - 1] !== last) {
      if (last - indices[indices.length - 1] < Math.max(2, Math.floor(step / 2))) {
        indices[indices.length - 1] = last;
      } else {
        indices.push(last);
      }
    }
    return indices;
  }, [buckets]);

  const totalRequestsInRange = useMemo(
    () => buckets.reduce((sum, bucket) => sum + bucket.requests, 0),
    [buckets],
  );
  const totalTokensInRange = useMemo(
    () => buckets.reduce((sum, bucket) => sum + bucket.tokens, 0),
    [buckets],
  );
  const hasData = totalRequestsInRange > 0 || totalTokensInRange > 0;

  const activeProviderCount = useMemo(() => {
    if (!analytics) return 0;
    return analytics.byProvider.filter((provider) => provider.totalTokens > 0 || provider.requests > 0).length;
  }, [analytics]);

  const hoveredBucket = hoverIndex !== null ? buckets[hoverIndex] : null;
  const hoverX = hoverIndex !== null ? xFor(hoverIndex) : 0;

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (buckets.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * CHART_WIDTH;
    const ratio = Math.max(0, Math.min(1, (svgX - MARGIN.left) / PLOT_WIDTH));
    setHoverIndex(Math.round(ratio * (buckets.length - 1)));
  };

  const handleKeyDown = (event: React.KeyboardEvent<SVGSVGElement>) => {
    if (buckets.length === 0) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setHoverIndex((prev) => Math.min(buckets.length - 1, (prev ?? -1) + 1));
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setHoverIndex((prev) => Math.max(0, (prev ?? buckets.length) - 1));
    } else if (event.key === 'Escape') {
      setHoverIndex(null);
    }
  };

  return (
    <section className="tl-card tl-chart-card" aria-labelledby="usage-chart-heading">
      <div className="tl-chart-header">
        <div>
          <h2 id="usage-chart-heading" className="tl-section-title">
            Usage over time
          </h2>
          <p className="tl-meta" style={{ margin: '4px 0 0' }}>
            Tokens and requests across {activeProviderCount || 'configured'} active provider
            {activeProviderCount === 1 ? '' : 's'} · {isHourly ? 'Hourly' : 'Daily'} · Timezone{' '}
            <span className="mono">{analytics?.timezone || 'UTC'}</span>
          </p>
        </div>

        <div className="tl-segmented" role="group" aria-label="Usage time range">
          {(['24h', '7d', '30d', 'all'] as const).map((option) => (
            <button
              key={option}
              type="button"
              className="tl-segmented-btn"
              aria-pressed={range === option}
              onClick={() => {
                setHoverIndex(null);
                onRangeChange(option);
              }}
            >
              {option === 'all' ? 'All' : option}
            </button>
          ))}
        </div>
      </div>

      {!hasData ? (
        <div className="tl-empty-state">
          <div className="tl-empty-icon" aria-hidden="true">
            <TrendingUp size={18} />
          </div>
          <p style={{ margin: 0, fontWeight: 600 }}>No usage recorded for this period</p>
          <p className="tl-muted" style={{ margin: 0, maxWidth: 430 }}>
            Send a request through the Playground or your unified API key to populate live provider
            metrics and usage trends.
          </p>
          <Link href="/playground" className="tl-btn tl-btn-primary">
            Send a test request
          </Link>
        </div>
      ) : (
        <>
          <div className="tl-chart-legend" aria-hidden="true">
            <span className="tl-legend-item">
              <span className="tl-legend-swatch solid" />
              <span>Tokens</span>
              <span className="tl-meta">left axis</span>
            </span>
            <span className="tl-legend-item">
              <span className="tl-legend-swatch dashed" />
              <span>Requests</span>
              <span className="tl-meta">right axis</span>
            </span>
          </div>

          <div className="tl-chart-wrap">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
              className="tl-chart-svg"
              role="img"
              tabIndex={0}
              aria-labelledby="usage-svg-title usage-svg-desc"
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setHoverIndex(null)}
              onFocus={() => {
                if (hoverIndex === null) setHoverIndex(buckets.length - 1);
              }}
              onBlur={() => setHoverIndex(null)}
              onKeyDown={handleKeyDown}
            >
              <title id="usage-svg-title">
                Token and request usage by {isHourly ? 'hour of day' : 'date'}
              </title>
              <desc id="usage-svg-desc">
                {`${formatTokensCompact(totalTokensInRange)} tokens across ${totalRequestsInRange.toLocaleString()} requests. Solid line shows tokens on the left axis; dashed line shows requests on the right axis. Use left and right arrow keys to inspect each point.`}
              </desc>

              <defs>
                <linearGradient id="tl-token-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.015" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
                const y = PLOT_BOTTOM - fraction * PLOT_HEIGHT;
                return (
                  <g key={fraction}>
                    <line
                      x1={MARGIN.left}
                      x2={CHART_WIDTH - MARGIN.right}
                      y1={y}
                      y2={y}
                      stroke="var(--border)"
                      strokeDasharray={fraction === 0 ? undefined : '3 4'}
                    />
                    <text
                      x={MARGIN.left - 10}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize={10}
                      fill="var(--text-muted)"
                    >
                      {formatTokensCompact(Math.round(maxTokens * fraction))}
                    </text>
                    <text
                      x={CHART_WIDTH - MARGIN.right + 10}
                      y={y + 3.5}
                      textAnchor="start"
                      fontSize={10}
                      fill="var(--text-muted)"
                    >
                      {Math.round(maxRequests * fraction).toLocaleString()}
                    </text>
                  </g>
                );
              })}

              <path d={tokenAreaPath} fill="url(#tl-token-area)" />
              <path
                d={requestPath}
                fill="none"
                stroke="var(--text)"
                strokeWidth={1.8}
                strokeDasharray="5 5"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.72}
              />
              <path
                d={tokenPath}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {tickIndices.map((index) => (
                <text
                  key={`tick-${index}`}
                  x={xFor(index)}
                  y={CHART_HEIGHT - 12}
                  textAnchor="middle"
                  fontSize={10}
                  fill="var(--text-muted)"
                >
                  {buckets[index].shortLabel}
                </text>
              ))}

              {hoveredBucket && hoverIndex !== null && (
                <g pointerEvents="none">
                  <line
                    x1={hoverX}
                    x2={hoverX}
                    y1={MARGIN.top}
                    y2={PLOT_BOTTOM}
                    stroke="var(--border-strong)"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={hoverX}
                    cy={yForRequests(hoveredBucket.requests)}
                    r={4}
                    fill="var(--surface)"
                    stroke="var(--text)"
                    strokeWidth={2}
                  />
                  <circle
                    cx={hoverX}
                    cy={yForTokens(hoveredBucket.tokens)}
                    r={4.5}
                    fill="var(--surface)"
                    stroke="var(--accent)"
                    strokeWidth={2.5}
                  />
                </g>
              )}
            </svg>

            {hoveredBucket && hoverIndex !== null && (
              <div
                className="tl-chart-tooltip"
                style={{
                  left: `${Math.min(86, Math.max(14, (hoverX / CHART_WIDTH) * 100))}%`,
                }}
                role="presentation"
              >
                <div className="tl-chart-tooltip-title">{hoveredBucket.label}</div>
                <div className="tl-chart-tooltip-row">
                  <span className="tl-legend-swatch solid" />
                  <span>Tokens</span>
                  <strong className="mono">
                    {hoveredBucket.tokens.toLocaleString()}
                  </strong>
                </div>
                <div className="tl-chart-tooltip-row">
                  <span className="tl-legend-swatch dashed" />
                  <span>Requests</span>
                  <strong className="mono">
                    {hoveredBucket.requests.toLocaleString()}
                  </strong>
                </div>
              </div>
            )}
          </div>

          <div className="sr-only" aria-live="polite">
            {hoveredBucket
              ? `${hoveredBucket.label}: ${hoveredBucket.tokens.toLocaleString()} tokens and ${hoveredBucket.requests.toLocaleString()} requests`
              : ''}
          </div>
        </>
      )}
    </section>
  );
}

import type {
  AnalyticsRangeSummary,
  PlanTier,
  RuntimeMode,
  StoreData,
} from './types';

function getHourInTimezone(isoTs: string, timezone: string): number {
  const date = new Date(isoTs);
  if (Number.isNaN(date.getTime())) return 0;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hour12: false,
      timeZone: timezone,
    }).formatToParts(date);
    const hourPart = parts.find((p) => p.type === 'hour')?.value;
    const h = hourPart ? Number.parseInt(hourPart, 10) : date.getHours();
    return h === 24 ? 0 : h;
  } catch {
    return date.getHours();
  }
}

function getDateKeyInTimezone(isoTs: string, timezone: string): string {
  const date = new Date(isoTs);
  if (Number.isNaN(date.getTime())) return isoTs.slice(0, 10);
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: timezone,
    });
    return formatter.format(date);
  } catch {
    return isoTs.slice(0, 10);
  }
}

export function formatMillions(tokens: number): string {
  const millions = tokens / 1_000_000;
  return `${millions.toFixed(2)}M`;
}

export function formatTokensCompact(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(2)}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1)}K`;
  }
  return `${tokens}`;
}

export function computeAnalytics(params: {
  store: StoreData;
  range: '24h' | '7d' | '30d' | 'all';
  mode: RuntimeMode;
  isDemo: boolean;
  now?: Date;
}): AnalyticsRangeSummary {
  const { store, range, mode, isDemo, now = new Date() } = params;
  const timezone = store.settings?.timezone || 'UTC';

  const rangeMsMap: Record<'24h' | '7d' | '30d', number> = {
    '24h': 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000,
  };
  const cutoffMs = range === 'all' ? 0 : now.getTime() - rangeMsMap[range];
  const cutoffDate = cutoffMs > 0 ? new Date(cutoffMs).toISOString().slice(0, 10) : '';

  const providerMap = new Map(store.providers.map((p) => [p.id, p]));

  const planSplit: Record<PlanTier, { providers: number; requests: number; tokens: number }> = {
    free: { providers: 0, requests: 0, tokens: 0 },
    paid: { providers: 0, requests: 0, tokens: 0 },
    local: { providers: 0, requests: 0, tokens: 0 },
  };

  for (const p of store.providers) {
    if (p.enabled) {
      planSplit[p.tier].providers += 1;
    }
  }

  const byProviderAcc = new Map<
    string,
    {
      providerId: string;
      name: string;
      tier: PlanTier;
      status: AnalyticsRangeSummary['byProvider'][number]['status'];
      requests: number;
      inputTokens: number;
      outputTokens: number;
      totalTokens: number;
      errors: number;
      totalLatencyMs: number;
      hourlyRequests: number[];
      hourlyTokens: number[];
    }
  >();

  for (const p of store.providers) {
    byProviderAcc.set(p.id, {
      providerId: p.id,
      name: p.name,
      tier: p.tier,
      status: p.status,
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      errors: 0,
      totalLatencyMs: 0,
      hourlyRequests: Array(24).fill(0),
      hourlyTokens: Array(24).fill(0),
    });
  }

  const ensureAcc = (providerId: string, tier: PlanTier) => {
    let acc = byProviderAcc.get(providerId);
    if (!acc) {
      const p = providerMap.get(providerId);
      acc = {
        providerId,
        name: p?.name ?? providerId,
        tier: p?.tier ?? tier,
        status: p?.status ?? 'not_connected',
        requests: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        errors: 0,
        totalLatencyMs: 0,
        hourlyRequests: Array(24).fill(0),
        hourlyTokens: Array(24).fill(0),
      };
      byProviderAcc.set(providerId, acc);
    }
    return acc;
  };

  const dailyMap = new Map<
    string,
    {
      date: string;
      requests: number;
      totalTokens: number;
      byProviderTokens: Record<string, number>;
      byProviderRequests: Record<string, number>;
    }
  >();

  const ensureDay = (dateKey: string) => {
    let d = dailyMap.get(dateKey);
    if (!d) {
      d = {
        date: dateKey,
        requests: 0,
        totalTokens: 0,
        byProviderTokens: {},
        byProviderRequests: {},
      };
      dailyMap.set(dateKey, d);
    }
    return d;
  };

  let totalRequests = 0;
  let totalInput = 0;
  let totalOutput = 0;

  // Include rollups when range is 'all' or older than 30d
  if (range === 'all') {
    for (const r of store.dailyRollups ?? []) {
      if (cutoffDate && r.date < cutoffDate) continue;
      const acc = ensureAcc(r.providerId, r.tier);
      const tokens = r.inputTokens + r.outputTokens;
      acc.requests += r.requests;
      acc.inputTokens += r.inputTokens;
      acc.outputTokens += r.outputTokens;
      acc.totalTokens += tokens;
      acc.errors += r.errors;
      acc.totalLatencyMs += r.totalLatencyMs;

      planSplit[acc.tier].requests += r.requests;
      planSplit[acc.tier].tokens += tokens;

      totalRequests += r.requests;
      totalInput += r.inputTokens;
      totalOutput += r.outputTokens;

      const day = ensureDay(r.date);
      day.requests += r.requests;
      day.totalTokens += tokens;
      day.byProviderTokens[r.providerId] = (day.byProviderTokens[r.providerId] || 0) + tokens;
      day.byProviderRequests[r.providerId] = (day.byProviderRequests[r.providerId] || 0) + r.requests;
    }
  }

  for (const ev of store.usageEvents ?? []) {
    const tsMs = Date.parse(ev.ts);
    if (cutoffMs > 0 && (Number.isNaN(tsMs) || tsMs < cutoffMs)) {
      continue;
    }
    const acc = ensureAcc(ev.providerId, ev.tier);
    const tokens = (ev.inputTokens || 0) + (ev.outputTokens || 0);
    const hour = getHourInTimezone(ev.ts, timezone);
    const dateKey = getDateKeyInTimezone(ev.ts, timezone);

    acc.requests += 1;
    acc.inputTokens += ev.inputTokens || 0;
    acc.outputTokens += ev.outputTokens || 0;
    acc.totalTokens += tokens;
    if (!ev.ok) acc.errors += 1;
    acc.totalLatencyMs += ev.latencyMs || 0;
    acc.hourlyRequests[hour] += 1;
    acc.hourlyTokens[hour] += tokens;

    planSplit[acc.tier].requests += 1;
    planSplit[acc.tier].tokens += tokens;

    totalRequests += 1;
    totalInput += ev.inputTokens || 0;
    totalOutput += ev.outputTokens || 0;

    const day = ensureDay(dateKey);
    day.requests += 1;
    day.totalTokens += tokens;
    day.byProviderTokens[ev.providerId] = (day.byProviderTokens[ev.providerId] || 0) + tokens;
    day.byProviderRequests[ev.providerId] = (day.byProviderRequests[ev.providerId] || 0) + 1;
  }

  const hourlyByProvider: Record<string, number[]> = {};
  const hourlyTokensByProvider: Record<string, number[]> = {};

  let peakUsage: AnalyticsRangeSummary['peakUsage'] = null;

  const byProvider = Array.from(byProviderAcc.values())
    .map((acc) => {
      hourlyByProvider[acc.providerId] = acc.hourlyRequests;
      hourlyTokensByProvider[acc.providerId] = acc.hourlyTokens;

      let peakHour: number | null = null;
      let peakReqs = 0;
      for (let h = 0; h < 24; h++) {
        if (acc.hourlyRequests[h] > peakReqs) {
          peakReqs = acc.hourlyRequests[h];
          peakHour = h;
        }
        if (
          acc.hourlyRequests[h] > 0 &&
          (!peakUsage ||
            acc.hourlyRequests[h] > peakUsage.requests ||
            (acc.hourlyRequests[h] === peakUsage.requests &&
              acc.hourlyTokens[h] > peakUsage.tokens))
        ) {
          peakUsage = {
            providerId: acc.providerId,
            providerName: acc.name,
            hourLocal: h,
            requests: acc.hourlyRequests[h],
            tokens: acc.hourlyTokens[h],
          };
        }
      }

      return {
        providerId: acc.providerId,
        name: acc.name,
        tier: acc.tier,
        status: acc.status,
        requests: acc.requests,
        inputTokens: acc.inputTokens,
        outputTokens: acc.outputTokens,
        totalTokens: acc.totalTokens,
        errors: acc.errors,
        avgLatencyMs: acc.requests > 0 ? Math.round(acc.totalLatencyMs / acc.requests) : 0,
        peakHourLocal: peakHour,
        peakHourRequests: peakReqs,
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens || b.requests - a.requests);

  const totalTokens = totalInput + totalOutput;
  const connectedCount = store.providers.filter(
    (p) => p.enabled && (p.status === 'connected' || p.status === 'partial'),
  ).length;
  const enabledCount = store.providers.filter((p) => p.enabled).length;

  let dailySeries = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  if (range === '7d' || range === '30d') {
    const dayCount = range === '7d' ? 7 : 30;
    const calendarKeys: string[] = [];
    for (let daysBack = dayCount - 1; daysBack >= 0; daysBack--) {
      const key = getDateKeyInTimezone(
        new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000).toISOString(),
        timezone,
      );
      calendarKeys.push(key);
    }
    const firstCalendarKey = calendarKeys[0];
    const leadingPartial = dailySeries.filter((d) => d.date < firstCalendarKey);
    const filled = calendarKeys.map(
      (date) =>
        dailyMap.get(date) ?? {
          date,
          requests: 0,
          totalTokens: 0,
          byProviderTokens: {},
          byProviderRequests: {},
        },
    );
    dailySeries = [...leadingPartial, ...filled];
  }

  return {
    mode,
    isDemo,
    range,
    timezone,
    updatedAt: now.toISOString(),
    connectedProviders: {
      total: store.providers.length,
      enabled: enabledCount,
      connected: connectedCount,
    },
    planSplit,
    totals: {
      requests: totalRequests,
      inputTokens: totalInput,
      outputTokens: totalOutput,
      totalTokens,
      totalTokensMillions: formatMillions(totalTokens),
    },
    peakUsage,
    byProvider,
    hourlyByProvider,
    hourlyTokensByProvider,
    dailySeries,
  };
}

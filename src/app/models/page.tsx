'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, Boxes, PlugZap, Search, Sparkles } from 'lucide-react';
import { CopyButton, PlanBadge } from '@/components/StatusPrimitives';
import { ProviderLogo } from '@/components/ProviderLogo';
import { useTokenLoom } from '@/components/TokenLoomContext';
import { formatTokensCompact } from '@/lib/analytics';
import type { PlanTier } from '@/lib/types';

export default function ModelsPage() {
  const { providers, routingStrategy } = useTokenLoom();

  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | PlanTier>('all');
  const [providerFilter, setProviderFilter] = useState<string>('all');

  const allModels = useMemo(
    () =>
      providers.flatMap((provider) =>
        (provider.models ?? []).map((model) => ({
          ...model,
          providerType: provider.type,
        })),
      ),
    [providers],
  );

  const filteredModels = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allModels.filter((model) => {
      if (tierFilter !== 'all' && model.tier !== tierFilter) return false;
      if (providerFilter !== 'all' && model.providerId !== providerFilter) return false;
      if (!query) return true;
      return [
        model.id,
        model.fullId,
        model.providerName,
        model.tier,
        model.supportsTools ? 'tools' : '',
        model.supportsReasoning ? 'reasoning' : '',
        model.supportsVision ? 'vision' : '',
        model.openWeights ? 'open weights' : '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [allModels, providerFilter, search, tierFilter]);

  const freeCount = allModels.filter((model) => model.tier === 'free').length;
  const localCount = allModels.filter((model) => model.tier === 'local').length;
  const paidCount = allModels.filter((model) => model.tier === 'paid').length;
  const providerCount = new Set(allModels.map((model) => model.providerId)).size;
  const availableCount = allModels.filter((model) => model.available).length;
  const longestContext = Math.max(0, ...allModels.map((model) => model.contextWindow ?? 0));

  const hasActiveFilters = Boolean(search.trim()) || tierFilter !== 'all' || providerFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setTierFilter('all');
    setProviderFilter('all');
  };

  return (
    <>
      <div className="tl-page-header">
        <div>
          <h1 className="tl-page-title">Models</h1>
          <p className="tl-page-subtitle">
            Browse models from your connected providers with plan tier, context size, and available
            capability metadata.
          </p>
        </div>
        <Link href="/providers" className="tl-btn tl-btn-primary">
          <PlugZap size={15} aria-hidden="true" />
          <span>Connect provider</span>
        </Link>
      </div>

      <section className="tl-kpi-grid" aria-label="Model catalog summary">
        <article className="tl-card tl-kpi-card">
          <div className="tl-kpi-copy">
            <div className="tl-kpi-label">Models available</div>
            <div className="tl-kpi-value">{allModels.length}</div>
            <div className="tl-kpi-sub">{availableCount} marked available for routing</div>
          </div>
          <div className="tl-kpi-icon tone-indigo" aria-hidden="true">
            <Boxes size={18} />
          </div>
        </article>
        <article className="tl-card tl-kpi-card">
          <div className="tl-kpi-copy">
            <div className="tl-kpi-label">Free-tier models</div>
            <div className="tl-kpi-value">{freeCount}</div>
            <div className="tl-kpi-sub">
              {paidCount} paid · {localCount} local
            </div>
          </div>
          <div className="tl-kpi-icon tone-green" aria-hidden="true">
            <Sparkles size={18} />
          </div>
        </article>
        <article className="tl-card tl-kpi-card">
          <div className="tl-kpi-copy">
            <div className="tl-kpi-label">Providers with models</div>
            <div className="tl-kpi-value">{providerCount}</div>
            <div className="tl-kpi-sub">of {providers.length} configured providers</div>
          </div>
          <div className="tl-kpi-icon tone-blue" aria-hidden="true">
            <PlugZap size={18} />
          </div>
        </article>
        <article className="tl-card tl-kpi-card">
          <div className="tl-kpi-copy">
            <div className="tl-kpi-label">Longest context window</div>
            <div className="tl-kpi-value">
              {longestContext > 0 ? formatTokensCompact(longestContext) : '—'}
            </div>
            <div className="tl-kpi-sub">largest advertised context window</div>
          </div>
          <div className="tl-kpi-icon tone-amber" aria-hidden="true">
            <Activity size={18} />
          </div>
        </article>
      </section>

      <section className="tl-card tl-routing-callout" aria-labelledby="routing-callout-heading">
        <div className="tl-routing-callout-head">
          <div>
            <h2 id="routing-callout-heading" className="tl-section-title">
              Free-first routing, with clear limits
            </h2>
            <p className="tl-meta" style={{ margin: '4px 0 0' }}>
              Active auto strategy: <strong>{routingStrategy}</strong>. TokenLoom only routes through
              provider APIs you configure — no consumer-session workarounds.
            </p>
          </div>
          <Link href="/unified-api" className="tl-btn tl-btn-secondary tl-btn-sm">
            Routing settings
          </Link>
        </div>
        <div className="tl-feature-grid">
          <div className="tl-feature-item">
            <div className="tl-feature-dot" aria-hidden="true" />
            <div>
              <strong>Free → Local → Paid order</strong>
              <p>Auto requests try free-tier models first, then local, then paid fallbacks.</p>
            </div>
          </div>
          <div className="tl-feature-item">
            <div className="tl-feature-dot" aria-hidden="true" />
            <div>
              <strong>60-second rate-limit cooldown</strong>
              <p>
                If an auto-routed model returns HTTP 429, healthy alternatives move ahead of it for
                60 seconds.
              </p>
            </div>
          </div>
          <div className="tl-feature-item">
            <div className="tl-feature-dot" aria-hidden="true" />
            <div>
              <strong>No silent explicit fallback</strong>
              <p>
                A request for <code>providerId/modelId</code> goes straight to that target and
                surfaces its real upstream error.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="tl-card" aria-labelledby="models-catalog-heading">
        <div className="tl-section-head" style={{ marginBottom: 14 }}>
          <div>
            <h2 id="models-catalog-heading" className="tl-section-title">
              Model catalog ({filteredModels.length}
              {hasActiveFilters ? ` of ${allModels.length}` : ''})
            </h2>
            <p className="tl-meta" style={{ margin: '3px 0 0' }}>
              Capability chips appear when metadata is available; live discovery varies by provider.
            </p>
          </div>
        </div>

        <div className="tl-filter-bar">
          <div className="tl-search-field">
            <Search size={14} aria-hidden="true" />
            <label htmlFor="models-search" className="sr-only">
              Search models
            </label>
            <input
              id="models-search"
              type="search"
              placeholder="Search model, provider, or capability…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="tl-segmented" role="group" aria-label="Filter models by plan tier">
            {(['all', 'free', 'paid', 'local'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                className="tl-segmented-btn"
                aria-pressed={tierFilter === tier}
                onClick={() => setTierFilter(tier)}
              >
                {tier === 'all' ? 'All' : tier[0].toUpperCase() + tier.slice(1)}
              </button>
            ))}
          </div>

          <label htmlFor="models-provider-filter" className="sr-only">
            Filter models by provider
          </label>
          <select
            id="models-provider-filter"
            className="tl-select"
            style={{ width: 'auto', minWidth: 170 }}
            value={providerFilter}
            onChange={(event) => setProviderFilter(event.target.value)}
          >
            <option value="all">All providers</option>
            {providers.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.name}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button type="button" className="tl-btn tl-btn-quiet tl-btn-sm" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>

        {allModels.length === 0 ? (
          <div className="tl-empty-state">
            <p style={{ margin: 0, fontWeight: 600 }}>No models discovered yet</p>
            <p className="tl-muted" style={{ margin: 0, maxWidth: 420 }}>
              Connect and test a provider on the Providers page to populate the model catalog.
            </p>
            <Link href="/providers" className="tl-btn tl-btn-primary">
              Connect provider
            </Link>
          </div>
        ) : filteredModels.length === 0 ? (
          <div className="tl-empty-state">
            <p style={{ margin: 0, fontWeight: 600 }}>No models match these filters</p>
            <p className="tl-muted" style={{ margin: 0 }}>
              Try a broader search or clear the plan and provider filters.
            </p>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div className="tl-table-wrap tl-desktop-table">
              <table className="tl-table">
                <thead>
                  <tr>
                    <th>Model</th>
                    <th>Provider</th>
                    <th>Plan</th>
                    <th>Context</th>
                    <th>Capabilities</th>
                    <th>Copy</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredModels.map((model) => (
                    <tr key={model.fullId}>
                      <td>
                        <div className="mono" style={{ fontWeight: 600 }}>
                          {model.id}
                        </div>
                        <div className="tl-meta mono">{model.fullId}</div>
                      </td>
                      <td>
                        <div className="tl-provider-cell">
                          <ProviderLogo
                            providerId={model.providerId}
                            providerType={model.providerType}
                            name={model.providerName}
                            size={26}
                          />
                          <span>{model.providerName}</span>
                        </div>
                      </td>
                      <td>
                        <PlanBadge tier={model.tier} />
                      </td>
                      <td className="mono">
                        {typeof model.contextWindow === 'number' ? (
                          <span title={`${model.contextWindow.toLocaleString()} tokens`}>
                            {formatTokensCompact(model.contextWindow)}
                          </span>
                        ) : (
                          '—'
                        )}
                        {typeof model.maxOutputTokens === 'number' && (
                          <div className="tl-meta">
                            Max out {formatTokensCompact(model.maxOutputTokens)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="tl-cap-list">
                          {model.supportsTools && <span className="tl-cap-chip">Tools</span>}
                          {model.supportsReasoning && (
                            <span className="tl-cap-chip">Reasoning</span>
                          )}
                          {model.supportsVision && <span className="tl-cap-chip">Vision</span>}
                          {model.openWeights && <span className="tl-cap-chip">Open weights</span>}
                          {!model.supportsTools &&
                            !model.supportsReasoning &&
                            !model.supportsVision &&
                            !model.openWeights && <span className="tl-meta">Not reported</span>}
                        </div>
                      </td>
                      <td>
                        <CopyButton value={model.fullId} label="Copy ID" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="tl-mobile-cards">
              {filteredModels.map((model) => (
                <article className="tl-card-compact tl-model-card" key={model.fullId}>
                  <div className="tl-model-card-head">
                    <ProviderLogo
                      providerId={model.providerId}
                      providerType={model.providerType}
                      name={model.providerName}
                      size={34}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="mono" style={{ fontWeight: 650, overflowWrap: 'anywhere' }}>
                        {model.id}
                      </div>
                      <div className="tl-meta">{model.providerName}</div>
                    </div>
                    <PlanBadge tier={model.tier} />
                  </div>
                  <div className="tl-model-card-meta">
                    <span className="tl-meta">Context</span>
                    <span className="mono">
                      {typeof model.contextWindow === 'number'
                        ? `${formatTokensCompact(model.contextWindow)} (${model.contextWindow.toLocaleString()})`
                        : '—'}
                    </span>
                  </div>
                  {typeof model.maxOutputTokens === 'number' && (
                    <div className="tl-model-card-meta">
                      <span className="tl-meta">Max output</span>
                      <span className="mono">
                        {formatTokensCompact(model.maxOutputTokens)}
                      </span>
                    </div>
                  )}
                  <div className="tl-cap-list">
                    {model.supportsTools && <span className="tl-cap-chip">Tools</span>}
                    {model.supportsReasoning && <span className="tl-cap-chip">Reasoning</span>}
                    {model.supportsVision && <span className="tl-cap-chip">Vision</span>}
                    {model.openWeights && <span className="tl-cap-chip">Open weights</span>}
                    {!model.supportsTools &&
                      !model.supportsReasoning &&
                      !model.supportsVision &&
                      !model.openWeights && <span className="tl-meta">Capabilities not reported</span>}
                  </div>
                  <CopyButton value={model.fullId} label="Copy model ID" />
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}

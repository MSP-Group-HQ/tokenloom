'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import {
  ConfirmDialog,
  ConnectionBadge,
  CopyButton,
  CredentialNotice,
  PlanBadge,
} from '@/components/StatusPrimitives';
import { useTokenLoom } from '@/components/TokenLoomContext';
import { PROVIDER_PRESETS, type ProviderPreset } from '@/lib/providers';
import type { PlanTier, ProviderType, SanitizedProvider } from '@/lib/types';

interface CardDraft {
  name: string;
  tier: PlanTier;
  baseUrl: string;
  apiKey: string;
  revealKey: boolean;
  testing: boolean;
  expandedModels: boolean;
  localError?: string;
}

export default function ProvidersPage() {
  const {
    providers,
    isStateless,
    isDemo,
    saveProvider,
    testProvider,
    deleteProvider,
  } = useTokenLoom();

  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | PlanTier>('all');
  const [drafts, setDrafts] = useState<Record<string, CardDraft>>({});
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customForm, setCustomForm] = useState({
    name: '',
    tier: 'paid' as PlanTier,
    baseUrl: 'https://api.example.com/v1',
    apiKey: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<SanitizedProvider | null>(null);

  const cards = useMemo(() => {
    const byId = new Map(providers.map((p) => [p.id, p]));
    const items: Array<{ id: string; preset?: ProviderPreset; configured?: SanitizedProvider }> = [];

    for (const preset of PROVIDER_PRESETS) {
      items.push({
        id: preset.id,
        preset,
        configured: byId.get(preset.id),
      });
    }
    for (const p of providers) {
      if (!PROVIDER_PRESETS.some((pr) => pr.id === p.id)) {
        items.push({ id: p.id, configured: p });
      }
    }
    return items;
  }, [providers]);

  const getDraft = (id: string, preset?: ProviderPreset, configured?: SanitizedProvider): CardDraft => {
    const existing = drafts[id];
    if (existing) return existing;
    return {
      name: configured?.name || preset?.name || 'Custom Provider',
      tier: configured?.tier || preset?.defaultTier || 'paid',
      baseUrl: configured?.baseUrl || preset?.defaultBaseUrl || '',
      apiKey: '',
      revealKey: false,
      testing: false,
      expandedModels: false,
    };
  };

  const updateDraft = (id: string, patch: Partial<CardDraft>, preset?: ProviderPreset, configured?: SanitizedProvider) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...getDraft(id, preset, configured),
        ...patch,
      },
    }));
  };

  useEffect(() => {
    if (!customModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCustomModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [customModalOpen]);

  const handleSaveAndTest = async (
    id: string,
    type: ProviderType,
    preset?: ProviderPreset,
    configured?: SanitizedProvider,
  ) => {
    const draft = getDraft(id, preset, configured);
    if (!draft.baseUrl.trim()) {
      updateDraft(id, { localError: 'Base URL is required.' }, preset, configured);
      return;
    }
    const requiresKey = preset ? preset.requiresKey : draft.tier !== 'local';
    if (requiresKey && !draft.apiKey.trim() && !configured?.hasApiKey) {
      updateDraft(
        id,
        { localError: 'Enter a provider API key before testing connection.' },
        preset,
        configured,
      );
      return;
    }

    updateDraft(id, { testing: true, localError: undefined }, preset, configured);
    try {
      await saveProvider({
        id,
        type,
        name: draft.name.trim(),
        tier: draft.tier,
        baseUrl: draft.baseUrl.trim(),
        apiKey: draft.apiKey.trim() || undefined,
        enabled: true,
      });
      await testProvider(id, {
        type,
        name: draft.name.trim(),
        tier: draft.tier,
        baseUrl: draft.baseUrl.trim(),
        apiKey: draft.apiKey.trim() || undefined,
      });
      updateDraft(id, { testing: false, apiKey: '', revealKey: false }, preset, configured);
    } catch (err) {
      updateDraft(
        id,
        {
          testing: false,
          localError: err instanceof Error ? err.message : 'Failed to test provider.',
        },
        preset,
        configured,
      );
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customForm.name.trim() || !customForm.baseUrl.trim()) return;
    const saved = await saveProvider({
      type: 'custom',
      name: customForm.name.trim(),
      tier: customForm.tier,
      baseUrl: customForm.baseUrl.trim(),
      apiKey: customForm.apiKey.trim() || undefined,
      enabled: true,
    });
    setCustomModalOpen(false);
    setCustomForm({ name: '', tier: 'paid', baseUrl: 'https://api.example.com/v1', apiKey: '' });
    await testProvider(saved.id, {
      type: 'custom',
      name: saved.name,
      tier: saved.tier,
      baseUrl: saved.baseUrl,
      apiKey: customForm.apiKey.trim() || undefined,
    });
  };

  const filteredCards = cards.filter((item) => {
    const draft = getDraft(item.id, item.preset, item.configured);
    if (tierFilter !== 'all' && draft.tier !== tierFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        draft.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        draft.baseUrl.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const allDiscoveredModels = useMemo(() => {
    return providers.flatMap((p) => p.models ?? []);
  }, [providers]);

  return (
    <>
      <div className="tl-page-header">
        <div>
          <h1 className="tl-page-title">Providers</h1>
          <p className="tl-page-subtitle">
            Connect provider API credentials and discover available models.
          </p>
        </div>
        <button
          type="button"
          className="tl-btn tl-btn-primary"
          onClick={() => setCustomModalOpen(true)}
        >
          <Plus size={15} aria-hidden="true" />
          <span>Add custom OpenAI-compatible provider</span>
        </button>
      </div>

      <CredentialNotice />

      {isStateless && (
        <div className="tl-banner tl-banner-info" role="note">
          <div>
            <strong>Stateless Vercel mode:</strong> Keys entered here are saved only in your browser{' '}
            <code>localStorage</code> for live testing. Local endpoints (Ollama, LM Studio) require the{' '}
            local CLI (<code>npx tokenloom start</code>).
            {isDemo && ' Switch to BYOK Live in the header to test your own credentials.'}
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: '1 1 260px' }}>
          <label htmlFor="provider-search" className="sr-only">
            Filter providers
          </label>
          <input
            id="provider-search"
            type="search"
            className="tl-input"
            placeholder="Filter providers by name, id, or base URL…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="tl-segmented" role="group" aria-label="Filter by plan tier">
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
      </div>

      {/* Provider Cards Grid */}
      <section className="tl-provider-grid" aria-label="Provider connections">
        {filteredCards.map(({ id, preset, configured }) => {
          const draft = getDraft(id, preset, configured);
          const status = draft.testing
            ? 'testing'
            : configured?.status ?? 'not_connected';
          const mark = preset?.mark || draft.name.slice(0, 2).toUpperCase();
          const type = configured?.type || preset?.type || 'custom';
          const models = configured?.models ?? [];

          return (
            <article key={id} className="tl-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 8,
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--border)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    {mark}
                  </span>
                  <div>
                    <div style={{ fontWeight: 650 }}>{draft.name}</div>
                    <div className="tl-meta mono">{id}</div>
                  </div>
                </div>
                <PlanBadge tier={draft.tier} />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <ConnectionBadge status={status} />
                {configured && (
                  <button
                    type="button"
                    className="tl-btn tl-btn-quiet tl-btn-sm"
                    onClick={() => setDeleteTarget(configured)}
                    aria-label={`Remove ${draft.name}`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              {preset?.note && (
                <p className="tl-meta" style={{ margin: 0 }}>
                  {preset.note}
                </p>
              )}

              <div className="tl-field">
                <label htmlFor={`name-${id}`} className="tl-label">
                  Display name
                </label>
                <input
                  id={`name-${id}`}
                  className="tl-input"
                  value={draft.name}
                  onChange={(e) => updateDraft(id, { name: e.target.value }, preset, configured)}
                />
              </div>

              <div className="tl-field">
                <label htmlFor={`tier-${id}`} className="tl-label">
                  Plan type (category)
                </label>
                <select
                  id={`tier-${id}`}
                  className="tl-select"
                  value={draft.tier}
                  onChange={(e) =>
                    updateDraft(id, { tier: e.target.value as PlanTier }, preset, configured)
                  }
                >
                  {(preset?.allowedTiers ?? ['free', 'paid', 'local']).map((t) => (
                    <option key={t} value={t}>
                      {t[0].toUpperCase() + t.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="tl-field">
                <label htmlFor={`url-${id}`} className="tl-label">
                  Base URL
                </label>
                <input
                  id={`url-${id}`}
                  className="tl-input mono"
                  value={draft.baseUrl}
                  onChange={(e) => updateDraft(id, { baseUrl: e.target.value }, preset, configured)}
                />
              </div>

              <div className="tl-field">
                <label htmlFor={`key-${id}`} className="tl-label">
                  Provider API key
                </label>
                <div className="tl-input-group">
                  <input
                    id={`key-${id}`}
                    type={draft.revealKey ? 'text' : 'password'}
                    className="tl-input mono"
                    autoComplete="off"
                    placeholder={
                      configured?.hasApiKey
                        ? `Saved (${configured.maskedKey}) — enter new key to replace`
                        : preset?.keyPlaceholder || 'API key'
                    }
                    value={draft.apiKey}
                    onChange={(e) => updateDraft(id, { apiKey: e.target.value }, preset, configured)}
                  />
                  <button
                    type="button"
                    className="tl-btn tl-btn-secondary"
                    onClick={() =>
                      updateDraft(id, { revealKey: !draft.revealKey }, preset, configured)
                    }
                    aria-label={draft.revealKey ? 'Hide entered key' : 'Reveal entered key'}
                  >
                    {draft.revealKey ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {(draft.localError || configured?.lastTestMessage) && (
                <div
                  className="tl-meta"
                  style={{
                    color:
                      draft.localError || status === 'failed'
                        ? 'var(--danger)'
                        : status === 'partial'
                          ? 'var(--warning)'
                          : 'var(--success)',
                  }}
                >
                  {draft.localError || configured?.lastTestMessage}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, marginTop: 'auto', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="tl-btn tl-btn-primary"
                  disabled={draft.testing}
                  onClick={() => handleSaveAndTest(id, type, preset, configured)}
                  style={{ flex: 1 }}
                >
                  {draft.testing
                    ? 'Testing connection…'
                    : configured
                      ? 'Test connection'
                      : 'Connect provider'}
                </button>
                {models.length > 0 && (
                  <button
                    type="button"
                    className="tl-btn tl-btn-secondary"
                    onClick={() =>
                      updateDraft(
                        id,
                        { expandedModels: !draft.expandedModels },
                        preset,
                        configured,
                      )
                    }
                    aria-expanded={draft.expandedModels}
                  >
                    <span>{models.length} models</span>
                    {draft.expandedModels ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                )}
              </div>

              {draft.expandedModels && models.length > 0 && (
                <div
                  style={{
                    borderTop: '1px solid var(--border)',
                    paddingTop: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    maxHeight: 180,
                    overflowY: 'auto',
                  }}
                >
                  {models.map((m) => (
                    <div
                      key={m.fullId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 12,
                      }}
                    >
                      <span className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {m.fullId}
                      </span>
                      <CopyButton value={m.fullId} label="Copy" />
                    </div>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </section>

      {/* Discovered models summary */}
      <section className="tl-card" aria-labelledby="discovered-models-heading">
        <h2 id="discovered-models-heading" className="tl-section-title">
          Discovered models ({allDiscoveredModels.length})
        </h2>
        <p className="tl-meta" style={{ margin: '4px 0 12px' }}>
          Copy any model ID below to use it via the unified gateway or Playground.
        </p>
        {allDiscoveredModels.length === 0 ? (
          <p className="tl-muted" style={{ margin: 0 }}>
            No models discovered yet. Connect and test a provider above to populate available models.
          </p>
        ) : (
          <div className="tl-table-wrap">
            <table className="tl-table">
              <thead>
                <tr>
                  <th>Model ID</th>
                  <th>Provider</th>
                  <th>Plan</th>
                  <th>Context window</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {allDiscoveredModels.slice(0, 60).map((m) => (
                  <tr key={m.fullId}>
                    <td className="mono">{m.fullId}</td>
                    <td>{m.providerName}</td>
                    <td>
                      <PlanBadge tier={m.tier} />
                    </td>
                    <td className="mono">
                      {typeof m.contextWindow === 'number'
                        ? m.contextWindow.toLocaleString()
                        : '—'}
                    </td>
                    <td>
                      <CopyButton value={m.fullId} label="Copy ID" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add Custom Provider Modal */}
      {customModalOpen && (
        <div className="tl-backdrop" onClick={() => setCustomModalOpen(false)}>
          <form
            className="tl-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="custom-provider-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateCustom}
          >
            <h2 id="custom-provider-title" className="tl-section-title">
              Add custom OpenAI-compatible provider
            </h2>
            <div className="tl-field">
              <label htmlFor="custom-name" className="tl-label">
                Display name
              </label>
              <input
                id="custom-name"
                className="tl-input"
                required
                placeholder="e.g., Together AI or Local vLLM"
                value={customForm.name}
                onChange={(e) => setCustomForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="tl-field">
              <label htmlFor="custom-tier" className="tl-label">
                Plan type
              </label>
              <select
                id="custom-tier"
                className="tl-select"
                value={customForm.tier}
                onChange={(e) =>
                  setCustomForm((f) => ({ ...f, tier: e.target.value as PlanTier }))
                }
              >
                <option value="free">Free</option>
                <option value="paid">Paid</option>
                <option value="local">Local</option>
              </select>
            </div>
            <div className="tl-field">
              <label htmlFor="custom-url" className="tl-label">
                Base URL
              </label>
              <input
                id="custom-url"
                className="tl-input mono"
                required
                value={customForm.baseUrl}
                onChange={(e) => setCustomForm((f) => ({ ...f, baseUrl: e.target.value }))}
              />
            </div>
            <div className="tl-field">
              <label htmlFor="custom-key" className="tl-label">
                Provider API key (optional for local endpoints)
              </label>
              <input
                id="custom-key"
                type="password"
                className="tl-input mono"
                value={customForm.apiKey}
                onChange={(e) => setCustomForm((f) => ({ ...f, apiKey: e.target.value }))}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="tl-btn tl-btn-secondary"
                onClick={() => setCustomModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="tl-btn tl-btn-primary">
                Connect provider
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove ${deleteTarget?.name || 'provider'}?`}
        description="This removes the provider configuration and stored API key from this TokenLoom instance. Existing analytics totals stay intact."
        confirmLabel="Remove provider"
        confirmTone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteProvider(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </>
  );
}

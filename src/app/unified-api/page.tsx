'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, KeyRound, RefreshCw, Trash2 } from 'lucide-react';
import {
  ConfirmDialog,
  ConnectionBadge,
  CopyButton,
  PlanBadge,
} from '@/components/StatusPrimitives';
import { ProviderLogo } from '@/components/ProviderLogo';
import { useTokenLoom } from '@/components/TokenLoomContext';
import type { RoutingStrategy, SanitizedApiKey } from '@/lib/types';

type IntegrationTab = 'openbot' | 'opencode' | 'cursor' | 'curl-python';

export default function UnifiedApiPage() {
  const {
    baseUrl,
    isStateless,
    providers,
    keys,
    routingStrategy,
    manualModel,
    updateRouting,
    generateKey,
    revokeKey,
  } = useTokenLoom();

  const [newKeyName, setNewKeyName] = useState('OpenBot Local');
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [rotateTarget, setRotateTarget] = useState<SanitizedApiKey | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<SanitizedApiKey | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [integrationTab, setIntegrationTab] = useState<IntegrationTab>('openbot');

  const allModels = useMemo(() => {
    return providers.flatMap((p) => p.models ?? []);
  }, [providers]);

  const filteredModels = useMemo(() => {
    if (!catalogSearch.trim()) return allModels;
    const q = catalogSearch.toLowerCase();
    return allModels.filter(
      (m) =>
        m.fullId.toLowerCase().includes(q) ||
        m.providerName.toLowerCase().includes(q) ||
        m.tier.toLowerCase().includes(q),
    );
  }, [allModels, catalogSearch]);

  const exampleModelId =
    (routingStrategy === 'manual' && manualModel) ||
    allModels[0]?.fullId ||
    'groq/llama-3.3-70b-versatile';
  const exampleIsSynthetic = allModels.length === 0;

  const handleGenerate = async () => {
    setKeyError(null);
    try {
      const res = await generateKey(newKeyName.trim() || 'Unified Key');
      setRevealedSecret(res.secretKey);
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Failed to generate key.');
    }
  };

  const handleConfirmRotate = async () => {
    if (!rotateTarget) return;
    setKeyError(null);
    try {
      const res = await generateKey(rotateTarget.name, rotateTarget.id);
      setRevealedSecret(res.secretKey);
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Failed to rotate key.');
    } finally {
      setRotateTarget(null);
    }
  };

  const snippets: Record<IntegrationTab, { note: string; code: string }> = {
    openbot: {
      note: 'In OpenBot provider settings, add an OpenAI-compatible provider with the Base URL, your TokenLoom unified key, and any model ID from the catalog.',
      code: `Provider type: OpenAI-compatible
Base URL:      ${baseUrl}
API key:       <your TokenLoom unified key>
Model:         ${exampleModelId}${exampleIsSynthetic ? '  # example model ID' : ''}`,
    },
    opencode: {
      note: 'Configure an OpenAI-compatible custom provider in OpenCode using the TokenLoom Base URL and unified key.',
      code: `{
  "provider": {
    "tokenloom": {
      "npm": "@ai-sdk/openai-compatible",
      "options": {
        "baseURL": "${baseUrl}",
        "apiKey": "<your TokenLoom unified key>"
      },
      "models": {
        "${exampleModelId}": {
          "name": "${exampleModelId}"
        }
      }
    }
  }
}`,
    },
    cursor: {
      note: 'In Cursor or Cline settings, choose OpenAI Compatible, paste the TokenLoom Base URL, your unified key, and the target model ID.',
      code: `API Provider: OpenAI Compatible
Base URL:     ${baseUrl}
API Key:      <your TokenLoom unified key>
Model ID:     ${exampleModelId}${exampleIsSynthetic ? '  (example)' : ''}`,
    },
    'curl-python': {
      note: 'Test or integrate directly with any OpenAI SDK or cURL client.',
      code: `curl ${baseUrl}/chat/completions \\
  -H "Authorization: Bearer <your TokenLoom unified key>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${exampleModelId}",
    "messages": [{"role": "user", "content": "Hello from TokenLoom"}]
  }'

# Python (openai SDK)
from openai import OpenAI
client = OpenAI(base_url="${baseUrl}", api_key="<your TokenLoom unified key>")
resp = client.chat.completions.create(
    model="${exampleModelId}",
    messages=[{"role": "user", "content": "Hello from TokenLoom"}]
)`,
    },
  };

  const primaryKey = keys[0];

  const routingDescription: Record<RoutingStrategy, string> = {
    'free-first':
      'Free-first fallback tries eligible Free-tier models first, then Local, then Paid models if earlier tiers are unavailable. If an auto-routed model returns HTTP 429, it cools down for 60 seconds before being retried.',
    'cost-saver':
      'Cost saver prefers the lowest configured cost among eligible models; when provider pricing metadata is absent, TokenLoom orders by tier without claiming an exact cheapest price. Rate-limited auto routes cool down for 60 seconds.',
    manual: manualModel
      ? `Manual model always routes auto requests to ${manualModel}; explicit providerId/modelId requests still go directly to the requested target.`
      : 'Manual model requires picking a specific model below.',
  };

  return (
    <>
      <div className="tl-page-header">
        <div>
          <h1 className="tl-page-title">Unified API</h1>
          <p className="tl-page-subtitle">
            Use one OpenAI-compatible endpoint across your connected providers.
          </p>
        </div>
      </div>

      {/* Top connection panel */}
      <section className="tl-card" aria-labelledby="unified-endpoint-heading">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 id="unified-endpoint-heading" className="tl-section-title">
              Gateway endpoint & unified key
            </h2>
            <p className="tl-meta" style={{ margin: '4px 0 0' }}>
              Active Base URL updates automatically from your running host.
            </p>
          </div>

          <div className="tl-field">
            <label htmlFor="unified-base-url" className="tl-label">
              Base URL
            </label>
            <div className="tl-input-group">
              <input
                id="unified-base-url"
                readOnly
                className="tl-input mono"
                value={baseUrl}
              />
              <CopyButton value={baseUrl} label="Copy base URL" />
            </div>
          </div>

          {isStateless && (
            <div className="tl-banner tl-banner-demo" role="note">
              <div>
                <strong>Local CLI required for unified gateway keys:</strong> Hosted Vercel mode is stateless and does not store <code>sk-tl-...</code> keys on the server. Run{' '}
                <code>npx tokenloom start</code> locally to mint keys and expose <code>/v1/chat/completions</code>.
              </div>
              <Link href="/install" className="tl-btn tl-btn-secondary tl-btn-sm">
                Install locally
              </Link>
            </div>
          )}

          {revealedSecret && (
            <div className="tl-banner tl-banner-live" role="alert">
              <div style={{ flex: '1 1 320px' }}>
                <div style={{ fontWeight: 650 }}>
                  Save your unified key now — it cannot be viewed again
                </div>
                <div className="mono" style={{ marginTop: 6, wordBreak: 'break-all' }}>
                  {revealedSecret}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <CopyButton value={revealedSecret} label="Copy unified key" />
                <button
                  type="button"
                  className="tl-btn tl-btn-quiet tl-btn-sm"
                  onClick={() => setRevealedSecret(null)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {keyError && (
            <div className="tl-banner tl-banner-danger" role="alert">
              <span>{keyError}</span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div className="tl-field" style={{ flex: '1 1 220px' }}>
              <label htmlFor="new-key-name" className="tl-label">
                Key label
              </label>
              <input
                id="new-key-name"
                className="tl-input"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                disabled={isStateless}
              />
            </div>

            {!primaryKey ? (
              <button
                type="button"
                className="tl-btn tl-btn-primary"
                disabled={isStateless}
                onClick={handleGenerate}
              >
                <KeyRound size={15} aria-hidden="true" />
                <span>Generate unified key</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="tl-btn tl-btn-secondary"
                  disabled={isStateless}
                  onClick={handleGenerate}
                >
                  <KeyRound size={15} aria-hidden="true" />
                  <span>Create additional key</span>
                </button>
                <button
                  type="button"
                  className="tl-btn tl-btn-primary"
                  disabled={isStateless}
                  onClick={() => setRotateTarget(primaryKey)}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>Rotate key</span>
                </button>
              </>
            )}
          </div>

          {keys.length > 0 && (
            <div className="tl-table-wrap">
              <table className="tl-table">
                <thead>
                  <tr>
                    <th>Label</th>
                    <th>Unified key</th>
                    <th>Created</th>
                    <th>Last used</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k.id}>
                      <td style={{ fontWeight: 600 }}>{k.name}</td>
                      <td className="mono">{k.masked}</td>
                      <td className="tl-meta">{new Date(k.createdAt).toLocaleString()}</td>
                      <td className="tl-meta">
                        {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : 'Never'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="tl-btn tl-btn-secondary tl-btn-sm"
                            onClick={() => setRotateTarget(k)}
                          >
                            Rotate key
                          </button>
                          <button
                            type="button"
                            className="tl-btn tl-btn-danger tl-btn-sm"
                            onClick={() => setRevokeTarget(k)}
                          >
                            <Trash2 size={12} aria-hidden="true" />
                            <span>Revoke</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Routing Strategy */}
      <section className="tl-card" aria-labelledby="routing-heading">
        <h2 id="routing-heading" className="tl-section-title">
          Routing strategy
        </h2>
        <p className="tl-meta" style={{ margin: '4px 0 12px' }}>
          Applies when requests target <code>auto</code> or <code>tokenloom/auto</code>. Explicit{' '}
          <code>providerId/modelId</code> requests always route directly to that provider.
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          {(
            [
              {
                id: 'free-first',
                label: 'Free-first fallback',
                desc: 'Prefer eligible Free models first, then Local, then Paid.',
              },
              {
                id: 'cost-saver',
                label: 'Cost saver',
                desc: 'Prefer lowest configured cost when pricing metadata is available.',
              },
              {
                id: 'manual',
                label: 'Manual model',
                desc: 'Pin auto requests to one selected model ID.',
              },
            ] as const
          ).map((opt) => {
            const active = routingStrategy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateRouting(opt.id, manualModel)}
                aria-pressed={active}
                className="tl-card-compact"
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  background: active ? 'var(--accent-soft)' : 'var(--surface)',
                }}
              >
                <div style={{ fontWeight: 650 }}>{opt.label}</div>
                <div className="tl-meta" style={{ marginTop: 4 }}>
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>

        {routingStrategy === 'manual' && (
          <div className="tl-field" style={{ marginTop: 14, maxWidth: 420 }}>
            <label htmlFor="manual-model-select" className="tl-label">
              Selected manual model
            </label>
            <select
              id="manual-model-select"
              className="tl-select mono"
              value={manualModel}
              onChange={(e) => updateRouting('manual', e.target.value)}
            >
              <option value="">Select a model…</option>
              {allModels.map((m) => (
                <option key={m.fullId} value={m.fullId}>
                  {m.fullId}
                </option>
              ))}
            </select>
          </div>
        )}

        <p style={{ margin: '14px 0 0', fontSize: 13 }}>{routingDescription[routingStrategy]}</p>

        <details style={{ marginTop: 10 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
            How routing works
          </summary>
          <ul className="tl-muted" style={{ marginTop: 8, paddingLeft: 18, fontSize: 13 }}>
            <li>
              Requests specifying <code>providerId/modelId</code> (for example{' '}
              <code>anthropic/claude-sonnet-4-20250514</code>) go directly to that provider and surface exact upstream errors without silent masking.
            </li>
            <li>
              Requests using <code>auto</code> select candidates using your active policy above and record the chosen provider/model in request logs.
            </li>
            <li>
              When an auto-routed candidate is rate-limited (HTTP 429), TokenLoom moves it to the back of the automatic fallback order for 60 seconds so healthy alternatives are tried first. Explicit model requests are never reordered or cooled down.
            </li>
            <li>
              Disabled providers and unavailable models are excluded from routing.
            </li>
          </ul>
        </details>
      </section>

      {/* Model Catalog */}
      <section className="tl-card" aria-labelledby="catalog-heading">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 12,
          }}
        >
          <div>
            <h2 id="catalog-heading" className="tl-section-title">
              Model catalog ({allModels.length})
            </h2>
            <p className="tl-meta" style={{ margin: '2px 0 0' }}>
              Aggregated from connected providers.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="search"
              className="tl-input"
              style={{ width: 240, maxWidth: '100%' }}
              aria-label="Search model catalog"
              placeholder="Search models…"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
            />
            <Link href="/models" className="tl-btn tl-btn-secondary tl-btn-sm">
              <span>Open Models page</span>
            </Link>
          </div>
        </div>

        {filteredModels.length === 0 ? (
          <div style={{ padding: '16px 0' }}>
            <p className="tl-muted" style={{ margin: 0 }}>
              No connected provider has exposed models yet. Connect and test a provider on the{' '}
              <Link href="/providers" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                Providers
              </Link>{' '}
              page.
            </p>
          </div>
        ) : (
          <div className="tl-table-wrap">
            <table className="tl-table">
              <thead>
                <tr>
                  <th>Model ID</th>
                  <th>Provider</th>
                  <th>Plan</th>
                  <th>Status</th>
                  <th>Context</th>
                  <th>Copy</th>
                </tr>
              </thead>
              <tbody>
                {filteredModels.slice(0, 80).map((m) => (
                  <tr key={m.fullId}>
                    <td className="mono">{m.fullId}</td>
                    <td>
                      <div className="tl-provider-cell">
                        <ProviderLogo
                          providerId={m.providerId}
                          name={m.providerName}
                          size={24}
                        />
                        <span>{m.providerName}</span>
                      </div>
                    </td>
                    <td>
                      <PlanBadge tier={m.tier} />
                    </td>
                    <td>
                      <ConnectionBadge status={m.available ? 'connected' : 'failed'} />
                    </td>
                    <td className="mono">
                      {typeof m.contextWindow === 'number'
                        ? m.contextWindow.toLocaleString()
                        : '—'}
                    </td>
                    <td>
                      <CopyButton value={m.fullId} label="Copy" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Integration Snippets */}
      <section className="tl-card" aria-labelledby="integrations-heading">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 12,
          }}
        >
          <h2 id="integrations-heading" className="tl-section-title">
            Client setup snippets
          </h2>
          <div className="tl-segmented" role="tablist" aria-label="Client integration snippets">
            {(
              [
                { id: 'openbot', label: 'OpenBot' },
                { id: 'opencode', label: 'OpenCode' },
                { id: 'cursor', label: 'Cursor / Cline' },
                { id: 'curl-python', label: 'cURL / Python' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={integrationTab === tab.id}
                className="tl-segmented-btn"
                onClick={() => setIntegrationTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <p className="tl-meta" style={{ margin: '0 0 10px' }}>
          {snippets[integrationTab].note}
        </p>
        {exampleIsSynthetic && (
          <p className="tl-meta" style={{ margin: '0 0 10px', color: 'var(--warning)' }}>
            <AlertTriangle size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            Showing an example model ID until you connect a provider.
          </p>
        )}
        <div style={{ position: 'relative' }}>
          <pre className="tl-code-box">{snippets[integrationTab].code}</pre>
          <div style={{ marginTop: 10 }}>
            <CopyButton value={snippets[integrationTab].code} label="Copy snippet" />
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(rotateTarget)}
        title="Rotate unified key?"
        description={`Rotating "${rotateTarget?.name}" immediately invalidates the old key (${rotateTarget?.masked}) and generates a new sk-tl-... key that can only be viewed once.`}
        confirmLabel="Rotate key"
        confirmTone="danger"
        onCancel={() => setRotateTarget(null)}
        onConfirm={handleConfirmRotate}
      />

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke unified key?"
        description={`Revoking "${revokeTarget?.name}" (${revokeTarget?.masked}) permanently stops any client using it from calling the gateway.`}
        confirmLabel="Revoke key"
        confirmTone="danger"
        onCancel={() => setRevokeTarget(null)}
        onConfirm={async () => {
          if (revokeTarget) {
            await revokeKey(revokeTarget.id);
            setRevokeTarget(null);
          }
        }}
      />
    </>
  );
}

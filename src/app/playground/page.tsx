'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, Loader2, Play, RotateCcw } from 'lucide-react';
import { CopyButton, PlanBadge } from '@/components/StatusPrimitives';
import { ProviderLogo } from '@/components/ProviderLogo';
import { useTokenLoom } from '@/components/TokenLoomContext';
import type { RequestLogEntry } from '@/lib/types';

interface PlaygroundSuccess {
  ok: true;
  requestId: string;
  requestedModel: string;
  resolvedModel: string;
  providerId: string;
  providerName: string;
  tier: 'free' | 'paid' | 'local';
  routingReason?: string;
  content: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
}

interface PlaygroundFailure {
  ok: false;
  requestId?: string;
  resolvedModel?: string;
  providerName?: string;
  statusCode?: number;
  latencyMs?: number;
  error: string;
}

export default function PlaygroundPage() {
  const {
    providers,
    rawByokProviders,
    routingStrategy,
    manualModel,
    isStateless,
    isDemo,
    logs,
    refreshAll,
    recordByokRequest,
    announce,
  } = useTokenLoom();

  const models = useMemo(() => providers.flatMap((p) => p.models ?? []), [providers]);

  const [selectedModel, setSelectedModel] = useState('auto');
  const selectedModelInfo = useMemo(
    () => (selectedModel === 'auto' ? null : models.find((m) => m.fullId === selectedModel) ?? null),
    [models, selectedModel],
  );
  const enabledProviders = useMemo(
    () => providers.filter((p) => p.enabled),
    [providers],
  );
  const [systemPrompt, setSystemPrompt] = useState('You are a concise, helpful assistant.');
  const [userMessage, setUserMessage] = useState('');
  const [temperature, setTemperature] = useState('0.2');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<PlaygroundSuccess | PlaygroundFailure | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [selectedLog, setSelectedLog] = useState<RequestLogEntry | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userMessage.trim()) return;

    setSending(true);
    setResult(null);

    const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
    if (systemPrompt.trim()) {
      messages.push({ role: 'system', content: systemPrompt.trim() });
    }
    messages.push({ role: 'user', content: userMessage.trim() });

    const tempVal = Number.parseFloat(temperature);
    const payload = {
      model: selectedModel,
      messages,
      ...(Number.isFinite(tempVal) ? { temperature: tempVal } : {}),
      routingStrategy,
      manualModel,
      ...(isStateless ? { byokProviders: rawByokProviders } : {}),
    };

    try {
      const res = await fetch('/api/playground', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as PlaygroundSuccess | PlaygroundFailure;
      setResult(data);

      const ts = new Date().toISOString();
      if (isStateless && data.ok) {
        recordByokRequest(
          {
            ts,
            providerId: data.providerId,
            tier: data.tier,
            model: data.resolvedModel.split('/').slice(1).join('/') || data.resolvedModel,
            inputTokens: data.inputTokens,
            outputTokens: data.outputTokens,
            latencyMs: data.latencyMs,
            ok: true,
          },
          {
            id: data.requestId,
            ts,
            requestedModel: selectedModel,
            resolvedModel: data.resolvedModel,
            providerId: data.providerId,
            providerName: data.providerName,
            tier: data.tier,
            status: 'success',
            statusCode: 200,
            inputTokens: data.inputTokens,
            outputTokens: data.outputTokens,
            totalTokens: data.totalTokens,
            latencyMs: data.latencyMs,
          },
        );
      } else if (!isStateless) {
        await refreshAll();
      }

      announce(
        data.ok
          ? `Request completed via ${data.resolvedModel}`
          : `Request failed: ${data.error}`,
      );
    } catch (err) {
      setResult({
        ok: false,
        error: err instanceof Error ? err.message : 'Network error sending request.',
      });
    } finally {
      setSending(false);
    }
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (providerFilter !== 'all' && l.providerId !== providerFilter) return false;
      return true;
    });
  }, [logs, statusFilter, providerFilter]);

  return (
    <>
      <div className="tl-page-header">
        <div>
          <h1 className="tl-page-title">Playground & Logs</h1>
          <p className="tl-page-subtitle">
            Try a request and inspect how TokenLoom routed it.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className={`tl-badge ${isDemo ? 'tl-badge-warning' : 'tl-badge-success'}`}>
            {isStateless ? 'Browser BYOK' : 'Local Gateway'}
          </span>
        </div>
      </div>

      <div className="tl-banner tl-banner-info" role="note">
        <span>
          Sending a request calls your selected connected provider directly and may incur provider charges under that provider’s terms. Prompts and authorization headers are redacted and not persisted in operational logs.
        </span>
      </div>

      {/* Two-panel desktop layout */}
      <div className="tl-split-layout">
        {/* Composer */}
        <form className="tl-card" onSubmit={handleSend} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="tl-section-title">Request composer</h2>

          <div className="tl-field">
            <label htmlFor="pg-model" className="tl-label">
              Model / Routing target
            </label>
            <select
              id="pg-model"
              className="tl-select mono"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
            >
              <option value="auto">auto ({routingStrategy})</option>
              {models.map((m) => (
                <option key={m.fullId} value={m.fullId}>
                  {m.fullId} ({m.tier})
                </option>
              ))}
            </select>

            <div className="tl-target-preview">
              {selectedModelInfo ? (
                <>
                  <ProviderLogo
                    providerId={selectedModelInfo.providerId}
                    name={selectedModelInfo.providerName}
                    size={30}
                  />
                  <div className="tl-target-preview-copy">
                    <div className="tl-target-preview-title">{selectedModelInfo.providerName}</div>
                    <div className="tl-meta mono">{selectedModelInfo.fullId}</div>
                  </div>
                  <PlanBadge tier={selectedModelInfo.tier} />
                </>
              ) : (
                <>
                  <div className="tl-logo-stack" aria-hidden="true">
                    {enabledProviders.slice(0, 4).map((provider) => (
                      <ProviderLogo
                        key={provider.id}
                        providerId={provider.id}
                        providerType={provider.type}
                        name={provider.name}
                        size={26}
                        className="tl-logo-stacked"
                      />
                    ))}
                  </div>
                  <div className="tl-target-preview-copy">
                    <div className="tl-target-preview-title">
                      Auto routing · {routingStrategy}
                    </div>
                    <div className="tl-meta">
                      Free models first, then local and paid fallbacks. Explicit model picks never
                      fall back silently.
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="tl-field">
            <label htmlFor="pg-system" className="tl-label">
              System instruction
            </label>
            <textarea
              id="pg-system"
              className="tl-textarea"
              style={{ minHeight: 68 }}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
            />
          </div>

          <div className="tl-field">
            <label htmlFor="pg-message" className="tl-label">
              Message
            </label>
            <textarea
              id="pg-message"
              className="tl-textarea"
              required
              placeholder="Ask a test question to verify routing and token accounting…"
              value={userMessage}
              onChange={(e) => setUserMessage(e.target.value)}
            />
          </div>

          <div className="tl-field" style={{ maxWidth: 160 }}>
            <label htmlFor="pg-temp" className="tl-label">
              Temperature (optional)
            </label>
            <input
              id="pg-temp"
              type="number"
              step="0.1"
              min="0"
              max="2"
              className="tl-input mono"
              value={temperature}
              onChange={(e) => setTemperature(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" className="tl-btn tl-btn-primary" disabled={sending}>
              {sending ? <Loader2 size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              <span>{sending ? 'Sending…' : 'Send request'}</span>
            </button>
            <button
              type="button"
              className="tl-btn tl-btn-secondary"
              onClick={() => {
                setUserMessage('');
                setResult(null);
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </form>

        {/* Response panel */}
        <section className="tl-card" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="tl-section-title">Response & routing details</h2>

          {sending && (
            <div className="tl-muted" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Loader2 size={16} aria-hidden="true" />
              <span>Routing request to upstream provider…</span>
            </div>
          )}

          {!sending && !result && (
            <p className="tl-muted" style={{ margin: 0 }}>
              Send a request from the composer to inspect the response, resolved provider/model, token counts, and latency.
            </p>
          )}

          {!sending && result && result.ok && (
            <>
              <div className="tl-response-source">
                <ProviderLogo
                  providerId={result.providerId}
                  name={result.providerName}
                  size={34}
                />
                <div className="tl-target-preview-copy">
                  <div className="tl-target-preview-title">{result.providerName}</div>
                  <div className="tl-meta mono">{result.resolvedModel}</div>
                </div>
                <PlanBadge tier={result.tier} />
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="tl-badge tl-badge-neutral mono">{result.latencyMs} ms</span>
                <span className="tl-badge tl-badge-neutral mono">
                  {result.totalTokens} tokens ({result.inputTokens} in / {result.outputTokens} out)
                </span>
              </div>

              {result.routingReason && (
                <div className="tl-meta">{result.routingReason}</div>
              )}

              <pre
                className="tl-code-box"
                style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--font-sans)', fontSize: 13 }}
              >
                {result.content || '(Empty response content)'}
              </pre>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <CopyButton value={result.content} label="Copy response" />
                <CopyButton value={result.requestId} label={`Copy ID (${result.requestId})`} />
              </div>
            </>
          )}

          {!sending && result && !result.ok && (
            <div className="tl-banner tl-banner-danger" style={{ flexDirection: 'column' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 650 }}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>Request failed{result.statusCode ? ` (HTTP ${result.statusCode})` : ''}</span>
              </div>
              <p style={{ margin: 0 }}>{result.error}</p>
              <details>
                <summary style={{ cursor: 'pointer', fontSize: 12 }}>
                  Safe diagnostic details
                </summary>
                <div className="tl-meta mono" style={{ marginTop: 6 }}>
                  Request ID: {result.requestId || '—'} · Target: {result.resolvedModel || selectedModel} ·
                  Latency: {result.latencyMs ?? 0} ms
                </div>
              </details>
            </div>
          )}
        </section>
      </div>

      {/* Recent Logs */}
      <section className="tl-card" aria-labelledby="logs-heading">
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
          <h2 id="logs-heading" className="tl-section-title">
            Recent request logs
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              aria-label="Filter logs by status"
              className="tl-select"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'success' | 'error')}
            >
              <option value="all">All statuses</option>
              <option value="success">Success</option>
              <option value="error">Error</option>
            </select>
            <select
              aria-label="Filter logs by provider"
              className="tl-select"
              style={{ width: 'auto' }}
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
            >
              <option value="all">All providers</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="tl-muted" style={{ margin: 0 }}>
            No requests yet. Send a test request to see routing and usage details here.
          </p>
        ) : (
          <>
            <div className="tl-table-wrap tl-desktop-table">
              <table className="tl-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Requested</th>
                    <th>Provider / Model used</th>
                    <th>Status</th>
                    <th>Tokens</th>
                    <th>Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td className="tl-meta">{new Date(log.ts).toLocaleTimeString()}</td>
                      <td className="mono">{log.requestedModel}</td>
                      <td>
                        <div className="tl-provider-cell">
                          <ProviderLogo
                            providerId={log.providerId}
                            name={log.providerName}
                            size={26}
                          />
                          <div>
                            <div className="mono">{log.resolvedModel}</div>
                            <div className="tl-meta">{log.providerName}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`tl-badge ${
                            log.status === 'success' ? 'tl-badge-success' : 'tl-badge-danger'
                          }`}
                        >
                          {log.status === 'success' ? '200 OK' : `${log.statusCode} Error`}
                        </span>
                      </td>
                      <td className="mono">{log.totalTokens.toLocaleString()}</td>
                      <td className="mono">{log.latencyMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="tl-mobile-cards">
              {filteredLogs.map((log) => (
                <button
                  key={log.id}
                  type="button"
                  className="tl-card-compact"
                  style={{ textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => setSelectedLog(log)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                    <div className="tl-provider-cell" style={{ alignItems: 'flex-start' }}>
                      <ProviderLogo
                        providerId={log.providerId}
                        name={log.providerName}
                        size={26}
                      />
                      <div>
                        <div className="mono" style={{ fontWeight: 600 }}>
                          {log.resolvedModel}
                        </div>
                        <div className="tl-meta">{log.providerName}</div>
                      </div>
                    </div>
                    <span
                      className={`tl-badge ${
                        log.status === 'success' ? 'tl-badge-success' : 'tl-badge-danger'
                      }`}
                    >
                      {log.statusCode}
                    </span>
                  </div>
                  <div className="tl-meta" style={{ marginTop: 6 }}>
                    {new Date(log.ts).toLocaleString()} · {log.totalTokens} tokens · {log.latencyMs} ms
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {selectedLog && (
          <div
            className="tl-card-compact"
            style={{ marginTop: 14, background: 'var(--surface-subtle)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong className="mono">Request {selectedLog.id}</strong>
              <button
                type="button"
                className="tl-btn tl-btn-quiet tl-btn-sm"
                onClick={() => setSelectedLog(null)}
              >
                Close
              </button>
            </div>
            <div className="tl-provider-cell" style={{ marginTop: 8 }}>
              <ProviderLogo
                providerId={selectedLog.providerId}
                name={selectedLog.providerName}
                size={26}
              />
              <div className="tl-meta">
                Requested: <code>{selectedLog.requestedModel}</code> → Resolved:{' '}
                <code>{selectedLog.resolvedModel}</code> ({selectedLog.providerName}, {selectedLog.tier})
              </div>
            </div>
            <div className="tl-meta" style={{ marginTop: 4 }}>
              Tokens: {selectedLog.inputTokens} in / {selectedLog.outputTokens} out ({selectedLog.totalTokens} total) ·
              Latency: {selectedLog.latencyMs} ms
            </div>
            {selectedLog.errorSummary && (
              <div style={{ marginTop: 6, color: 'var(--danger)', fontSize: 12 }}>
                {selectedLog.errorSummary}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}

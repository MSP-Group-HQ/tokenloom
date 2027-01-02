'use client';

import React from 'react';
import { CopyButton, CredentialNotice, PlanBadge } from '@/components/StatusPrimitives';
import { ProviderLogo } from '@/components/ProviderLogo';
import { useTokenLoom } from '@/components/TokenLoomContext';
import { PROVIDER_PRESETS } from '@/lib/providers';

export default function InstallPage() {
  const { health } = useTokenLoom();

  const quickStartCmd =
    'git clone https://github.com/sahilpatel-xyz/tokenloom.git && cd tokenloom && npm install && npm run build && node bin/tokenloom.js start';
  const localCliCommands = `# Start the local gateway on port 3141 (after building)
node bin/tokenloom.js start --port 3141

# Inspect connected providers, active unified keys, and token totals
node bin/tokenloom.js status`;

  return (
    <>
      <div className="tl-page-header">
        <div>
          <h1 className="tl-page-title">Install locally</h1>
          <p className="tl-page-subtitle">
            Run TokenLoom on your machine and connect your own provider API credentials.
          </p>
        </div>
      </div>

      <CredentialNotice />

      <section className="tl-card" aria-labelledby="quickstart-heading">
        <h2 id="quickstart-heading" className="tl-section-title">
          One-command local setup
        </h2>
        <p className="tl-muted" style={{ marginTop: 6 }}>
          Requires <strong>Node.js 20+</strong>. Binds to <code>127.0.0.1:3141</code> by default so other devices on your network cannot reach your local gateway unless you pass <code>--host 0.0.0.0</code>.
        </p>

        <pre className="tl-code-box" style={{ marginTop: 10 }}>
          {quickStartCmd}
        </pre>
        <div style={{ marginTop: 10 }}>
          <CopyButton value={quickStartCmd} label="Copy command" />
        </div>

        <h3 className="tl-section-title" style={{ marginTop: 20, fontSize: 14 }}>
          From source checkout
        </h3>
        <pre className="tl-code-box" style={{ marginTop: 8 }}>
          {localCliCommands}
        </pre>
        <div style={{ marginTop: 10 }}>
          <CopyButton value={localCliCommands} label="Copy CLI commands" />
        </div>
      </section>

      <section className="tl-card" aria-labelledby="supported-providers-heading">
        <h2 id="supported-providers-heading" className="tl-section-title">
          Supported providers
        </h2>
        <p className="tl-meta" style={{ margin: '4px 0 14px' }}>
          Connect official provider APIs or local OpenAI-compatible servers. Logos are shown for
          each built-in provider preset.
        </p>
        <div className="tl-supported-grid">
          {PROVIDER_PRESETS.map((preset) => (
            <div className="tl-supported-item" key={preset.id}>
              <ProviderLogo
                providerId={preset.id}
                providerType={preset.type}
                name={preset.name}
                size={34}
              />
              <div className="tl-supported-copy">
                <div className="tl-supported-name">{preset.name}</div>
                <div className="tl-meta">{preset.defaultTier === 'local' ? 'Local runtime' : `${preset.defaultTier === 'free' ? 'Free tier option' : 'Paid API'}`}</div>
              </div>
              <PlanBadge tier={preset.defaultTier} />
            </div>
          ))}
        </div>
      </section>

      <section className="tl-card" aria-labelledby="modes-heading">
        <h2 id="modes-heading" className="tl-section-title">
          Local mode vs. Hosted Vercel mode
        </h2>
        <div className="tl-table-wrap" style={{ marginTop: 12 }}>
          <table className="tl-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Local CLI (127.0.0.1:3141)</th>
                <th>Vercel Hosted (Stateless)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Persistence</td>
                <td className="mono">~/.tokenloom/store.json (0600)</td>
                <td>Browser localStorage (BYOK) + Demo data</td>
              </tr>
              <tr>
                <td>Unified <code>/v1</code> Gateway</td>
                <td>Full OpenAI-compatible SSE &amp; JSON gateway</td>
                <td>Not available (run local CLI for OpenBot/Cursor)</td>
              </tr>
              <tr>
                <td>Local models (Ollama / LM Studio)</td>
                <td>Full localhost access</td>
                <td>Not reachable from cloud server</td>
              </tr>
              <tr>
                <td>Current instance</td>
                <td colSpan={2} className="mono">
                  mode={health?.mode || 'local'} · version={health?.version || '0.1.0'}
                  {health?.storePath ? ` · store=${health.storePath}` : ''}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="tl-card" aria-labelledby="troubleshooting-heading">
        <h2 id="troubleshooting-heading" className="tl-section-title">
          Troubleshooting &amp; security notes
        </h2>
        <ul className="tl-muted" style={{ paddingLeft: 18, marginBottom: 0 }}>
          <li>
            <strong>Unified keys are hashed:</strong> TokenLoom hashes <code>sk-tl-...</code> keys with SHA-256 and never displays a generated key a second time. Rotate the key if lost.
          </li>
          <li>
            <strong>Ollama or LM Studio connection fails:</strong> Ensure the local daemon is running (<code>ollama serve</code> on port <code>11434</code> or LM Studio server on <code>1234</code>).
          </li>
          <li>
            <strong>Open-source license:</strong> MIT License (Sahil Patel). No prompt or completion bodies are written to disk.
          </li>
        </ul>
      </section>
    </>
  );
}

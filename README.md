<p align="center">
  <img src="https://tokenloom.vercel.app/brand/logo.png" alt="TokenLoom" width="220" />
</p>

<h1 align="center">TokenLoom</h1>

<p align="center">
  Lightweight, open-source unified LLM gateway and analytics dashboard.<br />
  <a href="https://tokenloom.vercel.app"><strong>Website & Interactive Demo</strong></a> ·
  <a href="#quick-start-local-cli"><strong>Install Locally</strong></a> ·
  <a href="./CONTRIBUTING.md"><strong>Contributing</strong></a> ·
  <a href="./SECURITY.md"><strong>Security</strong></a> ·
  <a href="./LICENSE"><strong>MIT License</strong></a>
</p>

<p align="center">
  <a href="https://tokenloom.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-tokenloom.vercel.app-06B6D4?style=flat-square" alt="Live Demo" /></a>
  <a href="./CONTRIBUTING.md"><img src="https://img.shields.io/badge/Contributing-Welcome-10B981?style=flat-square" alt="Contributing Welcome" /></a>
  <a href="./SECURITY.md"><img src="https://img.shields.io/badge/Security-Policy-4F46E5?style=flat-square" alt="Security Policy" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-9333EA?style=flat-square" alt="MIT License" /></a>
</p>

---

Connect your official provider API keys and local model servers once, generate a single `sk-tl-...` unified key and OpenAI-compatible Base URL, and plug it into **OpenBot, OpenCode, Cursor, Cline**, or any OpenAI SDK client.

- **Website & Interactive Demo:** [tokenloom.vercel.app](https://tokenloom.vercel.app)
- **Repository:** [github.com/sahilpatel-xyz/tokenloom](https://github.com/sahilpatel-xyz/tokenloom)
- **License:** MIT ([LICENSE](./LICENSE), Sahil Patel)
- **Default local port:** `3141` (`127.0.0.1:3141`, Base URL `http://localhost:3141/v1`)

---

## Highlights

- **Dashboard overview:** grouped workspace sidebar, welcome header, four KPI cards, a smooth dual-axis usage chart (solid tokens / dashed requests) across `24h`, `7d`, `30d`, and `all`, searchable recent requests, and connected-provider cards with real provider logos.
- **Models catalog (`/models`):** browse every discovered model from connected providers, filter by **All / Free / Paid / Local**, provider, or capability text, inspect context window and capability metadata where reported, and copy full `providerId/modelId` identifiers.
- **Provider logos everywhere:** local SVG marks are rendered by a shared `ProviderLogo` component on Overview, Providers, Models, Unified API, Playground & Logs, and Install, with an initials fallback for custom providers.
- **Free-first routing with cooldown:** `auto` requests try Free → Local → Paid candidates. If an auto-routed model returns HTTP `429`, it moves to the back of the automatic fallback order for 60 seconds so healthy alternatives are tried first. Explicit `providerId/modelId` requests are never reordered, cooled down, or silently redirected.
- **Honest demo & metadata:** demo data covers a deterministic 30-day history and is clearly labeled as sample data. Missing pricing or capability metadata is shown as unavailable rather than guessed.

### Provider logos & attribution

Provider marks in `public/providers/*.svg` are local copies of icons from [lobehub/lobe-icons](https://github.com/lobehub/lobe-icons) (MIT License). All provider names and logos are trademarks of their respective owners and are used only to identify supported integrations; TokenLoom is not affiliated with or endorsed by them. Custom providers without a bundled mark fall back to accessible initials.

---

## Honest Credential & Routing Boundaries

- **Official APIs & local servers only:** TokenLoom connects exclusively via official provider API keys and local OpenAI-compatible endpoints (Ollama, LM Studio).
- **Consumer chat plans are not API access:** ChatGPT Plus, Claude Pro, Gemini Advanced, and similar consumer web subscriptions do **not** include API credentials and cannot be used as API keys.
- **No silent fallbacks on explicit models:** Requests targeting a specific `providerId/modelId` surface exact upstream status codes (`401`, `429`, etc.) with credentials redacted.
- **Metadata-focused logging:** TokenLoom does not store full request prompts or successful completion payloads; analytics and operational logs record timestamps, provider/tier info, requested and resolved model IDs, token counts, latency, status codes, and credential-redacted upstream error summaries (capped at 320 characters, which may include text echoed by an upstream error response).

---

## Supported Providers & Tiers

| Provider | Default Tier | Default Base URL | Notes |
|---|---|---|---|
| **Google (Gemini AI Studio)** | `free` | `https://generativelanguage.googleapis.com/v1beta/openai` | Rate-limited free tier & paid |
| **Groq** | `free` | `https://api.groq.com/openai/v1` | Developer free tier & paid |
| **OpenRouter** | `free` | `https://openrouter.ai/api/v1` | `:free` models & paid credits |
| **Mistral** | `free` | `https://api.mistral.ai/v1` | Experiment free tier & paid |
| **GitHub Models** | `free` | `https://models.inference.ai.azure.com` | PAT with `models:read` |
| **Meta (Llama)** | `free` | `https://api.groq.com/openai/v1` | Served via Groq, Together, or Ollama |
| **OpenAI (ChatGPT)** | `paid` | `https://api.openai.com/v1` | Official OpenAI Platform API key |
| **Anthropic (Claude)** | `paid` | `https://api.anthropic.com/v1` | Translated to `/v1/messages` |
| **xAI (Grok)** | `paid` | `https://api.x.ai/v1` | Official xAI Console API key |
| **DeepSeek** | `paid` | `https://api.deepseek.com/v1` | Official DeepSeek API key |
| **Ollama Local** | `local` | `http://localhost:11434/v1` | Local daemon (`ollama serve`) |
| **LM Studio** | `local` | `http://localhost:1234/v1` | Local server on port `1234` |
| **Custom OpenAI-Compatible** | configurable | user-defined | Any OpenAI-compatible `/v1` host |

---

## Quick Start (Local CLI)

Requires **Node.js 20+**.

```bash
git clone https://github.com/sahilpatel-xyz/tokenloom.git
cd tokenloom
npm install
npm run build
node bin/tokenloom.js start
```

CLI options and commands:

```bash
# Start on custom port or host (defaults: --port 3141 --host 127.0.0.1)
node bin/tokenloom.js start --port 3141 --host 127.0.0.1 --no-open

# Inspect local store, providers, active unified keys, and usage totals
node bin/tokenloom.js status
```

Data is stored locally in `~/.tokenloom/store.json` (atomic temp-file rename, `0600` file mode on POSIX). Unified keys (`sk-tl-...`) are shown once at creation/rotation and persisted only as SHA-256 hashes.

---

## Dual Runtime Modes

| Mode | Trigger | Persistence | Gateway (`/v1/*`) |
|---|---|---|---|
| **Local Mode** | Default (`node bin/tokenloom.js start`) | `~/.tokenloom/store.json` | Full `/v1/models` & `/v1/chat/completions` (JSON + SSE) |
| **Vercel Stateless Mode** | `VERCEL=1` or `TOKENLOOM_STATELESS=1` | Browser `localStorage` (BYOK) + Demo data | Disabled on server; use browser Playground or local CLI |

---

## Unified API Examples

Replace `<your TokenLoom unified key>` with the `sk-tl-...` key generated on the **Unified API** page.

### cURL

```bash
curl http://localhost:3141/v1/chat/completions \
  -H "Authorization: Bearer <your TokenLoom unified key>" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "groq/llama-3.3-70b-versatile",
    "messages": [{"role": "user", "content": "Hello from TokenLoom"}]
  }'
```

### Python (`openai` SDK)

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:3141/v1",
    api_key="<your TokenLoom unified key>",
)
resp = client.chat.completions.create(
    model="auto",
    messages=[{"role": "user", "content": "Hello from TokenLoom"}],
)
print(resp.choices[0].message.content)
```

---

## Development & Verification

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

---

## Contributing & Security

- **Contributing:** See [CONTRIBUTING.md](./CONTRIBUTING.md) for local dev setup, verification checks, and pull request guidelines.
- **Security Policy:** See [SECURITY.md](./SECURITY.md) for vulnerability reporting instructions and TokenLoom's credential & storage boundaries.
- **License:** [MIT](./LICENSE), Sahil Patel.

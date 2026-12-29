# TokenLoom — MVP Product & Architecture Specification

- **Owner:** Sahil Patel
- **License:** MIT (Open Source)
- **Targets:** GitHub repo, Vercel hosted web app (BYOK demo), and local installable Node.js CLI (`bin/tokenloom.js`)
- **Audience:** Zofia Nowak & Dev Patel (implementation), Anya Verma (QA)

---

## 1. Product Goal & Honest Boundaries

TokenLoom is a lightweight, open-source unified LLM gateway and analytics dashboard. A user connects their official AI provider API keys and local model servers once, gets a single unified API key (`sk-tl-...`) and OpenAI-compatible Base URL, and plugs it into tools like **OpenBot, OpenCode, Cursor, or Cline**.

### Explicit Honesty Rules
- **Official APIs & local servers only:** TokenLoom connects exclusively via official provider API keys and local OpenAI-compatible endpoints (Ollama, LM Studio).
- **No consumer web-chat hacks:** Consumer web subscriptions (e.g., ChatGPT Plus, Claude Pro, Gemini Advanced web cookies/sessions) are **not** supported and must **never** be advertised as API providers.
- **No silent fallbacks:** If a provider returns `401`, `429`, or is unreachable, surface the exact provider error clearly rather than masking it.

---

## 2. MVP Scope

### In Scope (v0.1 MVP)
1. **Local CLI (`bin/tokenloom.js`):**
   - `tokenloom start [--port 3141]` — boots the Next.js/Node server locally, initializes `~/.tokenloom/store.json` if missing, prints the local Base URL (`http://localhost:3141/v1`), and opens the dashboard.
   - `tokenloom status` — prints connected providers, active unified key count, and store path.
2. **Provider Connections & Plan Tiers:**
   - **Free Tier (`free`):** Google Gemini (AI Studio), Groq, OpenRouter (`:free` models), GitHub Models, Mistral (free tier).
   - **Paid Tier (`paid`):** OpenAI, Anthropic, xAI (Grok), DeepSeek, Meta Llama (via Together / paid Groq), OpenRouter (paid), Custom OpenAI-compatible endpoints.
   - **Local (`local`):** Ollama (`http://localhost:11434/v1`), LM Studio (`http://localhost:1234/v1`), or custom local URL.
3. **Unified OpenAI-Compatible Gateway (`/v1/models`, `/v1/chat/completions`):**
   - Auth via `Authorization: Bearer sk-tl-...`.
   - Model routing using `providerId/modelId` (e.g., `anthropic/claude-sonnet-4-20250514`, `groq/llama-3.3-70b-versatile`, `ollama/llama3.2`).
   - Supports both non-streaming JSON and streaming SSE (`stream: true`).
4. **Analytics Dashboard:**
   - Connected providers count (total vs. enabled/healthy).
   - **Plan Split:** Free vs. Paid vs. Local breakdown (providers, requests, tokens).
   - **Totals:** Total requests and total tokens displayed in **Millions** (e.g., `1.42M`, with input/output split).
   - **Per-Provider Breakdown:** Requests, input/output tokens, error count, avg latency.
   - **Peak Usage Timing:** Hourly usage distribution showing when each provider is used the most (peak hour + 24h activity bar/heatmap).

### Out of Scope for MVP
- Multi-user RBAC, cloud database sync, billing/invoicing, prompt/response payload logging, or automatic cross-provider semantic fallback.

---

## 3. Architecture & Runtime Modes

| Aspect | Local Mode (Primary) | Vercel Hosted Mode (Stateless / Demo) |
| :--- | :--- | :--- |
| **How it runs** | `npx tokenloom` / `node bin/tokenloom.js` | Deployed Next.js App Router on Vercel |
| **Persistence** | `~/.tokenloom/store.json` (atomic file writes) | Browser `localStorage` (BYOK) + optional read-only sample demo data |
| **Gateway calls** | Server reads keys from `store.json` | Pass-through only (client sends provider config or tests in-browser) |
| **Local models** | Full access to `localhost` Ollama / LM Studio | Not reachable from Vercel cloud (UI notes "Local CLI required") |

---

## 4. Exact API Endpoints

### A. OpenAI-Compatible Gateway (`/v1/*`)
All `/v1/*` routes require `Authorization: Bearer sk-tl-...` (validated against `apiKeys[].keyHash`).

1. **`GET /v1/models`**
   - Aggregates models from all `enabled: true` providers (cached with short TTL, e.g., 5 min, plus manual refresh).
   - Returns standard OpenAI list format:
     ```json
     {
       "object": "list",
       "data": [
         {
           "id": "groq/llama-3.3-70b-versatile",
           "object": "model",
           "created": 1735430400,
           "owned_by": "groq",
           "tokenloom": { "provider": "groq", "tier": "free" }
         }
       ]
     }
     ```
2. **`POST /v1/chat/completions`**
   - Accepts standard OpenAI body (`model`, `messages`, `temperature`, `max_tokens`, `stream`, `tools`, etc.).
   - Parses `providerId/modelId` from `model`.
   - Adapts request/response for non-OpenAI native APIs:
     - **OpenAI-compatible** (OpenAI, Groq, OpenRouter, xAI, DeepSeek, Mistral, Together, GitHub Models, Ollama, LM Studio, Custom): forward directly to `{baseUrl}/chat/completions`.
     - **Anthropic**: translate `messages` (extract `system`) -> `/v1/messages`, map response & SSE chunks back to OpenAI format.
     - **Google Gemini**: translate `messages` -> `generateContent` / `streamGenerateContent` (or Gemini's OpenAI-compat endpoint `generativelanguage.googleapis.com/v1beta/openai/`).
   - Records a usage event (`providerId`, `tier`, `model`, `inputTokens`, `outputTokens`, `latencyMs`, `status`, `timestamp`) upon completion.

### B. Dashboard & Management APIs (`/api/*`)
- `GET /api/health` — returns runtime mode (`local` | `vercel-demo`), version, and store status.
- `GET /api/providers` | `POST /api/providers` | `PATCH /api/providers/[id]` | `DELETE /api/providers/[id]` — CRUD for provider configs; `POST /api/providers/[id]/test` verifies connectivity & model list.
- `GET /api/keys` | `POST /api/keys` | `DELETE /api/keys/[id]` — create/revoke `sk-tl-...` unified keys (full key returned **once** on creation).
- `GET /api/analytics?range=24h|7d|30d|all` — returns aggregated summary:
  - `connectedProviders`: `{ total, enabled }`
  - `planSplit`: `{ free: { providers, requests, tokens }, paid: {...}, local: {...} }`
  - `totals`: `{ requests, inputTokens, outputTokens, totalTokens, totalTokensMillions }`
  - `byProvider`: array of `{ providerId, name, tier, requests, inputTokens, outputTokens, errors, avgLatencyMs, peakHourLocal, peakHourRequests }`
  - `hourlyByProvider`: `{ [providerId]: number[24] }` (0–23h buckets for peak usage timing)

---

## 5. Data Schema (`~/.tokenloom/store.json`)

Write atomically (write to `store.json.tmp` -> `fs.renameSync`) with file mode `0600` on POSIX.

```json
{
  "version": 1,
  "settings": {
    "defaultPort": 3141,
    "timezone": "Asia/Kolkata"
  },
  "providers": [
    {
      "id": "gemini-free",
      "type": "gemini",
      "name": "Google Gemini (AI Studio)",
      "tier": "free",
      "baseUrl": "https://generativelanguage.googleapis.com/v1beta/openai",
      "apiKey": "AIza...",
      "enabled": true,
      "createdAt": "2026-12-29T15:00:00.000Z"
    }
  ],
  "apiKeys": [
    {
      "id": "key_01",
      "name": "OpenBot Local",
      "prefix": "sk-tl-9f3a",
      "last4": "c812",
      "keyHash": "<sha256-hex>",
      "createdAt": "2026-12-29T15:05:00.000Z",
      "lastUsedAt": "2026-12-29T15:20:00.000Z"
    }
  ],
  "usageEvents": [
    {
      "ts": "2026-12-29T15:20:00.000Z",
      "providerId": "gemini-free",
      "tier": "free",
      "model": "gemini-2.5-flash",
      "inputTokens": 420,
      "outputTokens": 185,
      "latencyMs": 640,
      "ok": true
    }
  ]
}
```

> **Rollup note:** Keep raw `usageEvents` capped (e.g., last 30 days or 50,000 events) or compact older events into `dailyRollups` so `store.json` stays fast.

### Vercel Stateless / Demo Fallback
When `VERCEL=1` (or `TOKENLOOM_STATELESS=1`):
- Do **not** read or write `~/.tokenloom/store.json`.
- Store provider keys only in the user's browser `localStorage` (BYOK) and send them per-request only when the user tests in the Playground, OR display a clearly labeled **Demo Mode** dataset with a one-click `npx tokenloom start` banner for full local gateway use.

---

## 6. Security & Privacy Notes

1. **No secrets in repo:** `.env*`, `.tokenloom/`, and `store.json` must be in `.gitignore`.
2. **Hashed unified keys:** `sk-tl-...` keys are generated with `crypto.randomBytes(24).toString('base64url')`, shown once on creation, and stored only as SHA-256 hashes.
3. **No prompt/response logging:** Analytics record counts, latency, model, and timestamp only—never prompt text or completions.
4. **Local binding by default:** `bin/tokenloom.js` binds to `127.0.0.1` by default so other devices on the LAN cannot hit the local gateway unless the user explicitly passes `--host 0.0.0.0`.
5. **Vercel BYOK isolation:** In hosted mode, never persist user API keys in server logs, Edge config, or analytics.

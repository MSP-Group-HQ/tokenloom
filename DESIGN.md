# TokenLoom — Product and Visual Design Specification

## Product intent

TokenLoom is a developer-first control plane for bringing multiple model providers behind one OpenAI-compatible API. The web app should make provider setup, model selection, routing, and request health easy to understand at a glance. The local console is the same product surface with a localhost connection and clear local-service status.

**Primary users:** developers and small teams configuring model providers for agents and tools.

**Primary tasks:** connect and test providers; inspect models and usage; create a unified key; choose routing behavior; copy integration settings; test and debug requests.

**Product principles:**

- Show the current environment and whether data is demo or live wherever live data might be assumed.
- Make provider state, plan type, and model availability scannable without opening a card.
- Treat API keys as sensitive: mask entered and stored values, never reveal them in logs, and confirm rotation before invalidating a key.
- Explain routing in plain language and show which provider/model was selected for each request.
- Make the difference between consumer chat subscriptions and API credentials explicit before setup.

## Information architecture

Use a persistent left sidebar on desktop and a compact top bar with a navigation drawer on narrow screens.

Sidebar groups: **Workspace** (Overview, Models, Providers, Unified API, Playground & Logs) and **Setup** (Install locally). A top breadcrumb shows `Workspace / <current page>`.

1. **Overview** — welcome header with demo/live status and export/send actions, four KPI cards, usage chart and recent requests side by side, connected provider tiles with real logos, and a sortable provider usage table.
2. **Models** — catalog summary KPIs, free-first routing explanation, and a filterable model catalog (`All / Free / Paid / Local`, provider, search) with capability chips and copyable `providerId/modelId` IDs.
3. **Providers** — provider connections, custom OpenAI-compatible providers, model discovery.
4. **Unified API** — unified key, base URL, model catalog, routing policy, client setup snippets.
5. **Playground & Logs** — request composer, response, latency and token details, recent request history.
6. **Install & About** — local setup, supported providers, source/repository actions, credential explanation and troubleshooting.

Persistent header elements: workspace/environment name, **Demo** or **Live** indicator, service health, theme toggle, and data-mode segmented control. For local use, show `Local · localhost:3000` as the environment label. On hosted deployments, show the configured deployment hostname without implying that it is local.

The sidebar may collapse to an icon rail on desktop; on narrow screens it becomes a slide-in drawer opened from the top bar.

### Visual language and logo attribution

The dashboard uses a clean light SaaS canvas with white cards, thin `--border` outlines, rounded 10–12px radii, icon tiles for KPIs, and a restrained accent color. Dark mode uses the same structure with `--surface-raised` logo tiles and light brand colors for monochrome marks. Provider marks live in `public/providers/*.svg`, sourced from [lobehub/lobe-icons](https://github.com/lobehub/lobe-icons) (MIT License), and remain trademarks of their respective owners.

## Screen specifications

### 1. Overview and live usage dashboard

**Page heading:** `Welcome back!`

**Supporting line:** `Here's what's happening across your AI providers today.` plus a visible `Demo data` / live status row.

Top row: four KPI cards with colored icon tiles, equal width at desktop, two columns on tablet, one column on small mobile.

- **Connected providers** — count of providers with a successful connection check; include `of N configured` as supporting text.
- **Tokens used** — selected period total, formatted in M/K units; label the period and include an exact number in the accessible description/tooltip.
- **Requests** — selected period request count with error count and peak hour.
- **Free token share** — stacked token-share bar (Free / Paid / Local) with separate totals; do not imply cost from token count alone. Say `Token share` rather than `Spend`.

Below: a two-column dashboard row with a large smooth dual-axis usage chart (solid Tokens line + soft area on the left axis, dashed Requests line on the right axis) and a **Recent requests** card with search. The chart supports `24h`, `7d`, `30d`, and `all` ranges, visibly labels the timezone, shows honest empty/loading states, and supports pointer + keyboard inspection. If usage is absent, render a calm empty state with a `Send a test request` action.

Below the chart row: **Connected providers** tiles showing logo, name, provider ID, plan badge, requests, tokens, average latency, connection state, and a configure action. Provider names may wrap to two lines rather than truncating.

Add a **Provider usage details** table with provider/logo, plan, tokens, requests/errors, peak time, and connection state. Sortable columns should announce sort state. On mobile, use provider cards with the same fields, not a horizontally clipped desktop table.

### 1a. Models catalog

**Page heading:** `Models`

**Supporting line:** `Browse models from your connected providers with plan tier, context size, and available capability metadata.`

Four summary KPI cards, a free-first routing callout (Free → Local → Paid order, 60-second rate-limit cooldown, no silent explicit fallback), then a searchable catalog with plan segmented filter (`All`, `Free`, `Paid`, `Local`) and provider select. Each model row/card shows model ID, full `providerId/modelId`, provider logo + name, plan badge, context window and max output when reported, capability chips (Tools, Reasoning, Vision, Open weights) only when metadata says so, and a copy-ID button. Show honest empty states for no models and no filter matches.

Demo and live must be visually distinct. Demo mode banner copy: `Demo data · These values are examples and do not reflect provider activity.` Live mode copy: `Live data · Usage reflects requests recorded by this TokenLoom instance.` If telemetry is delayed or unavailable, state `Last updated [time]` or `Usage unavailable` rather than silently presenting stale values.

### 2. Connect Providers hub

**Page heading:** `Providers`  
**Supporting line:** `Connect provider API credentials and discover available models.`

Provider card grid: 3 columns on wide screens, 2 on tablet, 1 on mobile. Cards include provider name and real provider logo (local SVG masked in brand color, initials fallback for custom providers), connection state, plan type, base URL, key field, `Test connection`, discovered models, and last test result. Support these entries:

- OpenAI (ChatGPT)
- Anthropic (Claude)
- Google (Gemini)
- Meta (Llama via Groq, Together, or Ollama)
- xAI (Grok)
- Groq
- OpenRouter
- Mistral
- DeepSeek
- Ollama Local
- `+ Add custom OpenAI-compatible provider`

Do not conflate provider and model host: the Meta/Llama card should explain that Llama models are served through the chosen host. For configurable providers, show editable **Display name**, **Base URL**, and **API key**. Keep the key masked by default; reveal only during entry on explicit user action, and never show a stored secret again. For Ollama Local, default the URL to `http://localhost:11434` and state that the local Ollama service must be running.

Plan badge values are exactly **Free**, **Paid**, or **Local**, using text plus color/icon so color is never the only signal. Label plan type as an estimate/configuration category and avoid suggesting that Free means unlimited. Store each card's values behind explicit fields: `Plan type`, `Base URL`, and `API key`.

Connection states and copy:

- Not connected: `Not connected` / button `Connect provider`
- Testing: `Testing connection…` / disable repeated test action
- Success: `Connected` / `Connection successful. [N] models found.`
- Failure: `Connection failed` / show actionable provider response summary without exposing credentials
- Partial: `Connected · model discovery unavailable` / explain that validation succeeded but catalog lookup did not

Discovered models appear as compact rows with model ID, provider, plan badge, context window only when known, and availability state. Keep model IDs copyable. Search/filter by provider, plan, and availability. Never invent unavailable model metadata.

### 3. Unified API key and agent merge hub

**Page heading:** `Unified API`  
**Supporting line:** `Use one OpenAI-compatible endpoint across your connected providers.`

Top connection panel contains:

- Unified key masked as `sk-tl-••••••••••••` after creation; show full key once at generation with a clear copy control and warning that it cannot be viewed again.
- Primary action `Generate unified key` when absent; `Rotate key` when present, with a confirmation dialog that names the effect and offers `Cancel` / `Rotate key`.
- Base URL and copy control. Local default: `http://localhost:3000/v1`. Hosted value comes from the actual deployment URL; never hard-code an example as if live.
- Key state and creation/rotation timestamp if supported by data.

**Model catalog:** searchable, filterable table or list with model ID, provider, plan badge, status, and any known context details. Include a one-click copy affordance on model IDs and a clear empty state when no connected provider has exposed models.

**Routing strategy selector:**

- `Free-first fallback` — try eligible free models first, then fall back according to configured availability.
- `Cost saver` — prefer the lowest configured cost among eligible models; if price metadata is absent, do not claim an actual cheapest route.
- `Manual model` — use the selected model and show a required model picker.

Keep the selected strategy visible in a summary sentence. Surface fallback rules and exclusions in an expandable `How routing works` explanation. Show the selected provider/model in request logs so behavior can be traced.

**Integration tabs:** OpenBot, OpenCode, Cursor / Cline, cURL / Python. Each tab offers a copy-ready minimal snippet with placeholder markers for the unified key and base URL. Snippets must use the actual selected model ID or an explicitly labeled example model. Do not imply a tool reads a universal config file unless that location is verified for that integration. Include a concise note on where to paste configuration and link to the app's own help only when available.

Example generic OpenAI-compatible variables (illustrative until wired to real app config):

```text
Base URL: http://localhost:3000/v1
API key: <your TokenLoom unified key>
Model: <model ID from your TokenLoom catalog>
```

### 4. Playground and request logs

**Page heading:** `Playground & Logs`  
**Supporting line:** `Try a request and inspect how TokenLoom routed it.`

Use a two-panel desktop layout: request composer at left (about 40%), response and request metadata at right (about 60%). Stack panels on narrow screens. Composer controls: model selector, system instruction, message input, optional temperature only if supported, `Send request`, and `Clear`. Keep a visible environment badge and note that sending uses the selected connected provider and may incur provider charges.

Response panel has distinct loading, success, and error states. On success show response content, resolved model/provider, prompt/completion/total tokens when returned, latency, and a request ID when available. Use copy controls for response and request ID. On failure, show a human-readable message and expandable safe diagnostic details; redact authorization headers, keys, and sensitive prompt content in operational logs.

Recent logs table: time, model requested, model/provider used, status, tokens, latency. Include filters for status/provider and a request detail view. On mobile, rows become stacked summaries with details opened on tap. Empty state copy: `No requests yet. Send a test request to see routing and usage details here.`

### 5. Install locally and open-source section

**Page heading:** `Install locally`  
**Supporting line:** `Run TokenLoom on your machine and connect your own provider API credentials.`

Show one verified one-command setup in a prominent code block with a copy button. The actual command, required runtime version, repository URL, and source/release links must be confirmed by the implementation owner before publishing; the design must not fabricate them. Include prerequisites, expected local address, start/stop guidance, and a short troubleshooting link/section.

Required credential note, displayed before setup completion and beside provider key entry:

`ChatGPT Plus, Claude Pro, Gemini Advanced, and similar consumer chat subscriptions do not automatically provide API access. TokenLoom needs API credentials from each provider, and provider API usage may be billed separately under that provider’s terms.`

If a provider offers a separate developer free tier or credits, explain that those depend on the provider's current account terms. Avoid promises of free or unlimited usage.

## Visual system

### Brand and layout

Use a precise, calm control-plane aesthetic: neutral canvas, crisp one-pixel borders, compact navigation, strong type hierarchy, and restrained accent color. Make the product feel designed for frequent operational use rather than a marketing landing page. Use original component styling; inspiration is limited to general qualities like clarity and density.

- Desktop content max width: 1440 px; page side padding 32 px at 1280+.
- Main sidebar: 232 px expanded; collapsible to icon rail around 64 px, with accessible labels/tooltips.
- Tablet side padding: 24 px. Mobile: 16 px, no fixed-width content.
- Base spacing scale: 4, 8, 12, 16, 24, 32, 48 px.
- Card radius: 10 px; controls radius: 7 px; avoid pill-shaped surfaces except badges and segmented controls.
- Border width: 1 px. Shadows only for menus, dialogs, and elevated overlays.

### Color tokens

Use CSS variables so light/dark themes share the same component semantics. Values below are initial product tokens and should be checked for contrast during implementation.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--canvas` | `#F7F8FA` | `#0B0D10` | App background |
| `--surface` | `#FFFFFF` | `#12161B` | Cards, panels |
| `--surface-raised` | `#FFFFFF` | `#181E25` | Menus, raised surfaces |
| `--text` | `#171A1F` | `#F1F4F7` | Primary text |
| `--text-muted` | `#606975` | `#A2ACB8` | Supporting text |
| `--border` | `#E1E5EA` | `#29313A` | Dividers, outlines |
| `--accent` | `#5B5CE2` | `#8B8CFF` | Primary actions, focus |
| `--accent-hover` | `#494AC7` | `#A5A6FF` | Hover/active accent |
| `--success` | `#137A52` | `#48C78E` | Connected, healthy |
| `--warning` | `#9A5A00` | `#F1B84B` | Attention, limits |
| `--danger` | `#B42332` | `#FF6B78` | Errors, destructive actions |
| `--free-bg` | `#EAF7F0` | `#123126` | Free badge background |
| `--free-text` | `#14633F` | `#75D8A4` | Free badge text |
| `--paid-bg` | `#F0EEFF` | `#292448` | Paid badge background |
| `--paid-text` | `#5140A5` | `#B8AEFF` | Paid badge text |
| `--local-bg` | `#EAF3FF` | `#172B43` | Local badge background |
| `--local-text` | `#245A96` | `#8DC2FF` | Local badge text |

Keep statuses distinguishable in grayscale using label text, icon shape, and border. The accent is reserved for actions, links, selected navigation, and chart focus. Charts should use a color-blind-safe palette with stable provider colors across screens.

### Typography

- UI/body: `Inter` or the app's existing sans-serif, with system fallback.
- Code, model IDs, URLs, and key fragments: `ui-monospace`, `SFMono-Regular`, `Consolas`, monospace.
- Page title: 24 px / 32 px, weight 650–700.
- Section heading: 16 px / 24 px, weight 600.
- Body: 14 px / 20 px, weight 400–500.
- Metadata/table labels: 12 px / 16 px, weight 500; preserve readable contrast.
- KPI value: 26–30 px / 34 px, weight 650; use tabular numerals.
- Avoid all-caps labels except very short status micro-labels.

## Component breakdown

- **App shell:** sidebar, top bar, workspace/environment selector, theme toggle, responsive navigation drawer.
- **Status primitives:** demo/live badge, health indicator, Free/Paid/Local badge, connection-state badge. Always include visible text.
- **Buttons:** primary, secondary, quiet, destructive; consistent focus, disabled, loading, and pressed states.
- **Provider card:** provider identity, plan, connection state, base URL, masked key field, test action, model count/list.
- **Secret field:** masked input, reveal while editing, copy only when value is newly generated, accessible label and helper copy.
- **Metric card:** label, value, period, contextual change only when backed by data, optional mini trend.
- **Usage chart:** accessible title and textual summary, legend, range switcher, empty/loading/error states.
- **Data table:** semantic headers, sortable labels, row actions, responsive card alternative.
- **Model row:** model ID, provider, type, availability, copy affordance.
- **Routing selector:** radio-card or segmented choice with plain-language description and selected state.
- **Code block:** syntax-highlighted optional, horizontally scrollable, copy button with `Copied` confirmation.
- **Toast/alert:** short confirmation or actionable error; do not rely on transient toast for important credential warnings.
- **Dialog:** key rotation, destructive confirmation, and provider-specific action; focus trapped and restored.
- **Skeletons:** match final content geometry; do not use for errors or empty results.

## Responsive behavior

- At 1100 px and above: expanded sidebar; provider grid 3 columns; overview KPI row 4 columns; chart/table full width.
- From 720–1099 px: collapsible sidebar or icon rail; provider grid 2 columns; KPI cards 2 columns; API panels wrap; maintain full table information where feasible.
- Below 720 px: navigation drawer; single-column cards; KPI cards one or two columns depending on available width; tables become labeled stacked rows; playground panels stack; dialogs fit viewport with internal scroll.
- Keep primary page actions visible near the page heading, but allow wrapping. Avoid horizontal page scrolling; code samples may scroll within their own container.
- Touch targets should be at least 44×44 px. Use sticky headers only where they do not obscure focused content or mobile keyboards.
- Chart summaries and table data must remain available without hover. Respect reduced-motion preferences.

## Accessibility and interaction requirements

- Target WCAG 2.2 AA contrast for text, controls, borders needed to identify controls, and focus indicators. Verify token combinations before shipping.
- Full keyboard operation with visible focus; logical tab order; Escape closes overlays; focus returns to the initiating control.
- Use semantic headings, labels, form errors, table headers, and button names. Do not use placeholder text as the only label.
- Announce async connection tests, model discovery, copy confirmation, and request completion to assistive technology.
- Provide chart text summary and data table alternative. Do not encode status by color alone.
- Respect browser zoom and text resizing; content must reflow without loss at narrow widths.
- Errors identify the field or action and include a next step. Preserve entered non-secret configuration when validation fails.

## Exact copy guidelines

- Say **provider API key** for credentials and **unified key** for the TokenLoom-generated key.
- Say **Free**, **Paid**, and **Local** exactly for plan badges. Never use color alone to convey these categories.
- Say **tokens used** when describing token count; reserve **cost** or **spend** for actual price data.
- Say **Demo data** whenever values are synthetic. Say **Live data** only when values come from this running instance.
- Prefer `Connect provider`, `Test connection`, `Generate unified key`, `Rotate key`, `Copy base URL`, and `Send request` for action labels.
- Use sentence case. Keep messages direct and specific; avoid vague errors like `Something went wrong` without useful detail.
- Never claim a model, provider, price, context window, setup command, integration path, or capability unless the app has verified it.
- Do not promise that free tiers are unlimited or that consumer chat plans grant API access.

## Suggested build sequence

1. App shell, theme tokens, responsive navigation, status and badge primitives.
2. Provider cards and connection states, including empty/error states.
3. Unified API key panel, catalog, routing selector, and integration tabs.
4. Playground and logs.
5. Overview metrics, chart, and provider breakdown.
6. Local install information and verified setup copy.

## Acceptance checklist

- All five destinations are reachable from the app navigation and have clear page titles.
- Demo/live state is unambiguous on dashboard and in places that trigger provider requests.
- Provider cards distinguish Free/Paid/Local and represent success, testing, failure, and partial discovery.
- Unified key reveal, copy, and rotation follow the one-time display and confirmation rules.
- Routing options explain their behavior; request logs record the selected provider/model when available.
- Integration snippets use real configuration requirements or clearly marked placeholders.
- Empty, loading, success, and error states are specified for primary workflows.
- Mobile layouts preserve all actions and data without page-level horizontal scrolling.
- Contrast, keyboard focus, labels, announcements, and chart alternatives meet the accessibility requirements above.
- Install command, runtime requirements, repository location, and provider billing copy are verified before release.

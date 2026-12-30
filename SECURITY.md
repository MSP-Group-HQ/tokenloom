<p align="center">
  <img src="https://tokenloom.vercel.app/brand/logo.png" alt="TokenLoom" width="180" />
</p>

# Security Policy

Security is a core design priority for **TokenLoom** because it handles official AI provider API keys and issues unified gateway keys (`sk-tl-...`).

---

## Supported Versions

| Version | Supported | Notes |
|---|---|---|
| `0.1.x` (`main`) | Yes | Active MVP branch and latest local CLI release |

---

## Reporting a Vulnerability

Please do **not** report undisclosed security vulnerabilities in public GitHub Issues.

Instead, report vulnerabilities privately:
1. Open the **Security** tab on [sahilpatel-xyz/tokenloom](https://github.com/sahilpatel-xyz/tokenloom/security) and select **Advisories** -> **Report a vulnerability** (if Private Vulnerability Reporting is enabled).
2. If private advisories are unavailable, open a minimal issue asking for a private contact channel with **no exploit details or sensitive data**.

When reporting, please include:
- A clear description of the issue and affected file, CLI command, or API route (`/v1/*`, `/api/*`).
- Step-by-step reproduction instructions or a minimal proof of concept.
- Potential impact (for example: key exposure, auth bypass, or unintended network exposure).

We will review verified reports promptly, confirm reproduction, and coordinate a fix before public disclosure.

---

## Built-In Security Boundaries

TokenLoom enforces the following defaults in local and hosted modes:

- **Localhost binding by default:** `node bin/tokenloom.js start` binds to `127.0.0.1:3141`. Passing `--host 0.0.0.0` exposes the gateway on your local network and should only be used on trusted networks.
- **Hashed unified keys:** Unified keys (`sk-tl-...`) are generated with `crypto.randomBytes`, displayed once upon creation or rotation, and stored only as SHA-256 hashes in `~/.tokenloom/store.json`.
- **Restricted local store permissions:** `~/.tokenloom/store.json` is written atomically via temp-file rename using `0600` file permissions on POSIX systems.
- **Metadata-focused logging:** TokenLoom does not store full request prompts or successful completion payloads; usage events and operational request logs record timestamps, provider/tier details, requested and resolved model IDs, token counts, latency, status codes, and credential-redacted upstream error summaries (capped at 320 characters, which may include text echoed by an upstream error response).
- **Credential redaction:** Upstream error responses (`401`, `429`, etc.) surface status codes without silent cross-provider fallbacks and redact API credentials.
- **Stateless hosted mode:** On Vercel (`VERCEL=1` or `TOKENLOOM_STATELESS=1`), TokenLoom does not read or write `~/.tokenloom/store.json`. Bring-your-own keys in the browser Playground stay in browser `localStorage`.
- **Official APIs only:** TokenLoom does not scrape or extract session cookies from consumer web plans (ChatGPT Plus, Claude Pro, Gemini Advanced).

---

## Contributor Security Checklist

- Never commit `.env*`, API keys, `.tokenloom/`, or `store.json`.
- Run `npm run typecheck`, `npm run lint`, and `npm test` before submitting security-related changes.
- Keep credential redaction tests passing in `tests/`.

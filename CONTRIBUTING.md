<p align="center">
  <img src="https://tokenloom.vercel.app/brand/logo.png" alt="TokenLoom" width="180" />
</p>

# Contributing to TokenLoom

Thank you for helping improve **TokenLoom**! Whether you are fixing a bug, adding support for an OpenAI-compatible provider, improving the CLI, or refining docs, contributions are welcome.

---

## Project Principles & Boundaries

Before opening a pull request, please keep these rules in mind:

1. **Official APIs and local servers only:** TokenLoom connects exclusively through official provider API keys and local OpenAI-compatible endpoints (such as Ollama and LM Studio). Contributions that rely on consumer web-chat cookies or subscription bypassing will not be accepted.
2. **Respect dual runtime modes:** Changes must work cleanly in both **Local Mode** (`~/.tokenloom/store.json`) and **Vercel Stateless Mode** (`VERCEL=1` or `TOKENLOOM_STATELESS=1`).
3. **Privacy first:** Never log or store prompt/response payloads or plaintext `sk-tl-...` unified keys.
4. **No secrets in commits:** Double-check that `.env*`, `.tokenloom/`, and `store.json` are never committed.

---

## Local Development Setup

**Requirements:** Node.js `20+` and `npm`.

```bash
git clone https://github.com/sahilpatel-xyz/tokenloom.git
cd tokenloom
npm install
```

Run in development mode:

```bash
npm run dev
```

Or build and start the local CLI gateway (`127.0.0.1:3141`):

```bash
npm run build
node bin/tokenloom.js start
```

---

## Verification Checks

Run all checks locally before opening a pull request:

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

---

## Submitting a Pull Request

1. Fork the repository and create a focused branch from `main` (for example: `fix/provider-timeout` or `docs/ollama-setup`).
2. Keep changes scoped to one issue or feature.
3. Add or update unit tests in `tests/` for gateway routing, key hashing, or store behavior changes.
4. If you add a new provider, update the **Supported Providers & Tiers** table in [README.md](./README.md) with its default tier (`free`, `paid`, or `local`) and official Base URL.
5. Open a Pull Request explaining **what** changed, **why**, and the checks you ran.

---

## Reporting Bugs or Suggesting Ideas

- Check existing [GitHub Issues](https://github.com/sahilpatel-xyz/tokenloom/issues) first to avoid duplicates.
- For security vulnerabilities, follow [SECURITY.md](./SECURITY.md) instead of opening a public issue.
- Please keep all discussions constructive and respectful.

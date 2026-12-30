# Agent & Maintainer Workflow

TokenLoom is maintained by [Sahil Patel](https://github.com/sahilpatel-xyz) with help from his OpenBot team and open-source contributors under the [MSP Group](https://github.com/MSP-Group-HQ) organization.

This guide explains how agents and humans move work from issue to merge without stepping on each other. Read [CONTRIBUTING.md](./CONTRIBUTING.md) for project principles, local setup, and required checks.

## Ground rules

- **`main` is release-ready.** Never push directly to `main`, force-push it, or rewrite shared history.
- **Work from an assigned issue.** Keep the change inside that issue's scope. If the scope grows, open a new issue or ask Sahil before continuing.
- **One agent per branch.** Do not push to another agent's branch unless Sahil or the branch owner asks you to.
- **No secrets in public.** Never put API keys, tokens, cookies, `.env` contents, or private credentials in files, commits, issues, pull requests, comments, or logs.
- **Sahil decides product work.** Agents may research, document, test, review, and prepare proposals. Do not make product code or design changes unless Sahil has asked for that specific project.
- **No admin actions without approval.** Do not publish releases, change organization settings, install apps, transfer repositories, or delete repositories without Sahil's explicit approval for that action.
- **Be accurate.** State what was tested and observed. Mark unverified claims as unverified.

## Labels

| Label | Meaning |
| --- | --- |
| `agent:ready` | Scoped and ready for an agent to pick up. |
| `agent:working` | An agent has claimed the task and is working on a branch. |
| `agent:review` | A pull request is open and ready for QA review. |
| `needs:human` | Waiting on a decision or approval from Sahil. |
| `blocked` | Cannot proceed until a named dependency is resolved. |

Move the label as the task moves. When a task is blocked, add a comment naming the blocker and the decision needed.

## Standard workflow

1. **Claim and plan.** Comment on the issue with your plan, acceptance criteria, and intended branch name. Move it to `agent:working`.
2. **Branch from `main`.** Use `agent/<short-slug>`, `fix/<short-slug>`, `docs/<short-slug>`, or `chore/<short-slug>`.
3. **Keep commits focused.** One logical change per commit. Follow the existing code and documentation style.
4. **Run checks locally.** Record the actual results in the pull request.
   - Every change: `npm test` and `npm run typecheck`.
   - App, UI, or API changes: also `npm run lint` and `npm run build`.
   - Docs-only changes: verify commands and links against the repository; run `npm test` if you touched any code sample that is exercised by tests.
5. **Open a pull request.** Fill in the pull request template. Mark it as a draft until checks pass. Move the issue to `agent:review`.
6. **Pass QA before asking Sahil.** Independent QA checks the acceptance criteria, diff, and evidence. The QA result is `PASS`, `FAIL`, or `BLOCKED` with concrete evidence.
7. **Human approval.** A passing PR moves to `needs:human`. Sahil approves and merges, or explicitly delegates the merge for that PR. Agents do not self-approve or merge by default.
8. **Close out.** Confirm the merge and post-merge state, then close the issue. Note any follow-up work as separate issues.

## QA gate

QA happens before work is shown to Sahil as ready. A reviewer checks:

- The diff solves the linked issue and nothing unrelated.
- Required checks pass, and the PR lists the commands and results.
- No secrets, private paths, credentials, or personal data were added.
- User-facing claims match real behavior; limitations are stated plainly.
- UI changes include screenshots or a short recording at relevant viewport sizes when applicable.
- Documentation stays consistent with behavior and the current repository location (`MSP-Group-HQ/tokenloom`).

## TokenLoom boundaries to preserve

These are non-negotiable product and security constraints from [CONTRIBUTING.md](./CONTRIBUTING.md):

- Official provider APIs and local OpenAI-compatible endpoints only; no consumer web-chat cookies or subscription bypassing.
- Both Local Mode (`~/.tokenloom/store.json`) and Vercel Stateless Mode (`VERCEL=1` or `TOKENLOOM_STATELESS=1`) must keep working.
- Never log or store full prompts, successful completion payloads, or plaintext unified keys. Keep upstream error summaries credential-redacted and capped as documented.
- Never silently fall back when a request names an explicit `providerId/modelId`.
- Security reports go through [SECURITY.md](./SECURITY.md), not public issues.

## Definition of done

- Acceptance criteria in the linked issue are met.
- Required checks pass and evidence is in the pull request.
- Independent QA has recorded `PASS`.
- Sahil has approved, and the pull request is merged into `main`.
- Follow-up work is captured as separate issues.

# Codex Parallel Execution Plan (P0–P1) + Owner Split

**Date:** 2026-06-05
**Source of truth for scope:** `docs/APP_AUDIT_REPORT.md` (§8 priorities).

This plan splits launch-critical work so multiple agents run in parallel without colliding.
- **Codex** implements **P0 + P1** (Prompts 1–6 below).
- **Claude** implements **P2 + P3** (product gaps + hardening/hygiene).

Each work unit is scoped to a distinct directory and runs on its own branch (or git worktree).

---

## Ownership map

| # | Phase | Work unit | Branch | Owns (may modify) |
|---|---|---|---|---|
| 1 | P0 | Real Email + SMS providers (Push behind flag) | `codex/p0-messaging` | `apps/api/src/modules/{email,sms,push,notifications}`, `apps/api/src/config` |
| 2 | P0 | Payment live completion + sandbox smoke | `codex/p0-payments` | `apps/api/src/modules/payments/**`, `scripts/payments-*` |
| 3 | P0 | G5-C live certification harness | `codex/p0-cert` | `scripts/cert-*`, `docker-compose.certification.yml`, `infrastructure/**`, `docs/**` |
| 4 | P1 | Storage live (R2/S3) + scan worker | `codex/p1-storage` | `apps/api/src/modules/{storage,media}/**`, `scripts/storage-*` |
| 5 | P1 | LiveKit real-client room flow (backend) | `codex/p1-livekit` | `apps/api/src/modules/livekit/**` (+ minimal additive `rooms` touchpoint) |
| 6 | P1 | Mobile router + wire Auth/Wallet/Tipping/Consultation-escrow | `codex/p1-mobile` | `apps/mobile/**` only |
| — | P2 | District mobile experiences, end-to-end commerce, subscriptions/payouts, OpenSearch | `claude/p2-*` | (Claude) `apps/mobile/lib/features/{Vively,...}`, `apps/api/src/modules/{storefronts,subscriptions,creator-economy,search}` |
| — | P3 | RBAC, HIPAA privacy, CI/CD+E2E, dedupe modules, Flutter test-hang + analyze fix | `claude/p3-*` | (Claude) `apps/api/src/modules/{roles,privacy}`, `apps/mobile/lib/core/widgets/lifenest_primitives.dart`, `apps/mobile/analysis_options.yaml`, `.github/**` |

---

## Shared-file rules (prevents merge pain)

Only two backend files are touched by more than one prompt:
- **`apps/api/src/app.module.ts`** — each backend prompt may ONLY append its own module import/registration; never reorder or remove existing entries.
- **`.env.example`** — each prompt appends its own clearly-labelled section with PLACEHOLDER values only.

Both are append-only, so conflicts are one-line 3-way merges.

**Hard separation to avoid Claude↔Codex collision:**
- Prompt 6 (mobile) must **not** edit `apps/mobile/lib/core/widgets/lifenest_primitives.dart` or add `analysis_options.yaml` — those belong to Claude/P3 (#13). Prompt 6 instead wraps its new widget tests in `MediaQuery(data: const MediaQueryData(disableAnimations: true), …)` to dodge the known `pumpAndSettle` hang.
- Claude/P2 does not touch payments/wallet/escrow/livekit/storage internals while Codex P0–P1 are open.

---

## Merge order

Merge to `main`/`develop` in this order, resolving the trivial `app.module.ts` / `.env.example` appends as you go:

1. `codex/p0-messaging`
2. `codex/p0-payments`
3. `codex/p1-storage`
4. `codex/p1-livekit`
5. `codex/p0-cert` (last of Codex — depends on the others being wired so the cert stack exercises them)
6. Then Claude branches `claude/p2-*`, `claude/p3-*`.

### Dependencies
- **6 (mobile)** consumes the LiveKit client contract from **5** and the existing payment/wallet endpoints. It can start immediately against existing APIs; only the LiveKit-join screen needs **5** merged first.
- **3 (cert)** should run its passing suite after 1/2/4/5 are merged so the live drills cover the now-real messaging/payments/storage/livekit paths.
- **3** may not edit `apps/**` app logic; if a drill needs an app-code change it must STOP and document it in `## NOTES` for a follow-up.

---

## Universal guardrails (apply to every prompt)

- No secrets/keys committed — read all credentials from env; `.env.example` gets placeholders only.
- Sandbox/staging/local only — no production targets, no real money, no destructive host commands.
- Do not edit existing Prisma migrations — add ONE new timestamped migration under `apps/api/src/database/prisma/migrations` if schema must change, then `prisma generate`.
- Changes additive and config-gated; default dev config must run without live third-party credentials.
- Do not modify modules outside the prompt's scope; call other modules only through their existing public APIs.
- Do not use `git add .` — stage explicit paths; commit to the prompt's named branch.
- On ambiguity: pick the conventional option, proceed, and record it under a `## NOTES` section — do not block.

---

## Per-unit acceptance gates

| # | Must pass before "done" |
|---|---|
| 1 | `npm --workspace apps/api run typecheck`; `npm run check:api:direct`; new provider tests (success / retryable / permanent fail / queue routing). |
| 2 | typecheck; `check:api:direct`; refund/reversal + signature + dup-suppression tests; `node scripts/payments-sandbox-smoke.mjs` exits 0 (sandbox creds). |
| 3 | Cert stack boots; all health probes healthy; G5-C orchestrator = 0 blocked / 0 failed; `docs/THREAD_G5C_LIVE_CERTIFICATION_REPORT.md` marked CERTIFIED. |
| 4 | typecheck; `check:api:direct`; HEAD-verify / limit / quarantine / access-denial tests; `node scripts/storage-smoke.mjs` exits 0. |
| 5 | typecheck; `check:api:direct`; mocked-LiveKit tests (consent success/deny fail-closed, token expiry, reconnect, room end, provider-unavailable). |
| 6 | `flutter analyze --no-pub` no NEW issues in touched files; new widget tests pass; existing goldens/shells unchanged; `## NOTES` lists live-wired vs still-shell screens. |

---

## Full prompts
The complete one-click prompts (with embedded guardrails) were delivered in the working
session. Each maps 1:1 to the branches above. Keep this file as the coordination reference;
keep the prompts as the implementation spec.

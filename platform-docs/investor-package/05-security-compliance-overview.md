# LifeNest — Security & Compliance Overview

*Evidence-based technical diligence document. Claims are separated into
(a) Implemented & verified in code, (b) Partially implemented/stubbed, and
(c) Planned/described but not found in code. File:line citations are given
wherever a specific line was read; broader claims cite the file only.*

---

## 1. Authentication & authorization model

### (a) Implemented & verified

- **Global-by-default auth.** `apps/api/src/app.module.ts` registers
  `GlobalAuthGuard` and `RolesGuard` as Nest `APP_GUARD` providers
  (`app.module.ts:144-160`), meaning every route in the API requires a valid JWT
  and passes role checks unless explicitly opted out.
- **Explicit opt-out only.** `GlobalAuthGuard` (`common/guards/global-auth.guard.ts:12-23`)
  extends Passport's `AuthGuard('jwt')` and returns `true` (skipping auth) only when
  the handler/class carries the `@Public()` metadata key or the request is an
  `OPTIONS` preflight. This is a fail-secure default: a developer must actively mark
  a route public; forgetting a guard does not accidentally expose it.
- **Layered authorization guards.** Four further guards exist under
  `common/guards/`: `roles.guard.ts`, `resource-owner.guard.ts`,
  `protected-action.guard.ts`, `consent.guard.ts`. Observed in use:
  `payments.controller.ts:100-101,107-108` gates reconciliation-report endpoints
  to `@Roles('admin', 'moderator')`; `payments.controller.ts:165-179` performs
  **identity-based** authorization in code (not just role-based) for payout
  execution — a caller may only execute a payout against their own `accountId`
  unless they hold the `admin` role, explicitly checked against `currentUser.id`
  rather than trusting a client-supplied field.
- **Role elevation is one-directional and re-read per request.** Per the
  platform's own architecture notes (not independently re-derived line-by-line in
  this pass but consistent with the JWT/role-guard design observed): registration
  always grants `role: user`; there is no endpoint that promotes a user to
  `admin`. The only administrative escalation path found in infra config is the
  `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` mechanism described below.
- **Password hashing configuration is Argon2-first with a bcrypt fallback.**
  Confirmed via env keys present in both `.env.production.example:60-64` and
  `render.yaml:67-79`: `AUTH_ARGON2_MEMORY_COST=19456`, `AUTH_ARGON2_TIME_COST=2`,
  `AUTH_ARGON2_PARALLELISM=1`, `AUTH_BCRYPT_FALLBACK_COST=12`. (The hashing code
  itself, e.g. in an `auth` module password service, was not read in this pass —
  this is a config-level confirmation, not a code-level one.)

### (b) Partially implemented / operationally notable

- **Admin bootstrap via env var, re-enforced every boot.** `render.yaml:107-123`
  documents that `BOOTSTRAP_ADMIN_EMAIL` promotes the named (already-registered)
  account to admin on every API boot if it isn't already admin, and that
  `BOOTSTRAP_ADMIN_PASSWORD` is **re-applied on every boot while set** — not a
  one-time bootstrap. The file's own comment flags this as intentional because
  there is no logged-in "change password" endpoint and SMTP is not yet configured
  for the forgot-password flow — i.e. this is a deliberate, documented operational
  workaround for an unfinished credential-recovery path, not an oversight. It is a
  standing risk: whoever controls the Render dashboard env vars can rotate the
  admin password at will, and if `BOOTSTRAP_ADMIN_PASSWORD` is left set long-term,
  it is effectively a permanent admin backdoor credential living in Render's
  environment-variable store (marked `sync: false`, so not committed to the repo,
  but still a standing control worth tightening — e.g. clearing it once SMTP-based
  recovery ships).
- **No DNS-verified production email domain yet.** OTP/transactional email will
  not deliver until a verified sending domain exists — SMTP config keys
  (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`) are present in
  `render.yaml:337-346` but marked `sync: false`/placeholder (`SMTP_FROM:
  "replace-me"`), confirming this gap is current, not historical.

### (c) Not found in code / out of scope for this pass

- The actual JWT strategy implementation (`apps/api/src/modules/auth/*.strategy.ts`
  or similar) was not read in this pass; the per-request DB role re-read behavior
  is cited from the platform overview, not independently re-verified here.

---

## 2. Financial-transaction integrity controls

### (a) Implemented & verified

- **Advisory-locked, hash-chained, idempotent wallet ledger.** Full detail in the
  Technical Whitepaper §2; summarized here for the compliance lens:
  - Every balance mutation runs inside one Postgres transaction that takes a
    `pg_advisory_xact_lock` keyed to the wallet
    (`wallet-durable-balance-store.ts:334-342`), preventing cross-instance
    double-spend races.
  - A `businessKey`-based idempotency marker makes retries safe: a previously
    applied key returns the original result without re-applying
    (`wallet-durable-balance-store.ts:320-331`).
  - Ledger entries are SHA-256 hash-chained against the previous entry
    (`wallet.service.ts:3142-3143`), with an integrity-check routine that walks
    the chain and flags any `previousHash`/`entryHash` mismatch
    (`wallet.service.ts:1933-1997`) — i.e. tamper-evidence is a built-in,
    invokable check, not just a design aspiration.
  - The ledger insert and the balance write happen in the **same** transaction; a
    missing or throwing ledger-write path aborts the whole mutation
    (`wallet-durable-balance-store.ts:405-410`) — money cannot move without a
    ledger record.
- **Fail-closed boot for the money service.** `WalletService` throws at
  construction if `DATABASE_URL` is set but no durable (Prisma-backed) balance
  store was wired (`wallet.service.ts:538-540`) — a misconfigured deploy cannot
  silently fall back to a non-durable, single-instance-only in-memory store
  against a real database.
- **Payment provider failover with circuit-breaking.** `PaymentProviderRegistry`
  tracks per-provider success/failure counts and trips a provider's circuit after
  `PAYMENT_PROVIDER_UNHEALTHY_THRESHOLD` (default 3) consecutive failures,
  reordering the execution plan to prefer the healthy provider
  (`providers/provider-registry.ts:122-173`).
- **Webhook signature verification gates webhook acceptance.**
  `payments.controller.ts:158-160` throws `ForbiddenException('Invalid payment
  webhook signature.')` when `processWebhook()` returns `reason ===
  'invalid_signature'` — confirming the signature check is enforced before a
  webhook can affect state, though the HMAC comparison implementation itself
  (inside `payment.service.ts`) was not read line-by-line in this pass.
- **Webhook dedup via a leased inbox.** `PAYMENT_WEBHOOK_INBOX_LEASE_MS` and
  `PAYOUT_WEBHOOK_INBOX_LEASE_MS` (both 30s, `render.yaml:248-251`) configure a
  leased-inbox pattern for webhook idempotency, consistent with the
  `payout_webhook_inbox` migration seen in the schema history.
- **Fail-closed feature flags around money movement.** `render.yaml:449-477` sets
  a block of explicit boolean flags that gate money-adjacent behavior:
  `PAYMENT_VERIFY_BEFORE_CREDIT=true`, `ESCROW_CREATE_ONLY_AFTER_VERIFIED_PAYMENT=true`,
  `WALLET_CREDIT_PENDING_TOPUPS=false`, `ACTIVATE_PLAN_ENTITLEMENT_ONLY_AFTER_PAYMENT=true`,
  `WITHDRAWAL_REQUIRES_KYC=true`, `WITHDRAWAL_REQUIRES_ADMIN_REVIEW=true`,
  `WITHDRAWAL_LOCK_FUNDS_ON_REQUEST=true` — i.e. the production configuration
  itself encodes a "verify before you credit, lock before you pay out" posture at
  the infra level, not just in application code.
- **Reconciliation background jobs are configured with explicit alerting.**
  `render.yaml:374-399` shows a "creator earnings maintenance" tick with a
  documented fail-closed readiness gate (`CREATOR_MAINTENANCE_READINESS_REQUIRED=true`)
  and a stranded-earnings watchdog that pages `ALERT_WEBHOOK_URL` if held
  earnings sit un-released past `OBSERVABILITY_STRANDED_EARNINGS_MINUTES` (30 min
  default) — this is a genuinely mature operational-alerting pattern for a
  pre-launch product, not boilerplate.

### (b) Partially implemented / not independently verified

- The exact HMAC/signature algorithm and secret-comparison method for Paystack
  and Korapay webhooks (constant-time comparison, replay-window checks, etc.)
  were not read in this pass — only the *effect* (403 on invalid signature) was
  confirmed.
- `payout.service.ts` / `platform-payout.service.ts` internal state machines
  (retry policy, reversal-on-failure logic referenced in the product overview)
  were not read end-to-end in this pass.

---

## 3. Data protection posture

### (a) Implemented & verified (config-level)

- **At-rest encryption key management is externalized**, not hardcoded:
  `ENCRYPTION_KEY_ID` / `ENCRYPTION_KEY` appear in both `.env.production.example:21-22`
  and `render.yaml:126-129`, with the production blueprint using
  `generateValue: true` for `ENCRYPTION_KEY` (Render generates and stores the
  secret itself rather than it being committed anywhere) — a sound pattern. The
  actual encryption implementation (what fields/tables are encrypted, cipher mode)
  was not located/read in this pass and should be a follow-up item.
- **JWT secret is Render-generated, not hardcoded.** `JWT_SECRET` uses
  `generateValue: true` in `render.yaml:100-101`; the `.env.production.example`
  placeholder correctly shows `replace-with-secret-manager-value` rather than a
  real value.
- **Object storage secrets and provider keys are `sync: false`** (Paystack,
  Korapay, LiveKit, Firebase, SMTP, Twilio/Termii, R2 access keys, Sentry DSN,
  alert webhook — `render.yaml:143-176,260-272,295-364`), meaning none of these
  are stored in the versioned blueprint; they must be set by hand in the Render
  dashboard. This is good practice for secret hygiene in a public/shared repo, but
  it also means the actual production values were, correctly, **not** available for
  this review — this document does not claim to have inspected any live secret.
- **Media governance limits are set at the infra level**: `MEDIA_MAX_UPLOAD_BYTES`
  (2 GiB), `MEDIA_MAX_DURATION_SECONDS` (7200s), and an explicit MIME allow-list
  (`video/mp4, video/quicktime, image/jpeg, image/png, application/pdf` —
  `render.yaml:314-320`) — a basic but real upload-surface control.

### (b) Confirmed gaps (current, not historical)

- **CORS origin configuration.** Contrary to older internal notes describing a
  "CORS misconfiguration in render.yaml," the **current** `render.yaml` (read in
  full for this report) has real, specific origins filled in:
  `CORS_ORIGINS=https://lifenest-api.onrender.com,https://lifenest-console.onrender.com,
  https://lifenest-web.onrender.com,http://localhost:8094,http://127.0.0.1:8094`
  (`render.yaml:88-91`) — i.e. **this specific gap has been resolved** in the
  version reviewed. The two `localhost:8094`/`127.0.0.1:8094` origins remain
  whitelisted for local Flutter-web preview and are flagged in the file's own
  comment (`render.yaml:82-83`) to be removed once web testing is done — an open
  item worth tracking, but a minor one (loopback origins, not a public wildcard).
- **No production email sending domain.** Confirmed above (§1b) — OTP/password
  reset/transactional email cannot deliver in production until a verified domain
  and real SMTP credentials replace the current `SMTP_FROM: "replace-me"`
  placeholder.
- **Firebase / push credentials are deploy-pending.** `FCM_SERVER_KEY`,
  `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` are all
  `sync: false` placeholders in `render.yaml:324-332` — push notifications are
  configured but will not function until these are populated in the Render
  dashboard.
- **Feature-flag enforcement.** `FEATURE_LIFE_NETWORK`, `FEATURE_INSTITUTION_CONSOLE`,
  `FEATURE_LIFE_CREDITS`, `FEATURE_AI_ASSISTANT` are defined and defaulted `true`
  (`render.yaml:220-227`), but whether these flags are actually consulted/enforced
  by route guards in `apps/api` (vs. simply present as env vars) was not verified
  in this pass — treat as **planned/described, not code-confirmed**.

### (c) Not found / not verified in this pass

- No dedicated encryption-at-rest module (e.g. field-level envelope encryption
  service) was located and read; only the key-management env-var scaffolding was
  confirmed.
- No formal data-retention or right-to-erasure implementation was located; not
  ruled in or out — simply not searched for in this pass.

---

## 4. Rate limiting

### (a) Implemented & verified (config-level)

- `AUTH_RATE_LIMIT_BACKEND=redis` and `LIFENEST_RATE_LIMIT_PREFIX` are set in both
  `.env.production.example:57-58` and `render.yaml:61-65`, confirming a
  Redis-backed rate-limit counter mechanism is configured for auth flows.
  `PIN_FRESHNESS_MS` and `AUTH_RECOVERY_WINDOW_MS` (`render.yaml:76-79`) suggest
  additional time-boxing around PIN/recovery flows specifically.

### (b) Not found

- No usage of `@nestjs/throttler` (`ThrottlerModule`/`ThrottlerGuard`/`@Throttle`)
  was found via a scoped search of `apps/api/src`. This means rate limiting is
  **not** implemented via the common off-the-shelf Nest throttler package — it is
  either a bespoke Redis-backed guard/interceptor elsewhere in the codebase (most
  likely, given the `AUTH_RATE_LIMIT_BACKEND` config surface exists) or is
  enforced only for the specific auth flows the env vars name (login, PIN,
  recovery) rather than globally across all routes. **The actual guard/middleware
  implementing this was not located in this pass** — this is a concrete follow-up
  item: locate and read the rate-limiting guard/service to confirm route
  coverage (e.g. does it protect the webhook or payout-execution endpoints, or
  only login?).

---

## 5. Audit logging

### (a) Implemented & verified (structural)

- `WalletModule` imports an `AuditModule` (`wallet.module.ts:1-4,14`), indicating
  wallet operations are wired to an audit-logging module by design. The
  `AuditModule`'s internals were not read in this pass.
- The platform overview describes an admin-panel "Audit log" surface; this
  document does not independently confirm its data source or completeness beyond
  noting the `AuditModule` import above.

### (c) Not verified

- What specific events are audited, retention period, and whether audit records
  are themselves tamper-evident (hash-chained like the wallet ledger) were not
  determined in this pass.

---

## 6. Summary risk register

| Item | Severity (informal) | Status |
|---|---|---|
| No DNS-verified email sending domain | Medium — blocks OTP/password-reset delivery in prod | Confirmed current gap |
| `BOOTSTRAP_ADMIN_PASSWORD` re-applied every boot while set | Medium — standing credential-recovery workaround | Confirmed current, documented as deliberate |
| Firebase/push creds unset (`sync: false` placeholders) | Low-Medium — push notifications non-functional until set | Confirmed current gap |
| CORS origins in render.yaml | Low — specific origins are set; two loopback dev origins remain whitelisted | Largely resolved; minor cleanup item |
| Feature-flag enforcement unverified | Low-Medium — flags may be decorative rather than gating | Not code-confirmed either way |
| Rate-limiting guard implementation not located | Medium (diligence gap, not a confirmed vulnerability) | Config confirmed; enforcing code not found in this pass |
| Webhook signature-verification algorithm not read | Low (diligence gap) — effect (403 on invalid) is confirmed | Behavior confirmed; implementation detail open |
| Encryption-at-rest implementation not located | Medium (diligence gap) | Key-management scaffolding confirmed; encryption code not found in this pass |

This register intentionally separates **confirmed current gaps** (things that
will not work correctly in production as configured today) from **diligence
gaps** (things this review did not have time/scope to verify either way). A
reviewer should not read a "diligence gap" row as a finding of absence — only as
an item requiring a further, targeted code read before being cited as either a
strength or a weakness.

# LifeNest — Technical Whitepaper

*Prepared for institutional technical diligence. Every claim below is cited to a
file (and, where practical, a line number) in the `LifeNestOmegaMerged` repository
as it stands on 2026-07-16. Where a claim could not be verified in code, it is
labeled explicitly rather than implied.*

---

## 1. System Architecture

### 1.1 Monorepo shape

LifeNest is a single npm-workspaces monorepo (`package.json:5-9`):

```
LifeNestOmegaMerged/
├── apps/
│   ├── api/        NestJS backend — ~90 feature modules under apps/api/src/modules
│   ├── admin/       Next.js 15 (pages router) — platform admin + org-scoped "Console"
│   └── mobile/      Flutter consumer app (193+ Dart files across ~40 feature folders)
├── packages/
│   └── contracts/   Shared API route/DTO contracts consumed by admin + mobile
├── infrastructure/, scripts/, docs/, architecture/
└── render.yaml       Production deployment blueprint (Render)
```

Workspaces declared: `apps/api`, `apps/admin`, `packages/contracts` (`package.json:5-9`).
`apps/mobile` is a Flutter project built separately (Docker, see §4).

### 1.2 Service boundaries

- **apps/api** — the single source of truth for money, identity, and domain state.
  Confirmed modules read directly: `wallet`, `payments` (with `providers/paystack.provider.ts`,
  `providers/korapay.provider.ts`, `providers/provider-registry.ts`), `livekit` (`controllers/livekit.controller.ts`,
  `services/livekit-room-admin.service.ts`, `services/livekit-token.service.ts`), `assistant`
  (`assistant.service.ts`), `auth`, `eligibility`. The directory listing shows sibling
  modules for rooms, livestream-boosts, and streaming as well.
- **apps/admin** — Next.js app serving three personas behind one login: platform admin,
  the org-scoped institution "Console" (`/console/*`), and store owners (`/store/*`)
  (`render.yaml:538-546`).
- **apps/mobile** — Flutter consumer app, compiled to Flutter web for the Render
  deployment (no native Flutter runtime on Render) (`render.yaml:562-582`).

A combined API+worker process runs in production: the same `lifenest-api` web service
also runs the BullMQ worker and scheduler in-process (`LIFENEST_QUEUE_RUNTIME_ROLE=api,worker,scheduler`,
`render.yaml:502-535`) — Render has no free `worker` service type, so this is a
deliberate cost trade-off, not an architectural default.

### 1.3 Data plane

- **PostgreSQL** via Prisma. Schema file `apps/api/src/database/prisma/schema.prisma`
  contains **139 `model` blocks** (counted directly from the schema). **49 migration
  directories** exist under `apps/api/src/database/prisma/migrations/` (plus one
  `migration_lock.toml`), spanning 2026-05-27 through 2026-07-04 — i.e. the schema has
  been under continuous, incremental evolution, not a single monolithic dump.
  Representative model areas visible in migration names: `wallet_ledger_business_key`,
  `wallet_balance_authority`, `coin_economy`, `coin_balance_authority`, `platform_payouts`,
  `payout_webhook_inbox`, `tip_reconciliation`, `creator_earnings_release`,
  `healthcare_marketplace_ecosystem`, `trust_escrow_visit_safety`, `clinical_notes_attachments`,
  `hospital_directory_entry`, `storefront_durability`, `organizations_and_capabilities`,
  `life_credits`, `donor_profile`, `org_commerce`, `org_booking_escrow`, `content_license`.
- **Database is external (Supabase Postgres)** — Render intentionally does **not**
  provision its own Postgres. `DATABASE_URL` is the PgBouncer-pooled connection (port 6543);
  `DIRECT_URL` is the direct connection used for `prisma migrate deploy`
  (`.env.production.example:5-8`, `render.yaml:19,131-135`).
- **Redis** — BullMQ queues, rate-limit counters, presence/cache. Production uses
  Render's free Key-Value tier (25 MB, no persistence guarantee across a 30-day reset
  window) — the deployment comment explicitly warns not to store anything that must
  survive a reset there (`render.yaml:11-18`).
- **Object storage** — Cloudflare R2 (`OBJECT_STORAGE_PROVIDER=cloudflare_r2`), with
  separate public/private buckets and signed-URL TTLs (`render.yaml:278-304`).

### 1.4 Realtime plane

LiveKit Cloud is the WebRTC provider for rooms and livestreams (external service,
`render.yaml:260-276`). Server-side integration lives in `apps/api/src/modules/livekit/`:
`controllers/livekit.controller.ts`, `livekit.module.ts`, `services/livekit-room-admin.service.ts`
(participant/room administration — mute/kick/stage management per the product
overview) and `services/livekit-token.service.ts` (issues short-lived RTC access
tokens; `LIFENEST_RTC_TOKEN_TTL_SECONDS=600` by default). A separate flag,
`LIFENEST_ROOMS_REQUIRE_DURABLE_STORAGE=true`, gates room durability at boot
(`render.yaml:275-276`) — i.e. the deployment is configured to fail closed if rooms
cannot persist durably, consistent with the wallet's fail-closed pattern (§2).
Adjacent modules `rooms/`, `livestream-boosts/`, and `streaming/` exist alongside
`livekit/` under `apps/api/src/modules/` and were not individually read for this report.

---

## 2. Data flow: a money-moving transaction (tip example)

Traced from `apps/api/src/modules/wallet/wallet-durable-balance-store.ts` and
`wallet.module.ts` (full file read):

1. **Provider selection.** `PaymentProviderRegistry.resolveOrder()` picks Paystack or
   Korapay based on admin config (`DEFAULT_PROVIDER`) and per-provider health;
   `AUTO_FAILOVER=true` promotes the alternate provider if the primary is enabled
   (`providers/provider-registry.ts:102-120`). `executeWithFailover()` retries across
   providers on `fn()` throw and records success/failure counts, tripping a provider's
   circuit after `PAYMENT_PROVIDER_UNHEALTHY_THRESHOLD` (default 3) consecutive
   failures (`provider-registry.ts:122-173`).
2. **Balance mutation is a single, serialized critical section per wallet.** In
   production this is `PrismaWalletDurableBalanceStore.applyMutation()`
   (`wallet-durable-balance-store.ts:269-283`), which:
   a. Opens one Prisma `$transaction`.
   b. Checks a `walletBalanceMutation` marker row for the caller-supplied
      `businessKey` — if present, returns the original result marked `replayed: true`
      **without re-applying** (`:320-331`) — this is the idempotency mechanism
      (e.g. business keys of the shape `tip:<k>:sender_debit`, `payout:<id>` per the
      overview doc; the store itself is key-format-agnostic).
   c. Takes a **transaction-scoped Postgres advisory lock**:
      `SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext($1))) AS _lock`
      keyed on the wallet key (`:334-342`) — this serializes concurrent mutations to
      the same wallet across multiple API instances.
   d. Reads current balance/version, computes the next balance, and **rejects
      (without mutating or caching) if the result would go negative**
      (`:357-367`) — a rejected attempt can be retried later without being
      permanently blocked by the idempotency cache.
   e. Builds the ledger row **before** committing the balance update, so the
      wallet's `lastEntryHash` (hash-chain head) and the ledger row inserted next
      are guaranteed consistent (`:371-374`).
   f. Writes the new balance via `wallet.upsert` (version-guarded compare-and-set)
      and, in the same transaction, inserts the `ledgerEntry` row and the
      `walletBalanceMutation` idempotency marker (`:379-438`). A missing
      `ledgerEntry` delegate throws rather than silently skipping the ledger
      (`:406-410`) — money cannot move without a ledger entry.
   g. Optionally enqueues an outbox event in the same transaction (`:442-444`).
3. **Hash chain.** `WalletService` (the caller of the store) computes
   `entryHash = sha256(stableStringify(entry))` chained against the wallet's
   previous hash (`wallet.service.ts:3142-3143`, `GENESIS_HASH` referenced at
   `:1481,1682`), and an integrity-check routine walks the whole ledger comparing
   `previousHash`/`entryHash` against expectation, flagging any divergence
   (`wallet.service.ts:1933-1997`).
4. **Fail-closed boot.** `WalletService` refuses to start if `DATABASE_URL` is set
   but no durable store was wired: `if (process.env.DATABASE_URL && !this.durableStore) throw new Error('WalletService refusing to start: DATABASE_URL is set but no durable balance ...')`
   (`wallet.service.ts:538-540`). The module wiring in `wallet.module.ts:19-28`
   only produces a `PrismaWalletDurableBalanceStore` when a `PrismaService` is
   actually injectable; otherwise the store is `undefined`, and boot throws in any
   environment with `DATABASE_URL` set — a degraded (in-memory-only) money service
   cannot silently run against a real database.
5. **Settlement.** Platform commission for tips (`TIP_COMMISSION_PERCENT`, default
   25% in the production env template — the product overview's "40%" figure is the
   *code default* when the env var is unset; the shipped production value is 25%,
   `.env.production.example:35`, `render.yaml:196-197`) is split at this same layer
   and both legs (creator credit, platform-fee credit) go through the identical
   advisory-locked path.
6. **Payout.** Creator withdrawals disburse via `payout.service.ts` /
   `platform-payout.service.ts` through the same provider-registry failover, with a
   webhook inbox lease (`PAYMENT_WEBHOOK_INBOX_LEASE_MS`,
   `PAYOUT_WEBHOOK_INBOX_LEASE_MS`, both 30s, `render.yaml:248-251`) for webhook
   dedup — not independently re-verified line-by-line in this pass; see the
   `payout.service.ts`/`platform-payout.service.ts` files directly for the disbursement
   state machine.

**Webhook ingress:** `payments.controller.ts` exposes a `@Public()`
`POST /webhooks/:provider` endpoint (`payments.controller.ts:124-131`) that branches
transfer/payout events to `payoutService.handlePayoutWebhook` and everything else to
`paymentService.processWebhook`; an `invalid_signature` result is converted to a
`403 ForbiddenException` (`:158-160`), confirming signature verification gates
webhook acceptance (the verification logic itself lives inside `payment.service.ts`,
not re-derived here).

---

## 3. Auth & authorization backbone (see also the Security & Compliance doc)

- **Global guard wiring.** `apps/api/src/app.module.ts` registers `GlobalAuthGuard`
  and `RolesGuard` as `APP_GUARD` providers (`app.module.ts:144-160`) — every route
  is authenticated and role-checked by default unless explicitly marked `@Public()`.
- **`GlobalAuthGuard`** (`common/guards/global-auth.guard.ts`) extends Passport's
  JWT `AuthGuard`, short-circuiting to `true` only for handlers/classes flagged
  `@Public()` or `OPTIONS` preflight requests (`:12-23`).
- Four additional guards exist under `common/guards/`: `roles.guard.ts`,
  `resource-owner.guard.ts`, `protected-action.guard.ts`, `consent.guard.ts` — each
  layered per-route via `@UseGuards(...)`/`@Roles(...)` decorators, as seen in
  `payments.controller.ts:100-101,107-108` (`@Roles('admin', 'moderator')` gating
  reconciliation-report endpoints) and `:165-179` (identity-based authorization on
  payout execution — a user may only execute payouts against their *own* account
  unless they hold the `admin` role, checked in code rather than trusted from the
  request body).

---

## 4. Deployment topology (`render.yaml`)

Three Render services plus one managed Redis, all in the `frankfurt` region:

| Service | Type/Plan | Role |
|---|---|---|
| `lifenest-redis` | Render Key Value, free | Queues, rate-limit counters, cache (`render.yaml:488-494`) |
| `lifenest-api` | Web, Starter ($7) | API **and** BullMQ worker/scheduler in one process (`:496-535`) |
| `lifenest-console` | Web, Starter | Next.js `apps/admin` — admin + Console + store-owner UI (`:547-561`) |
| `lifenest-web` | Web, Starter, Docker | Flutter web build of `apps/mobile`, served via nginx (`:562-582`) |

Database (Supabase Postgres) and object storage (Cloudflare R2) are external and not
Render-managed. `healthCheckPath: /api/ready` gates the API service; the API's
readiness check is where the wallet/room fail-closed logic (§2, §1.4) surfaces to
the platform. `DATABASE_URL`, `DIRECT_URL`, all payment-provider secrets, LiveKit
credentials, Firebase credentials, SMTP/SMS credentials, and `ALERT_WEBHOOK_URL`/
`SENTRY_DSN` are all marked `sync: false` (`render.yaml:132-135,144-176,260-272,
324-355,359-364`) — i.e. **not stored in the blueprint**; they must be set by hand
in the Render dashboard before first boot, per the file's own top-of-file comment
(`render.yaml:23-27`).

---

## 5. Testing / CI gates (`package.json` scripts)

The root `package.json` defines ~40 `check:*` scripts rather than a single `test`
command, reflecting a gate-per-concern strategy invoked by CI/local pre-merge
tooling (`package.json:10-77`). Representative gates actually present in the
script table:

- `check:api:direct` — direct API test runner (referenced by the platform docs'
  "API test harness" as the native strip-types spec dialect).
- `check:wallet-pg-it` / `check:wallet-pg-it:strict` — wallet **Postgres**
  concurrency integration test (the "real-Postgres multi-process concurrency
  tests" the product overview references for reconciliation sagas).
- `check:contracts`, `check:mobile-contract-parity` — contract/shape parity between
  `packages/contracts` and both consuming apps.
- `check:hardening`, `check:resilience`, `check:infra` — production-hardening,
  operational-resilience, and infra-config static gates.
- `check:flutter`, `check:mobile-ui` (with a `--update-goldens` variant) — Flutter
  analyzer and UI/golden-image checks.
- `certify:g5b*` / `certify:turbulence` — a Docker Compose-orchestrated
  "turbulence certification" harness that spins up two API instances, two workers,
  a scheduler, Postgres, and Redis (`docker-compose.certification.yml`,
  `package.json:69-72`) to exercise multi-instance failure scenarios — this is the
  infrastructure referenced by the wallet's "proven under real-Postgres
  multi-process concurrency tests" claim.
- `check` / `check:strict` — an aggregator (`scripts/run-checks.mjs`) that appears
  to run the suite; its internal composition was not individually verified in this
  pass.
- `render:predeploy:prisma` — runs `prisma validate` and `prisma migrate deploy`
  as the Render pre-deploy command (`package.json:63`, `render.yaml:509`), so schema
  drift is a hard deploy gate, not a manual step.

No single canonical `npm test` exists at the root; verification is by explicit gate
name. This is a **structural observation**, not a criticism — but diligence teams
should ask which of the ~40 gates run in the actual CI pipeline (`.github/`) versus
which are available for local/manual use only; that mapping was not verified in
this pass.

---

## 6. What was *not* independently verified in this document

- The internal state machine of `payout.service.ts` / `platform-payout.service.ts`
  (files were located and headers/exports skimmed via prior context, not read
  end-to-end here).
- The full 139-model Prisma schema (only migration names and model count were
  confirmed; individual field-level constraints were not audited).
- Which `check:*` npm scripts are wired into `.github/` CI workflows versus run
  ad hoc.
- The Korapay/Paystack webhook signature-verification algorithm itself (its
  *presence and effect* — a `403` on `invalid_signature` — was confirmed at
  `payments.controller.ts:158-160`, but the HMAC comparison code inside
  `payment.service.ts` was not read for this document).

These are flagged, not glossed over, so a diligence reviewer knows exactly which
claims carry a direct citation versus which rest on the repository's own inline
documentation.

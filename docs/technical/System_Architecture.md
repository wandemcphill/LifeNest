# LifeNest — System Architecture (Reference Card)

*Companion to [Technical_Whitepaper.md](Technical_Whitepaper.md) — this is a condensed structural reference; see the whitepaper for the full money-flow walkthrough and testing/CI detail.*

## Monorepo Layout

```
LifeNestOmegaMerged/
├── apps/
│   ├── api/        NestJS backend — 82 feature modules (apps/api/src/modules/)
│   ├── admin/      Next.js 15 (pages router) — platform-admin panel + institution Console
│   └── mobile/     Flutter consumer app — 51 feature directories (outside npm workspace graph)
├── packages/
│   └── contracts/  Shared API route/DTO contracts
├── infrastructure/, scripts/, docs/
└── render.yaml     Deploy blueprint (Redis + API web service + background worker)
```

npm workspaces (`package.json`): `apps/api`, `apps/admin`, `packages/contracts`. Mobile is a separate Flutter/Dart project.

## Data & Messaging

- **PostgreSQL via Prisma** — 49 migrations. Schema: `apps/api/src/database/prisma/schema.prisma`.
- **Redis** — BullMQ background queues, presence, caching.
- **LiveKit** — realtime audio/video for rooms and livestreams.

## Money-Movement Path (representative: a tip)

1. Request hits a NestJS controller, gated by the global `APP_GUARD` (`GlobalAuthGuard`, `common/guards/global-auth.guard.ts`) enforcing JWT auth on every route except `@Public()`.
2. Tipping service resolves the commission split via the commission-policy engine (per-category take rate, not a single hardcoded constant).
3. Wallet service executes the debit/credit inside a Postgres transaction guarded by `pg_advisory_xact_lock(hashtext($1))` — serializes concurrent mutations on the same balance key.
4. A hash-chained ledger entry is appended (tamper-evident sequence), and the operation's idempotency key (e.g. `tip:<k>:sender_debit`) is recorded so retries can't double-charge.
5. Platform's cut settles into `platform:fees` / `platform:coins` — durable accounts inside the same ledger, not a separate less-audited path.
6. On boot, `WalletService` throws if `DATABASE_URL` is configured but no durable balance store is wired — a fail-closed guard against silently running in a degraded in-memory mode.

## Deployment Topology

Per `render.yaml`: Redis + API web service + background worker, deployed to Render; Postgres hosted on Supabase. `apps/admin` (Console) is a separate Next.js deployment. As of the last verified pass, the live Render API lags the `main` branch — some migrations and endpoints described in this package are not yet live in production.

## Testing / CI Gates

Defined as npm scripts in the root `package.json` (`check:*` family): `typecheck`, `check:api:direct` (partitions test specs across two dialects — native strip-types vs. tsc-compiled — see repo `scripts/run-api-direct-tests.mjs`), `check:contracts`, `check:mobile-contract-parity`, `check:hardening`, `check:infra`, `check:backup`, plus Docker-compose and certification/turbulence scripts for staging rehearsal. The aggregate gate is `npm run check`.

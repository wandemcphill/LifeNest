# LifeNest Production Hardening Register

Date: 2026-05-27
Status: Active gate - Phase 1 foundations recorded

LifeNest has a broad product and UI blueprint. Phase 1 now lands several backend foundations: Prisma-backed auth/session primitives, canonical `/api` REST alignment, global auth/roles/consent guards, consent/PHI storage helpers, BullMQ queue contracts with a bounded worker bootstrap, and wallet/payment Prisma persistence mirrors. Production expansion is still gated by complete persistence semantics, route ownership, DTO redaction, feature-grade worker processors, search, media storage, deployment validation, and sensitive-surface policy approval.

## P0 Gates

| Gate | Current state | Required before production claim |
| --- | --- | --- |
| Auth persistence | Prisma-backed `User`, `RefreshToken`, `OtpChallenge`, and `DeviceSession` are implemented; refresh tokens are hashed/rotated and registration forces `user`. Audit and security rate-limit/signal stores still use local memory. | Prisma-backed `AuditLog`, durable rate-limit/security signal writes, transactional refresh/session tests, generated-client/migration checks, and session revocation coverage. |
| HTTP permissions | Nest uses global `/api` prefix plus global auth, roles, and consent guards; `@Public()` gates bootstrap endpoints; audit/security/search index routes are admin/moderator guarded; wallet routes have owner guard coverage. Several business controllers still need ownership checks and admin scopes. | Route classification allowlist, `@Public()` policy review, per-route `@Roles(...)` for privileged actions, and current-user ownership checks for every member-owned mutation/read. |
| Privacy DTOs | Prisma-backed consent grants and encrypted PHI records exist through `ConsentGuard`, `ConsentService`, and `PhiRecordService`; public/admin DTOs are still mixed in some professional, pharmacy, verification, audit, analytics, and payment surfaces. | Redaction mappers that omit evidence, review notes, reviewer IDs, session IDs, raw metadata, email, license artifacts, encrypted PHI payloads, and provider payloads from public responses. |
| Financial integrity | Wallet/payment services keep local maps and now mirror ledger entries, payouts, payment transactions, webhook receipts, and reconciliation reports to Prisma; Korapay/Paystack-only canon, 40/60 settlement, webhook idempotency, signature verification, and no-store-Tips guards exist. | Promote mirrors into durable transactional source-of-truth flows, add reconciliation/refund/dispute lifecycle, payout review queue, role/owner scoped observability, and provider callback/idempotency tests. |
| NextGen/crisis/clinical policy | UI routes are placeholders/review-gated. | Signed policy, reviewer, date, scope, expiry, and server-enforced access rules recorded in `docs/UI_RISK_REGISTER.md`. |

## P1 Gates

| Gate | Current state | Required before production claim |
| --- | --- | --- |
| Queue runtime | BullMQ queue registry, payload contracts, queue topology, bounded placeholder processors, worker readiness endpoints, and Compose/Kubernetes worker entrypoints exist for replay, media, notification, and moderation queues. | Promote placeholder processors into feature-grade workers with durable domain mutations, DLQ metrics, operational alerts, worker credentials, and persistence-backed idempotency. |
| Search | Indexing is admin/moderator guarded and search has query/result/ranking limits; backing store remains local memory. | OpenSearch-backed index, mapping/migrations, admin indexing worker, capped public results, and no search-time reindexing. |
| Media storage | Provider-backed upload/download URL creation is wired for local, R2, and S3, with durable `StorageAsset` metadata and scan/moderation states. | Virus/abuse scan pipeline, transcoding worker output manifests, bucket lifecycle policy, and CDN/egress controls. |
| Contracts | TypeScript contracts and Dart mirrors exist but are not generated from one artifact. | Contract parity script or generated JSON artifact consumed by API/mobile tests. |
| Realtime protocol | Mobile now uses a Socket.IO client with the shared `/socket.io/` path and websocket transport. | Add authenticated handshake, reconnect, and representative gateway parity tests before production claim. |

## P2 Gates

| Gate | Current state | Required before production claim |
| --- | --- | --- |
| Deployment | Docker API/worker targets, Compose build targets, non-`:latest` Kubernetes image tags, API/worker probes, source-only infra checks, and optional Compose config validation are defined. Docker availability still determines whether image build and Compose execution evidence can be collected locally. | CI/runtime image builds, broader resource/security context review, secrets, service, ingress, rollout strategy, and environment-specific deployment validation. |
| Env contract | `.env.example` includes core infra, payment, LiveKit, queue, search, and object storage keys; `check:env` compares `.env.example`, Compose, Kubernetes, and infra script `process.env` usage with secret/required/local-only labels. | Promote the inventory into environment-specific secret/config manifests and add provider-owned validation before production deployment. |
| Mobile routing | Backend global prefix, shared contracts, and mobile REST base now align on `/api`; route constants remain relative to the `/api` base. | Add representative route parity check from contracts to Nest decorators and mobile constants. |

## Enforced Checks

- `npm run check:hardening` verifies the current hardening boundaries.
- `npm run check:phase1` verifies M1-M7 source acceptance.
- `npm run check:infra` verifies Dockerfile, Compose, Kubernetes, and CI source-only infra evidence.
- `npm run check:env` verifies env inventory drift across `.env.example`, Compose, Kubernetes, and infra scripts.
- `npm run check:prisma:dev` performs non-destructive Prisma readiness checks and skips with actionable output when local prerequisites are missing.
- `npm run check` includes `check:hardening`, `check:phase1`, `check:infra`, `check:env`, and `check:prisma:dev`.
- `npm run check:smoke` remains feature-workflow coverage; it does not certify production readiness.
- `node scripts\check-canon.mjs` remains the local canon/docs/source terminology check.

Last local run on 2026-05-27: canon, production hardening, and feature-smoke checks passed.

## Claude/Sonnet Review Targets

Give Claude this file plus:

- `docs/ROUTE_PRIVACY_MATRIX.md`
- `docs/MEDIA_STORAGE_HARDENING.md`
- `infrastructure/bullmq/README.md`
- `scripts/check-production-hardening.mjs`
- `apps/api/src/main.ts`
- `apps/api/src/app.module.ts`
- `apps/api/src/common/guards/global-auth.guard.ts`
- `apps/api/src/common/guards/consent.guard.ts`
- `apps/api/src/modules/auth/auth.controller.ts`
- `apps/api/src/modules/auth/auth.service.ts`
- `apps/api/src/modules/privacy/consent.service.ts`
- `apps/api/src/modules/privacy/phi-record.service.ts`
- `apps/api/src/modules/redis/queue-registry.service.ts`
- `apps/api/src/modules/wallet/wallet.service.ts`
- `apps/api/src/modules/payments/payment.service.ts`
- `apps/api/src/modules/search/search.controller.ts`
- `apps/api/src/modules/search/search.service.ts`
- `apps/api/src/queues/replay-processing.queue.ts`

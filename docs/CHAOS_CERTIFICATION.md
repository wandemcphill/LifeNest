# Chaos Certification

Date: 2026-06-04  
Thread: Y  
Repository: `C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged`  
Mode: audit only; no deployment, no live infrastructure mutation, no outage drills executed.

## Certification Scope

This report reviews LifeNest source behavior for the requested infrastructure failure scenarios:

- Redis outage
- Postgres outage
- Worker restart
- Scheduler restart
- API restart
- LiveKit outage
- Storage outage
- Payment webhook delay

Verdicts use this scale:

- `SOURCE-AUDIT PASS`: source contains the expected controls; live drill still required before production certification.
- `PARTIAL`: controls exist, but one or more meaningful gaps remain.
- `NOT CERTIFIED`: source does not currently prove the expected behavior.
- `LIVE DRILL BLOCKED`: no deployment was run, so no live outage/recovery behavior was certified in this thread.

Existing non-deployment evidence:

- `scripts/run-production-turbulence-certification.mjs` contains drills for Redis restart/interruption, BullMQ multi-worker behavior, worker crash recovery, Postgres restart, lease contention, outbox claim races, webhook storms, API/worker/scheduler readiness, and service restart readiness.
- `docker-compose.certification.yml` and `docker-compose.staging.yml` define Postgres, Redis, two API instances, two workers, and one scheduler with `restart: unless-stopped`, dependency health gates, and readiness probes.
- `docs/controlled-pilot-runbooks.md` includes operational runbooks for webhook, Redis, Postgres, and reconciliation incidents.

## Scenario Matrix

### Redis Outage

Failure scenario:

- Redis or BullMQ is unavailable during API enqueue, worker processing, scheduler enqueue, or readiness probing.

Expected behavior:

- API readiness fails closed and stops receiving production traffic.
- Queue producers fail rather than executing side effects manually.
- Workers should stop reporting ready or recover cleanly after Redis returns.
- Queued jobs should retain idempotency, retry, and dead-letter visibility.

Actual implementation:

- `/api/ready` checks Redis `PING` and BullMQ producer job counts through `QueueRegistryService`; failures return a degraded body through `ServiceUnavailableException`.
- Queue jobs use payload-derived job IDs, shared retry/backoff policy, and dead-letter queues after exhausted attempts.
- Strict runtime requires `REDIS_URL` and rejects localhost Redis for production/staging.
- Worker startup waits for BullMQ workers and queue events before `/readyz` returns ready.
- Gap: after initial worker readiness, `/readyz` is not an active Redis/BullMQ probe; later Redis degradation is logged through worker/queue errors but may not flip readiness back to `not_ready`.

Recovery path:

- Restore Redis, verify `/api/ready`, worker `/readyz`, queue metrics, DLQ counts, and scheduler leases.
- Follow `docs/controlled-pilot-runbooks.md#redis-outage`: avoid manual side effects, resume workers after Redis readiness, and reconcile missed jobs/leases/DLQ state.
- Use the existing turbulence script Redis restart/interruption drills on a real disposable topology.

Data loss risk:

- Low for duplicate processing because queue job IDs and domain idempotency are present.
- Medium for queued work if Redis loses durable queue state despite AOF/snapshot configuration.
- Medium operational risk because worker readiness may not show post-start Redis loss.

Certification verdict:

- `PARTIAL` plus `LIVE DRILL BLOCKED`. Source controls are present, but worker post-start readiness needs an active Redis probe before this is production-certified.

### Postgres Outage

Failure scenario:

- Postgres is unavailable during startup, readiness, payments, leases, room lifecycle, auth/session, wallet, escrow, outbox, or webhook processing.

Expected behavior:

- API readiness fails closed.
- Durable writes are rejected or retried; no critical non-durable mutation should be accepted.
- Distributed scheduler leases fail closed.
- Recovery rehydrates durable state before reopening operations.

Actual implementation:

- `/api/ready` runs `SELECT 1` and validates `_prisma_migrations`.
- `PrismaService` connects on module init; strict runtime requires `DATABASE_URL` and rejects localhost DB for production/staging.
- `DistributedLeaseService` requires Prisma persistence outside test or explicit local fallback, so scheduler lease ownership fails closed.
- Healthcare rooms require durable storage in production/staging/certification or strict runtime.
- Payment webhook, transaction, reconciliation, wallet, protected-transaction, moderation, and visit-safety services use Prisma-backed hydration/persistence surfaces.
- Gap: several startup hydrations intentionally swallow errors, which improves boot tolerance but can leave process-local caches stale if readiness does not separately expose the stale-cache condition.

Recovery path:

- Restore Postgres, confirm migrations, run `/api/ready`, verify worker/scheduler `/readyz`, then hydrate/check payment receipts, wallet ledger, escrow state, outbox, leases, rooms, moderation, and monitoring snapshots.
- Follow `docs/controlled-pilot-runbooks.md#postgres-outage`: disable new onboarding, consultations, prescriptions, escrow release, and payouts while persistence is unavailable.

Data loss risk:

- Low for durable rows already committed.
- Medium to high if production traffic reaches API while Postgres is unavailable and a path mutates process-local state before persistence fails.
- Medium stale-state risk after restart because hydration failures can be swallowed.

Certification verdict:

- `PARTIAL` plus `LIVE DRILL BLOCKED`. Readiness and durable lease controls exist, but startup hydration errors need stronger operational surfacing before production chaos certification.

### Worker Restart

Failure scenario:

- A BullMQ worker process restarts or crashes during job processing.

Expected behavior:

- In-flight jobs retry or move to DLQ after attempts are exhausted.
- Duplicate side effects are suppressed by job IDs and domain idempotency.
- Worker readiness returns only after processors and queue events are ready again.

Actual implementation:

- Worker entrypoint waits for BullMQ workers, queue events, and domain context before reporting ready.
- `SIGINT`/`SIGTERM` close worker, queue events, dead-letter queues, and the Nest application context.
- Queue policy defaults to 3 attempts with exponential backoff and failed-job retention.
- Exhausted worker jobs are published to `{queue}.dead` with original payload, attempts, error, and retention metadata.
- Certification/staging compose defines worker services with `restart: unless-stopped`.
- Gap: several standalone processors for replay/media/push/moderation are still bounded validation placeholders rather than complete side-effect processors.

Recovery path:

- Restart worker service, wait for `/readyz`, inspect `queue.job.retry_scheduled`, `queue.job.failed_exhausted`, and `queue.job.dead_lettered` logs, then review DLQ/backlog metrics.
- Use turbulence harness scenarios `worker-crash-recovery` and `worker-a-restart-readiness` on a real topology.

Data loss risk:

- Low for BullMQ durable jobs when Redis persists queue state.
- Medium for business completion because some current processors validate payloads but do not yet perform final domain work.

Certification verdict:

- `PARTIAL` plus `LIVE DRILL BLOCKED`. Restart mechanics and retry/DLQ controls exist; domain processor completeness still limits full certification.

### Scheduler Restart

Failure scenario:

- Scheduler process restarts, multiple schedulers contend, or a scheduler dies after claiming a run slot.

Expected behavior:

- Only scheduler-role runtimes enqueue scheduled jobs.
- A persisted lease prevents duplicate scheduled runs.
- After TTL/restart, another scheduler can safely reclaim work.

Actual implementation:

- `SchedulerOwnerService.enqueueScheduledJob(...)` checks scheduler role, acquires a distributed lease, enqueues with payload-derived job ID, and releases the lease on enqueue failure.
- `DistributedLeaseService` uses Prisma-backed unique resources and `updateMany` lease reacquisition for expired leases.
- Local lease fallback is disabled outside test unless `LIFENEST_ALLOW_LOCAL_LEASES=true`.
- Scheduler compose service runs with `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler` and `restart: unless-stopped`.

Recovery path:

- Restart scheduler, verify `/readyz`, inspect distributed lease records for expired/active owners, and run scheduled-job idempotency checks.
- Use turbulence harness scenarios `postgres-lease-contention` and `scheduler-restart-readiness` on a real topology.

Data loss risk:

- Low duplicate-run risk under Prisma-backed leases plus queue job IDs.
- Medium delay risk while scheduler is down or waiting for lease expiry.

Certification verdict:

- `SOURCE-AUDIT PASS` plus `LIVE DRILL BLOCKED`. Source-level ownership and recovery controls are present; live restart/reclaim still must be run.

### API Restart

Failure scenario:

- API process restarts during normal traffic, health checks, payment webhook handling, or domain event dispatch.

Expected behavior:

- Startup validates runtime environment and dependencies.
- Readiness fails until Postgres, migrations, Redis, and BullMQ producers are available.
- Durable receipts/outbox/payment state rehydrate or remain queryable after restart.

Actual implementation:

- `main.ts` validates runtime environment before creating the Nest app, enables raw body for webhooks, registers global filters/pipes, and logs shutdown signals.
- `/api/ready` validates Postgres, migrations, Redis, BullMQ, and runtime queue roles.
- Payment service hydrates transactions, webhook receipts, and reconciliation reports from Prisma on module init.
- Operational outbox autoruns every 5 seconds by default, recovers stale `processing` rows after 5 minutes, and uses idempotency keys/status compare-and-swap.
- Compose/staging defines two API services with restart policy and readiness health checks.
- Gap: startup hydrations in several services catch and suppress failures, so an API can potentially be ready while some in-memory caches are stale unless the affected durable dependency is also caught by readiness.

Recovery path:

- Restart API, verify `/api/ready`, check runtime logs, then review webhook receipts, outbox report, reconciliation reports, wallet drift, stale escrow, and incident snapshots.
- Use turbulence harness scenario `api-a-restart-readiness` on a live disposable topology.

Data loss risk:

- Low for committed payment/outbox/webhook rows.
- Medium stale-cache/operational visibility risk if hydration fails silently.

Certification verdict:

- `PARTIAL` plus `LIVE DRILL BLOCKED`. Core restart readiness exists; hydration failure surfacing needs strengthening.

### LiveKit Outage

Failure scenario:

- LiveKit media service is unavailable or unreachable while room media tokens are requested or while users attempt to join.

Expected behavior:

- Missing media configuration fails closed.
- Actual provider outage is surfaced before users enter the room or through a clear reconnect/degraded state.
- No clinical room state is corrupted by media service outage.

Actual implementation:

- `LiveKitTokenService` requires `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL`; missing config throws `ServiceUnavailableException`.
- Tokens are signed locally and report `fakeToken: false`.
- Room media token creation checks room lifecycle, consultation consent, and provider verification before token issuance.
- Gap: token generation does not probe LiveKit network reachability, and `/api/ready` does not include LiveKit readiness. If LiveKit is down but env vars are present, the API can still mint tokens and clients will discover outage at connection time.

Recovery path:

- Restore LiveKit service/DNS/credentials, then validate room token issuance and client join/reconnect behavior.
- Add a non-sensitive LiveKit reachability/readiness probe or external synthetic check before claiming outage certification.

Data loss risk:

- Low durable data-loss risk; tokens are short-lived and room mutations are separate.
- Medium user-safety/continuity risk for live consultations because media availability is not API-readiness-gated.

Certification verdict:

- `NOT CERTIFIED`. Missing-config fail-closed behavior exists, but actual LiveKit outage detection/recovery is not proven by source or live drill.

### Storage Outage

Failure scenario:

- External object storage or local storage path is unavailable during signed URL generation, upload completion, or download URL request.

Expected behavior:

- Missing provider config fails fast.
- Upload completion verifies object availability before marking metadata uploaded.
- Existing metadata remains durable and recoverable.
- Production runtime should require explicit external storage config when storage-backed features are enabled.

Actual implementation:

- S3/R2 signed URL generation throws and is converted to `ServiceUnavailableException` when endpoint/credentials are missing.
- Local storage signs tokens and writes/reads filesystem objects under a constrained root.
- Asset metadata is persisted to Prisma when available; otherwise it falls back to memory.
- Gap: strict runtime validation does not require object-storage provider variables.
- Gap: `completeUpload` verifies object existence only for the local provider. For S3/R2, completion can persist `uploaded` metadata without a live provider `HEAD`/existence check.
- Gap: API readiness does not include storage health.

Recovery path:

- Restore storage provider/config, reissue signed URLs, verify object existence, then reconcile `StorageAsset` metadata against actual objects before marking assets ready.
- Add provider health/existence validation for S3/R2 and include storage readiness for features that depend on uploads.

Data loss risk:

- Medium to high for upload metadata correctness: metadata can claim `uploaded` while the object is missing or inaccessible.
- Low for existing metadata rows if Postgres remains healthy.

Certification verdict:

- `NOT CERTIFIED`. Missing-config fail-fast exists, but provider outage detection and external object verification are incomplete.

### Payment Webhook Delay

Failure scenario:

- Provider webhook delivery is delayed, replayed, duplicated, or arrives while a previous processing lease is still active/expired.

Expected behavior:

- Signature verification is enforced in strict environments.
- Duplicate deliveries are suppressed.
- Expired or failed processing claims can be retried.
- Payment status transitions remain monotonic and settlement is not duplicated.

Actual implementation:

- `PaymentService.processWebhook(...)` verifies provider signature, logs correlation, claims a `PaymentWebhookReceipt`, applies status, settles paid transactions, and marks receipts applied.
- Webhook inbox lease defaults to 5 minutes.
- Existing receipts suppress duplicates while applied or actively leased; retryable, failed, received, or expired-processing receipts can be claimed again.
- Failed processing marks receipts `retryable` and clears `leaseUntil`.
- Payment status transitions use persisted `updateMany` guards and ignore regressions.
- Payment receipts, transactions, reconciliation reports, and outbox events hydrate from Prisma on restart.
- Observability exposes replay storms, retryable/failed/expired webhook receipts, reconciliation mismatch, and stale release-pending snapshots.
- Strict runtime validation requires Paystack/Korapay secrets; without strict runtime, missing secrets make signature `required=false`.

Recovery path:

- Replay delayed provider webhooks through the public webhook endpoint, inspect receipt status/duplicates/lease state, run reconciliation, then clear any freeze only after deterministic reconciliation.
- Follow `docs/controlled-pilot-runbooks.md#webhook-outage`.
- Use turbulence harness scenarios `postgres-webhook-storm` and `api-webhook-storm` on a real topology.

Data loss risk:

- Low duplicate/double-settlement risk under Prisma-backed receipt and payment persistence.
- Medium risk if Postgres is down and the provider does not retry; mitigation is provider reconciliation/readback and operational freeze.

Certification verdict:

- `SOURCE-AUDIT PASS` plus `LIVE DRILL BLOCKED`. Webhook delay/replay controls are strong in source, but live provider/API replay storm was not executed here.

## Overall Certification Verdict

Overall verdict: `PARTIAL / NOT LIVE CERTIFIED`.

LifeNest has meaningful source-level chaos controls for queues, payment webhooks, scheduler ownership, runtime validation, readiness, and outbox recovery. The system is not production chaos-certified in this thread because no distributed deployment was started and no live Redis/Postgres/API/worker/scheduler/provider outage was induced.

Blocking gaps before full chaos certification:

1. Add active worker `/readyz` Redis/BullMQ probing after initial startup.
2. Surface startup hydration failures in readiness or an operator-facing health signal.
3. Add LiveKit reachability/synthetic readiness outside local token signing.
4. Require and validate production object-storage config when storage-backed features are enabled.
5. Verify S3/R2 object existence before marking uploads completed.
6. Run `scripts/run-production-turbulence-certification.mjs` against a real disposable distributed topology and require zero blocked/failed scenarios.

## Verification Performed

No deployment commands were run.

Commands run:

```powershell
node --check scripts\run-production-turbulence-certification.mjs
node --check scripts\certify-staging-runtime.mjs
npm run check:runtime-env
npm run check:hardening
```

Results:

- `node --check scripts\run-production-turbulence-certification.mjs`: passed.
- `node --check scripts\certify-staging-runtime.mjs`: passed.
- `npm run check:runtime-env`: passed.
- `npm run check:hardening`: passed.

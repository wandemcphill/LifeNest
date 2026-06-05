# Background Process Inventory

Audit date: 2026-06-04  
Thread: K - Background Jobs & Queue Audit  
Scope: source inventory only; no feature additions or runtime behavior changes.

## Search Coverage

Search terms used across the monorepo:

`cron`, `schedule`, `scheduler`, `worker`, `queue`, `bull`, `bullmq`, `outbox`, `retry`, `job`, `event`, `setInterval`, `OnModuleInit`, `enqueue`, `QueueEvents`, `Worker`.

Primary source surfaces reviewed:

- `apps/api/src/modules/redis/queue-contracts.ts`
- `apps/api/src/modules/redis/queue-registry.service.ts`
- `apps/api/src/modules/redis/worker-entrypoint.ts`
- `apps/api/src/modules/redis/scheduler-owner.service.ts`
- `apps/api/src/modules/redis/distributed-lease.service.ts`
- `apps/api/src/modules/operational-outbox/operational-outbox.service.ts`
- `apps/api/src/modules/protected-transactions/protected-transactions.module.ts`
- `apps/api/src/modules/visit-safety/visit-safety.module.ts`
- `apps/api/src/modules/healthcare-marketplace-ops/healthcare-marketplace-ops.module.ts`
- `apps/api/src/modules/notifications/notification.service.ts`
- `apps/api/src/modules/payments/payment.service.ts`
- `apps/api/src/modules/wallet/wallet.service.ts`
- `apps/api/src/database/prisma/schema.prisma`
- Queue and idempotency tests under `apps/api/test/*queue*`, `*scheduler*`, `*outbox*`, `*wallet*`, `*tipping*`, and `*nestpulse*`.

## Queue Runtime Summary

LifeNest currently has seven source-defined BullMQ queues:

- `replay-processing`
- `media-transcoding`
- `push-notifications`
- `moderation-events`
- `protected-transaction-timeouts`
- `visit-safety-no-checkout`
- `healthcare-marketplace-ops`

Shared queue policy:

- Attempts: `BULLMQ_ATTEMPTS`, default `3`.
- Backoff: exponential, `BULLMQ_BACKOFF_DELAY_MS`, default `5000ms`.
- Completed retention: default age `86400s`, count `1000`.
- Failed retention: default age `604800s`, count `5000`.
- Dead-letter queues: `{queue}.dead`, default retention `7` days.
- Queue job idempotency: payload-derived job IDs through `queueJobId(...)`.
- Runtime roles: API can produce; worker can process; scheduler can schedule. Scheduler-only work is lease guarded.

## Process Inventory

| Process | Trigger | Retry Strategy | Idempotent | Critical | Failure Impact |
|---|---|---|---|---|---|
| BullMQ worker bootstrap | `npm run worker:bullmq` / worker container starts `apps/api/src/modules/redis/worker-entrypoint.ts` | Worker connection retry is BullMQ/Redis dependent; failed jobs use shared queue policy | Yes for job processing because jobs use payload-derived IDs; worker itself is restartable | High | If worker is down, all BullMQ queues stop processing; API can still enqueue until Redis/backpressure fails |
| `replay-processing` queue | Producer surface `apps/api/src/queues/replay-processing.queue.ts`; BullMQ job name `process-replay` | 3 attempts, exponential backoff, `replay-processing.dead` | Yes, queue key `replay:{replayId}`; local replay helper also dedupes by replay id | Medium | Replay readiness/artifact progression stalls; current BullMQ processor is validation placeholder and does not mark replay ready |
| Local `ReplayProcessingQueue` helper | Direct service calls to add/start/complete replay jobs | Max attempts `3`; terminal states block restart | Yes, local idempotency key `replay:{replayId}` | Medium | In-memory helper state can be lost on restart; not the durable BullMQ worker path |
| `media-transcoding` queue | Producer surface declared as media service; BullMQ job name `transcode-media` | 3 attempts, exponential backoff, `media-transcoding.dead` | Yes, queue key `media:{sha256}` | Medium | Media transcode jobs stall; current processor validates payload only and writes no media files/manifests |
| `push-notifications` queue | Producer surface declared as notification service; BullMQ job name `deliver-push-notification` | 3 attempts, exponential backoff, `push-notifications.dead` | Yes at queue layer, key `notification:{dedupeKey}` | Medium | Push delivery stalls; current BullMQ processor is validation placeholder and does not call an external push provider |
| `moderation-events` queue | `ModerationService` enqueues moderation cases; BullMQ job name `process-moderation-event` | 3 attempts, exponential backoff, `moderation-events.dead` | Yes, queue key `moderation:{caseId}` | High | Human/AI moderation work can lag; current BullMQ processor validates payload only, while moderation case persistence remains durable |
| `protected-transaction-timeouts` scheduler | `ProtectedTransactionsModule.onModuleInit` schedules delayed jobs; processor self-schedules next run | 3 queue attempts plus scheduler lease failover; DLQ on exhaustion | Yes. Queue key `protected-transaction-timeouts:{runAt}`; scheduler lease `scheduler:protected-transaction-timeouts:{runAt}`; escrow transitions/release attempts have unique idempotency keys | Critical | Expired payments, auto-release, and release-pending recovery are delayed. Duplicate runs should not double release or double settle because escrow status transitions, release attempts, and wallet settlement references are guarded |
| `visit-safety-no-checkout` scheduler | `VisitSafetyModule.onModuleInit` schedules delayed jobs; processor self-schedules next run | 3 queue attempts plus scheduler lease failover; DLQ on exhaustion | Mostly yes. Queue key `visit-safety-no-checkout:{runAt}`; repeated detector only mutates sessions still in `checked_in` state | High | Missed no-checkout safety alerts and delayed escalation. Repeated execution should not repeatedly flag the same session once status changes away from `checked_in` |
| `healthcare-marketplace-ops` scheduler | `HealthcareMarketplaceOpsModule.onModuleInit` schedules delayed jobs; processor self-schedules next run | 3 queue attempts plus scheduler lease failover; DLQ on exhaustion | Queue-level yes: `healthcare-marketplace-ops:{jobKind}:{runAt}`. Subjob idempotency varies by subjob | High | Credential expiry, trust badge revocation, stale slot-hold cleanup, and availability cleanup can lag |
| Credential expiry reminder subjob | `healthcare-marketplace-ops` full sweep or `credential_expiry_reminders` payload | Inherits queue retry | Partially. In-process `reminderDedupeKeys` suppresses duplicates only within the same process lifetime | Medium | Providers may miss renewal reminders, or duplicate reminders may be sent after process restart/retry because reminder dedupe is not durable |
| Badge revocation on expiry subjob | `healthcare-marketplace-ops` full sweep or `badge_revocation_on_expiry` payload | Inherits queue retry | Yes by candidate filter: only approved expired verifications are selected; `verification.expire(...)` moves record out of approved pool | High | Expired credentials may keep trust badges visible until next successful run |
| Stale slot-hold release subjob | `healthcare-marketplace-ops` full sweep or `stale_slot_hold_release` payload | Inherits queue retry | Yes by hold status: non-`held` holds return `already_{status}` | Medium | Appointment availability can remain blocked by stale holds |
| Availability cleanup subjob | `healthcare-marketplace-ops` full sweep or `availability_cleanup` payload | Inherits queue retry | Mostly yes by candidate discovery: removed windows are no longer candidates | Medium | Expired availability windows may remain visible |
| Operational outbox autorun dispatcher | `OperationalOutboxService.onModuleInit` starts `setInterval`, default every `5000ms`, unless `OPERATIONAL_OUTBOX_AUTORUN=0/false/disabled` | Failed rows become `failed`, retry after default `30000ms`, max attempts default `12`; stale `processing` rows recovered after default `5m` | Yes for rows: `OperationalOutboxEvent.idempotencyKey` is unique; dispatch claim uses `updateMany` status compare; audit sink checks existing `auditLog.id` | Critical | Audit/domain propagation lags. For currently implemented dispatch, duplicate row processing is suppressed; future non-audit external consumers must remain idempotent |
| Operational outbox stale claim recovery | Part of each outbox dispatch tick | Moves old `processing` rows back to `pending` | Partially. Safe for audit because audit IDs are unique; future consumers must tolerate replay after side effect succeeded but mark-processed failed | High | Prevents orphan `processing` rows; can replay an event if a worker crashed after external side effect and before `processed` mark |
| BullMQ dead-letter publishing | Worker `failed` event when attempts are exhausted | DLQ publish uses single attempt and retained dead-letter queue | Yes, DLQ job id `{queue}.dead:{originalJobId}` | Medium | Failed jobs become operationally visible; if DLQ publish fails, exhausted jobs remain only in BullMQ failed state/logs |
| Distributed scheduler lease | `SchedulerOwnerService.enqueueScheduledJob(...)` before delayed scheduled enqueue | Lease TTL is job cadence or minimum `30000ms`; enqueue failure releases lease | Yes, `DistributedLease.resource` is unique; contenders skip while lease is active | Critical | Without persisted leases, multiple schedulers could enqueue the same run slot. In production, missing Prisma lease persistence fails closed unless local fallback is explicitly enabled |
| Notification service outbox emission | `NotificationService.enqueue(...)` and status updates emit notification outbox events | Outbox retry policy applies | Outbox rows yes; notification creation itself is not durably deduped because IDs are generated per enqueue | Medium | In-app notification records can duplicate if a caller retries without its own guard. BullMQ `push-notifications` has a `dedupeKey`, but the current in-app notification service does not require one |
| Payment service startup hydration | `PaymentService.onModuleInit` reads durable transactions, webhook receipts, reconciliation reports | No explicit retry; errors are swallowed during module init | Yes for loaded rows; webhook processing also uses persisted receipt leases and unique provider/event IDs | Critical | If hydration fails, in-memory state is incomplete. Webhook claim logic still consults Prisma when available, but operational visibility/reconciliation may be degraded |
| Wallet startup hydration | `WalletService.onModuleInit` reads durable wallets, ledger rows, payouts | No explicit retry; errors are swallowed during module init | Yes by ledger `businessKey`, `idempotencyKey`, `reference`, and hash matching | Critical | If hydration fails, in-memory balances/settlements may be stale until explicit hydrate; duplicate ledger persistence is guarded by business keys |
| Protected transaction startup hydration | `ProtectedTransactionsService.onModuleInit` reads fee tiers, policies, escrows, release attempts, disputes, trust signals, reconciliation reports | No explicit retry; errors are swallowed during module init | Yes for persisted release attempts/transitions by idempotency key | Critical | In-memory escrow state may be stale; timeout sweep performs due-candidate hydration before running |
| Moderation startup hydration | `ModerationService.onModuleInit` reads durable moderation cases/events | No explicit retry; errors are swallowed during module init | Yes for case/action idempotency rows already persisted | High | Moderation cache can be stale; queue/event propagation may miss in-memory context until next durable read path |
| Consultation startup hydration | `ConsultationService.onModuleInit` calls durable continuity hydration | No explicit retry; errors are swallowed during module init | Yes for clinical continuity rows with idempotency constraints | High | Clinical continuity/timeline cache can be incomplete after restart |
| Visit safety startup hydration | `VisitSafetyService.onModuleInit` hydrates active sessions/logs | No explicit retry; errors are swallowed during module init | Yes for session state; detector only mutates active `checked_in` sessions | High | No-checkout sweep may miss persisted active sessions if hydration fails |
| Pharmacy verification startup restore | `PharmacyVerificationService.onModuleInit` restores durable pharmacy legitimacy state | No explicit retry observed | Yes for persisted verification records | High | Pharmacy trust visibility may be stale if restore fails |
| Pilot operations startup hydration | `HealthcarePilotOperationsService.onModuleInit` hydrates pilot config/freeze state | No explicit retry; error is logged | Yes for durable pilot records | High | Operational freezes/launch controls can be stale if hydration fails |

## Explicit Duplicate-Effect Verification

| Effect To Prevent | Verification Result | Evidence / Notes |
|---|---|---|
| Double charge | Confirmed for webhook duplicate delivery by provider/event id. Payment webhooks claim `PaymentWebhookReceipt` rows by unique `key` and `@@unique([provider, eventId])`, with processing leases and duplicate suppression. Payment intent references are unique. |
| Double debit wallet | Confirmed for audited wallet flows reviewed. Wallet ledger rows use unique `reference`, `idempotencyKey`, and `businessKey`; `persistLedgerEntry(...)` checks existing business keys and hash lineage before writing. Durable appreciation debits sender wallet through a guarded `updateMany` balance decrement and idempotency record. |
| Double release escrow | Confirmed for scheduled timeout/auto-release path. Release uses release idempotency keys, persistent `EscrowReleaseAttempt.idempotencyKey @unique`, in-process release locks, persisted transition idempotency, status transition compare-and-swap, and wallet settlement reference `escrow:{id}:principal`. |
| Double credit earnings | Confirmed for durable appreciation entries. `CreatorEarningsEntry.tipId` is unique, `Tip.idempotencyKey` is unique, and `AppreciationIdempotencyRecord.key` is unique. Same idempotency key replays original response; conflicting reuse fails closed. |
| Double send notifications | Not fully confirmed. BullMQ `push-notifications` is idempotent by `notification:{dedupeKey}`, and NestPulse idempotency tests show duplicate creator action replay does not enqueue a second notification. However `NotificationService.enqueue(...)` itself generates a fresh notification ID and does not require a durable dedupe key. Healthcare credential reminder dedupe is process-local only. |
| Double process outbox events | Confirmed for current outbox row processing semantics. `OperationalOutboxEvent.idempotencyKey` is unique; dispatch uses status compare-and-swap claim; processed rows are skipped; stale `processing` rows recover. Caveat: future external side-effect consumers must be idempotent because stale recovery can replay after a crash between external side effect and mark-processed. |

## Deployment Risks Found

1. Notification duplicate safety is not uniformly durable. Queue-level push notification jobs are deduped by `dedupeKey`, but service-level in-app notification creation can duplicate across caller retries or process restarts.
2. Credential expiry reminder dedupe is process-local (`Set`) and not durable. A retry/restart can enqueue duplicate renewal reminders for the same verification window.
3. Several startup hydrations swallow errors. This improves boot tolerance but can leave stale process-local caches if readiness does not separately fail closed on missing critical durable state.
4. Standalone BullMQ processors for replay, media, push, and moderation are placeholders. They validate payloads and expose retry/DLQ contracts but do not perform provider/media/moderation side effects yet.
5. Outbox generic dispatch currently traces most domain events. Audit events have concrete idempotent sink behavior; future event consumers must keep idempotent handling before real external propagation is added.

## Deployment Readiness Notes

- Money-moving background paths are materially guarded by persisted idempotency, compare-and-swap transitions, and wallet ledger uniqueness.
- Scheduler duplication is materially guarded by persisted distributed leases and queue job IDs.
- Notification delivery requires additional durable dedupe before claiming all background processes are safe from duplicate notification delivery.
- Startup hydration failures should be surfaced in readiness/operations before production deployment; otherwise queues can be healthy while domain caches are stale.


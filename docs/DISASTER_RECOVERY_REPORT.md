# Disaster Recovery & Resilience Audit

Date: 2026-06-04

Scope: Wallet, Appreciation, Creator earnings, Notifications, Consultations, Healthcare rooms, Escrow, and Operational Outbox under the requested production failure scenarios.

This is an audit only. No runtime behavior, schema, payment math, queue wiring, or feature systems were changed.

## Evidence Reviewed

- `apps/api/src/common/prisma/prisma.service.ts`
- `apps/api/src/modules/redis/queue-contracts.ts`
- `apps/api/src/modules/redis/queue-registry.service.ts`
- `apps/api/src/modules/redis/queue-processors.ts`
- `apps/api/src/modules/redis/scheduler-owner.service.ts`
- `apps/api/src/modules/redis/distributed-lease.service.ts`
- `apps/api/src/modules/operational-outbox/operational-outbox.service.ts`
- `apps/api/src/modules/wallet/wallet.service.ts`
- `apps/api/src/modules/tipping/tipping.service.ts`
- `apps/api/src/modules/creator-economy/creator-economy.service.ts`
- `apps/api/src/modules/notifications/notification.service.ts`
- `apps/api/src/modules/payments/payment.service.ts`
- `apps/api/src/modules/protected-transactions/protected-transactions.service.ts`
- `apps/api/src/modules/consultations/consultation.service.ts`
- `apps/api/src/modules/rooms/room.service.ts`
- `apps/api/src/database/prisma/schema.prisma`
- Targeted resilience tests under `apps/api/test/*continuity*.spec.ts`, `apps/api/test/*webhook*.spec.ts`, `apps/api/test/*outbox*.spec.ts`, `apps/api/test/*escrow*.spec.ts`, `apps/api/test/*lease*.spec.ts`, `apps/api/test/*scheduler*.spec.ts`, `apps/api/test/*wallet*.spec.ts`, and `apps/api/test/tipping-appreciation.spec.ts`.

## Executive Findings

1. Financial replay paths are the strongest part of the system. Wallet ledger rows, appreciation idempotency records, payment webhook receipts, escrow transitions, release attempts, disputes, scheduler leases, and outbox rows all use durable keys or leases that support retry and duplicate suppression.
2. Redis failure mostly affects queued/scheduled work, not the primary database-backed financial writes. The highest Redis-related exposure is delayed escrow timeout processing, visit safety no-checkout jobs, healthcare marketplace ops, and future push/replay/media/moderation workers.
3. Database failure is the broadest risk. Prisma connects on module init, but there is no dedicated reconnect supervisor or circuit breaker documented in the audited code. Some services fail closed, while some flows keep in-memory state or fire asynchronous persistence.
4. Notifications are not disaster-recovery ready. Notification records are process-local, generated with random/time IDs, and are lost across API or Render restarts.
5. Creator-economy analytics are not disaster-recovery ready. `CreatorEconomyService` records metrics in an in-memory array with no durable idempotency key. Durable creator earnings created by appreciation are safer, but the general creator-economy event stream is not.
6. Healthcare rooms are safer in production than in non-production fallback mode. Production/staging/certification require durable room storage and fail closed if Prisma storage is unavailable. Fallback room state is intentionally lossy.
7. Consultations have strong clinical continuity coverage for durable clinical objects, but not every booking/supporting workflow has the same hard fail-closed behavior as the clinical bundle wrappers.
8. Operational outbox has durable idempotency, stale-processing recovery, retry scheduling, and concurrent claim tests. Its gap is that exhausted rows remain failed without a DLQ handoff, and many non-audit dispatches currently trace/log rather than deliver an external side effect.

## Disaster Recovery Matrix

Legend:

- Replay Safe: `Yes` means duplicate/retry suppression is durable for the audited path. `Partial` means some operations are replay-safe while related state or side effects are not. `No` means the audited path lacks durable replay protection.
- Data Loss Risk: `Low`, `Medium`, or `High` reflects production impact if the failure occurs before operators intervene.

| Subsystem | Failure Scenario | Recovery Path | Replay Safe | Data Loss Risk |
|---|---|---|---|---|
| Wallet | Redis unavailable | Wallet ledger, settlement, payout, and escrow-fee writes use Prisma and do not require Redis. Queue-dependent side effects may be delayed separately. | Yes | Low |
| Wallet | Database reconnect | Prisma connects on module init, but no explicit reconnect loop was found. Failed durable writes must be retried by caller using the same settlement, payout, or ledger reference. | Partial | Medium |
| Wallet | Worker crash | Wallet is not primarily worker-owned. Durable ledger business keys and outbox retries preserve replay after process recovery. | Yes | Low |
| Wallet | Scheduler crash | No wallet-critical scheduler dependency was found. Scheduled reconciliation or reporting would be delayed, not double-posted. | Yes | Low |
| Wallet | API restart | `hydrateDurableState()` rebuilds wallets, ledger entries, settlements, and payouts from Prisma. Business keys prevent duplicate durable ledger rows after state loss. | Yes | Low |
| Wallet | Render restart | Same as API restart. Durable rows hydrate if Prisma is reachable. Any in-flight request that appended in memory before a failed durable write must be retried from the client/provider. | Partial | Medium |
| Wallet | Network partition | Database partitions fail durable writes; retries with the same business reference are expected to converge. Redis partitions do not block core wallet writes. | Partial | Medium |
| Wallet | Outbox backlog | Wallet financial state persists before outbox dispatch. Outbox idempotency delays audit/domain signals but should not duplicate ledger entries. | Yes | Low |
| Appreciation | Redis unavailable | Appreciation uses database transactionality and wallet balances, not Redis queues. Redis outage may delay downstream notifications only. | Yes | Low |
| Appreciation | Database reconnect | The service requires durable storage and fails closed when Prisma is unavailable. Same `Idempotency-Key` can replay a committed request. | Yes | Low |
| Appreciation | Worker crash | Appreciation is request/DB transaction driven. Outbox rows can be retried after dispatcher recovery. | Yes | Low |
| Appreciation | Scheduler crash | No scheduler-owned appreciation settlement path was found. | Yes | Low |
| Appreciation | API restart | Durable tips, ledger rows, earnings rows, audit rows, outbox rows, and appreciation idempotency records survive restart. | Yes | Low |
| Appreciation | Render restart | Same as API restart. In-flight uncommitted transactions roll back; callers should retry with the same idempotency key. | Yes | Low |
| Appreciation | Network partition | Database partitions cause fail-closed responses or transaction failure. Replays converge only when the same idempotency key and request hash are reused. | Yes | Low |
| Appreciation | Outbox backlog | Financial and appreciation rows are durable. Outbox backlog delays audit/domain propagation but not wallet debits or earnings rows. | Yes | Low |
| Creator earnings | Redis unavailable | Durable appreciation-created earnings do not need Redis. General `CreatorEconomyService` analytics are in-memory and unaffected by Redis, but also not recoverable. | Partial | Medium |
| Creator earnings | Database reconnect | Appreciation earnings fail closed with Prisma. General creator-economy events do not use the database and can continue in memory without durability. | Partial | High |
| Creator earnings | Worker crash | Worker crash does not recover in-memory creator-economy events. Durable `CreatorEarningsEntry` rows from appreciation survive. | Partial | High |
| Creator earnings | Scheduler crash | No scheduler recovery path was found for creator-economy event metrics. Durable appreciation earnings are not scheduler-owned. | Partial | Medium |
| Creator earnings | API restart | `CreatorEconomyService` loses its in-memory `events` array. Appreciation-created `CreatorEarningsEntry` rows remain in Prisma. | Partial | High |
| Creator earnings | Render restart | Same as API restart. General analytics and non-durable metrics are lost. | Partial | High |
| Creator earnings | Network partition | General creator analytics can be accepted in memory even while durable systems are partitioned, leaving no replay key after restart. | No | High |
| Creator earnings | Outbox backlog | Durable appreciation earnings remain safe; in-memory creator-economy events are unrelated to outbox and have no backlog recovery. | Partial | Medium |
| Notifications | Redis unavailable | Current notification records are in-memory. BullMQ push queue contracts exist, but the audited standalone push worker is a validation placeholder. | Partial | Medium |
| Notifications | Database reconnect | Notification state is not durably persisted. Outbox emission is optional/asynchronous and does not make notification records durable. | No | High |
| Notifications | Worker crash | Push worker crash recovery is limited to queue contracts/placeholders. Notification records held by the API process are not recovered. | No | High |
| Notifications | Scheduler crash | No scheduler-owned notification replay path was found. Quiet-hour pacing is process-local behavior. | No | Medium |
| Notifications | API restart | The `notifications` map is lost. Previously queued or delivered notification records do not hydrate. | No | High |
| Notifications | Render restart | Same as API restart. Notification continuity is not guaranteed. | No | High |
| Notifications | Network partition | Network or outbox failures can drop optional notification side-effect signals while in-memory status continues. | No | High |
| Notifications | Outbox backlog | Backlog delays notification audit/domain events, but notification records themselves are not recoverable through outbox. | Partial | High |
| Consultations | Redis unavailable | Core consultation and clinical continuity paths are database-backed. Redis outage can delay related protected checkout, visit-safety, or marketplace jobs. | Partial | Medium |
| Consultations | Database reconnect | Clinical durable wrappers detect persistence warnings and fail instead of silently accepting unsafe clinical writes. Some booking/supporting state still uses in-memory plus persistence patterns. | Partial | Medium |
| Consultations | Worker crash | Clinical and consultation rows hydrate after restart in covered tests. Outbox retry handles bundled audit/domain events. | Yes | Low |
| Consultations | Scheduler crash | Consultation records are not primarily scheduler-owned. Linked escrow timeout, no-checkout, or marketplace operations may be delayed. | Partial | Medium |
| Consultations | API restart | Clinical intakes, notes, attachments, access events, emergency grants, governance requests, prescriptions, labs, and timeline rows have restart hydration coverage. | Yes | Low |
| Consultations | Render restart | Same as API restart for durable clinical continuity. Any non-durable transient booking/session state remains a medium risk. | Partial | Medium |
| Consultations | Network partition | Durable clinical writes should fail rather than silently degrade. Retrying with the same idempotency key is safe for covered clinical operations. | Partial | Medium |
| Consultations | Outbox backlog | Clinical bundle tests show audit and outbox enqueue can share a transaction client. Backlog delays propagation, not clinical row durability. | Yes | Low |
| Healthcare rooms | Redis unavailable | Healthcare room creation, lifecycle, consent, moderation reports, and media-token gates are not Redis-first. Realtime fanout may degrade separately if Redis adapters are later added. | Yes | Low |
| Healthcare rooms | Database reconnect | Production/staging/certification fail closed without durable storage. No dedicated reconnect loop was found. | Partial | Medium |
| Healthcare rooms | Worker crash | Rooms are API/database driven. Worker crash does not remove durable room, lifecycle, participant, consent, or report rows. | Yes | Low |
| Healthcare rooms | Scheduler crash | No scheduler-owned healthcare-room lifecycle path was found. | Yes | Low |
| Healthcare rooms | API restart | Durable rooms, lifecycle events, participants, consents, moderation reports, and replay lineage can be reloaded. Non-production fallback state is lossy. | Partial | Medium |
| Healthcare rooms | Render restart | Same as API restart. Production durable storage protects room state; fallback/runtime client state can be lost. | Partial | Medium |
| Healthcare rooms | Network partition | If Prisma is unreachable in production, healthcare room operations fail closed. Active calls may need client reconnect and state refresh. | Partial | Medium |
| Healthcare rooms | Outbox backlog | Room operations are not primarily outbox-driven. Moderation/audit side effects may be delayed where emitted. | Partial | Low |
| Escrow | Redis unavailable | Protected transaction checkout, paid webhook funding, and release can still use DB/payment/wallet paths. Timeout, auto-release, visit-safety no-checkout, and marketplace scheduler jobs are delayed. | Partial | Medium |
| Escrow | Database reconnect | Payment webhook inbox, escrow transitions, release attempts, disputes, and reconciliation rows are durable, but checkout persistence is partially asynchronous and no Prisma reconnect supervisor was found. | Partial | Medium |
| Escrow | Worker crash | BullMQ domain queues retry with attempts/backoff/DLQ. Timeout sweep and stale release-pending recovery have test coverage. | Yes | Low |
| Escrow | Scheduler crash | Scheduler leases are persisted, lease expiry allows failover, and deterministic job IDs suppress duplicate run slots. Missed work waits for scheduler recovery. | Yes | Medium |
| Escrow | API restart | `onModuleInit()` hydrates escrow state. Tests cover stale release-pending recovery, timeout hydration, duplicate webhook retry, and active dispute guards. | Yes | Low |
| Escrow | Render restart | Same as API restart. The largest exposure is an in-flight checkout after payment initialization but before protected transaction persistence completes. | Partial | Medium |
| Escrow | Network partition | Duplicate webhooks and release attempts are mostly replay-safe after recovery. If DB is partitioned, funding/release/dispute writes must wait and retry. | Partial | Medium |
| Escrow | Outbox backlog | Financial state should persist independently. Outbox backlog delays lifecycle, audit, trust, and reconciliation propagation but should not double-settle principal. | Yes | Low |
| Outbox | Redis unavailable | Operational outbox is Prisma-backed and does not require Redis. Redis-dependent queue jobs are separate. | Yes | Low |
| Outbox | Database reconnect | Dispatcher cannot claim rows while Prisma is down. Pending/failed rows remain in the table and are picked up by the next successful tick. | Yes | Medium |
| Outbox | Worker crash | Processing rows older than the stale-processing window are reset to pending and retried. Concurrent claim tests cover one-owner processing. | Yes | Low |
| Outbox | Scheduler crash | Outbox dispatch runs from its module timer, not the scheduler-owner queue path. Restart resumes from durable rows. | Yes | Low |
| Outbox | API restart | Pending and failed rows persist. Stale `processing` rows recover after the configured stale threshold. | Yes | Low |
| Outbox | Render restart | Same as API restart. Rows survive if Prisma storage is available. | Yes | Low |
| Outbox | Network partition | Dispatch failures are marked failed with retry scheduling. Non-audit events currently trace/log, so external delivery semantics are limited. | Partial | Medium |
| Outbox | Outbox backlog | Built-in backlog handling uses `availableAt`, attempts, limits, and stale-claim recovery. Exhausted rows remain failed without a DLQ handoff. | Partial | Medium |

## Idempotency Guarantees

The following idempotency guarantees are backed by durable keys, deterministic job IDs, or tested state-machine behavior:

- Operational outbox rows use a unique `idempotencyKey`; enqueue returns existing processed rows and resets eligible pending/failed rows safely.
- BullMQ domain queue jobs derive deterministic job IDs for replay/media/notification/moderation and scheduled protected-transaction, visit-safety, and marketplace jobs. Duplicate scheduler attempts converge on the same job ID.
- Distributed scheduler leases use the `DistributedLease.resource` unique key with TTL-based recovery for expired owners.
- Wallet ledger entries use durable unique `businessKey`, `reference`, and optional `idempotencyKey` fields. Tests cover ledger/business-key replay after process state loss.
- Wallet settlements and payouts replay by normalized reference and assert that the repeated request matches the original financial facts.
- Appreciation requires a UUID v4 `Idempotency-Key`, stores a request hash in `AppreciationIdempotencyRecord`, and rejects same-key/different-request replays.
- Appreciation wallet debit, platform credit, tip, creator earnings, audit, outbox, and idempotency rows are written in a database transaction with serializable isolation when supported.
- Payment webhooks use `PaymentWebhookReceipt` unique keys and provider/event uniqueness, plus processing leases, so retryable claims are owned by one worker and duplicates are suppressed after apply.
- Escrow funding, transitions, release attempts, dispute actions, timeout expiry, auto-release, and reconciliation writes carry durable idempotency keys in the audited service paths.
- Escrow release uses a process-local lock plus durable release-attempt lookup/upsert. Tests cover duplicate paid webhooks, stale release-pending recovery, and cross-worker pending release blocking.
- Consultation clinical intakes, notes, attachments, access events, emergency access grants, governance requests, attachment grants, and timeline events have idempotency keys and schema-level unique indexes for key clinical operations.
- Healthcare room lifecycle transitions use expected version/status checks. Room type immutability, stale mutation rejection, production fail-closed durable storage, and consent gates are covered by tests.

Not guaranteed:

- `CreatorEconomyService` event recording has no durable idempotency key and no persistence.
- `NotificationService` enqueue generates random/time IDs and stores records in memory.
- Healthcare room consent history accepts an optional idempotency key, but the reviewed schema does not show a unique consent idempotency constraint. Repeated consent submissions can add duplicate history rows even when latest-decision semantics remain usable.
- Some payment/protected-checkout initialization paths persist asynchronously after returning in-memory state, which creates a crash window before durable intent exists.

## Replay Guarantees

Strong replay paths:

- Wallet settlement/payout/ledger replay by reference and business key.
- Appreciation replay by durable idempotency record and request hash.
- Payment webhook replay by provider event receipt and processing lease.
- Escrow paid webhook replay, timeout sweep, stale release-pending recovery, duplicate release attempt suppression, and dispute guard replay.
- Operational outbox replay for pending, failed, and stale-processing rows.
- Consultation clinical continuity replay and hydration for covered clinical entities.
- Healthcare room lifecycle mutation replay protection through expected version checks.

Partial replay paths:

- Redis-backed jobs replay through BullMQ attempts/backoff and deterministic IDs only when Redis is available and workers are running.
- Scheduler-owned jobs recover after lease expiry, but prolonged scheduler downtime delays work and may require operational catch-up checks.
- Consultations outside the durable clinical bundle have mixed in-memory/persistence behavior and should not be assumed as strongly replay-safe as clinical records.
- Healthcare room fallback mode is intentionally non-durable and not replay-safe across process restarts.
- Notification outbox/audit signals can replay if an outbox row was written, but the notification record itself cannot be replayed from durable storage.

No durable replay path found:

- General creator-economy in-memory events.
- In-memory notification records.
- Optional fire-and-forget outbox emits that fail before the outbox row is created.

## Recovery Gaps

1. Database reconnect supervision is missing from the audited services. Prisma connects/disconnects on lifecycle hooks, and individual calls can fail, but there is no domain-wide recovery loop, circuit breaker, or readiness policy that proves reconnect behavior under a live partition.
2. Notifications need durable storage or queue-backed delivery before they can be considered disaster-recovery safe. The current process-local map loses queued/delivered status on API or Render restart.
3. General creator-economy analytics need a durable event log and idempotency key before production recovery can be claimed. Appreciation-created `CreatorEarningsEntry` rows are durable, but `CreatorEconomyService` metrics are not.
4. Standalone Redis processors for replay processing, media transcoding, push notifications, and moderation events currently validate payloads and return placeholder results. Queue resilience exists at the contract level, but real downstream recovery is not proven.
5. Operational outbox has no DLQ handoff for exhausted rows. Rows stop being claimed after max attempts and require operator inspection or manual reset.
6. Operational outbox non-audit dispatches mostly trace/log rather than deliver to concrete external providers. Backlog recovery protects row state, not full external side-effect completion.
7. Payment initialization and protected checkout include asynchronous persistence/outbox emission windows. A crash after provider initialization but before durable local intent can require webhook retry or manual reconciliation.
8. Escrow release locking is process-local. Durable attempts and transitions reduce duplicate settlement risk, but multi-instance races still depend on database uniqueness, status checks, and wallet idempotency rather than a distributed release mutex.
9. Scheduler recovery depends on lease TTL and a live scheduler role. A crash before enqueue releases on explicit error, but a process death after lease acquisition can delay the run until TTL expiry.
10. Redis outage delays protected transaction timeout jobs, visit safety no-checkout jobs, healthcare marketplace ops, and any future real push/replay/media/moderation workers.
11. Healthcare room production storage fails closed, which is correct for safety, but active sessions need client reconnect and refresh behavior when the API or Render restarts.
12. Consultation clinical continuity is strong, but non-clinical booking/session state should be reviewed before declaring the entire consultations subsystem fully replay-safe.

## Operational Risks

- Monitor Prisma availability separately from API liveness. The API can be alive while durable writes fail.
- Monitor Redis producer, worker, scheduler, queue depth, failed jobs, delayed jobs, DLQ counts, and stalled jobs. Queue contracts expose metrics, but operator alerting is still required.
- Monitor `OperationalOutboxEvent` counts by status, age, attempts, and aggregate type. A backlog can hide delayed audit, notification, wallet, escrow, and discovery side effects.
- Alert on outbox rows at or above max attempts because they will not self-drain without intervention.
- Alert on `PaymentWebhookReceipt` retryable/failed receipts and lease age. Missing payment intents can be recovered by webhook replay only if the receipt remains visible.
- Alert on escrow `release_pending`, stale release-pending age, due timeout rows, active dispute anomalies, and reconciliation drift.
- Alert on wallet durable balance mismatches reported by ledger replay reconciliation.
- Alert when runtime roles are misconfigured. API-only roles cannot process queues, worker-only roles cannot schedule, and scheduler absence delays timeout/no-checkout work.
- Treat Render restart as a normal production event. Any subsystem that only stores state in memory should be considered lossy on every deploy/restart.
- Confirm clock synchronization for lease TTL, webhook leases, outbox `availableAt`, escrow auto-release, and visit safety scans.
- Confirm database migrations include the audited unique indexes before production rollout. Replay guarantees depend on schema uniqueness being present in the deployed database.

## Subsystem Readiness Summary

| Subsystem | DR Readiness | Notes |
|---|---|---|
| Wallet | Strong with caveats | Durable ledger keys, hydration, and reconciliation exist. Main caveat is database failure/crash windows around in-flight writes. |
| Appreciation | Strong | Durable idempotency, transaction bundling, wallet debit guard, and tests support replay safety. |
| Creator earnings | Mixed | Appreciation-created earnings are durable. General creator-economy event metrics are in-memory and lossy. |
| Notifications | Weak | In-memory notification records are not safe across API/Render restarts. Queue contracts exist but runtime delivery is not proven. |
| Consultations | Moderate to strong | Clinical continuity is strong and tested. Non-clinical transient state remains less proven. |
| Healthcare rooms | Moderate | Production fail-closed durable storage is safe. Fallback mode and active reconnect continuity are less durable. |
| Escrow | Strong with caveats | Webhook, release, timeout, dispute, and stale recovery tests are strong. Checkout async persistence and Redis scheduler dependency remain risks. |
| Outbox | Strong with operational caveats | Durable retry, stale recovery, and idempotent claiming exist. Exhausted rows and non-audit dispatch semantics require operations. |

## Required Follow-Up Before Claiming Full Disaster Recovery

1. Add durable notification storage or queue-backed delivery with idempotent notification keys.
2. Add a durable creator-economy event log for general creator analytics, or clearly mark the current metrics as best-effort only.
3. Add explicit DB reconnect/readiness behavior and chaos tests for Prisma partitions.
4. Add outbox exhausted-row operations: DLQ, reset command, dashboard, or alert-backed runbook.
5. Replace standalone queue placeholder processors with real replay/media/push/moderation recovery implementations before relying on those queues.
6. Close the protected checkout/payment initialization crash window by ensuring durable local intent is committed before any externally visible success path.
7. Validate multi-instance escrow release under real database concurrency, not only process-local locking.
8. Add production runbooks for Redis outage, scheduler failover, queue backlog, webhook replay, wallet reconciliation, escrow reconciliation, and room reconnect incidents.


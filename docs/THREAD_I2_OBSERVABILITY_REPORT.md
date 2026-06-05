# THREAD I2 Observability, Incident Operations, And Runtime Forensics

Date: 2026-06-01
Scope: logging, tracing, correlation, runtime diagnostics, incident response, operational visibility.

This thread did not redesign product flows. It added observability hooks and read-only operational views around existing payment, escrow, wallet, moderation, queue, lease, outbox, audit, and clinical-continuity behavior.

## Observability Coverage Report

Implemented runtime correlation coverage:

- `requestId`: emitted by request middleware and propagated into payment webhooks and audit metadata.
- `webhookEventId`: emitted by payment webhook receipt, duplicate suppression, failure, and processed logs.
- `transactionId`: emitted for payment references, payment transaction IDs, settlement references, and webhook transitions.
- `escrowId`: emitted for protected payment funding, release, settlement, recovery, and stale escrow snapshots.
- `consultationId`: extracted by shared correlation helpers when present in clinical or queue metadata.
- `moderationCaseId`: emitted for moderation case creation, replay, transition, and escalation.
- `outboxEventId`: emitted by operational outbox lineage and dispatch retry/processed logs.
- `workerJobId`: emitted by queue enqueue, completion, retry, failure, and DLQ logs.
- `schedulerLeaseId`: emitted by distributed lease and scheduler-owner claim/contention logs.

Implemented structured logging for:

- API startup/shutdown signals.
- Queue enqueue, worker completion, retry scheduling, worker errors, and DLQ publish.
- Distributed lease acquired, renewed, contention, skipped release, and released states.
- Scheduler skipped, claimed, and contention states.
- Payment webhook received, invalid signature, duplicate suppression, processed, and processing failure.
- Escrow payment funding, late payment ignored, amount mismatch, release started, blocked, pending, settlement executed, released, and recovery completed.
- Wallet settlement replay/recording and payout requested/rejected/replayed/transitioned.
- Moderation case creation, replay, transition, escalation creation, and escalation action.
- Clinical continuity persistence and bundle failures.
- Operational outbox dispatch ticks, retries, and processed events.

Implemented read-only operational endpoints:

- `GET /api/ops/observability/coverage`
- `GET /api/ops/observability/metrics`
- `GET /api/ops/observability/incidents`
- `GET /api/ops/observability/incidents/:kind`

Incident snapshot generators now cover:

- `stuck_release_pending`
- `replay_storms`
- `dlq_growth`
- `moderation_backlog`
- `stale_trust_states`
- `scheduler_lease_contention`
- `wallet_drift`
- `webhook_replay_anomalies`

Metrics surfaces now expose:

- Queue depth, active, delayed, failed, completed, and DLQ counts.
- Outbox status counts.
- Webhook receipt status counts, duplicate counts, and latency.
- Payment mismatch count and missing provider record count from reconciliation.
- Stale escrow count.
- Moderation backlog and critical open counts.
- Trust suspension/stale trust counts.
- Wallet ledger integrity drift count.
- Incident severity counts.

## Distributed Turbulence Visibility

Cluster behavior is now reconstructable from runtime evidence:

- Duplicate scheduler attempts can be traced through `schedulerLeaseId`, resource, queue name, job ID, owner ID, and lease outcome.
- Worker crashes or retry exhaustion can be traced through `workerJobId`, queue name, attempts, retry scheduling, and DLQ evidence.
- Webhook replay storms can be traced through event ID, duplicate count, processing status, attempts, lease expiry, and related transaction/escrow IDs.
- Escrow release races can be reconstructed from release pending, settlement execution, release attempt, wallet settlement, and recovery logs.
- Outbox dispatch failures can be reconstructed from `outboxEventId`, aggregate, event type, attempts, max attempts, retry delay, and last error.

## Remaining Blind Spots

- Logs are structured JSON, but there is no external log sink or trace backend wired in this thread.
- Metrics are API JSON surfaces, not Prometheus/OpenTelemetry exporters.
- Queue metrics depend on Redis availability; during Redis loss the endpoint reports unavailability rather than cached historical depth.
- Scheduler lease contention snapshots show current/expired lease rows, while live contention counts are best reconstructed from logs.
- Clinical continuity logs capture persistence warnings, but some legacy clinical actions may not carry `consultationId` directly in the failure log unless adjacent timeline/audit metadata is available.
- Wallet drift snapshot uses read-only ledger integrity. Durable balance reconciliation still lives behind the existing reconciliation method because it can emit audit/outbox records.

## Recommended Dashboards

- Runtime health: startup/shutdown, readiness state, Redis/BullMQ availability, Prisma availability.
- Queue operations: per-queue waiting, delayed, active, failed, completed, DLQ waiting, DLQ failed.
- Scheduler/lease safety: lease owner, active leases, expired leases, contention logs by resource.
- Webhook inbox: receipt count, duplicate count, retryable count, failed count, latency p50/p95/max.
- Payment reconciliation: mismatch count, missing provider records, unmatched provider records.
- Escrow recovery: stale `release_pending`, release attempts by status, recovery completed, release blocked.
- Wallet integrity: ledger failures, payout failures, settlement replay count.
- Moderation/trust: backlog by status/severity, crisis/medical escalations, stale trust state count, suspension count.
- Clinical continuity: persistence failures, bundle failures, emergency access and clinical timeline write failures.
- Outbox: pending/processing/failed/processed counts, retry delay, max attempts, stale processing recovery.

## Recommended Alerts

- Critical: `wallet_drift` fails or wallet ledger failure count is greater than zero.
- Critical: moderation backlog includes any `critical` open case or `crisis_escalated` case.
- High: any stale `release_pending` older than 15 minutes.
- High: webhook replay storm duplicate count is greater than or equal to 5 for one event.
- High: webhook receipt remains `processing` after lease expiry.
- High: queue metrics unavailable while workers or schedulers are expected to run.
- High: DLQ waiting or failed count greater than zero.
- Medium: any expired distributed lease row remains after one scheduler cadence.
- Medium: outbox failed count greater than zero for more than one dispatch interval.
- Medium: stale trust state count greater than zero.
- Medium: payment mismatch count greater than zero in the latest reconciliation report.
- Medium: clinical continuity persistence failure is logged.

## Operational Escalation Matrix

| Incident | Primary Owner | Secondary Owner | First Action |
| --- | --- | --- | --- |
| Redis outage | Infrastructure | Backend | Follow Redis outage recovery and freeze bulk retries. |
| Worker crash or DLQ growth | Backend | Infrastructure | Pull queue/DLQ metrics and inspect workerJobId logs. |
| Payment mismatch | Payments | Finance Ops | Freeze tied releases/payouts and reconcile provider records. |
| Webhook replay storm | Payments | Backend | Inspect webhook receipts, signatures, duplicate count, and leases. |
| Stuck escrow release | Backend | Payments | Inspect escrow release logs, attempts, wallet settlement, and disputes. |
| Wallet drift | Finance Engineering | Backend | Stop payouts and reconcile ledger integrity before mutation. |
| Moderation emergency | Trust and Safety | Clinical Safety | Lock unsafe visibility and process cases with versioned actions. |
| Stale trust state | Trust Operations | Search/Discovery | Freeze provider promotion and verify durable credential status. |
| Clinical continuity failure | Clinical Operations | Privacy/Security | Reconstruct timeline/audit/bundle state before user-facing claims. |
| Outbox retry growth | Backend | Infrastructure | Check outboxEventId, aggregate, attempts, and dispatch health. |

## Validation

- `npm run check:api:direct` passed: 141 tests passing.

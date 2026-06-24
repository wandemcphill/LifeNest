# LifeNest Ops Runbooks

Owner: Ops/Docs
Status: Concise operator checklists for review-gated protected transactions, visit safety, and release readiness.

These notes document operating expectations only. They do not approve production launch, clinical policy, payment policy, or sensitive-data handling by themselves.

## Protected Transaction Lifecycle

Use this checklist when reviewing escrow-backed checkout from quote through closeout.

- Confirm the transaction was created through protected checkout, not inferred from ordinary payment or marketplace verification.
- Check `status`, `buyerId`, `recipientId`, `entityType`, `entityId`, `principalAmount`, `escrowFeeAmount`, `totalPaymentAmount`, `paymentReference`, `autoReleaseAt`, and timestamps.
- Treat `quoted` and `awaiting_payment` as pre-hold states; do not promise recipient settlement before `funded_held`.
- Treat `funded_held`, `accepted`, `in_progress`, and `completion_submitted` as releasable only when the participant release path, admin override path, or auto-release path is valid.
- Treat `released`, `refunded`, `cancelled`, and `expired` as terminal for normal operator action.
- Verify every manual release has an idempotency key, actor, method, and release attempt record before marking the case complete.
- After release, reconcile principal settlement and escrow fee records against the transaction total and provider reference.
- If any open active dispute exists, freeze normal release handling and follow the dispute checklist.

## Dispute Handling

Use this checklist for `open`, `evidence_requested`, `under_review`, and `escalated` escrow disputes.

- Confirm the dispute belongs to the escrow transaction under review and was opened by a transaction participant.
- Confirm the escrow is post-funding and pre-release before accepting a new dispute.
- Record severity, reason, opened-by actor, timestamps, and active dispute status.
- Request evidence only through the dispute evidence upload flow; do not ask users to send raw files through chat, email, or support notes.
- Keep evidence, reviewer notes, provider payloads, and raw metadata out of public/member-facing responses.
- Move status to `evidence_requested`, `under_review`, or `escalated` only when the operator action and reason are recorded.
- Resolve only through approved final statuses: `resolved_released`, `resolved_refunded`, `resolved_split`, `rejected`, or `cancelled`.
- For `resolved_released`, ensure the release path uses an admin/moderator actor and a dispute-specific idempotency key.
- For refund or split outcomes, record the settlement policy reference and reconcile the held amount before notifying parties.

## Stale `release_pending` Review

`release_pending` should be short-lived because it represents accepted release verification while settlement and final status are being completed.

- Review any `release_pending` transaction older than 15 minutes.
- Confirm whether a matching release attempt exists with status `accepted`, `blocked`, `replayed`, `expired`, or `rejected`.
- Check whether settlement or escrow-fee recording completed but the final transaction status did not advance.
- Check for duplicate workers, retry storms, or idempotency-key reuse against a different escrow.
- If an active dispute opened during release, stop normal release handling and follow the dispute checklist.
- If payment provider state is ambiguous, keep the transaction held and escalate to payments/reconciliation review.
- Do not manually mark `released` unless settlement evidence, actor authorization, and idempotency evidence are all present.
- Add the transaction to the reconciliation report with the review timestamp and operator outcome.

## Redis Outage Recovery

Use this checklist when BullMQ, scheduler leases, or Redis readiness become unhealthy.

- Pull `GET /api/ops/observability/metrics` and confirm `queues.available`, `queues.totals`, `schedulerLeases`, and incident severity counts.
- Treat failed queue metrics as fail-closed readiness for workers and schedulers. API surfaces that do not require queues may degrade, but scheduled settlement and timeout work must be considered interrupted.
- Freeze manual bulk retries until Redis connectivity is stable for at least one full scheduler cadence.
- After Redis returns, check `scheduler_lease_contention`, `dlq_growth`, and `stuck_release_pending` snapshots.
- Verify duplicate scheduler attempts use the same job IDs before allowing workers to process backlog.
- Re-run failed jobs only after confirming outbox `failed` count, DLQ count, and lease holders are explainable.
- Record outage start/end, affected queue names, lease resources, Redis endpoint, and the first clean metrics snapshot after recovery.

## Stuck `release_pending` And Worker Crash Recovery

Use this when a worker crash, interrupted dispatch, or settlement failure leaves escrow in a partially completed state.

- Start with `GET /api/ops/observability/incidents/stuck_release_pending`.
- For each escrow, collect `escrowId`, `paymentReference`, release attempt ID, idempotency key, settlement reference, fee reference, and wallet ledger entries.
- Check runtime logs for `escrow.release.pending`, `wallet.settlement.recorded`, `escrow.release.settlement_executed`, and `escrow.release.recovery_completed`.
- If an active dispute exists, stop recovery and follow the dispute checklist.
- If wallet settlement and fee recording already exist, rely on idempotent replay paths rather than creating manual ledger entries.
- Run the protected-transaction timeout sweep through the approved worker/scheduler path, then confirm the escrow leaves `release_pending`.
- Close only after reconciliation shows no duplicate principal settlement and no missing escrow fee record.

## Stranded Creator Earnings And Maintenance Chain Stall

Use this when creator appreciation earnings are not being paid out — i.e. `CreatorEarningsEntry` rows remain `pending`/`releasing` past their `holdUntil`. The R4/R5 maintenance tick is a self-rescheduling BullMQ job; `/api/ready` only proves a worker is attached to the queue, not that the tick is firing, so a dead-lettered or wedged chain can strand funds behind a green health state. This detector closes that gap.

Triggers:
- Active page: `creator_earnings_maintenance_stranded` (severity `warning`) emitted by the maintenance tick to `ALERT_WEBHOOK_URL` (throttled per process by `STRANDED_EARNINGS_ALERT_INTERVAL_MS`, default hourly).
- Pull surface: `GET /api/ops/observability/incidents/stranded_creator_earnings` (admin/moderator).

Steps:
- Read the incident: `strandedCount`, `thresholdMinutes` (`OBSERVABILITY_STRANDED_EARNINGS_MINUTES`, default 30), and the sampled `earningsId`/`tipId`/`recipientId`/`releaseAttempts`/`releaseLeaseOwner` evidence.
- Confirm the chain is alive: check worker logs for `creator_earnings_maintenance_runtime_asserted` at boot and recurring `job.completed` events for queue `creator-earnings-maintenance`. Absence means the self-rescheduling chain stopped — restart the worker, which re-arms the chain via `onModuleInit` enqueue.
- Verify the worker/scheduler service is up and `/readyz` (worker health port) returns ready; verify Redis is reachable.
- Inspect the dead-letter queue for `creator-earnings-maintenance` exhausted jobs.
- Once the chain is firing again, the release saga drains the backlog idempotently (deterministic `earnings:<id>:release` business key credits each creator at most once). Confirm `strandedCount` returns to 0 on the next incident read.
- If entries are stuck in `releasing` with a stale `releaseLeaseUntil`, the next tick reclaims the expired lease automatically; do not hand-edit balances.

## Payment Mismatch Recovery

Use this when provider records, wallet ledger, escrow totals, or reconciliation reports disagree.

- Pull latest payment and escrow reconciliation summaries from `GET /api/ops/observability/metrics`.
- Compare provider reference, provider status, amount, currency, local payment status, escrow total, principal amount, escrow fee amount, and wallet split entries.
- Treat amount or currency mismatches as high severity and freeze release or payout actions tied to the reference.
- Check `wallet_drift` and payment mismatch counts before retrying any webhook or settlement action.
- Reconcile with provider dashboards using event IDs and references; do not trust webhook order alone.
- If wallet ledger integrity fails, stop payouts and escalate to finance engineering before any manual correction.
- Record the canonical source, mismatch fields, operator, and final reconciliation report ID.

## Webhook Replay Recovery

Use this for duplicate provider events, delayed webhooks, out-of-order events, retryable receipts, or replay storms.

- Start with `GET /api/ops/observability/incidents/replay_storms` and `GET /api/ops/observability/incidents/webhook_replay_anomalies`.
- Identify `webhookEventId`, provider, transaction reference, processing status, received count, duplicate count, processing attempts, and lease expiration.
- Confirm invalid signatures are rejected and do not mutate payment, escrow, wallet, or outbox state.
- For retryable receipts, check the runtime log sequence: `payment.webhook.received`, duplicate suppression if present, `payment.webhook.processing_failed`, and later `payment.webhook.processed`.
- For out-of-order status changes, confirm regression logs/audit show the older status was ignored.
- Do not replay payloads by hand until the idempotency receipt and provider signature status are known.
- After recovery, confirm duplicate count stops increasing and reconciliation mismatch count returns to zero.

## Moderation Emergency Response

Use this for crisis escalation, medical misinformation, stale moderation queues, or unsafe visibility risk.

- Pull `GET /api/ops/observability/incidents/moderation_backlog`.
- Prioritize `critical`, `crisis_escalated`, `medical_escalated`, and cases older than the backlog threshold.
- Confirm `moderationCaseId`, status, version, escalation status, safe-response requirement, and amplification lock.
- Use only versioned moderation actions with idempotency keys; reject stale writes instead of overriding the case.
- Check runtime logs for `moderation.escalation.created`, `moderation.escalation.applied`, and `moderation.case.replayed`.
- If moderation backlog affects discovery or feeds, freeze affected visibility until cases are resolved or dismissed.
- Record case IDs, operator, decision, version, and post-action visibility state.

## Healthcare Trust Freeze

Use this when provider suspension, stale trust badges, expired credentials, or trust invalidation races affect discovery.

- Pull `GET /api/ops/observability/incidents/stale_trust_states`.
- Freeze new discovery promotion for affected subjects when a non-approved, expired, suspended, revoked, or rejected record still has trust evidence.
- Verify the provider or pharmacy is suppressed in discovery and medical search before closing the incident.
- Check audit lineage for credential status changes, trust-badge clearing, and moderation-safe visibility.
- Do not restore visibility from cache state alone; require durable verification status and refreshed discovery/search index evidence.
- Record subject type, subject ID, verification ID, status, trust badge type, and cache/index refresh time.

## Clinical Continuity Restoration

Use this when clinical persistence, timeline lineage, attachment governance, or emergency access durability fails.

- Search runtime logs for `clinical_continuity.persistence_failed` and `clinical_continuity.bundle_failed`.
- Identify consultation ID, patient ID, professional ID, entity type, idempotency key, and persistence warning from adjacent audit/timeline entries.
- Do not recreate clinical records manually unless the durable bundle state and timeline lineage are understood.
- Verify the consultation timeline, clinical intake, notes, prescriptions, lab orders, attachments, access grants, and audit events agree.
- Restore by replaying the original idempotent clinical action where possible.
- If clinical continuity cannot be reconstructed, escalate to clinical operations and privacy/security before user-facing claims.
- Record affected consultation IDs, missing durable rows, restored rows, operator, and final continuity check.

## Visit-Safety Alerts

Use this checklist for `no_checkout`, `suspicious`, or `escalated` visit-safety sessions.

- Confirm the session participant, provider, entity linkage, expected start, expected duration, and current status.
- Confirm location consent exists before collecting check-in, GPS, or check-out coordinates.
- Treat `no_checkout_detected`, `suspicious_duration`, and admin escalation as safety-critical events.
- Review redacted location precision and event timestamps; do not expose raw GPS data outside privileged support/safety tooling.
- Send user-facing notifications with generic safety language only.
- Escalate immediately when a session is `escalated`, repeats `no_checkout`, or has conflicting check-in/check-out evidence.
- Close the operational alert only after an admin note records outcome, actor, timestamp, and whether follow-up is required.
- Keep visit-safety review separate from clinical, emergency-service, or legal claims unless those policies have explicit approval.

## Admin Observability Launch Checks

Use this before launch cutover or incident drills for admin protected-transaction and moderation surfaces.

- Treat the admin dashboard readiness chips as navigation/readiness hints only; static modules are not launch evidence.
- Protected Transactions must show live protected transaction and dispute reads before operator action. If optional reconciliation or visit-safety chips show `error`, keep release/visit-safety decisions in manual review until the source is recovered or the incident is accepted by ops.
- A `derived` reconciliation chip means the page derived reconciliation rows from live escrow rows because no reconciliation report rows were returned. Confirm `GET /api/ops/observability/metrics` before using derived rows for finance closeout.
- Do not act from synthetic protected-transaction rows. A failed live read should show empty panels and a retry path, not fallback escrow data.
- Moderation Queue actions must include the case version and an idempotency key. If the API reports a stale version, refresh the queue and re-review the updated case before acting.
- If a moderation filter read fails, do not use rows from a different filter as current queue state. Retry the live read and compare with `GET /api/ops/observability/incidents/moderation_backlog` for critical cases.
- Record source chip states, last successful live-read time, operator, action ID, and incident snapshot ID when closing launch-readiness findings.

## Migration And Application Checklist

Use this checklist before applying Prisma/database changes in any shared environment.

- Run `npm run check:prisma:dev` locally and address failures or documented skips.
- Ensure `DATABASE_URL` is present and points to the intended PostgreSQL database; never run migration commands against an unknown default.
- Run `npm run prisma:generate` after schema changes and before API type/test gates.
- Generate reviewable SQL with `npm run prisma:migrate:create-only`; review `migration.sql` before any apply/deploy command.
- Confirm additive changes, enum changes, indexes, and foreign keys are safe for existing data.
- Back up the target database or confirm platform-managed restore coverage before applying shared-environment migrations.
- Apply migrations through the approved deployment path, not from an ad hoc local shell.
- After apply, run readiness checks, targeted API checks, and reconciliation queries for affected domains.
- Record migration name, commit SHA, operator, environment, start/end time, and rollback/restore plan.

## Integration Requirements

Protected transactions, discovery, healthcare marketplace, payments, wallet, notifications, analytics, and visit safety must agree on these boundaries before release claims.

- Discovery may show `escrowAvailable` only when protected-transaction policy or trust-signal state confirms real hold, release, dispute, and settlement capability.
- Protected checkout must distinguish direct payment from escrow hold; secure checkout alone is not escrow.
- Payment webhooks must be idempotent and must reconcile provider amount, currency, reference, and protected transaction metadata.
- Wallet settlement must account for principal and escrow fees separately.
- Dispute and visit-safety evidence must stay role-scoped and redacted in public/member DTOs.
- Queue jobs for protected-transaction timeouts and visit-safety no-checkout detection must use stable idempotency keys and bounded retry behavior.
- Admin/moderator transitions must emit audit, analytics, and notification events without leaking PHI, raw GPS, evidence URLs, provider payloads, or reviewer notes.
- UI copy should use neutral pending/review language until payments, legal, safety, and clinical owners approve final policy.

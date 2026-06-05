# LifeNest Controlled Pilot Runbooks

These runbooks are for a tightly supervised pilot. Use them to preserve manual review, operational lineage, and healthcare trust continuity. Do not use them to expand public onboarding or bypass clinical safety review.

## Guarded Pilot Controls

- `disable_consultations` blocks new consultation bookings and slot holds.
- `disable_prescriptions` blocks prescription issuance.
- `freeze_escrow_release` blocks manual release challenge creation, release attempts, and manual timeout release runs.
- `freeze_payouts` blocks payout requests, payout transitions, and wallet withdrawals.
- `disable_discovery` blocks public discovery and medical search read surfaces.
- `hide_providers` blocks public provider, hospital, laboratory, and provider availability visibility.
- `hide_pharmacies` blocks public pharmacy verification visibility.
- `disable_new_onboarding` blocks provider, hospital, laboratory, and pharmacy onboarding submissions and resubmissions.

## Payment Incident

1. Activate `freeze_escrow_release` and `freeze_payouts` with actor, reason, expiry, and review due time.
2. Create a `payment_incident` pilot review queue item and link the affected protected transaction, wallet account, payout, and provider.
3. Record a monitoring snapshot with webhook failures, reconciliation mismatches, stale release-pending escrow, and DLQ backlog.
4. Keep releases frozen until reconciliation and ledger replay agree.
5. Close the incident only after audit, outbox, wallet ledger, and protected transaction lineage can reconstruct the event.

## Trust Incident

1. Create or update a healthcare operational incident with linked provider, pharmacy, verification, and moderation case ids.
2. Apply `hide_providers`, `hide_pharmacies`, or `disable_discovery` if unsafe visibility is possible.
3. Queue `provider_legitimacy_review`, `pharmacy_review`, or `trust_override_review`.
4. Preserve reviewed evidence, reviewer identity, reason, and decision lineage.
5. Reinstate visibility only through reviewed pilot onboarding or operational governance.

## Moderation Incident

1. Queue `moderation_escalation` with subject, evidence, severity, and assignee.
2. If healthcare safety risk exists, activate `disable_prescriptions`, `hide_providers`, or `disable_consultations`.
3. Link the moderation case and any clinical attachment evidence to the incident.
4. Require reviewer reason and actor attribution for every access or decision.
5. Close after case state, discovery policy, and audit lineage agree.

## Provider Suspension

1. Create a suspension in operational governance with evidence and reason.
2. Activate `hide_providers` or subject-scoped discovery suppression.
3. Queue `provider_legitimacy_review`.
4. Move provider onboarding to probation or suspended status.
5. Reinstatement requires manual reviewer approval, operational notes, and staged visibility.

## Emergency Discovery Suppression

1. Activate `disable_discovery` for platform-wide risk or `hide_providers`/`hide_pharmacies` for domain risk.
2. Set an expiry and review due time; never leave an unreviewed freeze indefinite.
3. Record the reason, actor, scope, and linked evidence.
4. Monitor unresolved incidents and trust escalations while suppression is active.
5. Deactivate only after reviewer approval and incident linkage are complete.

## Webhook Outage

1. Activate `freeze_escrow_release` if settlement finality is unclear.
2. Queue `payout_review` or `trust_override_review` for affected providers.
3. Monitor webhook failures, DLQ backlog, stale release-pending escrow, and reconciliation mismatches.
4. Replay webhook inboxes only through durable idempotent processors.
5. Remove freezes after replay produces deterministic reconciliation.

## Redis Outage

1. Disable scheduler-driven operations if queue ownership is unstable.
2. Record a monitoring snapshot with DLQ backlog and queue outage notes.
3. Keep API surfaces producer-only; do not run manual side effects outside durable queues.
4. Resume workers after Redis readiness is restored.
5. Confirm missed jobs, leases, and DLQ state before closing.

## Postgres Outage

1. Treat readiness as failed closed.
2. Disable new onboarding, consultations, prescriptions, escrow release, and payouts.
3. Avoid accepting non-durable reviewer actions.
4. Restore database, then hydrate pilot configuration, freezes, queues, incidents, and monitoring snapshots.
5. Reopen only after persistence validation passes.

## Reconciliation Mismatch

1. Activate `freeze_escrow_release` and `freeze_payouts`.
2. Queue `payout_review` for affected provider or wallet accounts.
3. Record monitoring snapshot counts for reconciliation mismatches and stale release-pending escrow.
4. Compare provider webhook inbox, protected transaction state, wallet ledger, settlement rows, and payout rows.
5. Close after mismatch is resolved and postmortem lineage records the root cause.

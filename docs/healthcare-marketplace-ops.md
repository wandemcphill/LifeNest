# Healthcare Marketplace Ops Jobs

Owner: Healthcare Ops/Jobs/Docs Worker

## Scope

This package adds background-job utilities for healthcare marketplace maintenance without changing auth, payment, search, or privacy cores.

Source files:

- `apps/api/src/modules/healthcare-marketplace-ops/healthcare-marketplace-ops.service.ts`
- `apps/api/src/modules/healthcare-marketplace-ops/healthcare-marketplace-ops.module.ts`

`HealthcareMarketplaceOpsModule` is imported by `apps/api/src/app.module.ts` and registers the `healthcare-marketplace-ops` domain queue through the existing `QueueRegistryService`. The queue schedules a delayed `full_sweep` job on module init and re-enqueues the next sweep after each processor run.

## Jobs

| Job | Method | Suggested cadence | Existing APIs used |
| --- | --- | --- | --- |
| Credential expiry reminders | `runCredentialExpiryReminderJob` | Daily | `VerificationService.listVerifications`, `NotificationService.enqueue` |
| Badge revocation on expiry | `runBadgeRevocationOnExpiryJob` | Hourly or daily | `VerificationService.expire` |
| Stale slot-hold release | `runStaleSlotHoldReleaseJob` | Every 1-5 minutes | `ConsultationService.listSlotHolds`, `ConsultationService.releaseSlotHold` |
| Availability cleanup | `runAvailabilityCleanupJob` | Daily | `ProfessionalService.listProfessionals`, `ProfessionalService.removeAvailabilityWindow` |

Each job accepts `now`, `dryRun`, and `limit` options and returns a structured result with `checkedAt`, `scanned`, `affected`, `skipped`, and per-item statuses. This keeps the utilities safe for direct tests, Cron, BullMQ, or a one-off operator run.

## Queue Integration

Queue contract:

- Queue name: `healthcare-marketplace-ops`
- Job name: `run-healthcare-marketplace-ops`
- Default cadence: `HEALTHCARE_MARKETPLACE_OPS_QUEUE_INTERVAL_MS`, defaulting to hourly
- Concurrency: `HEALTHCARE_MARKETPLACE_OPS_CONCURRENCY`, defaulting to `1`
- Job kinds: `full_sweep`, `credential_expiry_reminders`, `badge_revocation_on_expiry`, `stale_slot_hold_release`, `availability_cleanup`

Operators can still invoke one job directly for dry runs or one-off maintenance:

```ts
await ops.runCredentialExpiryReminderJob({ withinDays: 30 });
await ops.runBadgeRevocationOnExpiryJob();
await ops.runStaleSlotHoldReleaseJob({ graceMinutes: 0 });
await ops.runAvailabilityCleanupJob({ graceDays: 1 });
```

For a single maintenance sweep, call:

```ts
await ops.runAllHealthcareMarketplaceOps({
  credentialExpiryReminders: { withinDays: 30 },
  staleSlotHoldRelease: { graceMinutes: 0 },
  availabilityCleanup: { graceDays: 1 },
});
```

## Deployment Notes

- Run direct `dryRun: true` calls first in each environment and record the `affected` counts before relying on mutating queue sweeps.
- Keep credential reminder copy generic. The notification payload includes verification IDs and credential type metadata for routing/audit, but no document URLs or credential document contents.
- Reminder dedupe is in-process and suitable for direct/local execution. A queue-backed deployment should also provide durable job IDs or notification idempotency keys.
- Badge revocation relies on `VerificationService.expire`, which clears the trust badge for the verification record. Professional profile badge pruning should remain a separate service API change if product wants marketplace profile badges rewritten in place.
- Stale slot-hold release uses the public release API so held slots stop blocking new bookings without touching private consultation maps.
- Availability cleanup only removes windows with `effectiveUntil` older than the configured grace period. It does not alter provider verification status or active future availability.

## Verification

Focused direct specs live in `apps/api/test/healthcare-marketplace-ops.spec.ts` and cover:

- Generic credential renewal notification enqueue and in-process dedupe.
- Expired credential trust badge revocation through `VerificationService.expire`.
- Stale consultation slot hold release through `ConsultationService.releaseSlotHold`.
- Expired provider availability window removal through `ProfessionalService.removeAvailabilityWindow`.

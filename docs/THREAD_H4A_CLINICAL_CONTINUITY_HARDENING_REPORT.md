# THREAD H4A Clinical Continuity Hardening Report

Date: 2026-05-31

Scope: durable consultation, prescription, AI intake, clinical timeline, restart recovery, and auditability hardening. This thread did not redesign healthcare UX, expand marketplace flows, or touch wallet/escrow logic.

## 1. Consultation Durability Report

Consultation state now has restart hydration through `ConsultationService.hydrateDurableState()`, which reads durable consultation, slot hold, prescription, lab order, intake, clinical note, clinical attachment metadata, and clinical timeline rows from `HealthcareMarketplacePersistenceService`.

Implemented hardening:

- Added lifecycle timeline events for booking, payment marking, protected checkout attachment, confirmation, start, completion, cancellation, and rescheduling.
- Preserved existing in-memory service behavior for direct callers while adding persistence tracking and `flushClinicalPersistence()` for deterministic recovery tests.
- Added async durable clinical write wrappers for intake, clinical notes, attachment metadata, prescription issue/cancel, lab ordering, and lab status updates. Controller clinical write endpoints now await these wrappers before returning.
- Added transaction-bundled persistence for high-risk clinical writes so the clinical domain row, timeline event, durable audit row, and audit outbox event are committed together when Prisma and the operational outbox service are available.
- Extended Prisma `Consultation` durability with payment status, protected checkout metadata, and cancellation reason fields.
- Mapped service status values to Prisma enum values (`booked` -> `requested`, `live` -> `in_progress`) and back during hydration.

Residual caution:

- Existing base service APIs remain synchronous for compatibility and are now explicitly marked as compatibility paths. HTTP clinical write endpoints use durable async wrappers. Clinical domain rows, clinical timeline rows, audit rows, and audit outbox events are transaction-bundled for those high-risk clinical write paths.

## 2. Prescription Lineage Report

Prescription state is no longer process-only. Prescriptions now persist through `persistConsultationPrescription()` and hydrate back after restart.

Implemented hardening:

- Added structured prescription fields: prescribing provider, issued timestamp, dosage, route, duration, precautions, refill policy, pharmacy fulfillment metadata, idempotency key, actor id, actor role, parent prescription id, revision number, cancellation reason, and cancellation timestamp.
- Added revision lineage with `revisionOfPrescriptionId` / `parentPrescriptionId`.
- Added duplicate replay protection using consultation-scoped prescription idempotency keys.
- Added durable cancellation updates and clinical timeline events for prescription issue, revision, and cancellation.
- Durable prescription wrappers now bundle the prescription row, prescription timeline event, audit row, and audit outbox event into one persistence transaction where Prisma delegates and the outbox service are available.
- Extended Prisma `Prescription` with structured fields while preserving the legacy `instructions` field as a serialized compatibility payload.

## 3. AI Intake Persistence Report

Structured clinical intake can now be persisted and replayed safely through `recordClinicalIntake()`.

Persisted intake fields:

- symptom summary
- pain location/body-map metadata
- intake answers
- triage metadata
- escalation recommendation
- routing logic
- actor id and role
- idempotency key
- consultation, patient, and professional linkage

Replay safety:

- Duplicate intake submissions with the same consultation and idempotency key return the existing intake record instead of creating duplicate clinical context.

Clinical notes and attachment metadata are now first-class durable continuity rows:

- Provider notes persist through `ConsultationClinicalNote` with consultation, patient, professional, actor, note type, structured data, and idempotency linkage.
- Attachment metadata persists through `ConsultationClinicalAttachment` with durable object key, checksum, filename, MIME type, size, moderation status, escalation state, actor linkage, and idempotency linkage.
- HTTP note writes require the consultation provider or admin/moderator. Attachment metadata writes require a consultation participant or admin/moderator.

## 4. Consultation Replay Safety Report

Replay-safe behavior was added for the high-risk clinical write paths:

- Duplicate intake replay is idempotent.
- Duplicate prescription submission is idempotent.
- Duplicate clinical note submission is idempotent.
- Duplicate clinical attachment metadata submission is idempotent.
- Prescription revision replay is lineage-bound to the original prescription.
- Clinical timeline events use idempotency keys for major lifecycle and replay-prone events.
- Durable clinical write wrappers collect generated domain rows, timeline rows, audit rows, and audit outbox events into a single persistence bundle before flushing.
- Restart hydration reconstructs consultation continuity from durable rows.

Validated by `apps/api/test/consultation-continuity.spec.ts`.

## 5. Clinical Continuity Report

Added patient continuity reconstruction through `getPatientClinicalContinuity(patientId, professionalId?)`.

The continuity summary reconstructs:

- prior consultations
- structured clinical intake records
- structured clinical note records
- clinical attachment metadata
- prescription history and revisions
- lab test orders
- chronological clinical timeline events

This gives providers a durable patient context instead of starting every consultation from a blank runtime state.

## 6. Restart Survivability Report

Restart behavior now includes:

- consultation row hydration
- slot hold hydration
- prescription hydration
- lab order hydration
- clinical intake hydration
- clinical note hydration
- clinical attachment metadata hydration
- clinical timeline hydration

Focused restart validation confirms that a restarted `ConsultationService` can reconstruct the clinical continuity view after persisted writes.

Operational caveat:

- For HTTP clinical write paths, the controller awaits the durable persistence bundle before returning. The remaining loss window is limited to compatibility callers that still use the explicitly deprecated synchronous base service methods directly.

## 7. Auditability Assessment

Clinical timeline events now propagate audit metadata:

- provider id
- patient id
- consultation id
- prescription/intake/lab entity id
- clinical note and attachment metadata entity id
- actor role
- timestamp
- clinical event type

When `AuditService` is injected, clinical actions use durable audit logging where available, falling back to existing audit behavior otherwise.

Access hardening added after the initial H4A pass:

- Continuity summaries require the patient, the filtered provider, or an admin/moderator.
- Intake and timeline reads require consultation participant or admin/moderator access.
- Patient intake writes require consultation participant or admin/moderator access.
- Clinical note, prescription, and lab clinical writes require the consultation provider or admin/moderator.
- Attachment metadata writes require a consultation participant or admin/moderator.
- Prescription cancellation and lab status updates require the owning provider or admin/moderator.

## 8. Healthcare Operational Readiness Assessment

Readiness improved materially for controlled backend continuity scenarios:

- Prescriptions are durable, structured, reviewable, and revision-aware.
- Intake context survives restart.
- Provider notes are durable structured rows rather than only free text on the consultation.
- Attachment metadata is durable and linked to consultation continuity, including object key/checksum and moderation state.
- Clinical timeline reconstruction exists.
- Replay behavior is safer for duplicate intake, note, attachment metadata, and prescription submissions.
- Clinical HTTP write endpoints now await durable persistence completion and surface persistence failures.
- High-risk clinical writes now bundle domain persistence, timeline persistence, audit persistence, and audit outbox propagation transactionally.
- New clinical continuity read/write routes enforce participant/admin access boundaries.
- Prisma schema validates with the new clinical continuity tables and fields.

Not yet full production clinical-grade:

- Synchronous compatibility service methods still exist and should be retired or made internal-only before broader clinical launch.
- Attachment binary/object storage itself remains external to this thread; this hardening persists the durable metadata, object key, checksum, and moderation state needed to reconstruct continuity.
- Authentication and access-control review has initial coverage for new continuity endpoints, but should still receive a dedicated security review before real patient exposure.

Recommendation: suitable as a much stronger clinical continuity foundation for controlled backend hardening. Before high-stakes real-world clinical launch, retire direct synchronous clinical write usage, complete a dedicated clinical access-control review, and verify the external object-storage lifecycle that backs persisted attachment metadata.

## Verification

Commands run:

- `npx ts-node --transpile-only apps/api/test/consultation-continuity.spec.ts`
- `npx ts-node --transpile-only apps/api/test/healthcare-marketplace.spec.ts`
- `npx ts-node --transpile-only apps/api/test/healthcare-marketplace.controllers.spec.ts`
- `npx ts-node --transpile-only apps/api/test/healthcare-marketplace-ops.spec.ts`
- `npx ts-node --transpile-only apps/api/test/consultations.triage-specialist.spec.ts`
- `npx tsc --noEmit -p apps/api/tsconfig.json`
- `DATABASE_URL=postgresql://user:pass@localhost:5432/lifenest prisma validate --schema src/database/prisma/schema.prisma`

All listed checks passed after updating the stale pharmacy discovery fixture in `healthcare-marketplace.controllers.spec.ts`.

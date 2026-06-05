# THREAD H4C-A Clinical Security and Access Governance Report

Date: 2026-05-31
Updated: 2026-06-01

Scope: clinical continuity authorization hardening, attachment governance metadata, durable access lineage, emergency access infrastructure, and patient export/delete governance. This thread did not redesign consultation persistence, modify wallet/escrow logic, add UI, or build external object storage.

## 1. Authorization Boundary Report

Clinical controller reads and writes now route through explicit participant, provider, operational, or emergency-access checks before continuity data is returned or mutated.

Hardened surfaces:

- Continuity summary reads
- Intake reads and writes
- Clinical note reads and writes
- Attachment metadata reads and writes
- Attachment object access grants
- Prescription reads, issue, and cancellation
- Lab order reads, creation, and status updates
- Clinical timeline reads
- Patient export/delete governance requests

Access boundary changes:

- Patients can access their own continuity.
- Consultation providers can access their own consultation continuity.
- Cross-provider access is denied unless there is a valid emergency grant or operational access reason.
- Admin/moderator access is no longer broad by default for clinical continuity routes; operational access requires an explicit reason.
- Emergency access requires a durable break-glass grant and reason.

## 2. Attachment Governance Report

Attachment metadata now supports durable governance fields without adding cloud storage infrastructure:

- visibility status
- moderation status
- malware review status
- quarantine reason
- suspension reason and timestamp
- orphan cleanup deadline
- retention expiration
- legal hold and legal hold reason
- checksum verification timestamp
- encryption metadata

Object access is separated from metadata visibility. Restricted attachments cannot issue object-access grants when quarantined, suspended, deleted, rejected, or malware-quarantined.

Signed URL lifecycle support is modeled as durable access-grant metadata:

- actor id and role
- source endpoint/service
- access reason
- emergency override flag
- object key
- checksum
- expiration timestamp
- replay-safe idempotency key

Replay behavior does not extend an expired grant when the same idempotency key is reused.

## 3. Access Lineage Report

Clinical continuity accesses now write durable lineage events for both allowed and denied clinical authorization decisions with:

- actor id and role
- action
- source endpoint/service
- consultation id
- patient id
- provider id
- attachment id when applicable
- access reason
- emergency override flag
- review-required flag
- timestamp
- metadata

Lineage rows hydrate after restart and are queryable from the consultation service for operational review. Denied attempts are recorded before the controller throws authorization failures for participant boundary violations, missing operational reason, governance denial, unauthenticated clinical access attempts, and attachment quarantine/object-access denial.

## 4. Emergency Access Report

Backend break-glass infrastructure now supports:

- temporary emergency access grants
- mandatory reason logging
- grant actor and granting actor metadata
- expiration windows
- post-event review requirement
- durable hydration after restart

Emergency access does not bypass attachment quarantine or malware restrictions for object access.

## 5. Export and Deletion Governance Report

Patient continuity export/delete requests now persist governance metadata rather than hard-deleting or exporting directly.

Tracked request metadata:

- request type
- patient id
- actor id and role
- reason
- status
- legal retention override
- soft-delete eligibility
- retention policy metadata
- review-required flag
- replay-safe idempotency key

This preserves audit survivability and clinical retention lineage.

## 6. Moderator and Admin Hardening

Admin/moderator continuity browsing now requires an explicit access reason. Restricted attachment metadata is visible only through operational access with a reason, while object access remains blocked under quarantine or malware states.

Residual caution:

- This pass hardens controller-level clinical access governance and durable metadata. A future policy engine can centralize these rules if the API surface grows.
- External object storage enforcement remains outside this thread; the backend now persists the lifecycle metadata needed to enforce it.

## 7. Verification

Commands run:

- `npx ts-node --transpile-only apps/api/test/consultation-continuity.spec.ts`
- `npx ts-node --transpile-only apps/api/test/healthcare-marketplace.controllers.spec.ts`
- `npx ts-node --transpile-only apps/api/test/healthcare-marketplace.spec.ts`
- `npx ts-node --transpile-only apps/api/test/healthcare-marketplace-ops.spec.ts`
- `npx ts-node --transpile-only apps/api/test/consultations.triage-specialist.spec.ts`
- `npx tsc --noEmit -p apps/api/tsconfig.json`
- `DATABASE_URL=postgresql://user:pass@localhost:5432/lifenest prisma validate --schema src/database/prisma/schema.prisma`

All listed checks passed.

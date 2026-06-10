# Stage 3 Sensitive Healthcare Review Gates

Date: 2026-06-07

Scope: source-level audit for prescriptions, lab orders/results, crisis safety,
guardian/parent flows, verification gates, and AI clinical safety. Env and
Render readiness are intentionally out of scope for this pass.

## Stage 5 Shared Lifecycle Constants

Stage 5 launch exposure now depends on shared lifecycle constants rather than
separate surface-specific status names. The package contract and API contract
must remain in parity for `PRESCRIPTION_LIFECYCLE_STATUSES`,
`LAB_TEST_ORDER_LIFECYCLE_STATUSES`, `CRISIS_HANDOFF_STATUSES`,
`GUARDIAN_ACCESS_STATUSES`, and `MEDIA_PIPELINE_STATUSES`.

Cross-surface readiness requires mobile/admin/API exposure for clinician review,
lab result review, crisis handoff, guardian access, and media quarantine without
red placeholder routes. The source gate checks that these constants are exported,
that mobile routes are scaffolded to concrete screens, and that admin exposes
Clinician Review Queue, Crisis Handoff Queue, and Media Quarantine entry points.

## Safe Hardening Completed

- Medicine recognition is now explicitly identity-only. The API suppresses
  dosage suggestions at both the top level and candidate level, and returns a
  `clinicalSafety` policy object with `dosageReviewGate:
  licensed_clinician_review_required`.
- Prescription and lab-order controller writes were rechecked. Issue/cancel and
  lab status mutations require the consultation provider or privileged
  operational access with an access reason; denied attempts write clinical
  access lineage.
- Prescription lifecycle now uses shared launch states, clinician
  review/approval/rejection/revision transitions, audit timeline lineage, and
  fail-closed pharmacy assignment validation against approved legitimacy
  records or explicit reviewer override lineage. Lab facility assignment and
  lab result-ready release remain source-gated.
- Medical verification review endpoints were rechecked. Hospital, lab,
  pharmacy, and professional review/approve/reject/suspend actions are
  role-gated to admin/moderator routes. Public listings only surface approved
  hospitals/labs and discovery-eligible pharmacy records.

## Launch Blockers Remaining

| Flow | Current Gate | Remaining Blocker |
| --- | --- | --- |
| Prescriptions | Provider-only writes, audit/lineage, durable prescription rows, idempotency, cancellation, clinician review transitions, and fail-closed pharmacy validation/override lineage | External launch copy still needs clinical/legal sign-off for jurisdiction-specific signature wording, refill/expiry behavior, and pharmacy handoff operations. |
| Prescription lifecycle | Shared states: `draft`, `review_requested`, `clinician_review`, `revision_requested`, `approved`, `issued`, `sent_to_pharmacy`, `dispensed`, `cancelled`, `rejected` | Production launch still needs reviewer approval of clinical SOPs and pharmacy fulfillment operations, but source no longer relies on the old partial `issued`/`dispensed`/`cancelled` lifecycle only. |
| Lab orders/results | Provider-only order/status writes, durable lab-order rows, approved-only public lab directory, approved-lab/override assignment, result ingestion, clinician review, release, and abnormal escalation lineage | Production launch still needs reviewer-approved lab SOPs, live lab-provider evidence, and patient-facing release policy approval, but source no longer treats `labId` assignment or result release as missing routes. |
| Lab/hospital verification | Admin/moderator route guards, transition checks, approved-only public visibility | Hospital and lab directory state remains process-local and lacks durable reviewer identity, review history, expiry, suspension lineage, and restart hydration. This is weaker than pharmacy legitimacy. |
| Crisis/safety | AI/moderation signals block auto-send/publish and expose crisis handoff lifecycle states | There is no approved crisis destination contract, SLA, safety handoff workflow, or provider-backed outbound notification path in this lane. Treat crisis launch claims as reviewer-approval gated, even though the source route/signal is no longer a red placeholder. |
| Guardian/parent/minors | Shared guardian access states plus generic `User.isMinor`, `guardianId`, and consent primitives exist | No reviewer-approved guardian relationship workflow, consent scopes, renewal/revocation policy, minor entitlement gate, or NextGen access policy is implemented. Treat parent/guardian launch claims as policy-approval gated, even though contract-backed access surfaces are scaffolded. |
| AI report interpretation | Metadata-only, raw result payload rejection, confidence cap, professional escalation hints | Interpretations are process-local and do not create a durable clinician review task. They must remain non-diagnostic preparation aids only. |
| AI medicine recognition | Identity-only after this pass; dosage/prescription/treatment advice disabled | No real OCR/vision provenance, PHI authorization, or clinician review queue is attached. Do not surface as medication advice or dosing support. |

## Stage 4 Source Gate Addendum

- Stage 5 shared lifecycle constants are now published for clinical launch
  exposure alignment: `PRESCRIPTION_LIFECYCLE_STATUSES`,
  `LAB_TEST_ORDER_LIFECYCLE_STATUSES`, `CRISIS_HANDOFF_STATUSES`,
  `GUARDIAN_ACCESS_STATUSES`, and `MEDIA_PIPELINE_STATUSES`.
- `ConsultationService.issuePrescriptionDurable` now validates
  `pharmacyId`/`pharmacyFulfillment` against approved, unexpired, unsuspended
  pharmacy legitimacy records or explicit reviewer override lineage before
  persisting. Invalid pharmacy records fail closed.
- Prescription review actions now record lifecycle transitions for clinician
  review, approval, rejection, revision requests, approved issue,
  send-to-pharmacy, dispense, and cancellation into the clinical timeline/audit
  bundle.
- `ConsultationService.orderLabTests` now accepts `labId` only when the lab is
  approved, unexpired, and unsuspended or when explicit reviewer override
  lineage is present.
- Lab lifecycle actions now record assignment, sample collection, processing,
  result ingestion, clinician review, patient release, abnormal escalation, and
  cancellation into durable medical-test fields plus clinical timeline/audit
  metadata.
- These gates reduce accidental exposure. Prescription lifecycle source is now
  wired for clinician review and pharmacy validation, and Stage 5 exposes shared
  lab, crisis, guardian/minor, and media lifecycle signals. Final launch still
  requires clinical/legal/operations approval, live provider evidence,
  lab-release SOP approval, crisis destination/SLA ownership, guardian/minor
  policy, and durable AI clinician-review workflows.

## Reviewer Approval Required Before Unlock

- Clinical/legal approval for prescription lifecycle states, clinician signature
  language, cancellation/expiry/refill behavior, and verified pharmacy
  fulfillment validation.
- Clinical/operations approval for lab order/result lifecycle, approved lab
  validation, result-release wording, and patient notification rules.
- Safeguarding approval for crisis destination, escalation event contract,
  responder SLA, safe fallback copy, and incident ownership.
- Safeguarding/legal/privacy approval for guardian relationships, parental
  consent scopes, minor visibility, retention, revocation, and audit policy.
- Clinical safety approval for AI clinical tools, including durable review task
  creation and explicit boundaries between identity recognition, educational
  interpretation, diagnosis, treatment, prescription, and emergency guidance.

import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from "node:assert/strict";
import Module = require("node:module");
import test from "node:test";

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  Injectable: decoratorFactory,
  Optional: decoratorFactory,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === "@nestjs/common") {
    return nestCommonStubProxy;
  }

  return originalLoad(request, parent, isMain);
};

const { ConsultationService } =
  require("../src/modules/consultations/consultation.service") as typeof import("../src/modules/consultations/consultation.service");
const { LabDirectoryService } =
  require("../src/modules/lab-directory/lab-directory.service") as typeof import("../src/modules/lab-directory/lab-directory.service");
const { HealthcareMarketplacePersistenceService } =
  require("../src/modules/healthcare-marketplace/healthcare-marketplace-persistence.service") as typeof import("../src/modules/healthcare-marketplace/healthcare-marketplace-persistence.service");

class MemoryClinicalPersistence {
  readonly consultations = new Map<string, any>();
  readonly slotHolds = new Map<string, any>();
  readonly prescriptions = new Map<string, any>();
  readonly labTestOrders = new Map<string, any>();
  readonly clinicalIntakes = new Map<string, any>();
  readonly clinicalNotes = new Map<string, any>();
  readonly clinicalAttachments = new Map<string, any>();
  readonly clinicalAccessEvents = new Map<string, any>();
  readonly emergencyAccessGrants = new Map<string, any>();
  readonly dataGovernanceRequests = new Map<string, any>();
  readonly attachmentAccessGrants = new Map<string, any>();
  readonly timelineEvents = new Map<string, any>();
  readonly auditEvents = new Map<string, any>();
  readonly pharmacyLegitimacyRecords = new Map<string, any>();
  readonly bundleWrites: any[] = [];

  async persistSlotHold(hold: any) {
    this.slotHolds.set(hold.id, this.clone(hold));
    return { persisted: true };
  }

  async persistConsultationBooking(booking: any) {
    this.consultations.set(booking.id, this.clone(booking));
    return { persisted: true };
  }

  async persistConsultationPrescription(prescription: any) {
    this.prescriptions.set(prescription.id, this.clone(prescription));
    return { persisted: true };
  }

  async persistConsultationLabTestOrder(order: any) {
    this.labTestOrders.set(order.id, this.clone(order));
    return { persisted: true };
  }

  async persistConsultationClinicalIntake(intake: any) {
    this.clinicalIntakes.set(intake.id, this.clone(intake));
    return { persisted: true };
  }

  async persistConsultationClinicalNote(note: any) {
    this.clinicalNotes.set(note.id, this.clone(note));
    return { persisted: true };
  }

  async persistConsultationClinicalAttachment(attachment: any) {
    this.clinicalAttachments.set(attachment.id, this.clone(attachment));
    return { persisted: true };
  }

  async persistConsultationClinicalAccessEvent(event: any) {
    this.clinicalAccessEvents.set(event.id, this.clone(event));
    return { persisted: true };
  }

  async persistConsultationClinicalEmergencyAccessGrant(grant: any) {
    this.emergencyAccessGrants.set(grant.id, this.clone(grant));
    return { persisted: true };
  }

  async persistConsultationClinicalDataGovernanceRequest(request: any) {
    this.dataGovernanceRequests.set(request.id, this.clone(request));
    return { persisted: true };
  }

  async persistConsultationClinicalAttachmentAccessGrant(grant: any) {
    this.attachmentAccessGrants.set(grant.id, this.clone(grant));
    return { persisted: true };
  }

  async persistConsultationClinicalTimelineEvent(event: any) {
    this.timelineEvents.set(event.id, this.clone(event));
    return { persisted: true };
  }

  async persistClinicalContinuityBundle(bundle: any) {
    this.bundleWrites.push(this.clone(bundle));
    for (const prescription of bundle.prescriptions || []) {
      this.prescriptions.set(prescription.id, this.clone(prescription));
    }
    for (const order of bundle.labTestOrders || []) {
      this.labTestOrders.set(order.id, this.clone(order));
    }
    for (const intake of bundle.clinicalIntakes || []) {
      this.clinicalIntakes.set(intake.id, this.clone(intake));
    }
    for (const note of bundle.clinicalNotes || []) {
      this.clinicalNotes.set(note.id, this.clone(note));
    }
    for (const attachment of bundle.clinicalAttachments || []) {
      this.clinicalAttachments.set(attachment.id, this.clone(attachment));
    }
    for (const event of bundle.timelineEvents || []) {
      this.timelineEvents.set(event.id, this.clone(event));
    }
    for (const event of bundle.auditEvents || []) {
      this.auditEvents.set(event.id, this.clone(event));
    }
    return { persisted: true };
  }

  async loadConsultationContinuityState() {
    return {
      consultations: Array.from(this.consultations.values()).map((item) =>
        this.clone(item),
      ),
      slotHolds: Array.from(this.slotHolds.values()).map((item) =>
        this.clone(item),
      ),
      prescriptions: Array.from(this.prescriptions.values()).map((item) =>
        this.clone(item),
      ),
      labTestOrders: Array.from(this.labTestOrders.values()).map((item) =>
        this.clone(item),
      ),
      clinicalIntakes: Array.from(this.clinicalIntakes.values()).map((item) =>
        this.clone(item),
      ),
      clinicalNotes: Array.from(this.clinicalNotes.values()).map((item) =>
        this.clone(item),
      ),
      clinicalAttachments: Array.from(this.clinicalAttachments.values()).map((item) =>
        this.clone(item),
      ),
      clinicalAccessEvents: Array.from(this.clinicalAccessEvents.values()).map((item) =>
        this.clone(item),
      ),
      emergencyAccessGrants: Array.from(this.emergencyAccessGrants.values()).map((item) =>
        this.clone(item),
      ),
      dataGovernanceRequests: Array.from(this.dataGovernanceRequests.values()).map((item) =>
        this.clone(item),
      ),
      attachmentAccessGrants: Array.from(this.attachmentAccessGrants.values()).map((item) =>
        this.clone(item),
      ),
      timelineEvents: Array.from(this.timelineEvents.values()).map((item) =>
        this.clone(item),
      ),
    };
  }

  async listPharmacyLegitimacyRecords() {
    return Array.from(this.pharmacyLegitimacyRecords.values()).map((item) =>
      this.clone(item),
    );
  }

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
  }
}

test("consultation intake, prescription lineage, and timeline hydrate after restart", async () => {
  const persistence = new MemoryClinicalPersistence();
  const auditEvents: any[] = [];
  const audit = {
    logDurable: async (event: any) => {
      auditEvents.push(event);
      return event;
    },
  };
  const consultations = new ConsultationService(
    undefined,
    persistence as any,
    audit as any,
  );
  const booking = consultations.bookConsultation({
    patientId: "patient-continuity",
    professionalId: "provider-continuity",
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    reason: "Recurring chest tightness",
  });

  const intake = await consultations.recordClinicalIntakeDurable(booking.id, {
    symptomSummary: "Chest tightness after climbing stairs",
    painLocation: { region: "chest", side: "left" },
    answers: { onset: "two days", severity: 7 },
    triageMetadata: { suggestedSpecialist: "General Practitioner" },
    escalationRecommendation: { level: "same_day_review" },
    routingLogic: { route: "remote_gp_first" },
    idempotencyKey: "intake-once",
  });
  const duplicateIntake = await consultations.recordClinicalIntakeDurable(booking.id, {
    symptomSummary: "Replay should not duplicate",
    idempotencyKey: "intake-once",
  });
  const prescription = await consultations.issuePrescriptionDurable(booking.id, {
    items: [
      {
        medicineName: "Amoxicillin",
        dosage: "500mg",
        frequency: "twice daily",
        duration: "5 days",
      },
    ],
    dosage: "500mg",
    route: "oral",
    duration: "5 days",
    refillPolicy: { allowed: false },
    precautions: { avoid: "missed doses" },
    idempotencyKey: "rx-once",
  });
  await assert.rejects(
    () =>
      consultations.issuePrescriptionDurable(booking.id, {
        items: [{ medicineName: "Amoxicillin" }],
        pharmacyFulfillment: { pharmacyId: "pharmacy-1", status: "pending" },
        idempotencyKey: "rx-pharmacy-gated",
      }),
    /Prescription pharmacy fulfillment requires approved pharmacy legitimacy validation/,
  );
  const duplicatePrescription = await consultations.issuePrescriptionDurable(booking.id, {
    items: [{ medicineName: "Replay" }],
    idempotencyKey: "rx-once",
  });
  const revised = await consultations.issuePrescriptionDurable(booking.id, {
    items: [
      {
        medicineName: "Amoxicillin",
        dosage: "250mg",
        frequency: "twice daily",
        duration: "3 days",
      },
    ],
    revisionOfPrescriptionId: prescription.id,
    idempotencyKey: "rx-revision",
  });
  const note = await consultations.recordClinicalNoteDurable(booking.id, {
    content: "Reviewed exertional symptoms and warned patient on red flags.",
    noteType: "provider_note",
    structuredData: { riskFactors: ["exertional chest tightness"] },
    actorId: "provider-continuity",
    actorRole: "doctor",
    idempotencyKey: "note-once",
  });
  const duplicateNote = await consultations.recordClinicalNoteDurable(booking.id, {
    content: "Replay should not duplicate",
    idempotencyKey: "note-once",
  });
  const attachment = await consultations.attachClinicalAttachmentDurable(booking.id, {
    attachmentKind: "document",
    objectKey: "clinical/consultation-continuity/report.pdf",
    sha256: "abc123",
    mimeType: "application/pdf",
    filename: "report.pdf",
    sizeBytes: 2048,
    metadata: { source: "patient_upload" },
    idempotencyKey: "attachment-once",
  });
  const duplicateAttachment = await consultations.attachClinicalAttachmentDurable(
    booking.id,
    {
      objectKey: "clinical/consultation-continuity/replay.pdf",
      idempotencyKey: "attachment-once",
    },
  );

  await consultations.flushClinicalPersistence();
  const restarted = new ConsultationService(undefined, persistence as any);
  const hydration = await restarted.hydrateDurableState();
  const continuity = restarted.getPatientClinicalContinuity(
    "patient-continuity",
    "provider-continuity",
  );

  assert.equal(hydration.hydrated, true);
  assert.equal(duplicateIntake.id, intake.id);
  assert.equal(duplicatePrescription.id, prescription.id);
  assert.equal(duplicateNote.id, note.id);
  assert.equal(duplicateAttachment.id, attachment.id);
  assert.equal(revised.parentPrescriptionId, prescription.id);
  assert.equal(revised.revision, 2);
  assert.equal(continuity.consultations.length, 1);
  assert.equal(continuity.clinicalIntakes.length, 1);
  assert.equal(continuity.clinicalIntakes[0].painLocation?.region, "chest");
  assert.equal(continuity.clinicalNotes.length, 1);
  assert.equal(continuity.clinicalNotes[0].structuredData?.riskFactors?.[0], "exertional chest tightness");
  assert.equal(continuity.clinicalAttachments.length, 1);
  assert.equal(continuity.clinicalAttachments[0].objectKey, "clinical/consultation-continuity/report.pdf");
  assert.equal(continuity.prescriptions.length, 2);
  assert.equal(continuity.prescriptions[0].route, "oral");
  assert.equal(
    (continuity.prescriptions[0].refillPolicy as any)?.allowed,
    false,
  );
  assert.deepEqual(
    continuity.timeline.map((event) => event.eventType),
    [
      "consultation_booked",
      "clinical_intake_recorded",
      "prescription_issued",
      "prescription_revised",
      "clinical_note_recorded",
      "clinical_attachment_attached",
    ],
  );
  assert.equal(
    auditEvents.some((event) => event.action === "prescription_issued"),
    false,
  );
  assert.ok(
    persistence.bundleWrites.some(
      (bundle) =>
        bundle.clinicalIntakes?.length === 1 &&
        bundle.timelineEvents?.some(
          (event: any) => event.eventType === "clinical_intake_recorded",
        ) &&
        bundle.auditEvents?.some(
          (event: any) => event.action === "clinical_intake_recorded",
        ),
    ),
  );
  assert.ok(
    persistence.bundleWrites.some(
      (bundle) =>
        bundle.prescriptions?.length === 1 &&
        bundle.timelineEvents?.some(
          (event: any) => event.eventType === "prescription_issued",
        ) &&
        bundle.auditEvents?.some(
          (event: any) =>
            event.action === "prescription_issued" &&
            event.metadata?.consultationId === booking.id,
        ),
    ),
  );
  assert.ok(
    persistence.bundleWrites.some(
      (bundle) =>
        bundle.clinicalNotes?.length === 1 &&
        bundle.timelineEvents?.some(
          (event: any) => event.eventType === "clinical_note_recorded",
        ) &&
        bundle.auditEvents?.some(
          (event: any) => event.action === "clinical_note_recorded",
        ),
    ),
  );
  assert.ok(
    persistence.bundleWrites.some(
      (bundle) =>
        bundle.clinicalAttachments?.length === 1 &&
        bundle.timelineEvents?.some(
          (event: any) => event.eventType === "clinical_attachment_attached",
        ) &&
        bundle.auditEvents?.some(
          (event: any) => event.action === "clinical_attachment_attached",
        ),
    ),
  );
});

test("prescription lifecycle requires clinician review and validated pharmacy assignment", async () => {
  const persistence = new MemoryClinicalPersistence();
  const consultations = new ConsultationService(undefined, persistence as any);
  const booking = consultations.bookConsultation({
    patientId: "patient-rx-lifecycle",
    professionalId: "provider-rx-lifecycle",
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  const draft = await consultations.issuePrescriptionDurable(booking.id, {
    status: "draft",
    items: [{ medicineName: "Cetirizine", dosage: "10mg" }],
    idempotencyKey: "rx-lifecycle-draft",
  });

  const requested = await consultations.requestPrescriptionReviewDurable(draft.id, {
    actorId: "provider-rx-lifecycle",
    actorRole: "doctor",
    idempotencyKey: "rx-review-once",
  });
  const requestedReplay = await consultations.requestPrescriptionReviewDurable(draft.id, {
    actorId: "provider-rx-lifecycle",
    idempotencyKey: "rx-review-once",
  });
  const inReview = await consultations.beginPrescriptionClinicianReviewDurable(draft.id, {
    actorId: "provider-rx-lifecycle",
    actorRole: "doctor",
    idempotencyKey: "rx-clinician-review-once",
  });
  const approved = await consultations.approvePrescriptionDurable(draft.id, {
    actorId: "provider-rx-lifecycle",
    actorRole: "doctor",
    reviewNotes: "Dose and duration reviewed",
    idempotencyKey: "rx-approve-once",
  });
  const issued = await consultations.issueApprovedPrescriptionDurable(draft.id, {
    actorId: "provider-rx-lifecycle",
    actorRole: "doctor",
    idempotencyKey: "rx-issue-approved-once",
  });

  await assert.rejects(
    () =>
      consultations.sendPrescriptionToPharmacyDurable(draft.id, {
        pharmacyId: "pharmacy-missing",
        actorId: "provider-rx-lifecycle",
        idempotencyKey: "rx-send-missing",
      }),
    /Prescription pharmacy fulfillment requires approved pharmacy legitimacy validation/,
  );

  persistence.pharmacyLegitimacyRecords.set("pharmacy-invalid", {
    id: "pharmacy-invalid",
    pharmacyId: "pharmacy-invalid",
    status: "suspended",
    verificationStatus: "suspended",
    fulfillmentStatus: "suspended",
    suspendedAt: new Date().toISOString(),
  });
  await assert.rejects(
    () =>
      consultations.sendPrescriptionToPharmacyDurable(draft.id, {
        pharmacyId: "pharmacy-invalid",
        actorId: "provider-rx-lifecycle",
        idempotencyKey: "rx-send-invalid",
      }),
    /failed closed/,
  );

  persistence.pharmacyLegitimacyRecords.set("pharmacy-approved-record", {
    id: "pharmacy-approved-record",
    pharmacyId: "pharmacy-approved",
    status: "approved",
    verificationStatus: "approved",
    fulfillmentStatus: "review_verified",
    approvedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  const sent = await consultations.sendPrescriptionToPharmacyDurable(draft.id, {
    pharmacyId: "pharmacy-approved",
    actorId: "provider-rx-lifecycle",
    actorRole: "doctor",
    idempotencyKey: "rx-send-approved-once",
  });
  const sentReplay = await consultations.sendPrescriptionToPharmacyDurable(draft.id, {
    pharmacyId: "pharmacy-approved",
    actorId: "provider-rx-lifecycle",
    idempotencyKey: "rx-send-approved-once",
  });
  const dispensed = await consultations.markPrescriptionDispensedDurable(draft.id, {
    actorId: "provider-rx-lifecycle",
    actorRole: "doctor",
    idempotencyKey: "rx-dispense-once",
  });

  assert.equal(draft.status, "draft");
  assert.equal(requested.status, "review_requested");
  assert.equal(requestedReplay.status, "review_requested");
  assert.equal(inReview.status, "clinician_review");
  assert.equal(approved.status, "approved");
  assert.equal((approved.reviewLineage as any)?.reviewStatus, "approved");
  assert.equal(issued.status, "issued");
  assert.equal(sent.status, "sent_to_pharmacy");
  assert.equal(sentReplay.status, "sent_to_pharmacy");
  assert.equal(sent.pharmacyId, "pharmacy-approved");
  assert.equal(
    (sent.pharmacyValidationLineage as any)?.mode,
    "approved_pharmacy_legitimacy",
  );
  assert.equal(dispensed.status, "dispensed");
  assert.ok(dispensed.dispensedAt);
  assert.deepEqual(
    consultations
      .listClinicalTimeline(booking.id)
      .filter((event: any) => event.entityType === "prescription")
      .map((event: any) => event.eventType),
    [
      "prescription_issued",
      "prescription_review_requested",
      "prescription_clinician_review_started",
      "prescription_approved",
      "prescription_issued_after_approval",
      "prescription_sent_to_pharmacy",
      "prescription_dispensed",
    ],
  );
});

test("clinical attachment governance suppresses quarantine and replays safely", async () => {
  const persistence = new MemoryClinicalPersistence();
  const consultations = new ConsultationService(undefined, persistence as any);
  const booking = consultations.bookConsultation({
    patientId: "patient-attachment-governance",
    professionalId: "provider-attachment-governance",
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });

  const attachment = await consultations.attachClinicalAttachmentDurable(
    booking.id,
    {
      attachmentKind: "lab_result",
      objectKey: "clinical/governance/lab-result.pdf",
      sha256: "sha256-governed",
      metadata: { source: "patient_upload" },
      uploaderIdentity: {
        uploaderId: "patient-attachment-governance",
        uploaderRole: "patient",
      },
      accessScope: "clinical_participants",
      idempotencyKey: "governed-upload",
    },
  );
  const replay = await consultations.attachClinicalAttachmentDurable(
    booking.id,
    {
      objectKey: "clinical/governance/replay.pdf",
      idempotencyKey: "governed-upload",
    },
  );

  const quarantined =
    await consultations.updateClinicalAttachmentGovernanceDurable(
      attachment.id,
      {
        moderationStatus: "quarantined",
        escalationState: "clinical_moderation_review",
        malwareReviewStatus: "failed",
        quarantineReason: "malware_review_failed",
        actorId: "moderator-governance",
        actorRole: "clinical_moderator",
        accessReason: "malware quarantine",
        idempotencyKey: "quarantine-once",
      },
    );
  const replayedQuarantine =
    await consultations.updateClinicalAttachmentGovernanceDurable(
      attachment.id,
      {
        visibilityStatus: "visible",
        actorId: "moderator-governance",
        idempotencyKey: "quarantine-once",
      },
    );

  const governanceEvents = consultations
    .listClinicalTimeline(booking.id)
    .filter(
      (event: any) =>
        event.eventType === "clinical_attachment_governance_updated",
    );

  assert.equal(replay.id, attachment.id);
  assert.equal(replay.objectKey, "clinical/governance/lab-result.pdf");
  assert.equal(attachment.checksum, "sha256-governed");
  assert.equal(attachment.contentHash, "sha256-governed");
  assert.equal(attachment.uploadSource, "patient_upload");
  assert.equal(attachment.accessScope, "clinical_participants");
  assert.equal(
    (attachment.replayLineage as any)?.idempotencyKey,
    "governed-upload",
  );
  assert.equal(
    (attachment.continuityLinkage as any)?.consultationId,
    booking.id,
  );
  assert.equal(quarantined.quarantineState, "quarantined");
  assert.equal(quarantined.visibilityStatus, "quarantined");
  assert.equal(replayedQuarantine.visibilityStatus, "quarantined");
  assert.equal(consultations.listClinicalAttachments(booking.id).length, 1);
  assert.equal(consultations.listVisibleClinicalAttachments(booking.id).length, 0);
  assert.equal(governanceEvents.length, 1);
  assert.equal(
    ((quarantined.moderationEscalationLineage as any)?.events || []).length,
    1,
  );
  assert.throws(
    () =>
      consultations.issueClinicalAttachmentAccessGrant(attachment.id, {
        actorId: "provider-attachment-governance",
      }),
    /Restricted clinical attachments/,
  );
});

test("clinical attachment signed URL policy expires and revokes on quarantine", async () => {
  const consultations = new ConsultationService();
  const booking = consultations.bookConsultation({
    patientId: "patient-url-governance",
    professionalId: "provider-url-governance",
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  const attachment = consultations.attachClinicalAttachment(booking.id, {
    objectKey: "clinical/url-policy/report.pdf",
    visibilityStatus: "visible",
    moderationStatus: "approved",
    malwareReviewStatus: "clean",
  });

  const expiredGrant = consultations.issueClinicalAttachmentAccessGrant(
    attachment.id,
    {
      actorId: "provider-url-governance",
      expiresAt: new Date(Date.now() - 1000).toISOString(),
      idempotencyKey: "expired-url",
    },
  );
  const activeGrant = consultations.issueClinicalAttachmentAccessGrant(
    attachment.id,
    {
      actorId: "provider-url-governance",
      expiresInSeconds: 60,
      idempotencyKey: "active-url",
    },
  );

  assert.equal(consultations.verifyClinicalAttachmentAccessGrant(expiredGrant.id), false);
  assert.equal(consultations.verifyClinicalAttachmentAccessGrant(activeGrant.id), true);
  assert.equal(
    consultations.getClinicalAttachment(attachment.id)?.signedUrlExpiresAt,
    activeGrant.signedUrlExpiresAt,
  );

  consultations.updateClinicalAttachmentGovernance(attachment.id, {
    moderationStatus: "quarantined",
    quarantineReason: "moderation escalation",
  });
  assert.equal(consultations.verifyClinicalAttachmentAccessGrant(activeGrant.id), false);
});

test("clinical attachment legal hold blocks destructive lifecycle changes", async () => {
  const consultations = new ConsultationService();
  const booking = consultations.bookConsultation({
    patientId: "patient-legal-hold",
    professionalId: "provider-legal-hold",
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  const attachment = consultations.attachClinicalAttachment(booking.id, {
    objectKey: "clinical/legal-hold/evidence.pdf",
    immutableEvidence: true,
    legalHold: true,
    legalHoldReason: "active clinical dispute",
    retentionExpiresAt: new Date(Date.now() - 60 * 1000).toISOString(),
  });

  assert.equal(attachment.immutableEvidence, true);
  assert.equal(attachment.legalHold, true);
  assert.equal(attachment.lifecycleState, "evidence_preserved");
  assert.ok(attachment.evidencePreservedAt);
  assert.throws(
    () =>
      consultations.updateClinicalAttachmentGovernance(attachment.id, {
        softDeletedAt: new Date().toISOString(),
        deletionReason: "cleanup request",
      }),
    /Legal hold prevents/,
  );
  assert.throws(
    () =>
      consultations.updateClinicalAttachmentGovernance(attachment.id, {
        lifecycleState: "retention_expired",
      }),
    /Legal hold prevents/,
  );
  assert.equal(consultations.listVisibleClinicalAttachments(booking.id).length, 1);
});

test("clinical attachment retention expiry and orphan tracking survive hydration", async () => {
  const persistence = new MemoryClinicalPersistence();
  const consultations = new ConsultationService(undefined, persistence as any);
  const booking = consultations.bookConsultation({
    patientId: "patient-retention",
    professionalId: "provider-retention",
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  const attachment = await consultations.attachClinicalAttachmentDurable(
    booking.id,
    {
      objectKey: "clinical/retention/orphan.pdf",
      visibilityStatus: "visible",
      moderationStatus: "approved",
      malwareReviewStatus: "clean",
      idempotencyKey: "retention-upload",
    },
  );
  const orphanCleanupAfter = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString();
  const expiredAt = new Date(Date.now() - 60 * 1000).toISOString();
  const expired = await consultations.updateClinicalAttachmentGovernanceDurable(
    attachment.id,
    {
      orphanCleanupAfter,
      retentionExpiresAt: expiredAt,
      actorId: "retention-worker",
      actorRole: "worker",
      idempotencyKey: "retention-expire-once",
    },
  );

  await consultations.flushClinicalPersistence();
  const restarted = new ConsultationService(undefined, persistence as any);
  await restarted.hydrateDurableState();
  const hydrated = restarted.getClinicalAttachment(attachment.id);

  assert.equal(expired.lifecycleState, "retention_expired");
  assert.equal(expired.visibilityStatus, "expired");
  assert.equal(consultations.listVisibleClinicalAttachments(booking.id).length, 0);
  assert.equal(hydrated?.orphanCleanupAfter, orphanCleanupAfter);
  assert.equal(hydrated?.retentionExpiresAt, expiredAt);
  assert.equal(hydrated?.lifecycleState, "retention_expired");
  assert.equal(restarted.listVisibleClinicalAttachments(booking.id).length, 0);
});

test("durable clinical wrappers persist lab rows and timeline rows in one bundle", async () => {
  const persistence = new MemoryClinicalPersistence();
  const labs = new LabDirectoryService();
  const lab = labs.registerLab({
    name: "Approved diagnostics",
    tests: ["Full blood count", "Malaria smear"],
  });
  labs.beginLabReview(lab.id);
  labs.approveLab(lab.id);
  const consultations = new ConsultationService(
    undefined,
    persistence as any,
    undefined,
    undefined,
    labs,
  );
  const booking = consultations.bookConsultation({
    patientId: "patient-bundle",
    professionalId: "provider-bundle",
    scheduledFor: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
  });

  await assert.rejects(
    () =>
      consultations.orderLabTestsDurable(booking.id, {
        tests: ["Full blood count"],
        labId: "lab-unapproved",
      }),
    /Lab assignment requires an approved lab directory record/,
  );
  const order = await consultations.orderLabTestsDurable(booking.id, {
    tests: ["Full blood count", "Malaria smear"],
    labId: lab.id,
  });
  assert.equal(order.status, "assigned");
  await consultations.updateLabTestOrderStatusDurable(
    order.id,
    "sample_collected",
  );
  await consultations.updateLabTestOrderStatusDurable(order.id, "processing");
  const ingested = await consultations.updateLabTestOrderStatusDurable(order.id, {
    status: "result_ingested",
    resultMetadata: { accessionNumber: "ACC-42", panel: "cbc_malaria" },
    resultSummary: "Result payload ingested for clinician review.",
  });
  assert.equal(ingested.status, "result_ingested");
  await assert.rejects(
    () =>
      consultations.updateLabTestOrderStatusDurable(
        order.id,
        "released_to_patient",
      ),
    /clinician review approval/,
  );
  const pendingReview = await consultations.updateLabTestOrderStatusDurable(order.id, {
    status: "clinician_review",
    reviewedById: "provider-bundle",
    reviewNotes: "Clinician review started.",
  });
  assert.equal(pendingReview.reviewLineage?.reviewStatus, "pending");
  await assert.rejects(
    () =>
      consultations.updateLabTestOrderStatusDurable(
        order.id,
        "released_to_patient",
      ),
    /clinician review approval/,
  );
  const released = await consultations.updateLabTestOrderStatusDurable(order.id, {
    status: "released_to_patient",
    reviewStatus: "approved",
    reviewedById: "provider-bundle",
    reviewNotes: "Reviewed and approved for release.",
  });
  assert.equal(released.status, "released_to_patient");
  assert.equal(released.reviewLineage?.reviewStatus, "approved");
  assert.equal(released.resultMetadata?.accessionNumber, "ACC-42");

  assert.equal(persistence.bundleWrites.length, 6);
  assert.equal(persistence.bundleWrites[0].labTestOrders.length, 1);
  assert.equal(persistence.bundleWrites[0].timelineEvents[0].eventType, "lab_test_ordered");
  assert.equal(persistence.bundleWrites[0].auditEvents[0].action, "lab_test_ordered");
  assert.equal(
    persistence.bundleWrites[1].timelineEvents[0].eventType,
    "lab_test_order_status_updated",
  );
  assert.equal(persistence.labTestOrders.get(order.id).status, "released_to_patient");
});

test("lab abnormal results escalate with durable lineage before release", async () => {
  const persistence = new MemoryClinicalPersistence();
  const labs = new LabDirectoryService();
  const lab = labs.registerLab({
    name: "Escalation diagnostics",
    tests: ["Electrolytes"],
  });
  labs.beginLabReview(lab.id);
  labs.approveLab(lab.id);
  const consultations = new ConsultationService(
    undefined,
    persistence as any,
    undefined,
    undefined,
    labs,
  );
  const booking = consultations.bookConsultation({
    patientId: "patient-abnormal-lab",
    professionalId: "provider-abnormal-lab",
    scheduledFor: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
  });
  const order = await consultations.orderLabTestsDurable(booking.id, {
    tests: ["Electrolytes"],
    labId: lab.id,
  });

  await consultations.updateLabTestOrderStatusDurable(order.id, "sample_collected");
  await consultations.updateLabTestOrderStatusDurable(order.id, "processing");
  await consultations.updateLabTestOrderStatusDurable(order.id, {
    status: "result_ingested",
    resultMetadata: { potassium: "critical_high" },
    abnormalResult: true,
  });
  const escalated = await consultations.updateLabTestOrderStatusDurable(order.id, {
    status: "abnormal_escalated",
    abnormalResult: true,
    escalationReason: "Critical potassium result requires same-day clinician review.",
  });

  assert.equal(escalated.status, "abnormal_escalated");
  assert.equal(escalated.reviewLineage?.abnormalResult, true);
  assert.equal(
    persistence.bundleWrites.at(-1)?.timelineEvents[1]?.eventType,
    "lab_result_abnormal_escalated",
  );
  assert.match(
    `${(escalated.metadata?.abnormalEscalation as any)?.reason}`,
    /Critical potassium/,
  );
});

test("clinical attachment governance blocks quarantined object access and preserves expired grants", async () => {
  const persistence = new MemoryClinicalPersistence();
  const consultations = new ConsultationService(undefined, persistence as any);
  const booking = consultations.bookConsultation({
    patientId: "patient-attachment-governance",
    professionalId: "provider-attachment-governance",
    scheduledFor: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
  });
  const attachment = await consultations.attachClinicalAttachmentDurable(booking.id, {
    objectKey: "clinical/governance/report.pdf",
    sha256: "checksum-1",
    idempotencyKey: "attachment-governed",
  });
  const grant = await consultations.issueClinicalAttachmentAccessGrantDurable(
    attachment.id,
    {
      actorId: "patient-attachment-governance",
      actorRole: "user",
      accessReason: "patient review",
      expiresAt: new Date(Date.now() - 1000).toISOString(),
      idempotencyKey: "grant-once",
    },
  );
  const replayed = await consultations.issueClinicalAttachmentAccessGrantDurable(
    attachment.id,
    {
      actorId: "patient-attachment-governance",
      actorRole: "user",
      accessReason: "replay should not extend",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      idempotencyKey: "grant-once",
    },
  );

  assert.equal(grant.id, replayed.id);
  assert.equal(consultations.verifyClinicalAttachmentAccessGrant(grant.id), false);

  await consultations.updateClinicalAttachmentGovernanceDurable(attachment.id, {
    moderationStatus: "quarantined",
    malwareReviewStatus: "quarantined",
    quarantineReason: "malware review",
    legalHold: true,
    actorId: "moderator-attachment",
    actorRole: "moderator",
    accessReason: "unsafe upload review",
    idempotencyKey: "quarantine-once",
  });

  assert.equal(consultations.listVisibleClinicalAttachments(booking.id).length, 0);
  assert.equal(
    consultations.listClinicalAttachments(booking.id)[0].visibilityStatus,
    "quarantined",
  );
  assert.equal(persistence.clinicalAttachments.get(attachment.id).legalHold, true);
});

test("emergency access, clinical lineage, and data governance hydrate after restart", async () => {
  const persistence = new MemoryClinicalPersistence();
  const consultations = new ConsultationService(undefined, persistence as any);
  const booking = consultations.bookConsultation({
    patientId: "patient-governance",
    professionalId: "provider-governance",
    scheduledFor: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
  });

  const emergency = await consultations.grantEmergencyClinicalAccessDurable({
    actorId: "provider-break-glass",
    actorRole: "doctor",
    consultationId: booking.id,
    patientId: booking.patientId,
    reason: "acute safety concern",
    grantedById: "clinical-admin",
    grantedByRole: "admin",
    idempotencyKey: "emergency-once",
  });
  await consultations.recordClinicalAccessLineageDurable({
    actorId: "provider-break-glass",
    actorRole: "doctor",
    action: "continuity_summary_read",
    source: "test",
    consultationId: booking.id,
    patientId: booking.patientId,
    professionalId: booking.professionalId,
    accessReason: "acute safety concern",
    emergencyOverride: true,
    idempotencyKey: "access-once",
  });
  const governanceRequest = await consultations.requestClinicalDataGovernanceDurable({
    requestType: "delete",
    patientId: booking.patientId,
    actorId: booking.patientId,
    actorRole: "user",
    reason: "patient requested deletion review",
    legalRetentionOverride: true,
    softDeleteEligible: false,
    retentionPolicy: { minimumYears: 7 },
    idempotencyKey: "delete-once",
  });

  await consultations.flushClinicalPersistence();
  const restarted = new ConsultationService(undefined, persistence as any);
  await restarted.hydrateDurableState();

  assert.equal(
    restarted.hasActiveEmergencyClinicalAccess({
      actorId: "provider-break-glass",
      consultationId: booking.id,
      patientId: booking.patientId,
      professionalId: booking.professionalId,
    }),
    true,
  );
  assert.equal(
    restarted.listClinicalAccessLineage("patient-governance")[0].emergencyOverride,
    true,
  );
  assert.equal(
    restarted.listClinicalDataGovernanceRequests("patient-governance")[0].id,
    governanceRequest.id,
  );
  assert.equal(
    restarted.listEmergencyClinicalAccessGrants("patient-governance")[0].id,
    emergency.id,
  );
});

test("healthcare persistence stores structured clinical fields for Prisma durability", async () => {
  const captured: Record<string, any> = {};
  const persistence = new HealthcareMarketplacePersistenceService({
    consultation: {
      upsert: async (args: any) => {
        captured.consultation = args.update;
      },
    },
    prescription: {
      upsert: async (args: any) => {
        captured.prescription = args.update;
      },
    },
    consultationClinicalNote: {
      upsert: async (args: any) => {
        captured.note = args.update;
      },
    },
    consultationClinicalAttachment: {
      upsert: async (args: any) => {
        captured.attachment = args.update;
      },
    },
  } as any);

  await persistence.persistConsultationBooking({
    id: "consultation-persisted",
    patientId: "patient-persisted",
    professionalId: "provider-persisted",
    scheduledFor: "2026-06-01T09:00:00.000Z",
    endsAt: "2026-06-01T09:30:00.000Z",
    durationMinutes: 30,
    mode: "video",
    deliveryType: "remote",
    urgency: "routine",
    reason: "Follow-up",
    amount: 0,
    currency: "NGN",
    protectedCheckout: {
      paymentReference: "payment-clinical-1",
      protectedTransactionId: "escrow-clinical-1",
    },
    status: "booked",
    paymentStatus: "paid",
    roomType: "consultation_room",
    createdAt: "2026-06-01T08:00:00.000Z",
    updatedAt: "2026-06-01T08:05:00.000Z",
  });
  await persistence.persistConsultationPrescription({
    id: "prescription-persisted",
    consultationId: "consultation-persisted",
    patientId: "patient-persisted",
    professionalId: "provider-persisted",
    prescribingProviderId: "provider-persisted",
    status: "issued",
    items: [
      {
        medicineName: "Amoxicillin",
        dosage: "500mg",
        frequency: "twice daily",
      },
    ],
    dosage: "500mg",
    route: "oral",
    duration: "5 days",
    refillPolicy: { allowed: false },
    pharmacyFulfillment: { pharmacyId: "pharmacy-persisted" },
    revision: 1,
    idempotencyKey: "rx-persisted",
    issuedAt: "2026-06-01T09:20:00.000Z",
    createdAt: "2026-06-01T09:20:00.000Z",
    updatedAt: "2026-06-01T09:20:00.000Z",
  });
  await persistence.persistConsultationClinicalNote({
    id: "note-persisted",
    consultationId: "consultation-persisted",
    patientId: "patient-persisted",
    professionalId: "provider-persisted",
    noteType: "provider_note",
    content: "Structured provider note",
    structuredData: { warningSigns: ["fever"] },
    actorId: "provider-persisted",
    actorRole: "doctor",
    idempotencyKey: "note-persisted",
    createdAt: "2026-06-01T09:25:00.000Z",
    updatedAt: "2026-06-01T09:25:00.000Z",
  });
  await persistence.persistConsultationClinicalAttachment({
    id: "attachment-persisted",
    consultationId: "consultation-persisted",
    patientId: "patient-persisted",
    professionalId: "provider-persisted",
    uploadedById: "patient-persisted",
    uploadedByRole: "patient",
    attachmentKind: "document",
    objectKey: "clinical/persisted/report.pdf",
    objectVersion: "v1",
    sha256: "abc123",
    checksum: "abc123",
    contentHash: "abc123",
    mimeType: "application/pdf",
    filename: "report.pdf",
    sizeBytes: 1024,
    metadata: { source: "patient_upload" },
    uploaderIdentity: {
      uploaderId: "patient-persisted",
      uploaderRole: "patient",
    },
    uploadSource: "patient_upload",
    moderationStatus: "pending",
    malwareReviewStatus: "pending",
    visibilityStatus: "pending_review",
    quarantineState: "clear",
    legalHold: false,
    accessScope: "clinical_participants",
    continuityLinkage: {
      consultationId: "consultation-persisted",
      patientId: "patient-persisted",
      professionalId: "provider-persisted",
    },
    replayLineage: { idempotencyKey: "attachment-persisted" },
    signedUrlIssuedAt: "2026-06-01T09:26:00.000Z",
    signedUrlExpiresAt: "2026-06-01T09:31:00.000Z",
    signedUrlPolicy: { ttlSeconds: 300 },
    immutableEvidence: false,
    lifecycleState: "active",
    idempotencyKey: "attachment-persisted",
    createdAt: "2026-06-01T09:26:00.000Z",
    updatedAt: "2026-06-01T09:26:00.000Z",
  });

  assert.equal(captured.consultation.status, "requested");
  assert.equal(captured.consultation.paymentStatus, "paid");
  assert.equal(
    captured.consultation.protectedCheckoutMetadata.protectedTransactionId,
    "escrow-clinical-1",
  );
  assert.equal(captured.prescription.route, "oral");
  assert.equal(captured.prescription.medicationDetails.items[0].medicineName, "Amoxicillin");
  assert.equal(captured.prescription.refillPolicy.allowed, false);
  assert.equal(captured.prescription.issuedAt instanceof Date, true);
  assert.match(captured.prescription.instructions, /Amoxicillin/);
  assert.equal(captured.note.content, "Structured provider note");
  assert.equal(captured.note.structuredData.warningSigns[0], "fever");
  assert.equal(captured.attachment.objectKey, "clinical/persisted/report.pdf");
  assert.equal(captured.attachment.metadata.source, "patient_upload");
  assert.equal(captured.attachment.checksum, "abc123");
  assert.equal(captured.attachment.contentHash, "abc123");
  assert.equal(captured.attachment.uploadSource, "patient_upload");
  assert.equal(captured.attachment.visibilityStatus, "pending_review");
  assert.equal(captured.attachment.quarantineState, "clear");
  assert.equal(captured.attachment.accessScope, "clinical_participants");
  assert.equal(captured.attachment.signedUrlExpiresAt instanceof Date, true);
  assert.equal(captured.attachment.lifecycleState, "active");
});

test("clinical continuity bundle writes audit and outbox in the same transaction client", async () => {
  const calls: string[] = [];
  const tx = {
    prescription: {
      upsert: async () => {
        calls.push("prescription");
      },
    },
    consultationClinicalTimelineEvent: {
      upsert: async () => {
        calls.push("timeline");
      },
    },
    consultationClinicalNote: {
      upsert: async () => {
        calls.push("note");
      },
    },
    consultationClinicalAttachment: {
      upsert: async () => {
        calls.push("attachment");
      },
    },
    auditLog: {
      findUnique: async () => undefined,
      create: async () => {
        calls.push("audit");
      },
    },
  };
  const prisma = {
    prescription: tx.prescription,
    consultationClinicalTimelineEvent: tx.consultationClinicalTimelineEvent,
    consultationClinicalNote: tx.consultationClinicalNote,
    consultationClinicalAttachment: tx.consultationClinicalAttachment,
    auditLog: tx.auditLog,
    $transaction: async (callback: any) => {
      calls.push("transaction:start");
      await callback(tx);
      calls.push("transaction:end");
    },
  };
  const outbox = {
    enqueueAuditEvent: async (event: any, client: any) => {
      assert.equal(client, tx);
      assert.equal(event.action, "prescription_issued");
      calls.push("outbox");
    },
  };
  const persistence = new HealthcareMarketplacePersistenceService(
    prisma as any,
    outbox as any,
  );

  const result = await persistence.persistClinicalContinuityBundle({
    prescriptions: [
      {
        id: "prescription-bundled",
        consultationId: "consultation-bundled",
        patientId: "patient-bundled",
        professionalId: "provider-bundled",
        prescribingProviderId: "provider-bundled",
        status: "issued",
        items: [{ medicineName: "Amoxicillin" }],
        revision: 1,
        issuedAt: "2026-06-01T09:20:00.000Z",
        createdAt: "2026-06-01T09:20:00.000Z",
        updatedAt: "2026-06-01T09:20:00.000Z",
      },
    ],
    clinicalNotes: [
      {
        id: "note-bundled",
        consultationId: "consultation-bundled",
        patientId: "patient-bundled",
        professionalId: "provider-bundled",
        noteType: "provider_note",
        content: "Bundled note",
        createdAt: "2026-06-01T09:21:00.000Z",
        updatedAt: "2026-06-01T09:21:00.000Z",
      },
    ],
    clinicalAttachments: [
      {
        id: "attachment-bundled",
        consultationId: "consultation-bundled",
        patientId: "patient-bundled",
        professionalId: "provider-bundled",
        attachmentKind: "document",
        objectKey: "clinical/bundled/report.pdf",
        visibilityStatus: "pending_review",
        quarantineState: "clear",
        legalHold: false,
        accessScope: "clinical_participants",
        immutableEvidence: false,
        lifecycleState: "active",
        createdAt: "2026-06-01T09:22:00.000Z",
        updatedAt: "2026-06-01T09:22:00.000Z",
      },
    ],
    timelineEvents: [
      {
        id: "timeline-bundled",
        consultationId: "consultation-bundled",
        patientId: "patient-bundled",
        professionalId: "provider-bundled",
        eventType: "prescription_issued",
        entityType: "prescription",
        entityId: "prescription-bundled",
        createdAt: "2026-06-01T09:20:00.000Z",
      },
    ],
    auditEvents: [
      {
        id: "audit-bundled",
        actorId: "provider-bundled",
        action: "prescription_issued",
        entityType: "prescription",
        entityId: "prescription-bundled",
        metadata: { consultationId: "consultation-bundled" },
        createdAt: "2026-06-01T09:20:00.000Z",
      },
    ],
  });

  assert.equal(result.persisted, true);
  assert.deepEqual(calls, [
    "transaction:start",
    "prescription",
    "note",
    "attachment",
    "timeline",
    "audit",
    "outbox",
    "transaction:end",
  ]);
});

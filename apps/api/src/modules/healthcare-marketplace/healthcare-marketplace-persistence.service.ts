import { Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuditEvent } from "../audit/audit.service";
import { OperationalOutboxService } from "../operational-outbox/operational-outbox.service";
import type {
  CredentialDocumentRecord,
  VerificationRecord,
} from "../verification/verification.service";
import type {
  ConsultationBooking,
  ConsultationClinicalAccessLineageEvent,
  ConsultationClinicalAttachmentAccessGrant,
  ConsultationClinicalAttachmentRecord,
  ConsultationCrisisHandoffRecord,
  ConsultationClinicalDataGovernanceRequest,
  ConsultationClinicalEmergencyAccessGrant,
  ConsultationClinicalPersistenceBundle,
  ConsultationClinicalIntakeRecord,
  ConsultationClinicalNoteRecord,
  ConsultationClinicalTimelineEvent,
  ConsultationContinuitySnapshot,
  ConsultationLabTestOrder,
  ConsultationPrescription,
  ConsultationStatus,
  ConsultationSlotHold,
} from "../consultations/consultation.service";
import type {
  HealthcareTrustLineageEvent,
  PharmacyVerificationRecord,
  PharmacyVerificationState,
} from "../pharmacy-verification/pharmacy-verification.service";
import type {
  HealthcareDiscoveryGovernancePolicy,
  HealthcareOperationalEscalationRecord,
  HealthcareOperationalIncidentRecord,
  HealthcareOperationalReviewRecord,
  HealthcareOperationalSuspensionRecord,
  HealthcareReviewerAccessEvent,
} from "../healthcare-marketplace-ops/healthcare-operational-governance.types";
import type {
  HealthcarePilotConfigurationRecord,
  HealthcarePilotFreezeRecord,
  HealthcarePilotMonitoringSnapshot,
  HealthcarePilotProviderOnboardingRecord,
  HealthcarePilotReviewQueueItem,
} from "../healthcare-marketplace-ops/healthcare-pilot-operations.types";
import type {
  ProfessionalAvailabilityWindow,
  ProfessionalRecord,
} from "../professionals/professional.service";
import {
  HEALTHCARE_CREDENTIAL_TYPES,
  HEALTHCARE_PROVIDER_CATEGORIES,
  HEALTHCARE_TRUST_BADGE_TYPES,
  PATIENT_GROUP_SPECIALIZATIONS,
  PROVIDER_DELIVERY_TYPES,
  PROVIDER_URGENCY_TYPES,
} from "../professionals/healthcare-marketplace.types";

type PrismaLike = Record<string, any> & {
  $transaction?: <T>(callback: (tx: any) => Promise<T>) => Promise<T>;
};

export interface HealthcareMarketplacePersistenceResult {
  readonly persisted: boolean;
  readonly skippedReason?: string;
}

@Injectable()
export class HealthcareMarketplacePersistenceService {
  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly outbox?: OperationalOutboxService,
  ) {}

  async persistProfessionalProfile(
    professional: ProfessionalRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.professionalProfile?.upsert) {
      return this.skipped("professional_profile_model_unavailable");
    }

    await this.transaction(prisma, async (tx) => {
      const profile = await tx.professionalProfile.upsert({
        where: { userId: professional.userId },
        update: this.professionalProfileData(professional),
        create: {
          id: professional.id,
          userId: professional.userId,
          ...this.professionalProfileData(professional),
        },
      });
      const profileId = profile?.id || professional.id;

      await this.replaceProfessionalChildren(tx, profileId, professional);
    });

    return { persisted: true };
  }

  async persistAvailabilityRule(
    professional: ProfessionalRecord,
    window: ProfessionalAvailabilityWindow,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.providerAvailabilityRule?.upsert) {
      return this.skipped("provider_availability_rule_model_unavailable");
    }

    await prisma.providerAvailabilityRule.upsert({
      where: { id: window.id },
      update: this.availabilityRuleData(professional.id, window),
      create: {
        id: window.id,
        ...this.availabilityRuleData(professional.id, window),
      },
    });

    return { persisted: true };
  }

  async replaceAvailabilityRules(
    professional: ProfessionalRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.providerAvailabilityRule?.deleteMany) {
      return this.skipped("provider_availability_rule_model_unavailable");
    }

    await this.transaction(prisma, async (tx) => {
      await tx.providerAvailabilityRule.deleteMany({
        where: { profileId: professional.id },
      });

      if (professional.availabilitySchedule.length > 0) {
        await tx.providerAvailabilityRule.createMany?.({
          data: professional.availabilitySchedule.map((window) => ({
            id: window.id,
            ...this.availabilityRuleData(professional.id, window),
          })),
        });
      }
    });

    return { persisted: true };
  }

  async deleteAvailabilityRule(
    windowId: string,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.providerAvailabilityRule?.deleteMany) {
      return this.skipped("provider_availability_rule_model_unavailable");
    }

    await prisma.providerAvailabilityRule.deleteMany({
      where: { id: windowId },
    });
    return { persisted: true };
  }

  async persistSlotHold(
    hold: ConsultationSlotHold,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.slotHold?.upsert) {
      return this.skipped("slot_hold_model_unavailable");
    }

    await prisma.slotHold.upsert({
      where: { id: hold.id },
      update: this.slotHoldData(hold),
      create: {
        id: hold.id,
        ...this.slotHoldData(hold),
      },
    });

    return { persisted: true };
  }

  async persistConsultationBooking(
    booking: ConsultationBooking,
    professional?: ProfessionalRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.consultation?.upsert) {
      return this.skipped("consultation_model_unavailable");
    }

    await prisma.consultation.upsert({
      where: { id: booking.id },
      update: this.consultationData(booking, professional),
      create: {
        id: booking.id,
        ...this.consultationData(booking, professional),
      },
    });

    return { persisted: true };
  }

  async persistConsultationPrescription(
    prescription: ConsultationPrescription,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.prescription?.upsert) {
      return this.skipped("prescription_model_unavailable");
    }

    await prisma.prescription.upsert({
      where: { id: prescription.id },
      update: this.prescriptionData(prescription),
      create: {
        id: prescription.id,
        ...this.prescriptionData(prescription),
      },
    });

    return { persisted: true };
  }

  async persistConsultationLabTestOrder(
    order: ConsultationLabTestOrder,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.medicalTest?.upsert) {
      return this.skipped("medical_test_model_unavailable");
    }

    await this.transaction(prisma, async (tx) => {
      await this.persistMedicalTestRows(tx, order);
    });

    return { persisted: true };
  }

  async persistConsultationClinicalIntake(
    intake: ConsultationClinicalIntakeRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.consultationClinicalIntake?.upsert) {
      return this.skipped("consultation_clinical_intake_model_unavailable");
    }

    await prisma.consultationClinicalIntake.upsert({
      where: { id: intake.id },
      update: this.clinicalIntakeData(intake),
      create: {
        id: intake.id,
        ...this.clinicalIntakeData(intake),
      },
    });

    return { persisted: true };
  }

  async persistConsultationClinicalNote(
    note: ConsultationClinicalNoteRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.consultationClinicalNote?.upsert) {
      return this.skipped("consultation_clinical_note_model_unavailable");
    }

    await prisma.consultationClinicalNote.upsert({
      where: { id: note.id },
      update: this.clinicalNoteData(note),
      create: {
        id: note.id,
        ...this.clinicalNoteData(note),
      },
    });

    return { persisted: true };
  }

  async persistConsultationClinicalAttachment(
    attachment: ConsultationClinicalAttachmentRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.consultationClinicalAttachment?.upsert) {
      return this.skipped("consultation_clinical_attachment_model_unavailable");
    }

    await prisma.consultationClinicalAttachment.upsert({
      where: { id: attachment.id },
      update: this.clinicalAttachmentData(attachment),
      create: {
        id: attachment.id,
        ...this.clinicalAttachmentData(attachment),
      },
    });

    return { persisted: true };
  }

  async persistConsultationClinicalAccessEvent(
    event: ConsultationClinicalAccessLineageEvent,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.consultationClinicalAccessEvent?.upsert) {
      return this.skipped("consultation_clinical_access_event_model_unavailable");
    }

    await prisma.consultationClinicalAccessEvent.upsert({
      where: { id: event.id },
      update: this.clinicalAccessEventData(event),
      create: {
        id: event.id,
        ...this.clinicalAccessEventData(event),
      },
    });

    return { persisted: true };
  }

  async persistConsultationClinicalEmergencyAccessGrant(
    grant: ConsultationClinicalEmergencyAccessGrant,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.consultationClinicalEmergencyAccessGrant?.upsert) {
      return this.skipped(
        "consultation_clinical_emergency_access_grant_model_unavailable",
      );
    }

    await prisma.consultationClinicalEmergencyAccessGrant.upsert({
      where: { id: grant.id },
      update: this.clinicalEmergencyAccessGrantData(grant),
      create: {
        id: grant.id,
        ...this.clinicalEmergencyAccessGrantData(grant),
      },
    });

    return { persisted: true };
  }

  async persistConsultationClinicalDataGovernanceRequest(
    request: ConsultationClinicalDataGovernanceRequest,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.consultationClinicalDataGovernanceRequest?.upsert) {
      return this.skipped(
        "consultation_clinical_data_governance_request_model_unavailable",
      );
    }

    await prisma.consultationClinicalDataGovernanceRequest.upsert({
      where: { id: request.id },
      update: this.clinicalDataGovernanceRequestData(request),
      create: {
        id: request.id,
        ...this.clinicalDataGovernanceRequestData(request),
      },
    });

    return { persisted: true };
  }

  async persistConsultationClinicalAttachmentAccessGrant(
    grant: ConsultationClinicalAttachmentAccessGrant,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.consultationClinicalAttachmentAccessGrant?.upsert) {
      return this.skipped(
        "consultation_clinical_attachment_access_grant_model_unavailable",
      );
    }

    await prisma.consultationClinicalAttachmentAccessGrant.upsert({
      where: { id: grant.id },
      update: this.clinicalAttachmentAccessGrantData(grant),
      create: {
        id: grant.id,
        ...this.clinicalAttachmentAccessGrantData(grant),
      },
    });

    return { persisted: true };
  }

  async persistConsultationClinicalTimelineEvent(
    event: ConsultationClinicalTimelineEvent,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.consultationClinicalTimelineEvent?.upsert) {
      return this.skipped("consultation_clinical_timeline_model_unavailable");
    }

    await prisma.consultationClinicalTimelineEvent.upsert({
      where: { id: event.id },
      update: this.clinicalTimelineEventData(event),
      create: {
        id: event.id,
        ...this.clinicalTimelineEventData(event),
      },
    });

    return { persisted: true };
  }

  async persistConsultationCrisisHandoff(
    handoff: ConsultationCrisisHandoffRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.crisisHandoff?.upsert) {
      return this.skipped("crisis_handoff_model_unavailable");
    }

    await prisma.crisisHandoff.upsert({
      where: { id: handoff.id },
      update: this.crisisHandoffData(handoff),
      create: {
        id: handoff.id,
        ...this.crisisHandoffData(handoff),
      },
    });

    return { persisted: true };
  }

  async persistClinicalContinuityBundle(
    bundle: ConsultationClinicalPersistenceBundle,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!this.hasClinicalBundleRows(bundle)) {
      return { persisted: true };
    }
    if (!prisma) {
      return this.skipped("prisma_client_unavailable");
    }

    if (bundle.prescriptions?.length && !prisma?.prescription?.upsert) {
      return this.skipped("prescription_model_unavailable");
    }
    if (bundle.labTestOrders?.length && !prisma?.medicalTest?.upsert) {
      return this.skipped("medical_test_model_unavailable");
    }
    if (
      bundle.clinicalIntakes?.length &&
      !prisma?.consultationClinicalIntake?.upsert
    ) {
      return this.skipped("consultation_clinical_intake_model_unavailable");
    }
    if (
      bundle.clinicalNotes?.length &&
      !prisma?.consultationClinicalNote?.upsert
    ) {
      return this.skipped("consultation_clinical_note_model_unavailable");
    }
    if (
      bundle.clinicalAttachments?.length &&
      !prisma?.consultationClinicalAttachment?.upsert
    ) {
      return this.skipped("consultation_clinical_attachment_model_unavailable");
    }
    if (
      bundle.timelineEvents?.length &&
      !prisma?.consultationClinicalTimelineEvent?.upsert
    ) {
      return this.skipped("consultation_clinical_timeline_model_unavailable");
    }
    if (bundle.crisisHandoffs?.length && !prisma?.crisisHandoff?.upsert) {
      return this.skipped("crisis_handoff_model_unavailable");
    }

    await this.transaction(prisma, async (tx) => {
      for (const prescription of bundle.prescriptions || []) {
        await tx.prescription.upsert({
          where: { id: prescription.id },
          update: this.prescriptionData(prescription),
          create: {
            id: prescription.id,
            ...this.prescriptionData(prescription),
          },
        });
      }

      for (const order of bundle.labTestOrders || []) {
        await this.persistMedicalTestRows(tx, order);
      }

      for (const intake of bundle.clinicalIntakes || []) {
        await tx.consultationClinicalIntake.upsert({
          where: { id: intake.id },
          update: this.clinicalIntakeData(intake),
          create: {
            id: intake.id,
            ...this.clinicalIntakeData(intake),
          },
        });
      }

      for (const note of bundle.clinicalNotes || []) {
        await tx.consultationClinicalNote.upsert({
          where: { id: note.id },
          update: this.clinicalNoteData(note),
          create: {
            id: note.id,
            ...this.clinicalNoteData(note),
          },
        });
      }

      for (const attachment of bundle.clinicalAttachments || []) {
        await tx.consultationClinicalAttachment.upsert({
          where: { id: attachment.id },
          update: this.clinicalAttachmentData(attachment),
          create: {
            id: attachment.id,
            ...this.clinicalAttachmentData(attachment),
          },
        });
      }

      for (const handoff of bundle.crisisHandoffs || []) {
        await tx.crisisHandoff.upsert({
          where: { id: handoff.id },
          update: this.crisisHandoffData(handoff),
          create: {
            id: handoff.id,
            ...this.crisisHandoffData(handoff),
          },
        });
      }

      for (const event of bundle.timelineEvents || []) {
        await tx.consultationClinicalTimelineEvent.upsert({
          where: { id: event.id },
          update: this.clinicalTimelineEventData(event),
          create: {
            id: event.id,
            ...this.clinicalTimelineEventData(event),
          },
        });
      }

      for (const event of bundle.auditEvents || []) {
        await this.persistAuditEvent(tx, event);
      }
    });

    return { persisted: true };
  }

  async loadConsultationContinuityState(): Promise<ConsultationContinuitySnapshot> {
    const prisma = this.client();
    if (!prisma) {
      return this.emptyConsultationContinuitySnapshot();
    }

    const [
      slotHoldRows,
      consultationRows,
      prescriptionRows,
      medicalTestRows,
      intakeRows,
      noteRows,
      attachmentRows,
      accessEventRows,
      emergencyGrantRows,
      dataGovernanceRequestRows,
      attachmentAccessGrantRows,
      crisisHandoffRows,
      timelineRows,
    ] = await Promise.all([
      this.findMany(prisma.slotHold, { orderBy: { createdAt: "asc" } }),
      this.findMany(prisma.consultation, { orderBy: { scheduledAt: "asc" } }),
      this.findMany(prisma.prescription, { orderBy: { createdAt: "asc" } }),
      this.findMany(prisma.medicalTest, { orderBy: { createdAt: "asc" } }),
      this.findMany(prisma.consultationClinicalIntake, {
        orderBy: { createdAt: "asc" },
      }),
      this.findMany(prisma.consultationClinicalNote, {
        orderBy: { createdAt: "asc" },
      }),
      this.findMany(prisma.consultationClinicalAttachment, {
        orderBy: { createdAt: "asc" },
      }),
      this.findMany(prisma.consultationClinicalAccessEvent, {
        orderBy: { createdAt: "asc" },
      }),
      this.findMany(prisma.consultationClinicalEmergencyAccessGrant, {
        orderBy: { createdAt: "asc" },
      }),
      this.findMany(prisma.consultationClinicalDataGovernanceRequest, {
        orderBy: { createdAt: "asc" },
      }),
      this.findMany(prisma.consultationClinicalAttachmentAccessGrant, {
        orderBy: { createdAt: "asc" },
      }),
      this.findMany(prisma.crisisHandoff, {
        orderBy: { createdAt: "asc" },
      }),
      this.findMany(prisma.consultationClinicalTimelineEvent, {
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return Object.freeze({
      slotHolds: Object.freeze(
        slotHoldRows.map((row) => this.slotHoldFromPrisma(row)),
      ),
      consultations: Object.freeze(
        consultationRows.map((row) => this.consultationFromPrisma(row)),
      ),
      prescriptions: Object.freeze(
        prescriptionRows.map((row) => this.prescriptionFromPrisma(row)),
      ),
      labTestOrders: Object.freeze(this.labTestOrdersFromPrisma(medicalTestRows)),
      clinicalIntakes: Object.freeze(
        intakeRows.map((row) => this.clinicalIntakeFromPrisma(row)),
      ),
      clinicalNotes: Object.freeze(
        noteRows.map((row) => this.clinicalNoteFromPrisma(row)),
      ),
      clinicalAttachments: Object.freeze(
        attachmentRows.map((row) =>
          this.clinicalAttachmentFromPrisma(row),
        ),
      ),
      clinicalAccessEvents: Object.freeze(
        accessEventRows.map((row) => this.clinicalAccessEventFromPrisma(row)),
      ),
      emergencyAccessGrants: Object.freeze(
        emergencyGrantRows.map((row) =>
          this.clinicalEmergencyAccessGrantFromPrisma(row),
        ),
      ),
      dataGovernanceRequests: Object.freeze(
        dataGovernanceRequestRows.map((row) =>
          this.clinicalDataGovernanceRequestFromPrisma(row),
        ),
      ),
      attachmentAccessGrants: Object.freeze(
        attachmentAccessGrantRows.map((row) =>
          this.clinicalAttachmentAccessGrantFromPrisma(row),
        ),
      ),
      crisisHandoffs: Object.freeze(
        crisisHandoffRows.map((row) => this.crisisHandoffFromPrisma(row)),
      ),
      timelineEvents: Object.freeze(
        timelineRows.map((row) => this.clinicalTimelineEventFromPrisma(row)),
      ),
    });
  }

  async persistCredentialDocument(
    document: CredentialDocumentRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.credentialDocument?.upsert) {
      return this.skipped("credential_document_model_unavailable");
    }

    await prisma.credentialDocument.upsert({
      where: { id: document.id },
      update: this.credentialDocumentData(document),
      create: {
        id: document.id,
        ...this.credentialDocumentData(document),
      },
    });

    return { persisted: true };
  }

  async persistVerificationRequest(
    record: VerificationRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.verificationRequest?.upsert) {
      return this.skipped("verification_request_model_unavailable");
    }

    await this.transaction(prisma, async (tx) => {
      await tx.verificationRequest.upsert({
        where: { id: record.id },
        update: this.verificationRequestData(record),
        create: {
          id: record.id,
          ...this.verificationRequestData(record),
        },
      });

      if (record.documentIds.length > 0 && tx.credentialDocument?.updateMany) {
        await tx.credentialDocument.updateMany({
          where: {
            id: { in: [...record.documentIds] },
            ownerId: record.submittedBy,
          },
          data: { verificationRequestId: record.id },
        });
      }
    });

    return { persisted: true };
  }

  async persistPharmacyLegitimacy(
    record: PharmacyVerificationRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.pharmacyLegitimacyRecord?.upsert) {
      return this.skipped("pharmacy_legitimacy_record_model_unavailable");
    }

    await prisma.pharmacyLegitimacyRecord.upsert({
      where: { id: record.id },
      update: this.pharmacyLegitimacyData(record),
      create: {
        id: record.id,
        ...this.pharmacyLegitimacyData(record),
      },
    });

    return { persisted: true };
  }

  async listPharmacyLegitimacyRecords(): Promise<ReadonlyArray<PharmacyVerificationRecord>> {
    const prisma = this.client();
    if (!prisma?.pharmacyLegitimacyRecord?.findMany) {
      return Object.freeze([]);
    }

    const rows = await prisma.pharmacyLegitimacyRecord.findMany({
      orderBy: { updatedAt: "asc" },
    });

    return Object.freeze(rows.map((row: any) => this.pharmacyLegitimacyRecord(row)));
  }

  async persistHealthcareTrustLineageEvent(
    event: HealthcareTrustLineageEvent,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcareTrustLineageEvent?.create) {
      return this.skipped("healthcare_trust_lineage_event_model_unavailable");
    }

    await prisma.healthcareTrustLineageEvent.create({
      data: {
        id: event.id,
        subjectType: event.subjectType,
        subjectId: event.subjectId,
        previousStatus: this.optionalVerificationStatus(event.previousStatus),
        nextStatus: this.verificationStatus(event.nextStatus),
        actorId: event.actorId,
        reasonCode: event.reasonCode,
        noteMetadata: event.noteMetadata ? this.jsonClone(event.noteMetadata) : undefined,
        source: event.source,
        createdAt: new Date(event.createdAt),
      },
    });

    return { persisted: true };
  }

  async persistHealthcareReviewerAccessEvent(
    event: HealthcareReviewerAccessEvent,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcareReviewerAccessEvent?.upsert) {
      return this.skipped("healthcare_reviewer_access_event_model_unavailable");
    }

    await prisma.healthcareReviewerAccessEvent.upsert({
      where: { id: event.id },
      update: this.healthcareReviewerAccessEventData(event),
      create: {
        id: event.id,
        ...this.healthcareReviewerAccessEventData(event),
      },
    });

    return { persisted: true };
  }

  async listHealthcareReviewerAccessEvents(): Promise<ReadonlyArray<HealthcareReviewerAccessEvent>> {
    const rows = await this.findMany(this.client()?.healthcareReviewerAccessEvent, {
      orderBy: { createdAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcareReviewerAccessEventFromPrisma(row)));
  }

  async persistHealthcareOperationalReview(
    review: HealthcareOperationalReviewRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcareOperationalReview?.upsert) {
      return this.skipped("healthcare_operational_review_model_unavailable");
    }

    await prisma.healthcareOperationalReview.upsert({
      where: { id: review.id },
      update: this.healthcareOperationalReviewData(review),
      create: {
        id: review.id,
        ...this.healthcareOperationalReviewData(review),
      },
    });

    return { persisted: true };
  }

  async listHealthcareOperationalReviews(): Promise<ReadonlyArray<HealthcareOperationalReviewRecord>> {
    const rows = await this.findMany(this.client()?.healthcareOperationalReview, {
      orderBy: { createdAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcareOperationalReviewFromPrisma(row)));
  }

  async persistHealthcareOperationalSuspension(
    suspension: HealthcareOperationalSuspensionRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcareOperationalSuspension?.upsert) {
      return this.skipped("healthcare_operational_suspension_model_unavailable");
    }

    await prisma.healthcareOperationalSuspension.upsert({
      where: { id: suspension.id },
      update: this.healthcareOperationalSuspensionData(suspension),
      create: {
        id: suspension.id,
        ...this.healthcareOperationalSuspensionData(suspension),
      },
    });

    return { persisted: true };
  }

  async listHealthcareOperationalSuspensions(): Promise<ReadonlyArray<HealthcareOperationalSuspensionRecord>> {
    const rows = await this.findMany(this.client()?.healthcareOperationalSuspension, {
      orderBy: { createdAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcareOperationalSuspensionFromPrisma(row)));
  }

  async persistHealthcareOperationalEscalation(
    escalation: HealthcareOperationalEscalationRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcareOperationalEscalation?.upsert) {
      return this.skipped("healthcare_operational_escalation_model_unavailable");
    }

    await prisma.healthcareOperationalEscalation.upsert({
      where: { id: escalation.id },
      update: this.healthcareOperationalEscalationData(escalation),
      create: {
        id: escalation.id,
        ...this.healthcareOperationalEscalationData(escalation),
      },
    });

    return { persisted: true };
  }

  async listHealthcareOperationalEscalations(): Promise<ReadonlyArray<HealthcareOperationalEscalationRecord>> {
    const rows = await this.findMany(this.client()?.healthcareOperationalEscalation, {
      orderBy: { createdAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcareOperationalEscalationFromPrisma(row)));
  }

  async persistHealthcareOperationalIncident(
    incident: HealthcareOperationalIncidentRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcareOperationalIncident?.upsert) {
      return this.skipped("healthcare_operational_incident_model_unavailable");
    }

    await prisma.healthcareOperationalIncident.upsert({
      where: { id: incident.id },
      update: this.healthcareOperationalIncidentData(incident),
      create: {
        id: incident.id,
        ...this.healthcareOperationalIncidentData(incident),
      },
    });

    return { persisted: true };
  }

  async listHealthcareOperationalIncidents(): Promise<ReadonlyArray<HealthcareOperationalIncidentRecord>> {
    const rows = await this.findMany(this.client()?.healthcareOperationalIncident, {
      orderBy: { createdAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcareOperationalIncidentFromPrisma(row)));
  }

  async persistHealthcareDiscoveryGovernance(
    policy: HealthcareDiscoveryGovernancePolicy,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcareDiscoveryGovernance?.upsert) {
      return this.skipped("healthcare_discovery_governance_model_unavailable");
    }

    await prisma.healthcareDiscoveryGovernance.upsert({
      where: {
        subjectType_subjectId: {
          subjectType: policy.subjectType,
          subjectId: policy.subjectId,
        },
      },
      update: this.healthcareDiscoveryGovernanceData(policy),
      create: {
        id: policy.id,
        ...this.healthcareDiscoveryGovernanceData(policy),
      },
    });

    return { persisted: true };
  }

  async listHealthcareDiscoveryGovernance(): Promise<ReadonlyArray<HealthcareDiscoveryGovernancePolicy>> {
    const rows = await this.findMany(this.client()?.healthcareDiscoveryGovernance, {
      orderBy: { updatedAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcareDiscoveryGovernanceFromPrisma(row)));
  }

  async persistHealthcarePilotConfiguration(
    config: HealthcarePilotConfigurationRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcarePilotConfiguration?.upsert) {
      return this.skipped("healthcare_pilot_configuration_model_unavailable");
    }

    await prisma.healthcarePilotConfiguration.upsert({
      where: { key: config.key },
      update: this.healthcarePilotConfigurationData(config),
      create: {
        id: config.id,
        ...this.healthcarePilotConfigurationData(config),
      },
    });

    return { persisted: true };
  }

  async listHealthcarePilotConfigurations(): Promise<ReadonlyArray<HealthcarePilotConfigurationRecord>> {
    const rows = await this.findMany(this.client()?.healthcarePilotConfiguration, {
      orderBy: { updatedAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcarePilotConfigurationFromPrisma(row)));
  }

  async persistHealthcarePilotFreezeControl(
    freeze: HealthcarePilotFreezeRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcarePilotFreezeControl?.upsert) {
      return this.skipped("healthcare_pilot_freeze_control_model_unavailable");
    }

    await prisma.healthcarePilotFreezeControl.upsert({
      where: { id: freeze.id },
      update: this.healthcarePilotFreezeData(freeze),
      create: {
        id: freeze.id,
        ...this.healthcarePilotFreezeData(freeze),
      },
    });

    return { persisted: true };
  }

  async listHealthcarePilotFreezeControls(): Promise<ReadonlyArray<HealthcarePilotFreezeRecord>> {
    const rows = await this.findMany(this.client()?.healthcarePilotFreezeControl, {
      orderBy: { createdAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcarePilotFreezeFromPrisma(row)));
  }

  async persistHealthcarePilotProviderOnboarding(
    onboarding: HealthcarePilotProviderOnboardingRecord,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcarePilotProviderOnboarding?.upsert) {
      return this.skipped("healthcare_pilot_provider_onboarding_model_unavailable");
    }

    await prisma.healthcarePilotProviderOnboarding.upsert({
      where: { id: onboarding.id },
      update: this.healthcarePilotProviderOnboardingData(onboarding),
      create: {
        id: onboarding.id,
        ...this.healthcarePilotProviderOnboardingData(onboarding),
      },
    });

    return { persisted: true };
  }

  async listHealthcarePilotProviderOnboarding(): Promise<ReadonlyArray<HealthcarePilotProviderOnboardingRecord>> {
    const rows = await this.findMany(this.client()?.healthcarePilotProviderOnboarding, {
      orderBy: { createdAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcarePilotProviderOnboardingFromPrisma(row)));
  }

  async persistHealthcarePilotMonitoringSnapshot(
    snapshot: HealthcarePilotMonitoringSnapshot,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcarePilotMonitoringSnapshot?.upsert) {
      return this.skipped("healthcare_pilot_monitoring_snapshot_model_unavailable");
    }

    await prisma.healthcarePilotMonitoringSnapshot.upsert({
      where: { id: snapshot.id },
      update: this.healthcarePilotMonitoringSnapshotData(snapshot),
      create: {
        id: snapshot.id,
        ...this.healthcarePilotMonitoringSnapshotData(snapshot),
      },
    });

    return { persisted: true };
  }

  async listHealthcarePilotMonitoringSnapshots(): Promise<ReadonlyArray<HealthcarePilotMonitoringSnapshot>> {
    const rows = await this.findMany(this.client()?.healthcarePilotMonitoringSnapshot, {
      orderBy: { checkedAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcarePilotMonitoringSnapshotFromPrisma(row)));
  }

  async persistHealthcarePilotReviewQueueItem(
    item: HealthcarePilotReviewQueueItem,
  ): Promise<HealthcareMarketplacePersistenceResult> {
    const prisma = this.client();
    if (!prisma?.healthcarePilotReviewQueueItem?.upsert) {
      return this.skipped("healthcare_pilot_review_queue_item_model_unavailable");
    }

    await prisma.healthcarePilotReviewQueueItem.upsert({
      where: { id: item.id },
      update: this.healthcarePilotReviewQueueItemData(item),
      create: {
        id: item.id,
        ...this.healthcarePilotReviewQueueItemData(item),
      },
    });

    return { persisted: true };
  }

  async listHealthcarePilotReviewQueueItems(): Promise<ReadonlyArray<HealthcarePilotReviewQueueItem>> {
    const rows = await this.findMany(this.client()?.healthcarePilotReviewQueueItem, {
      orderBy: { createdAt: "asc" },
    });
    return Object.freeze(rows.map((row) => this.healthcarePilotReviewQueueItemFromPrisma(row)));
  }

  private async replaceProfessionalChildren(
    tx: any,
    profileId: string,
    professional: ProfessionalRecord,
  ) {
    const profile = professional.marketplaceProfile;

    await tx.professionalEquipmentFamiliarity?.deleteMany?.({
      where: { profileId },
    });
    if (profile.equipment.length > 0) {
      await tx.professionalEquipmentFamiliarity?.createMany?.({
        data: profile.equipment.map((entry) => ({
          profileId,
          tool: entry.tool,
          familiarity: entry.familiarity,
        })),
      });
    }

    await tx.professionalCredential?.deleteMany?.({ where: { profileId } });
    if (profile.credentials.length > 0 || profile.certifications.length > 0) {
      await tx.professionalCredential?.createMany?.({
        data: [...profile.credentials, ...profile.certifications].map(
          (credential) => ({
            id: credential.id,
            profileId,
            credentialType: this.knownValue(
              credential.credentialType,
              HEALTHCARE_CREDENTIAL_TYPES,
              "professional_license",
            ),
            title: credential.title,
            issuingBody: credential.issuingBody,
            jurisdiction: credential.jurisdiction,
            issuedAt: this.optionalDate(credential.issuedAt),
            expiresAt: this.optionalDate(credential.expiresAt),
            licenseNumberLast4: credential.licenseNumberLast4,
            verificationStatus: this.verificationStatus(
              credential.verificationStatus,
            ),
            publicDisplayMode: "badge_only",
          }),
        ),
      });
    }

    await tx.providerTrustBadge?.deleteMany?.({ where: { profileId } });
    if (profile.trustBadges.length > 0) {
      await tx.providerTrustBadge?.createMany?.({
        data: profile.trustBadges.map((badge) => ({
          id: `${profileId}_${badge.type}_${badge.issuedAt || "current"}`,
          profileId,
          badgeType: this.knownValue(
            badge.type,
            HEALTHCARE_TRUST_BADGE_TYPES,
            "credential_verified",
          ),
          state: this.badgeState(badge.status),
          label: badge.label,
          sourceCredentialIds: [...badge.sourceCredentialIds],
          visibleFrom: this.optionalDate(badge.issuedAt),
          visibleUntil: this.optionalDate(badge.expiresAt),
        })),
      });
    }

    await tx.professionalWorkHistory?.deleteMany?.({ where: { profileId } });
    if (profile.workHistory.length > 0) {
      await tx.professionalWorkHistory?.createMany?.({
        data: profile.workHistory.map((item) => ({
          id: item.id,
          profileId,
          organization: item.organization,
          role: item.role,
          startedAt: this.optionalDate(item.startedAt),
          endedAt: this.optionalDate(item.endedAt),
          current: item.current,
          location: item.location,
          description: item.description,
          verificationStatus: this.verificationStatus(item.verifiedStatus),
        })),
      });
    }

    await tx.professionalServiceOffering?.deleteMany?.({
      where: { profileId },
    });
    if (profile.serviceOfferings.length > 0) {
      await tx.professionalServiceOffering?.createMany?.({
        data: profile.serviceOfferings.map((offering) => ({
          id: offering.id,
          profileId,
          name: offering.name,
          category: this.knownValue(
            offering.category,
            HEALTHCARE_PROVIDER_CATEGORIES,
            "wellness_practitioner",
          ),
          patientGroups: offering.patientGroups.filter((group) =>
            PATIENT_GROUP_SPECIALIZATIONS.includes(group),
          ),
          modes: [...offering.modes],
          deliveryTypes: offering.deliveryTypes.filter((type) =>
            PROVIDER_DELIVERY_TYPES.includes(type),
          ),
          urgencyTypes: offering.urgencyTypes.filter((type) =>
            PROVIDER_URGENCY_TYPES.includes(type),
          ),
          durationMinutes: offering.durationMinutes,
          pricing: JSON.parse(JSON.stringify(offering.pricing)),
          active: offering.active,
        })),
      });
    }
  }

  private professionalProfileData(professional: ProfessionalRecord) {
    const profile = professional.marketplaceProfile;

    return {
      role: professional.role,
      displayName: professional.displayName,
      carePhilosophy: profile.carePhilosophy,
      primaryCategory: this.knownValue(
        profile.primaryCategory,
        HEALTHCARE_PROVIDER_CATEGORIES,
        "wellness_practitioner",
      ),
      providerCategories: profile.providerCategories
        .map((category) =>
          this.knownValue(category, HEALTHCARE_PROVIDER_CATEGORIES, undefined),
        )
        .filter(Boolean),
      dynamicCategoryLabels: [...profile.dynamicCategoryLabels],
      patientGroups: profile.patientGroups.filter((group) =>
        PATIENT_GROUP_SPECIALIZATIONS.includes(group),
      ),
      yearsOfExperience: profile.yearsOfExperience,
      languages: [...profile.languages],
      workPreferences: [...profile.workPreferences],
      shiftPreferences: [...profile.shiftPreferences],
      serviceRadiusKm: profile.serviceRadiusKm,
      homeVisits: profile.homeVisits,
      remoteConsultations: profile.remoteConsultations,
      soloTeamPreference: profile.soloTeamPreference,
      emergencyAvailability: profile.emergencyAvailability,
      escrowPreference: profile.escrowPreference,
      allowUnscheduledBookings: profile.allowUnscheduledBookings,
      profileVisibility:
        professional.verificationStatus === "approved" &&
        profile.safetyReview.moderationSafe
          ? "public"
          : "draft",
      verificationStatus: this.verificationStatus(
        professional.verificationStatus,
      ),
      moderationStatus: profile.safetyReview.moderationSafe
        ? "approved"
        : "review_required",
      safetyReview: JSON.parse(JSON.stringify(profile.safetyReview)),
      qualifications: JSON.parse(JSON.stringify(profile.qualifications)),
    };
  }

  private availabilityRuleData(
    profileId: string,
    window: ProfessionalAvailabilityWindow,
  ) {
    return {
      profileId,
      dayOfWeek: window.dayOfWeek,
      localStartTime: window.startsAt,
      localEndTime: window.endsAt,
      timezone: window.timezone,
      slotMinutes: window.slotMinutes,
      deliveryTypes: [...window.deliveryTypes],
      urgencyTypes: [...window.urgencyTypes],
      effectiveFrom: this.optionalDate(window.effectiveFrom),
      effectiveUntil: this.optionalDate(window.effectiveUntil),
      active: true,
    };
  }

  private slotHoldData(hold: ConsultationSlotHold) {
    return {
      profileId: hold.professionalId,
      serviceOfferingId: hold.serviceOfferingId,
      patientId: hold.patientId,
      startsAt: new Date(hold.startsAt),
      endsAt: new Date(hold.endsAt),
      mode: hold.mode,
      deliveryType: hold.deliveryType,
      urgency: hold.urgency,
      status: hold.status,
      idempotencyKey: hold.idempotencyKey,
      expiresAt: new Date(hold.expiresAt),
      metadata:
        hold.homeVisitAddress || hold.protectedCheckout
          ? {
              ...(hold.homeVisitAddress
                ? {
                    homeVisitAddress: this.redactHomeVisitAddress(
                      hold.homeVisitAddress,
                    ),
                  }
                : {}),
              ...(hold.protectedCheckout
                ? { protectedCheckout: this.jsonClone(hold.protectedCheckout) }
                : {}),
            }
          : undefined,
    };
  }

  private consultationData(
    booking: ConsultationBooking,
    professional?: ProfessionalRecord,
  ) {
    return {
      patientId: booking.patientId,
      professionalId: professional?.userId || booking.professionalId,
      status: this.consultationStatusToPrisma(booking.status),
      scheduledAt: new Date(booking.scheduledFor),
      endsAt: new Date(booking.endsAt),
      durationMinutes: booking.durationMinutes,
      mode: booking.mode,
      deliveryType: booking.deliveryType,
      urgency: booking.urgency,
      serviceOfferingId: booking.serviceOfferingId,
      slotHoldId: booking.holdId,
      paymentReference:
        booking.protectedCheckout?.paymentReference ||
        booking.protectedCheckout?.protectedReference,
      paymentStatus: booking.paymentStatus,
      protectedCheckoutMetadata: booking.protectedCheckout
        ? this.jsonClone(booking.protectedCheckout)
        : undefined,
      homeVisitMetadata: booking.homeVisitAddress
        ? this.redactHomeVisitAddress(booking.homeVisitAddress)
        : undefined,
      notes: booking.reason,
      cancelledReason: booking.cancelledReason,
    };
  }

  private prescriptionData(prescription: ConsultationPrescription) {
    const reviewLineage = this.objectOrUndefined(
      (prescription as any).reviewLineage,
    );
    const reviewMetadata = this.objectOrUndefined({
      reviewLineage,
      pharmacyValidationLineage: this.objectOrUndefined(
        (prescription as any).pharmacyValidationLineage,
      ),
      approvedById: (prescription as any).approvedById,
      rejectedById: (prescription as any).rejectedById,
      rejectedAt: (prescription as any).rejectedAt,
      revisionRequestedById: (prescription as any).revisionRequestedById,
      revisionRequestedAt: (prescription as any).revisionRequestedAt,
      revisionRequestedReason: (prescription as any).revisionRequestedReason,
    });
    const reviewedById =
      reviewLineage?.reviewedById ||
      (prescription as any).approvedById ||
      (prescription as any).rejectedById ||
      (prescription as any).revisionRequestedById;
    const reviewedAt =
      reviewLineage?.reviewedAt ||
      (prescription as any).approvedAt ||
      (prescription as any).rejectedAt ||
      (prescription as any).revisionRequestedAt;

    return {
      consultationId: prescription.consultationId,
      professionalId: prescription.professionalId,
      patientId: prescription.patientId,
      prescribingProviderId: prescription.prescribingProviderId,
      instructions: this.prescriptionInstructions(prescription),
      status: prescription.status,
      diagnosis: prescription.diagnosis,
      notes: prescription.notes,
      pharmacyId: prescription.pharmacyId,
      medicationDetails: {
        items: this.jsonClone(prescription.items),
      },
      dosage: prescription.dosage,
      route: prescription.route,
      duration: prescription.duration,
      precautions: prescription.precautions
        ? this.jsonClone(prescription.precautions)
        : undefined,
      refillPolicy: prescription.refillPolicy
        ? this.jsonClone(prescription.refillPolicy)
        : undefined,
      pharmacyFulfillment: prescription.pharmacyFulfillment
        ? this.jsonClone(prescription.pharmacyFulfillment)
        : undefined,
      reviewStatus:
        reviewLineage?.reviewStatus ||
        this.reviewStatusFromPrescriptionStatus(prescription.status),
      reviewMetadata: reviewMetadata ? this.jsonClone(reviewMetadata) : undefined,
      reviewedById,
      reviewedAt: this.optionalDate(reviewedAt),
      approvedAt: this.optionalDate((prescription as any).approvedAt),
      sentToPharmacyAt: this.optionalDate((prescription as any).sentToPharmacyAt),
      dispensedAt: this.optionalDate((prescription as any).dispensedAt),
      rejectedReason: (prescription as any).rejectionReason,
      parentPrescriptionId: prescription.parentPrescriptionId,
      revision: prescription.revision,
      cancelledReason: prescription.cancelledReason,
      issuedAt: new Date(prescription.issuedAt),
      cancelledAt: this.optionalDate(prescription.cancelledAt),
      idempotencyKey: prescription.idempotencyKey,
      actorId: prescription.actorId,
      actorRole: prescription.actorRole,
      updatedAt: new Date(prescription.updatedAt),
    };
  }

  private medicalTestData(order: ConsultationLabTestOrder, testName: string) {
    const reviewLineage = this.objectOrUndefined(
      (order as any).reviewLineage,
    );

    return {
      consultationId: order.consultationId,
      patientId: order.patientId,
      orderedById: order.professionalId,
      labId: order.labId,
      testName,
      status: order.status,
      orderGroupId: order.id,
      diagnosis: order.diagnosis,
      notes: order.notes,
      cancelledReason: order.cancelledReason,
      resultMetadata: order.resultMetadata
        ? this.jsonClone(order.resultMetadata)
        : undefined,
      reviewStatus: reviewLineage?.reviewStatus || "pending",
      reviewedById: reviewLineage?.reviewedById,
      reviewedAt: this.optionalDate(
        typeof reviewLineage?.reviewedAt === "string"
          ? reviewLineage.reviewedAt
          : undefined,
      ),
      releasedAt: this.optionalDate((order as any).releasedToPatientAt),
      abnormalFlag: Boolean(reviewLineage?.abnormalResult),
      escalationState:
        order.status === "abnormal_escalated" ? "active" : undefined,
      metadata: {
        ...(order.metadata || {}),
        tests: [...order.tests],
        resultMetadata: order.resultMetadata
          ? this.jsonClone(order.resultMetadata)
          : undefined,
        resultSummary: order.resultSummary,
        reviewLineage: order.reviewLineage
          ? this.jsonClone(order.reviewLineage)
          : undefined,
        statusHistory: order.statusHistory
          ? this.jsonClone(order.statusHistory)
          : undefined,
        lifecycleTimestamps: {
          assignedAt: order.assignedAt,
          sampleCollectedAt: order.sampleCollectedAt,
          processingAt: order.processingAt,
          resultIngestedAt: order.resultIngestedAt,
          clinicianReviewAt: order.clinicianReviewAt,
          releasedToPatientAt: order.releasedToPatientAt,
          abnormalEscalatedAt: order.abnormalEscalatedAt,
          cancelledAt: order.cancelledAt,
        },
      },
      updatedAt: new Date(order.updatedAt),
    };
  }

  private async persistMedicalTestRows(
    tx: any,
    order: ConsultationLabTestOrder,
  ): Promise<void> {
    await Promise.all(
      order.tests.map((testName, index) =>
        tx.medicalTest.upsert({
          where: { id: this.medicalTestRowId(order.id, index) },
          update: this.medicalTestData(order, testName),
          create: {
            id: this.medicalTestRowId(order.id, index),
            ...this.medicalTestData(order, testName),
          },
        }),
      ),
    );
  }

  private async persistAuditEvent(tx: any, event: AuditEvent): Promise<void> {
    const auditLog = tx?.auditLog;
    if (auditLog?.create) {
      const existing = auditLog.findUnique
        ? await auditLog.findUnique({ where: { id: event.id } })
        : undefined;

      if (!existing) {
        await auditLog.create({
          data: {
            id: event.id,
            actorId: event.actorId,
            action: event.action,
            entityId: event.entityId,
            entityType: event.entityType,
            metadata: event.metadata,
            createdAt: new Date(event.createdAt),
          },
        });
      }
    }

    await this.outbox?.enqueueAuditEvent(event, tx);
  }

  private hasClinicalBundleRows(
    bundle: ConsultationClinicalPersistenceBundle,
  ): boolean {
    return Boolean(
      bundle.prescriptions?.length ||
        bundle.labTestOrders?.length ||
        bundle.clinicalIntakes?.length ||
        bundle.clinicalNotes?.length ||
        bundle.clinicalAttachments?.length ||
        bundle.crisisHandoffs?.length ||
        bundle.timelineEvents?.length ||
        bundle.auditEvents?.length,
    );
  }

  private clinicalIntakeData(intake: ConsultationClinicalIntakeRecord) {
    return {
      consultationId: intake.consultationId,
      patientId: intake.patientId,
      professionalId: intake.professionalId,
      symptomSummary: intake.symptomSummary,
      painLocation: intake.painLocation
        ? this.jsonClone(intake.painLocation)
        : undefined,
      answers: intake.answers === undefined ? undefined : this.jsonClone(intake.answers),
      triageMetadata: intake.triageMetadata
        ? this.jsonClone(intake.triageMetadata)
        : undefined,
      escalationRecommendation: intake.escalationRecommendation
        ? this.jsonClone(intake.escalationRecommendation)
        : undefined,
      routingLogic: intake.routingLogic
        ? this.jsonClone(intake.routingLogic)
        : undefined,
      actorId: intake.actorId,
      actorRole: intake.actorRole,
      idempotencyKey: intake.idempotencyKey,
      updatedAt: new Date(intake.updatedAt),
    };
  }

  private clinicalNoteData(note: ConsultationClinicalNoteRecord) {
    return {
      consultationId: note.consultationId,
      patientId: note.patientId,
      professionalId: note.professionalId,
      noteType: note.noteType,
      content: note.content,
      structuredData: note.structuredData
        ? this.jsonClone(note.structuredData)
        : undefined,
      actorId: note.actorId,
      actorRole: note.actorRole,
      idempotencyKey: note.idempotencyKey,
      createdAt: new Date(note.createdAt),
      updatedAt: new Date(note.updatedAt),
    };
  }

  private clinicalAttachmentData(
    attachment: ConsultationClinicalAttachmentRecord,
  ) {
    return {
      consultationId: attachment.consultationId,
      patientId: attachment.patientId,
      professionalId: attachment.professionalId,
      uploadedById: attachment.uploadedById,
      uploadedByRole: attachment.uploadedByRole,
      attachmentKind: attachment.attachmentKind,
      objectKey: attachment.objectKey,
      objectVersion: attachment.objectVersion,
      sha256: attachment.sha256,
      checksum: attachment.checksum,
      contentHash: attachment.contentHash,
      mimeType: attachment.mimeType,
      filename: attachment.filename,
      sizeBytes: attachment.sizeBytes,
      notes: attachment.notes,
      metadata: attachment.metadata
        ? this.jsonClone(attachment.metadata)
        : undefined,
      uploaderIdentity: attachment.uploaderIdentity
        ? this.jsonClone(attachment.uploaderIdentity)
        : undefined,
      uploadSource: attachment.uploadSource,
      moderationStatus: attachment.moderationStatus,
      escalationState: attachment.escalationState,
      malwareReviewStatus: attachment.malwareReviewStatus || "pending",
      visibilityStatus: attachment.visibilityStatus || "pending_review",
      quarantineState: attachment.quarantineState || "clear",
      quarantineReason: attachment.quarantineReason,
      suspensionReason: attachment.suspensionReason,
      suspendedAt: this.optionalDate(attachment.suspendedAt),
      orphanCleanupAfter: this.optionalDate(attachment.orphanCleanupAfter),
      retentionExpiresAt: this.optionalDate(attachment.retentionExpiresAt),
      legalHold: Boolean(attachment.legalHold),
      legalHoldReason: attachment.legalHoldReason,
      legalHoldUntil: this.optionalDate(attachment.legalHoldUntil),
      checksumVerifiedAt: this.optionalDate(attachment.checksumVerifiedAt),
      encryptionMetadata: attachment.encryptionMetadata
        ? this.jsonClone(attachment.encryptionMetadata)
        : undefined,
      accessScope: attachment.accessScope || "clinical_participants",
      continuityLinkage: attachment.continuityLinkage
        ? this.jsonClone(attachment.continuityLinkage)
        : undefined,
      replayLineage: attachment.replayLineage
        ? this.jsonClone(attachment.replayLineage)
        : undefined,
      signedUrlIssuedAt: this.optionalDate(attachment.signedUrlIssuedAt),
      signedUrlExpiresAt: this.optionalDate(attachment.signedUrlExpiresAt),
      signedUrlPolicy: attachment.signedUrlPolicy
        ? this.jsonClone(attachment.signedUrlPolicy)
        : undefined,
      softDeletedAt: this.optionalDate(attachment.softDeletedAt),
      deletedById: attachment.deletedById,
      deletionReason: attachment.deletionReason,
      immutableEvidence: Boolean(attachment.immutableEvidence),
      evidencePreservedAt: this.optionalDate(attachment.evidencePreservedAt),
      moderationEscalationLineage: attachment.moderationEscalationLineage
        ? this.jsonClone(attachment.moderationEscalationLineage)
        : undefined,
      lifecycleState: attachment.lifecycleState || "active",
      idempotencyKey: attachment.idempotencyKey,
      createdAt: new Date(attachment.createdAt),
      updatedAt: new Date(attachment.updatedAt),
    };
  }

  private clinicalAccessEventData(event: ConsultationClinicalAccessLineageEvent) {
    return {
      actorId: event.actorId,
      actorRole: event.actorRole,
      action: event.action,
      source: event.source,
      outcome: event.outcome,
      consultationId: event.consultationId,
      patientId: event.patientId,
      professionalId: event.professionalId,
      attachmentId: event.attachmentId,
      accessReason: event.accessReason,
      emergencyOverride: event.emergencyOverride,
      reviewRequired: event.reviewRequired,
      metadata: event.metadata ? this.jsonClone(event.metadata) : undefined,
      idempotencyKey: event.idempotencyKey,
      createdAt: new Date(event.createdAt),
    };
  }

  private clinicalEmergencyAccessGrantData(
    grant: ConsultationClinicalEmergencyAccessGrant,
  ) {
    return {
      actorId: grant.actorId,
      actorRole: grant.actorRole,
      patientId: grant.patientId,
      consultationId: grant.consultationId,
      professionalId: grant.professionalId,
      reason: grant.reason,
      grantedById: grant.grantedById,
      grantedByRole: grant.grantedByRole,
      startsAt: new Date(grant.startsAt),
      expiresAt: new Date(grant.expiresAt),
      status: grant.status,
      reviewRequired: grant.reviewRequired,
      reviewedAt: this.optionalDate(grant.reviewedAt),
      reviewNotes: grant.reviewNotes,
      idempotencyKey: grant.idempotencyKey,
      createdAt: new Date(grant.createdAt),
      updatedAt: new Date(grant.updatedAt),
    };
  }

  private clinicalDataGovernanceRequestData(
    request: ConsultationClinicalDataGovernanceRequest,
  ) {
    return {
      requestType: request.requestType,
      patientId: request.patientId,
      actorId: request.actorId,
      actorRole: request.actorRole,
      reason: request.reason,
      status: request.status,
      legalRetentionOverride: request.legalRetentionOverride,
      softDeleteEligible: request.softDeleteEligible,
      retentionPolicy: request.retentionPolicy
        ? this.jsonClone(request.retentionPolicy)
        : undefined,
      reviewRequired: request.reviewRequired,
      reviewedById: request.reviewedById,
      reviewedAt: this.optionalDate(request.reviewedAt),
      reviewNotes: request.reviewNotes,
      idempotencyKey: request.idempotencyKey,
      createdAt: new Date(request.createdAt),
      updatedAt: new Date(request.updatedAt),
    };
  }

  private clinicalAttachmentAccessGrantData(
    grant: ConsultationClinicalAttachmentAccessGrant,
  ) {
    return {
      attachmentId: grant.attachmentId,
      consultationId: grant.consultationId,
      patientId: grant.patientId,
      professionalId: grant.professionalId,
      actorId: grant.actorId,
      actorRole: grant.actorRole,
      source: grant.source,
      accessReason: grant.accessReason,
      emergencyOverride: grant.emergencyOverride,
      objectKey: grant.objectKey,
      sha256: grant.sha256,
      signedUrlExpiresAt: new Date(grant.signedUrlExpiresAt),
      status: grant.status,
      idempotencyKey: grant.idempotencyKey,
      createdAt: new Date(grant.createdAt),
    };
  }

  private clinicalTimelineEventData(event: ConsultationClinicalTimelineEvent) {
    return {
      consultationId: event.consultationId,
      patientId: event.patientId,
      professionalId: event.professionalId,
      eventType: event.eventType,
      actorId: event.actorId,
      actorRole: event.actorRole,
      entityType: event.entityType,
      entityId: event.entityId,
      payload: event.payload ? this.jsonClone(event.payload) : undefined,
      idempotencyKey: event.idempotencyKey,
      createdAt: new Date(event.createdAt),
    };
  }

  private crisisHandoffData(handoff: ConsultationCrisisHandoffRecord) {
    return {
      patientId: handoff.patientId,
      consultationId: handoff.consultationId,
      sourceType: handoff.sourceType,
      sourceId: handoff.sourceId,
      status: handoff.status,
      severity: handoff.severity,
      detectedSignals: this.jsonClone(handoff.detectedSignals),
      handoffMetadata: handoff.handoffMetadata
        ? this.jsonClone(handoff.handoffMetadata)
        : undefined,
      assignedToId: handoff.assignedToId,
      assignedAt: this.optionalDate(handoff.assignedAt),
      acknowledgedAt: this.optionalDate(handoff.acknowledgedAt),
      escalatedAt: this.optionalDate(handoff.escalatedAt),
      resolvedAt: this.optionalDate(handoff.resolvedAt),
      dismissedAt: this.optionalDate(handoff.dismissedAt),
      createdById: handoff.createdById,
      createdByRole: handoff.createdByRole,
      resolutionNotes: handoff.resolutionNotes,
      createdAt: new Date(handoff.createdAt),
      updatedAt: new Date(handoff.updatedAt),
    };
  }

  private credentialDocumentData(document: CredentialDocumentRecord) {
    return {
      ownerId: document.ownerId,
      objectKey: document.objectKey,
      sha256: document.sha256,
      mimeType: document.mimeType,
      sizeBytes: document.sizeBytes,
      filename: document.filename,
      scanStatus: document.scanStatus,
      moderationStatus: document.moderationStatus,
      private: true,
      createdAt: new Date(document.createdAt),
    };
  }

  private verificationRequestData(record: VerificationRecord) {
    return {
      subjectId: record.subjectId,
      subjectType: record.subjectType,
      credentialType: record.credentialType,
      submittedById: record.submittedBy || "user:demo",
      status: this.verificationStatus(record.status),
      evidenceUrls: [],
      evidenceMetadata: record.evidence
        ? JSON.parse(JSON.stringify(record.evidence))
        : undefined,
      expiresAt: this.optionalDate(record.expiresAt),
      trustBadge: record.trustBadge
        ? JSON.parse(JSON.stringify(record.trustBadge))
        : undefined,
      reviewedAt: [
        "approved",
        "rejected",
        "suspended",
        "revoked",
        "expired",
      ].includes(record.status)
        ? new Date(record.updatedAt)
        : undefined,
      reviewNotes: record.notes.length > 0 ? record.notes.join("\n") : undefined,
    };
  }

  private pharmacyLegitimacyData(record: PharmacyVerificationRecord) {
    return {
      pharmacyId: record.pharmacyId,
      submittedById: record.submittedBy,
      status: this.verificationStatus(record.status),
      verificationStatus: this.verificationStatus(record.verificationStatus),
      nafdacRequired: record.nafdacRequired,
      premisesLicense: record.premisesLicense,
      superintendentPharmacistLicense: record.superintendentPharmacistLicense,
      nafdacRegistrationNumbers: [...record.nafdacRegistrationNumbers],
      jurisdiction: record.jurisdiction,
      regulatorEvidence: record.regulatorEvidence
        ? this.jsonClone(record.regulatorEvidence)
        : undefined,
      verificationEvidence: record.verificationEvidence
        ? this.jsonClone(record.verificationEvidence)
        : undefined,
      fulfillmentStatus: record.fulfillmentStatus,
      verifiedBy: record.verifiedBy,
      approvedAt: this.optionalDate(record.approvedAt),
      expiresAt: this.optionalDate(record.expiresAt),
      suspendedAt: this.optionalDate(record.suspendedAt),
      suspendedBy: record.suspendedBy,
      suspensionReason: record.suspensionReason,
      revokedAt: this.optionalDate(record.revokedAt),
      revokedBy: record.revokedBy,
      revocationReason: record.revocationReason,
      invalidatedAt: this.optionalDate(record.invalidatedAt),
      appealState: record.appealState,
      reviewHistory: this.jsonClone(record.reviewHistory),
      escalationHistory: this.jsonClone(record.escalationHistory),
      notes: [...record.notes],
      discoveryEligible: record.discoveryEligible,
      createdAt: new Date(record.createdAt),
      updatedAt: new Date(record.updatedAt),
    };
  }

  private pharmacyLegitimacyRecord(row: any): PharmacyVerificationRecord {
    return Object.freeze({
      id: row.id,
      pharmacyId: row.pharmacyId,
      submittedBy: row.submittedById,
      status: this.pharmacyVerificationState(row.status),
      verificationStatus: this.pharmacyVerificationState(row.verificationStatus),
      nafdacRequired: true as const,
      premisesLicense: row.premisesLicense,
      superintendentPharmacistLicense: row.superintendentPharmacistLicense,
      nafdacRegistrationNumbers: Object.freeze([...(row.nafdacRegistrationNumbers || [])]),
      jurisdiction: row.jurisdiction,
      regulatorEvidence: this.objectOrUndefined(row.regulatorEvidence),
      verificationEvidence: this.objectOrUndefined(row.verificationEvidence),
      fulfillmentStatus: row.fulfillmentStatus || "not_verified",
      verifiedBy: row.verifiedBy,
      approvedAt: this.optionalIsoFromDate(row.approvedAt),
      expiresAt: this.optionalIsoFromDate(row.expiresAt),
      suspendedAt: this.optionalIsoFromDate(row.suspendedAt),
      suspendedBy: row.suspendedBy,
      suspensionReason: row.suspensionReason,
      revokedAt: this.optionalIsoFromDate(row.revokedAt),
      revokedBy: row.revokedBy,
      revocationReason: row.revocationReason,
      invalidatedAt: this.optionalIsoFromDate(row.invalidatedAt),
      appealState: row.appealState || "none",
      reviewHistory: Object.freeze(this.arrayOrEmpty(row.reviewHistory)),
      escalationHistory: Object.freeze(this.arrayOrEmpty(row.escalationHistory)),
      notes: Object.freeze([...(row.notes || [])]),
      createdAt: this.optionalIsoFromDate(row.createdAt) || new Date().toISOString(),
      updatedAt: this.optionalIsoFromDate(row.updatedAt) || new Date().toISOString(),
      discoveryEligible: Boolean(row.discoveryEligible),
    });
  }

  private healthcareReviewerAccessEventData(event: HealthcareReviewerAccessEvent) {
    return {
      actorId: event.actorId,
      actorRole: event.actorRole,
      action: event.action,
      outcome: event.outcome,
      reason: event.reason,
      subjectType: event.subjectType,
      subjectId: event.subjectId,
      source: event.source,
      metadata: event.metadata ? this.jsonClone(event.metadata) : undefined,
      idempotencyKey: event.idempotencyKey,
      createdAt: new Date(event.createdAt),
    };
  }

  private healthcareReviewerAccessEventFromPrisma(row: any): HealthcareReviewerAccessEvent {
    return Object.freeze({
      id: row.id,
      actorId: row.actorId ?? undefined,
      actorRole: row.actorRole ?? undefined,
      action: row.action,
      outcome: row.outcome === "denied" ? "denied" : "allowed",
      reason: row.reason ?? undefined,
      subjectType: row.subjectType ?? undefined,
      subjectId: row.subjectId ?? undefined,
      source: row.source || "unknown",
      metadata: this.objectOrUndefined(row.metadata),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
    });
  }

  private healthcareOperationalReviewData(review: HealthcareOperationalReviewRecord) {
    return {
      subjectType: review.subjectType,
      subjectId: review.subjectId,
      reviewerId: review.reviewerId,
      reviewerRole: review.reviewerRole,
      reviewType: review.reviewType,
      decision: review.decision,
      reason: review.reason,
      evidenceReviewed: review.evidenceReviewed ? this.jsonClone(review.evidenceReviewed) : undefined,
      previousStatus: review.previousStatus,
      nextStatus: review.nextStatus,
      escalationId: review.escalationId,
      overrideLineage: review.overrideLineage ? this.jsonClone(review.overrideLineage) : undefined,
      idempotencyKey: review.idempotencyKey,
      createdAt: new Date(review.createdAt),
      updatedAt: new Date(review.updatedAt),
    };
  }

  private healthcareOperationalReviewFromPrisma(row: any): HealthcareOperationalReviewRecord {
    return Object.freeze({
      id: row.id,
      subjectType: row.subjectType,
      subjectId: row.subjectId,
      reviewerId: row.reviewerId,
      reviewerRole: row.reviewerRole ?? undefined,
      reviewType: row.reviewType,
      decision: row.decision,
      reason: row.reason,
      evidenceReviewed: this.objectOrUndefined(row.evidenceReviewed),
      previousStatus: row.previousStatus ?? undefined,
      nextStatus: row.nextStatus ?? undefined,
      escalationId: row.escalationId ?? undefined,
      overrideLineage: this.objectOrUndefined(row.overrideLineage),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    });
  }

  private healthcareOperationalSuspensionData(suspension: HealthcareOperationalSuspensionRecord) {
    return {
      subjectType: suspension.subjectType,
      subjectId: suspension.subjectId,
      suspensionType: suspension.suspensionType,
      status: suspension.status,
      actorId: suspension.actorId,
      actorRole: suspension.actorRole,
      reason: suspension.reason,
      evidence: suspension.evidence ? this.jsonClone(suspension.evidence) : undefined,
      discoveryState: suspension.discoveryState,
      activeFrom: new Date(suspension.activeFrom),
      activeUntil: this.optionalDate(suspension.activeUntil),
      reinstatementReviewedAt: this.optionalDate(suspension.reinstatementReviewedAt),
      reinstatedBy: suspension.reinstatedBy,
      appealState: suspension.appealState,
      lineage: suspension.lineage ? this.jsonClone(suspension.lineage) : undefined,
      idempotencyKey: suspension.idempotencyKey,
      createdAt: new Date(suspension.createdAt),
      updatedAt: new Date(suspension.updatedAt),
    };
  }

  private healthcareOperationalSuspensionFromPrisma(row: any): HealthcareOperationalSuspensionRecord {
    return Object.freeze({
      id: row.id,
      subjectType: row.subjectType,
      subjectId: row.subjectId,
      suspensionType: row.suspensionType,
      status: row.status || "active",
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      reason: row.reason,
      evidence: this.objectOrUndefined(row.evidence),
      discoveryState: row.discoveryState || "emergency_hidden",
      activeFrom: this.isoDate(row.activeFrom),
      activeUntil: this.optionalIsoFromDate(row.activeUntil),
      reinstatementReviewedAt: this.optionalIsoFromDate(row.reinstatementReviewedAt),
      reinstatedBy: row.reinstatedBy ?? undefined,
      appealState: row.appealState || "none",
      lineage: this.objectOrUndefined(row.lineage),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    }) as HealthcareOperationalSuspensionRecord;
  }

  private healthcareOperationalEscalationData(escalation: HealthcareOperationalEscalationRecord) {
    return {
      escalationType: escalation.escalationType,
      severity: escalation.severity,
      status: escalation.status,
      subjectType: escalation.subjectType,
      subjectId: escalation.subjectId,
      actorId: escalation.actorId,
      actorRole: escalation.actorRole,
      reason: escalation.reason,
      evidence: escalation.evidence ? this.jsonClone(escalation.evidence) : undefined,
      linkedEntities: escalation.linkedEntities ? this.jsonClone(escalation.linkedEntities) : undefined,
      assignedTo: escalation.assignedTo,
      lineage: escalation.lineage ? this.jsonClone(escalation.lineage) : undefined,
      idempotencyKey: escalation.idempotencyKey,
      createdAt: new Date(escalation.createdAt),
      updatedAt: new Date(escalation.updatedAt),
    };
  }

  private healthcareOperationalEscalationFromPrisma(row: any): HealthcareOperationalEscalationRecord {
    return Object.freeze({
      id: row.id,
      escalationType: row.escalationType,
      severity: row.severity || "medium",
      status: row.status || "open",
      subjectType: row.subjectType ?? undefined,
      subjectId: row.subjectId ?? undefined,
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      reason: row.reason,
      evidence: this.objectOrUndefined(row.evidence),
      linkedEntities: this.objectOrUndefined(row.linkedEntities),
      assignedTo: row.assignedTo ?? undefined,
      lineage: this.objectOrUndefined(row.lineage),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    }) as HealthcareOperationalEscalationRecord;
  }

  private healthcareOperationalIncidentData(incident: HealthcareOperationalIncidentRecord) {
    return {
      incidentType: incident.incidentType,
      severity: incident.severity,
      status: incident.status,
      title: incident.title,
      description: incident.description,
      actorId: incident.actorId,
      actorRole: incident.actorRole,
      assignedTo: incident.assignedTo,
      linkedEntities: incident.linkedEntities ? this.jsonClone(incident.linkedEntities) : undefined,
      escrowReference: incident.escrowReference,
      paymentReference: incident.paymentReference,
      moderationCaseId: incident.moderationCaseId,
      consultationId: incident.consultationId,
      pharmacyId: incident.pharmacyId,
      providerId: incident.providerId,
      postmortem: incident.postmortem ? this.jsonClone(incident.postmortem) : undefined,
      lineage: incident.lineage ? this.jsonClone(incident.lineage) : undefined,
      idempotencyKey: incident.idempotencyKey,
      closedAt: this.optionalDate(incident.closedAt),
      createdAt: new Date(incident.createdAt),
      updatedAt: new Date(incident.updatedAt),
    };
  }

  private healthcareOperationalIncidentFromPrisma(row: any): HealthcareOperationalIncidentRecord {
    return Object.freeze({
      id: row.id,
      incidentType: row.incidentType,
      severity: row.severity || "medium",
      status: row.status || "open",
      title: row.title,
      description: row.description ?? undefined,
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      assignedTo: row.assignedTo ?? undefined,
      linkedEntities: this.objectOrUndefined(row.linkedEntities),
      escrowReference: row.escrowReference ?? undefined,
      paymentReference: row.paymentReference ?? undefined,
      moderationCaseId: row.moderationCaseId ?? undefined,
      consultationId: row.consultationId ?? undefined,
      pharmacyId: row.pharmacyId ?? undefined,
      providerId: row.providerId ?? undefined,
      postmortem: this.objectOrUndefined(row.postmortem),
      lineage: this.objectOrUndefined(row.lineage),
      idempotencyKey: row.idempotencyKey ?? undefined,
      closedAt: this.optionalIsoFromDate(row.closedAt),
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    }) as HealthcareOperationalIncidentRecord;
  }

  private healthcareDiscoveryGovernanceData(policy: HealthcareDiscoveryGovernancePolicy) {
    return {
      subjectType: policy.subjectType,
      subjectId: policy.subjectId,
      visibilityState: policy.visibilityState,
      reason: policy.reason,
      actorId: policy.actorId,
      actorRole: policy.actorRole,
      activeFrom: new Date(policy.activeFrom),
      activeUntil: this.optionalDate(policy.activeUntil),
      policy: policy.policy ? this.jsonClone(policy.policy) : undefined,
      source: policy.source,
      lineage: policy.lineage ? this.jsonClone(policy.lineage) : undefined,
      idempotencyKey: policy.idempotencyKey,
      createdAt: new Date(policy.createdAt),
      updatedAt: new Date(policy.updatedAt),
    };
  }

  private healthcareDiscoveryGovernanceFromPrisma(row: any): HealthcareDiscoveryGovernancePolicy {
    return Object.freeze({
      id: row.id,
      subjectType: row.subjectType,
      subjectId: row.subjectId,
      visibilityState: row.visibilityState || "manual_review_required",
      reason: row.reason,
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      activeFrom: this.isoDate(row.activeFrom),
      activeUntil: this.optionalIsoFromDate(row.activeUntil),
      policy: this.objectOrUndefined(row.policy),
      source: row.source || "healthcare_operational_governance",
      lineage: this.objectOrUndefined(row.lineage),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    }) as HealthcareDiscoveryGovernancePolicy;
  }

  private healthcarePilotConfigurationData(config: HealthcarePilotConfigurationRecord) {
    return {
      key: config.key,
      pilotEnabled: config.pilotEnabled,
      allowedRegions: [...config.allowedRegions],
      providerCap: config.providerCap,
      consultationCap: config.consultationCap,
      escrowPaymentCapCents: config.escrowPaymentCapCents,
      pharmacyRestrictions: config.pharmacyRestrictions ? this.jsonClone(config.pharmacyRestrictions) : undefined,
      allowedSpecialties: [...config.allowedSpecialties],
      freezeSwitches: config.freezeSwitches ? this.jsonClone(config.freezeSwitches) : undefined,
      actorId: config.actorId,
      actorRole: config.actorRole,
      reason: config.reason,
      reviewDueAt: this.optionalDate(config.reviewDueAt),
      lineage: config.lineage ? this.jsonClone(config.lineage) : undefined,
      idempotencyKey: config.idempotencyKey,
      createdAt: new Date(config.createdAt),
      updatedAt: new Date(config.updatedAt),
    };
  }

  private healthcarePilotConfigurationFromPrisma(row: any): HealthcarePilotConfigurationRecord {
    return Object.freeze({
      id: row.id,
      key: row.key || "controlled_pilot",
      pilotEnabled: Boolean(row.pilotEnabled),
      allowedRegions: Object.freeze([...(row.allowedRegions || [])]),
      providerCap: row.providerCap ?? undefined,
      consultationCap: row.consultationCap ?? undefined,
      escrowPaymentCapCents: row.escrowPaymentCapCents ?? undefined,
      pharmacyRestrictions: this.objectOrUndefined(row.pharmacyRestrictions),
      allowedSpecialties: Object.freeze([...(row.allowedSpecialties || [])]),
      freezeSwitches: this.objectOrUndefined(row.freezeSwitches),
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      reason: row.reason,
      reviewDueAt: this.optionalIsoFromDate(row.reviewDueAt),
      lineage: this.objectOrUndefined(row.lineage),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    });
  }

  private healthcarePilotFreezeData(freeze: HealthcarePilotFreezeRecord) {
    return {
      controlType: freeze.controlType,
      active: freeze.active,
      actorId: freeze.actorId,
      actorRole: freeze.actorRole,
      reason: freeze.reason,
      scope: freeze.scope ? this.jsonClone(freeze.scope) : undefined,
      expiresAt: this.optionalDate(freeze.expiresAt),
      reviewDueAt: this.optionalDate(freeze.reviewDueAt),
      lineage: freeze.lineage ? this.jsonClone(freeze.lineage) : undefined,
      idempotencyKey: freeze.idempotencyKey,
      createdAt: new Date(freeze.createdAt),
      updatedAt: new Date(freeze.updatedAt),
    };
  }

  private healthcarePilotFreezeFromPrisma(row: any): HealthcarePilotFreezeRecord {
    return Object.freeze({
      id: row.id,
      controlType: row.controlType,
      active: Boolean(row.active),
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      reason: row.reason,
      scope: this.objectOrUndefined(row.scope),
      expiresAt: this.optionalIsoFromDate(row.expiresAt),
      reviewDueAt: this.optionalIsoFromDate(row.reviewDueAt),
      lineage: this.objectOrUndefined(row.lineage),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    }) as HealthcarePilotFreezeRecord;
  }

  private healthcarePilotProviderOnboardingData(onboarding: HealthcarePilotProviderOnboardingRecord) {
    return {
      providerId: onboarding.providerId,
      inviteCode: onboarding.inviteCode,
      invitedBy: onboarding.invitedBy,
      reviewerId: onboarding.reviewerId,
      status: onboarding.status,
      activationStage: onboarding.activationStage,
      probationVisibility: onboarding.probationVisibility,
      allowedRegions: [...onboarding.allowedRegions],
      allowedSpecialties: [...onboarding.allowedSpecialties],
      operationalNotes: onboarding.operationalNotes ? this.jsonClone(onboarding.operationalNotes) : undefined,
      discoveryRollout: onboarding.discoveryRollout ? this.jsonClone(onboarding.discoveryRollout) : undefined,
      lineage: onboarding.lineage ? this.jsonClone(onboarding.lineage) : undefined,
      idempotencyKey: onboarding.idempotencyKey,
      createdAt: new Date(onboarding.createdAt),
      updatedAt: new Date(onboarding.updatedAt),
    };
  }

  private healthcarePilotProviderOnboardingFromPrisma(row: any): HealthcarePilotProviderOnboardingRecord {
    return Object.freeze({
      id: row.id,
      providerId: row.providerId,
      inviteCode: row.inviteCode,
      invitedBy: row.invitedBy,
      reviewerId: row.reviewerId ?? undefined,
      status: row.status || "invited",
      activationStage: row.activationStage || "invite",
      probationVisibility: row.probationVisibility || "hidden",
      allowedRegions: Object.freeze([...(row.allowedRegions || [])]),
      allowedSpecialties: Object.freeze([...(row.allowedSpecialties || [])]),
      operationalNotes: this.objectOrUndefined(row.operationalNotes),
      discoveryRollout: this.objectOrUndefined(row.discoveryRollout),
      lineage: this.objectOrUndefined(row.lineage),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    }) as HealthcarePilotProviderOnboardingRecord;
  }

  private healthcarePilotMonitoringSnapshotData(snapshot: HealthcarePilotMonitoringSnapshot) {
    return {
      checkedAt: new Date(snapshot.checkedAt),
      status: snapshot.status,
      unresolvedIncidents: snapshot.unresolvedIncidents,
      staleReleasePendingEscrow: snapshot.staleReleasePendingEscrow,
      trustEscalations: snapshot.trustEscalations,
      suspendedProviders: snapshot.suspendedProviders,
      webhookFailures: snapshot.webhookFailures,
      dlqBacklog: snapshot.dlqBacklog,
      reconciliationMismatches: snapshot.reconciliationMismatches,
      metadata: snapshot.metadata ? this.jsonClone(snapshot.metadata) : undefined,
      createdAt: new Date(snapshot.createdAt),
    };
  }

  private healthcarePilotMonitoringSnapshotFromPrisma(row: any): HealthcarePilotMonitoringSnapshot {
    return Object.freeze({
      id: row.id,
      checkedAt: this.isoDate(row.checkedAt),
      status: row.status || "green",
      unresolvedIncidents: row.unresolvedIncidents || 0,
      staleReleasePendingEscrow: row.staleReleasePendingEscrow || 0,
      trustEscalations: row.trustEscalations || 0,
      suspendedProviders: row.suspendedProviders || 0,
      webhookFailures: row.webhookFailures || 0,
      dlqBacklog: row.dlqBacklog || 0,
      reconciliationMismatches: row.reconciliationMismatches || 0,
      metadata: this.objectOrUndefined(row.metadata),
      createdAt: this.isoDate(row.createdAt),
    }) as HealthcarePilotMonitoringSnapshot;
  }

  private healthcarePilotReviewQueueItemData(item: HealthcarePilotReviewQueueItem) {
    return {
      queueType: item.queueType,
      subjectType: item.subjectType,
      subjectId: item.subjectId,
      priority: item.priority,
      status: item.status,
      reason: item.reason,
      actorId: item.actorId,
      actorRole: item.actorRole,
      assignedTo: item.assignedTo,
      evidence: item.evidence ? this.jsonClone(item.evidence) : undefined,
      dueAt: this.optionalDate(item.dueAt),
      lineage: item.lineage ? this.jsonClone(item.lineage) : undefined,
      idempotencyKey: item.idempotencyKey,
      createdAt: new Date(item.createdAt),
      updatedAt: new Date(item.updatedAt),
    };
  }

  private healthcarePilotReviewQueueItemFromPrisma(row: any): HealthcarePilotReviewQueueItem {
    return Object.freeze({
      id: row.id,
      queueType: row.queueType,
      subjectType: row.subjectType,
      subjectId: row.subjectId,
      priority: row.priority || "normal",
      status: row.status || "open",
      reason: row.reason,
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      assignedTo: row.assignedTo ?? undefined,
      evidence: this.objectOrUndefined(row.evidence),
      dueAt: this.optionalIsoFromDate(row.dueAt),
      lineage: this.objectOrUndefined(row.lineage),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    }) as HealthcarePilotReviewQueueItem;
  }

  private emptyConsultationContinuitySnapshot(): ConsultationContinuitySnapshot {
    return Object.freeze({
      consultations: Object.freeze([]),
      slotHolds: Object.freeze([]),
      prescriptions: Object.freeze([]),
      labTestOrders: Object.freeze([]),
      clinicalIntakes: Object.freeze([]),
      clinicalNotes: Object.freeze([]),
      clinicalAttachments: Object.freeze([]),
      clinicalAccessEvents: Object.freeze([]),
      emergencyAccessGrants: Object.freeze([]),
      dataGovernanceRequests: Object.freeze([]),
      attachmentAccessGrants: Object.freeze([]),
      crisisHandoffs: Object.freeze([]),
      timelineEvents: Object.freeze([]),
    });
  }

  private async findMany(delegate: any, args: Record<string, unknown>) {
    if (!delegate || typeof delegate.findMany !== "function") {
      return [];
    }

    return delegate.findMany(args);
  }

  private slotHoldFromPrisma(row: any): ConsultationSlotHold {
    const startsAt = this.isoDate(row.startsAt);
    const endsAt = this.isoDate(row.endsAt);
    const metadata = this.objectOrUndefined(row.metadata);

    return Object.freeze({
      id: row.id,
      patientId: row.patientId,
      professionalId: row.profileId,
      serviceOfferingId: row.serviceOfferingId ?? undefined,
      startsAt,
      endsAt,
      durationMinutes: this.durationMinutes(startsAt, endsAt),
      mode: row.mode || "video",
      deliveryType: row.deliveryType || "remote",
      urgency: row.urgency || "routine",
      status: row.status || "held",
      homeVisitAddress: metadata?.homeVisitAddress
        ? Object.freeze({ ...(metadata.homeVisitAddress as Record<string, unknown>) })
        : undefined,
      protectedCheckout: metadata?.protectedCheckout
        ? Object.freeze({ ...(metadata.protectedCheckout as Record<string, unknown>) })
        : undefined,
      idempotencyKey: row.idempotencyKey ?? undefined,
      expiresAt: this.isoDate(row.expiresAt),
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    });
  }

  private consultationFromPrisma(row: any): ConsultationBooking {
    const scheduledFor = this.isoDate(row.scheduledAt);
    const endsAt = row.endsAt
      ? this.isoDate(row.endsAt)
      : new Date(
          new Date(scheduledFor).getTime() +
            this.normalizeDuration(row.durationMinutes) * 60 * 1000,
        ).toISOString();
    const protectedCheckout = this.objectOrUndefined(
      row.protectedCheckoutMetadata,
    );

    return Object.freeze({
      id: row.id,
      patientId: row.patientId,
      professionalId: row.professionalId,
      scheduledFor,
      endsAt,
      durationMinutes: this.normalizeDuration(
        row.durationMinutes || this.durationMinutes(scheduledFor, endsAt),
      ),
      mode: row.mode || "video",
      deliveryType: row.deliveryType || "remote",
      urgency: row.urgency || "routine",
      serviceOfferingId: row.serviceOfferingId ?? undefined,
      holdId: row.slotHoldId ?? undefined,
      homeVisitAddress: row.homeVisitMetadata
        ? Object.freeze({ ...(row.homeVisitMetadata as Record<string, unknown>) })
        : undefined,
      reason: row.notes ?? undefined,
      amount: 0,
      currency: "NGN",
      protectedCheckout: protectedCheckout
        ? Object.freeze({
            ...protectedCheckout,
            paymentReference:
              protectedCheckout.paymentReference || row.paymentReference,
          })
        : row.paymentReference
          ? Object.freeze({ paymentReference: row.paymentReference })
          : undefined,
      status: this.consultationStatusFromPrisma(row.status),
      paymentStatus: row.paymentStatus || (row.paymentReference ? "paid" : "pending"),
      availabilityWindowId: undefined,
      roomType: "consultation_room" as const,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
      cancelledReason: row.cancelledReason ?? undefined,
    });
  }

  private prescriptionFromPrisma(row: any): ConsultationPrescription {
    const structured = this.prescriptionInstructionsFromRow(row);
    const reviewMetadata = this.objectOrUndefined(row.reviewMetadata);
    const reviewLineage =
      this.objectOrUndefined(reviewMetadata?.reviewLineage) ||
      this.objectOrUndefined(structured.reviewLineage) ||
      this.objectOrUndefined({
        reviewStatus: row.reviewStatus,
        reviewedById: row.reviewedById,
        reviewedAt: row.reviewedAt ? this.isoDate(row.reviewedAt) : undefined,
      });
    const issuedAt = row.issuedAt ? this.isoDate(row.issuedAt) : this.isoDate(row.createdAt);

    return Object.freeze({
      id: row.id,
      consultationId: row.consultationId,
      patientId: row.patientId,
      professionalId: row.professionalId,
      prescribingProviderId: row.prescribingProviderId || row.professionalId,
      diagnosis: row.diagnosis ?? structured.diagnosis,
      notes: row.notes ?? structured.notes,
      pharmacyId: row.pharmacyId ?? structured.pharmacyId,
      status: row.status || "issued",
      items: Object.freeze(
        this.prescriptionItemsFromStructured(structured).map((item) =>
          Object.freeze(item),
        ),
      ),
      dosage: row.dosage ?? structured.dosage,
      route: row.route ?? structured.route,
      duration: row.duration ?? structured.duration,
      precautions: this.objectOrUndefined(row.precautions || structured.precautions),
      refillPolicy: this.objectOrUndefined(row.refillPolicy || structured.refillPolicy),
      pharmacyFulfillment: this.objectOrUndefined(
        row.pharmacyFulfillment || structured.pharmacyFulfillment,
      ),
      reviewLineage,
      pharmacyValidationLineage: this.objectOrUndefined(
        reviewMetadata?.pharmacyValidationLineage ||
          structured.pharmacyValidationLineage,
      ),
      parentPrescriptionId: row.parentPrescriptionId ?? undefined,
      revision: Number.isFinite(row.revision) ? row.revision : 1,
      idempotencyKey: row.idempotencyKey ?? undefined,
      actorId: row.actorId ?? undefined,
      actorRole: row.actorRole ?? undefined,
      approvedById: reviewMetadata?.approvedById ?? structured.approvedById,
      approvedAt: row.approvedAt ? this.isoDate(row.approvedAt) : structured.approvedAt,
      rejectedById: reviewMetadata?.rejectedById ?? structured.rejectedById,
      rejectedAt: reviewMetadata?.rejectedAt ?? structured.rejectedAt,
      rejectionReason: row.rejectedReason ?? structured.rejectionReason,
      revisionRequestedById:
        reviewMetadata?.revisionRequestedById ?? structured.revisionRequestedById,
      revisionRequestedAt:
        reviewMetadata?.revisionRequestedAt ?? structured.revisionRequestedAt,
      revisionRequestedReason:
        reviewMetadata?.revisionRequestedReason ??
        structured.revisionRequestedReason,
      sentToPharmacyAt: row.sentToPharmacyAt
        ? this.isoDate(row.sentToPharmacyAt)
        : structured.sentToPharmacyAt,
      dispensedAt: row.dispensedAt
        ? this.isoDate(row.dispensedAt)
        : structured.dispensedAt,
      issuedAt,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: row.updatedAt ? this.isoDate(row.updatedAt) : issuedAt,
      cancelledReason: row.cancelledReason ?? undefined,
      cancelledAt: row.cancelledAt ? this.isoDate(row.cancelledAt) : undefined,
    });
  }

  private labTestOrdersFromPrisma(
    rows: ReadonlyArray<any>,
  ): ConsultationLabTestOrder[] {
    const grouped = new Map<string, any[]>();
    for (const row of rows) {
      const key = row.orderGroupId || row.id;
      grouped.set(key, [...(grouped.get(key) || []), row]);
    }

    return Array.from(grouped.entries()).map(([orderId, group]) => {
      const first = group[0];
      const metadata = this.objectOrUndefined(first.metadata);
      const tests = group.map((row) => row.testName).filter(Boolean);
      const lifecycleTimestamps =
        this.objectOrUndefined(metadata?.lifecycleTimestamps) || {};
      const createdAt = this.isoDate(first.createdAt);
      const updatedAt = first.updatedAt ? this.isoDate(first.updatedAt) : createdAt;

      return Object.freeze({
        id: orderId,
        consultationId: first.consultationId,
        patientId: first.patientId,
        professionalId: first.orderedById,
        labId: first.labId ?? undefined,
        diagnosis: first.diagnosis ?? undefined,
        notes: first.notes ?? undefined,
        status: first.status || "ordered",
        tests: Object.freeze(tests),
        metadata,
        resultMetadata:
          this.objectOrUndefined(first.resultMetadata) ||
          this.objectOrUndefined(metadata?.resultMetadata),
        resultSummary:
          typeof metadata?.resultSummary === "string"
            ? metadata.resultSummary
            : undefined,
        reviewLineage:
          this.objectOrUndefined(metadata?.reviewLineage) ||
          this.objectOrUndefined({
            reviewStatus: first.reviewStatus,
            reviewedById: first.reviewedById,
            reviewedAt: first.reviewedAt ? this.isoDate(first.reviewedAt) : undefined,
            abnormalResult: first.abnormalFlag,
          }),
        statusHistory: Array.isArray(metadata?.statusHistory)
          ? Object.freeze(metadata.statusHistory.map((entry: any) => Object.freeze({ ...entry })))
          : undefined,
        assignedAt:
          typeof lifecycleTimestamps.assignedAt === "string"
            ? lifecycleTimestamps.assignedAt
            : undefined,
        sampleCollectedAt:
          typeof lifecycleTimestamps.sampleCollectedAt === "string"
            ? lifecycleTimestamps.sampleCollectedAt
            : undefined,
        processingAt:
          typeof lifecycleTimestamps.processingAt === "string"
            ? lifecycleTimestamps.processingAt
            : undefined,
        resultIngestedAt:
          typeof lifecycleTimestamps.resultIngestedAt === "string"
            ? lifecycleTimestamps.resultIngestedAt
            : undefined,
        clinicianReviewAt:
          typeof lifecycleTimestamps.clinicianReviewAt === "string"
            ? lifecycleTimestamps.clinicianReviewAt
            : undefined,
        releasedToPatientAt:
          (first.releasedAt ? this.isoDate(first.releasedAt) : undefined) ||
          (typeof lifecycleTimestamps.releasedToPatientAt === "string"
            ? lifecycleTimestamps.releasedToPatientAt
            : undefined) ||
          undefined,
        abnormalEscalatedAt:
          (first.escalationState
            ? typeof lifecycleTimestamps.abnormalEscalatedAt === "string"
              ? lifecycleTimestamps.abnormalEscalatedAt
              : undefined
            : undefined) ||
          (typeof lifecycleTimestamps.abnormalEscalatedAt === "string"
            ? lifecycleTimestamps.abnormalEscalatedAt
            : undefined) ||
          undefined,
        createdAt,
        updatedAt,
        cancelledReason: first.cancelledReason ?? undefined,
        cancelledAt:
          typeof lifecycleTimestamps.cancelledAt === "string"
            ? lifecycleTimestamps.cancelledAt
            : undefined,
      });
    });
  }

  private clinicalIntakeFromPrisma(row: any): ConsultationClinicalIntakeRecord {
    return Object.freeze({
      id: row.id,
      consultationId: row.consultationId,
      patientId: row.patientId,
      professionalId: row.professionalId ?? undefined,
      symptomSummary: row.symptomSummary ?? undefined,
      painLocation: this.objectOrUndefined(row.painLocation),
      answers:
        row.answers === undefined || row.answers === null
          ? undefined
          : this.jsonClone(row.answers),
      triageMetadata: this.objectOrUndefined(row.triageMetadata),
      escalationRecommendation: this.objectOrUndefined(
        row.escalationRecommendation,
      ),
      routingLogic: this.objectOrUndefined(row.routingLogic),
      actorId: row.actorId ?? undefined,
      actorRole: row.actorRole ?? undefined,
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    });
  }

  private clinicalNoteFromPrisma(row: any): ConsultationClinicalNoteRecord {
    return Object.freeze({
      id: row.id,
      consultationId: row.consultationId,
      patientId: row.patientId,
      professionalId: row.professionalId ?? undefined,
      noteType: row.noteType || "provider_note",
      content: row.content || "",
      structuredData: this.objectOrUndefined(row.structuredData),
      actorId: row.actorId ?? undefined,
      actorRole: row.actorRole ?? undefined,
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    });
  }

  private crisisHandoffFromPrisma(row: any): ConsultationCrisisHandoffRecord {
    const detectedSignals = Array.isArray(row.detectedSignals)
      ? row.detectedSignals
      : [];
    return Object.freeze({
      id: row.id,
      consultationId: row.consultationId ?? undefined,
      patientId: row.patientId,
      professionalId: undefined,
      sourceType: row.sourceType || "manual",
      sourceId: row.sourceId ?? undefined,
      status: row.status || "detected",
      severity: row.severity || "review_required",
      detectedSignals: Object.freeze(
        detectedSignals.map((signal: any) =>
          Object.freeze({
            type: signal?.type || "crisis_signal",
            source: signal?.source || "metadata",
            matched: signal?.matched ?? undefined,
          }),
        ),
      ),
      handoffMetadata: this.objectOrUndefined(row.handoffMetadata),
      assignedToId: row.assignedToId ?? undefined,
      assignedAt: this.optionalIsoFromDate(row.assignedAt),
      acknowledgedAt: this.optionalIsoFromDate(row.acknowledgedAt),
      escalatedAt: this.optionalIsoFromDate(row.escalatedAt),
      resolvedAt: this.optionalIsoFromDate(row.resolvedAt),
      dismissedAt: this.optionalIsoFromDate(row.dismissedAt),
      createdById: row.createdById ?? undefined,
      createdByRole: row.createdByRole ?? undefined,
      resolutionNotes: row.resolutionNotes ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    });
  }

  private clinicalAttachmentFromPrisma(
    row: any,
  ): ConsultationClinicalAttachmentRecord {
    return Object.freeze({
      id: row.id,
      consultationId: row.consultationId,
      patientId: row.patientId,
      professionalId: row.professionalId ?? undefined,
      uploadedById: row.uploadedById ?? undefined,
      uploadedByRole: row.uploadedByRole ?? undefined,
      attachmentKind: row.attachmentKind || "document",
      objectKey: row.objectKey,
      objectVersion: row.objectVersion ?? undefined,
      sha256: row.sha256 ?? undefined,
      checksum: row.checksum ?? row.sha256 ?? undefined,
      contentHash: row.contentHash ?? row.checksum ?? row.sha256 ?? undefined,
      mimeType: row.mimeType ?? undefined,
      filename: row.filename ?? undefined,
      sizeBytes: row.sizeBytes ?? undefined,
      notes: row.notes ?? undefined,
      metadata: this.objectOrUndefined(row.metadata),
      uploaderIdentity:
        this.objectOrUndefined(row.uploaderIdentity) ||
        (row.uploadedById || row.uploadedByRole
          ? {
              uploaderId: row.uploadedById ?? undefined,
              uploaderRole: row.uploadedByRole ?? undefined,
            }
          : undefined),
      uploadSource: row.uploadSource ?? row.uploadedByRole ?? undefined,
      moderationStatus: row.moderationStatus ?? undefined,
      escalationState: row.escalationState ?? undefined,
      malwareReviewStatus: row.malwareReviewStatus ?? "pending",
      visibilityStatus: row.visibilityStatus || "pending_review",
      quarantineState: row.quarantineState || "clear",
      quarantineReason: row.quarantineReason ?? undefined,
      suspensionReason: row.suspensionReason ?? undefined,
      suspendedAt: this.optionalIsoFromDate(row.suspendedAt),
      orphanCleanupAfter: this.optionalIsoFromDate(row.orphanCleanupAfter),
      retentionExpiresAt: this.optionalIsoFromDate(row.retentionExpiresAt),
      legalHold: Boolean(row.legalHold),
      legalHoldReason: row.legalHoldReason ?? undefined,
      legalHoldUntil: this.optionalIsoFromDate(row.legalHoldUntil),
      checksumVerifiedAt: this.optionalIsoFromDate(row.checksumVerifiedAt),
      encryptionMetadata: this.objectOrUndefined(row.encryptionMetadata),
      accessScope: row.accessScope || "clinical_participants",
      continuityLinkage: this.objectOrUndefined(row.continuityLinkage),
      replayLineage: this.objectOrUndefined(row.replayLineage),
      signedUrlIssuedAt: this.optionalIsoFromDate(row.signedUrlIssuedAt),
      signedUrlExpiresAt: this.optionalIsoFromDate(row.signedUrlExpiresAt),
      signedUrlPolicy: this.objectOrUndefined(row.signedUrlPolicy),
      softDeletedAt: this.optionalIsoFromDate(row.softDeletedAt),
      deletedById: row.deletedById ?? undefined,
      deletionReason: row.deletionReason ?? undefined,
      immutableEvidence: Boolean(row.immutableEvidence),
      evidencePreservedAt: this.optionalIsoFromDate(row.evidencePreservedAt),
      moderationEscalationLineage: this.objectOrUndefined(
        row.moderationEscalationLineage,
      ),
      lifecycleState: row.lifecycleState || "active",
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    });
  }

  private clinicalAccessEventFromPrisma(
    row: any,
  ): ConsultationClinicalAccessLineageEvent {
    return Object.freeze({
      id: row.id,
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      action: row.action,
      source: row.source,
      outcome: row.outcome || "allowed",
      consultationId: row.consultationId ?? undefined,
      patientId: row.patientId ?? undefined,
      professionalId: row.professionalId ?? undefined,
      attachmentId: row.attachmentId ?? undefined,
      accessReason: row.accessReason ?? undefined,
      emergencyOverride: Boolean(row.emergencyOverride),
      reviewRequired: Boolean(row.reviewRequired),
      metadata: this.objectOrUndefined(row.metadata),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
    });
  }

  private clinicalEmergencyAccessGrantFromPrisma(
    row: any,
  ): ConsultationClinicalEmergencyAccessGrant {
    return Object.freeze({
      id: row.id,
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      patientId: row.patientId ?? undefined,
      consultationId: row.consultationId ?? undefined,
      professionalId: row.professionalId ?? undefined,
      reason: row.reason,
      grantedById: row.grantedById ?? undefined,
      grantedByRole: row.grantedByRole ?? undefined,
      startsAt: this.isoDate(row.startsAt),
      expiresAt: this.isoDate(row.expiresAt),
      status: row.status || "active",
      reviewRequired: Boolean(row.reviewRequired),
      reviewedAt: this.optionalIsoFromDate(row.reviewedAt),
      reviewNotes: row.reviewNotes ?? undefined,
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    });
  }

  private clinicalDataGovernanceRequestFromPrisma(
    row: any,
  ): ConsultationClinicalDataGovernanceRequest {
    return Object.freeze({
      id: row.id,
      requestType: row.requestType,
      patientId: row.patientId,
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      reason: row.reason,
      status: row.status || "pending_review",
      legalRetentionOverride: Boolean(row.legalRetentionOverride),
      softDeleteEligible: Boolean(row.softDeleteEligible),
      retentionPolicy: this.objectOrUndefined(row.retentionPolicy),
      reviewRequired: Boolean(row.reviewRequired),
      reviewedById: row.reviewedById ?? undefined,
      reviewedAt: this.optionalIsoFromDate(row.reviewedAt),
      reviewNotes: row.reviewNotes ?? undefined,
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
      updatedAt: this.isoDate(row.updatedAt),
    });
  }

  private clinicalAttachmentAccessGrantFromPrisma(
    row: any,
  ): ConsultationClinicalAttachmentAccessGrant {
    return Object.freeze({
      id: row.id,
      attachmentId: row.attachmentId,
      consultationId: row.consultationId,
      patientId: row.patientId,
      professionalId: row.professionalId ?? undefined,
      actorId: row.actorId,
      actorRole: row.actorRole ?? undefined,
      source: row.source ?? undefined,
      accessReason: row.accessReason,
      emergencyOverride: Boolean(row.emergencyOverride),
      objectKey: row.objectKey,
      sha256: row.sha256 ?? undefined,
      signedUrlExpiresAt: this.isoDate(row.signedUrlExpiresAt),
      status: row.status || "active",
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
    });
  }

  private clinicalTimelineEventFromPrisma(
    row: any,
  ): ConsultationClinicalTimelineEvent {
    return Object.freeze({
      id: row.id,
      consultationId: row.consultationId,
      patientId: row.patientId,
      professionalId: row.professionalId ?? undefined,
      eventType: row.eventType,
      actorId: row.actorId ?? undefined,
      actorRole: row.actorRole ?? undefined,
      entityType: row.entityType ?? undefined,
      entityId: row.entityId ?? undefined,
      payload: this.objectOrUndefined(row.payload),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.isoDate(row.createdAt),
    });
  }

  private prescriptionInstructions(prescription: ConsultationPrescription): string {
    return JSON.stringify({
      items: prescription.items,
      diagnosis: prescription.diagnosis,
      notes: prescription.notes,
      pharmacyId: prescription.pharmacyId,
      dosage: prescription.dosage,
      route: prescription.route,
      duration: prescription.duration,
      precautions: prescription.precautions,
      refillPolicy: prescription.refillPolicy,
      pharmacyFulfillment: prescription.pharmacyFulfillment,
      reviewLineage: prescription.reviewLineage,
      pharmacyValidationLineage: prescription.pharmacyValidationLineage,
      approvedById: prescription.approvedById,
      approvedAt: prescription.approvedAt,
      rejectedById: prescription.rejectedById,
      rejectedAt: prescription.rejectedAt,
      rejectionReason: prescription.rejectionReason,
      revisionRequestedById: prescription.revisionRequestedById,
      revisionRequestedAt: prescription.revisionRequestedAt,
      revisionRequestedReason: prescription.revisionRequestedReason,
      sentToPharmacyAt: prescription.sentToPharmacyAt,
      dispensedAt: prescription.dispensedAt,
    });
  }

  private prescriptionInstructionsFromRow(row: any): Record<string, any> {
    const medicationDetails = this.objectOrUndefined(row.medicationDetails);
    const parsedInstructions = this.parsedPrescriptionInstructions(row);
    if (medicationDetails || parsedInstructions) {
      return {
        ...(parsedInstructions || {}),
        ...(medicationDetails || {}),
      };
    }

    return { items: [] };
  }

  private parsedPrescriptionInstructions(row: any): Record<string, any> | undefined {
    if (typeof row.instructions === "string") {
      try {
        const parsed = JSON.parse(row.instructions);
        if (parsed && typeof parsed === "object") {
          return parsed;
        }
      } catch {
        return { items: [{ medicineName: row.instructions }] };
      }
    }

    return undefined;
  }

  private prescriptionItemsFromStructured(
    structured: Record<string, any>,
  ): Array<{
    readonly medicineName: string;
    readonly dosage?: string;
    readonly frequency?: string;
    readonly duration?: string;
    readonly quantity?: number;
    readonly instructions?: string;
  }> {
    const items = Array.isArray(structured.items) ? structured.items : [];
    const normalized = items
      .map((item) => ({
        medicineName: String(item?.medicineName || "").trim(),
        dosage: item?.dosage,
        frequency: item?.frequency,
        duration: item?.duration,
        quantity: item?.quantity,
        instructions: item?.instructions,
      }))
      .filter((item) => item.medicineName.length > 0);

    return normalized.length > 0 ? normalized : [{ medicineName: "Prescription" }];
  }

  private medicalTestRowId(orderId: string, index: number): string {
    return `${orderId}:${index + 1}`;
  }

  private consultationStatusToPrisma(status: string) {
    if (status === "booked") {
      return "requested";
    }
    if (status === "live") {
      return "in_progress";
    }
    return status;
  }

  private consultationStatusFromPrisma(status: string): ConsultationStatus {
    if (status === "requested") {
      return "booked";
    }
    if (status === "in_progress") {
      return "live";
    }
    if (
      status === "booked" ||
      status === "confirmed" ||
      status === "live" ||
      status === "completed" ||
      status === "cancelled"
    ) {
      return status;
    }
    return "booked";
  }

  private reviewStatusFromPrescriptionStatus(status: string): string {
    if (status === "approved" || status === "issued" || status === "sent_to_pharmacy" || status === "dispensed") {
      return "approved";
    }
    if (status === "rejected") {
      return "rejected";
    }
    if (status === "revision_requested") {
      return "revision_requested";
    }
    return "pending";
  }

  private isoDate(value: unknown): string {
    if (value instanceof Date) {
      return value.toISOString();
    }

    const date = value ? new Date(value as string) : new Date();
    return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
  }

  private durationMinutes(startsAt: string, endsAt: string): number {
    const start = new Date(startsAt).getTime();
    const end = new Date(endsAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      return 30;
    }

    return Math.round((end - start) / 60000);
  }

  private normalizeDuration(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) && value >= 5
      ? Math.round(value)
      : 30;
  }

  private objectOrUndefined(value: unknown): Record<string, unknown> | undefined {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return undefined;
    }

    return this.jsonClone(value as Record<string, unknown>);
  }

  private arrayOrEmpty(value: unknown): any[] {
    return Array.isArray(value) ? this.jsonClone(value) : [];
  }

  private jsonClone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
  }

  private redactHomeVisitAddress(
    address: Readonly<Record<string, unknown>>,
  ): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(address).filter(
        ([key]) =>
          ![
            "lat",
            "latitude",
            "lng",
            "longitude",
            "gps",
            "coordinates",
            "preciseLocation",
          ].includes(key),
      ),
    );
  }

  private async transaction<T>(
    prisma: PrismaLike,
    callback: (tx: any) => Promise<T>,
  ): Promise<T> {
    if (typeof prisma.$transaction === "function") {
      return prisma.$transaction(callback);
    }

    return callback(prisma);
  }

  private client(): PrismaLike | undefined {
    return this.prisma as PrismaLike | undefined;
  }

  private knownValue<T extends string>(
    value: unknown,
    allowed: ReadonlyArray<T>,
    fallback: T | undefined,
  ): T {
    const normalized =
      typeof value === "string" ? value.trim().toLowerCase() : "";
    return (allowed.find((item) => item === normalized) ||
      fallback ||
      allowed[0]) as T;
  }

  private verificationStatus(value: string) {
    return value === "draft" ||
      value === "pending" ||
      value === "submitted" ||
      value === "in_review" ||
      value === "approved" ||
      value === "rejected" ||
      value === "suspended" ||
      value === "revoked" ||
      value === "expired"
      ? value
      : "submitted";
  }

  private pharmacyVerificationState(value: string): PharmacyVerificationState {
    return value === "submitted" ||
      value === "in_review" ||
      value === "approved" ||
      value === "rejected" ||
      value === "suspended" ||
      value === "revoked" ||
      value === "expired"
      ? value
      : "submitted";
  }

  private optionalVerificationStatus(value?: string) {
    return value ? this.verificationStatus(value) : undefined;
  }

  private badgeState(value: string) {
    return value === "submitted" ||
      value === "in_review" ||
      value === "approved" ||
      value === "rejected" ||
      value === "suspended" ||
      value === "revoked" ||
      value === "expired"
      ? value
      : "submitted";
  }

  private optionalDate(value?: string) {
    if (!value) {
      return undefined;
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  private optionalIsoFromDate(value?: Date | string | null) {
    if (!value) {
      return undefined;
    }

    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }

  private skipped(
    skippedReason: string,
  ): HealthcareMarketplacePersistenceResult {
    return { persisted: false, skippedReason };
  }
}

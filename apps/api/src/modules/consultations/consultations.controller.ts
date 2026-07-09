import { Body, Controller, ForbiddenException, Get, Optional, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { ProtectedAction } from '../../common/decorators/protected-action.decorator';
import { OrganizationService } from '../organizations/organization.service';
import { PilotFreezeCheck } from '../healthcare-marketplace-ops/healthcare-pilot-freeze.decorator';
import { isGuardianAccessStatus } from './clinical-lifecycle';
import { ConsultationService } from './consultation.service';
import type {
  ConsultationBooking,
  ConsultationClinicalAttachmentRecord,
  ConsultationCrisisHandoffRecord,
  ConsultationLabTestOrder,
  LabTestOrderLifecycleUpdateInput,
  ConsultationPrescription,
} from './consultation.service';

interface ClinicalAccessRequestContext {
  readonly source: string;
  readonly accessReason?: string;
  readonly emergencyOverride?: boolean;
}

@Controller('consultations')
export class ConsultationsController {
  constructor(
    private readonly consultations: ConsultationService,
    @Optional() private readonly organizations?: OrganizationService,
  ) {}

  @Post()
  @PilotFreezeCheck('disable_consultations')
  async book(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const booking = this.consultations.bookConsultation({
      ...body,
      patientId: this.patientIdForWrite(body?.patientId, currentUser),
    });
    // Booking persistence is fire-and-forget; await it here so the Consultation
    // row is committed before any immediately-following clinical write (e.g. a
    // prescription) races its foreign key.
    await this.consultations.flushClinicalPersistence();
    return booking;
  }

  @Get()
  list(
    @Query('patientId') patientId?: string,
    @Query('professionalId') professionalId?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.listConsultationsForActor(patientId, professionalId, currentUser);
  }

  @Get('availability')
  availability(@Query() query: any) {
    return this.consultations.listAvailability({
      ...query,
      durationMinutes: query.durationMinutes ? Number(query.durationMinutes) : undefined,
      sameDay: this.queryBoolean(query.sameDay),
      emergency: this.queryBoolean(query.emergency),
      homeVisit: this.queryBoolean(query.homeVisit ?? query.homeVisits),
      remoteConsultation: this.queryBoolean(
        query.remoteConsultation ?? query.remoteConsultations ?? query.remote,
      ),
    });
  }

  @Post('holds')
  @PilotFreezeCheck('disable_consultations')
  createSlotHold(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.consultations.createSlotHold({
      ...body,
      patientId: this.patientIdForWrite(body?.patientId, currentUser),
    });
  }

  @Get('holds')
  listSlotHolds(@Query('patientId') patientId?: string, @CurrentUser() currentUser?: RequestUser) {
    const scopedPatientId = this.patientIdForRead(patientId, currentUser);
    if (!currentUser && !scopedPatientId) {
      throw new ForbiddenException('Consultation hold access requires a patient scope.');
    }
    return this.consultations.listSlotHolds(scopedPatientId);
  }

  @Post('holds/:holdId/release')
  releaseSlotHold(
    @Param('holdId') holdId: string,
    @Body('reason') reason?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertCanManageHold(holdId, currentUser);
    return this.consultations.releaseSlotHold(holdId, reason);
  }

  @Post('availability/check')
  checkAvailability(@Body() body: any) {
    return this.consultations.checkAvailability({
      ...body,
      scheduledFor: body?.scheduledFor || body?.startsAt,
    });
  }

  @Get('patients/:patientId/continuity')
  async patientContinuity(
    @Param('patientId') patientId: string,
    @Query('professionalId') professionalId?: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext('GET /consultations/patients/:patientId/continuity', query);
    await this.assertCanAccessPatientContinuity(patientId, professionalId, currentUser, context);
    const continuity = this.consultations.getPatientClinicalContinuity(patientId, professionalId);
    await this.recordAccessLineage({
      currentUser,
      action: 'continuity_summary_read',
      context,
      patientId,
      professionalId,
    });
    return {
      ...continuity,
      labTestOrders: this.labOrdersForActor(
        continuity.labTestOrders,
        currentUser,
        context,
      ),
    };
  }

  @Post(':id/intake')
  @ProtectedAction({ purpose: 'consultation_clinical_intake' })
  async recordClinicalIntake(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/:id/intake', body);
    const booking = await this.assertCanWriteClinicalIntake(id, currentUser, context);
    const intake = await this.consultations.recordClinicalIntakeDurable(id, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
    });
    await this.recordAccessLineage({
      currentUser,
      action: 'clinical_intake_write',
      context,
      booking,
    });
    return intake;
  }

  @Get(':id/intake')
  async listClinicalIntakes(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext('GET /consultations/:id/intake', query);
    const booking = await this.assertCanAccessClinicalConsultation(id, currentUser, context);
    const intakes = this.consultations.listClinicalIntakes(id);
    await this.recordAccessLineage({
      currentUser,
      action: 'clinical_intake_read',
      context,
      booking,
    });
    return intakes;
  }

  @Get(':id/timeline')
  async listClinicalTimeline(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext('GET /consultations/:id/timeline', query);
    const booking = await this.assertCanAccessClinicalConsultation(id, currentUser, context);
    const timeline = this.consultations.listClinicalTimeline(id);
    await this.recordAccessLineage({
      currentUser,
      action: 'clinical_timeline_read',
      context,
      booking,
    });
    return timeline;
  }

  @Get(':id/crisis-handoffs')
  async listCrisisHandoffs(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext('GET /consultations/:id/crisis-handoffs', query);
    const booking = await this.assertCanAccessClinicalConsultation(id, currentUser, context);
    const handoffs = this.consultations.listCrisisHandoffs(booking.patientId, id);
    await this.recordAccessLineage({
      currentUser,
      action: 'crisis_handoff_read',
      context,
      booking,
    });
    return handoffs;
  }

  @Post(':id/crisis-handoffs')
  @ProtectedAction({ purpose: 'crisis_handoff_create' })
  async createCrisisHandoff(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/:id/crisis-handoffs', body);
    const booking = await this.assertCanAccessClinicalConsultation(id, currentUser, context);
    const handoff = await this.consultations.createCrisisHandoffDurable({
      ...body,
      consultationId: id,
      patientId: booking.patientId,
      professionalId: booking.professionalId,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
      sourceType: body?.sourceType || 'manual',
      severity: body?.severity || 'review_required',
    });
    await this.recordAccessLineage({
      currentUser,
      action: 'crisis_handoff_create',
      context,
      booking,
      metadata: { handoffId: handoff.id, status: handoff.status },
    });
    return handoff;
  }

  @Post('crisis-handoffs/:handoffId/status')
  @ProtectedAction({ purpose: 'crisis_handoff_status' })
  async updateCrisisHandoffStatus(
    @Param('handoffId') handoffId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/crisis-handoffs/:handoffId/status', body);
    const handoff = this.requireCrisisHandoff(handoffId);
    await this.assertCanManageCrisisHandoff(handoff, currentUser, context);
    const updated = await this.consultations.updateCrisisHandoffStatusDurable(
      handoffId,
      {
        ...body,
        actorId: body?.actorId || currentUser?.id,
        actorRole: body?.actorRole || currentUser?.role,
      },
    );
    await this.recordAccessLineage({
      currentUser,
      action: 'crisis_handoff_status_write',
      context,
      consultationId: updated.consultationId,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      metadata: { handoffId: updated.id, status: updated.status },
    });
    return updated;
  }

  @Post(':id/notes')
  @ProtectedAction({ purpose: 'consultation_clinical_note' })
  async recordClinicalNote(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/:id/notes', body);
    const booking = await this.assertCanWriteClinicalProviderAction(id, currentUser, context);
    const note = await this.consultations.recordClinicalNoteDurable(id, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
      professionalId: body?.professionalId || booking.professionalId,
    });
    await this.recordAccessLineage({
      currentUser,
      action: 'clinical_note_write',
      context,
      booking,
    });
    return note;
  }

  @Get(':id/notes')
  async listClinicalNotes(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext('GET /consultations/:id/notes', query);
    const booking = await this.assertCanReadClinicalProviderNotes(id, currentUser, context);
    const notes = this.consultations.listClinicalNotes(id);
    await this.recordAccessLineage({
      currentUser,
      action: 'clinical_note_read',
      context,
      booking,
    });
    return notes;
  }

  @Post(':id/attachments')
  @ProtectedAction({ purpose: 'consultation_clinical_attachment' })
  async attachClinicalAttachment(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/:id/attachments', body);
    const booking = await this.assertCanAccessClinicalConsultation(id, currentUser, context);
    const attachment = await this.consultations.attachClinicalAttachmentDurable(id, {
      ...body,
      uploadedById: body?.uploadedById || currentUser?.id,
      uploadedByRole: body?.uploadedByRole || currentUser?.role,
    });
    await this.recordAccessLineage({
      currentUser,
      action: 'clinical_attachment_metadata_write',
      context,
      booking,
      attachmentId: attachment.id,
    });
    return attachment;
  }

  @Get(':id/attachments')
  async listClinicalAttachments(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext('GET /consultations/:id/attachments', query);
    const booking = await this.assertCanAccessClinicalConsultation(id, currentUser, context);
    const attachments = this.hasOperationalClinicalAccess(currentUser, context)
      ? this.consultations.listClinicalAttachments(id)
      : this.consultations.listVisibleClinicalAttachments(id);
    await this.recordAccessLineage({
      currentUser,
      action: 'clinical_attachment_metadata_read',
      context,
      booking,
      metadata: { restrictedVisible: this.hasOperationalClinicalAccess(currentUser, context) },
    });
    return attachments;
  }

  @Post('attachments/:attachmentId/governance')
  @ProtectedAction({ purpose: 'clinical_attachment_governance' })
  async updateClinicalAttachmentGovernance(
    @Param('attachmentId') attachmentId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const attachment = this.requireClinicalAttachment(attachmentId);
    const context = this.accessContext('POST /consultations/attachments/:attachmentId/governance', body);
    await this.assertOperationalClinicalAccess(currentUser, context);
    const updated = await this.consultations.updateClinicalAttachmentGovernanceDurable(
      attachmentId,
      {
        ...body,
        actorId: body?.actorId || currentUser?.id,
        actorRole: body?.actorRole || currentUser?.role,
      },
    );
    await this.recordAccessLineage({
      currentUser,
      action: 'clinical_attachment_governance_update',
      context,
      patientId: attachment.patientId,
      professionalId: attachment.professionalId,
      consultationId: attachment.consultationId,
      attachmentId,
    });
    return updated;
  }

  @Post('attachments/:attachmentId/access')
  @ProtectedAction({ purpose: 'clinical_attachment_access' })
  async issueClinicalAttachmentAccess(
    @Param('attachmentId') attachmentId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/attachments/:attachmentId/access', body);
    await this.assertCanAccessClinicalAttachmentObject(
      attachmentId,
      currentUser,
      context,
    );
    return this.consultations.issueClinicalAttachmentAccessGrantDurable(
      attachmentId,
      {
        ...body,
        actorId: currentUser!.id,
        actorRole: currentUser!.role,
        source: context.source,
        accessReason: context.accessReason,
        emergencyOverride: context.emergencyOverride,
      },
    );
  }

  @Post('governance/emergency-access')
  @ProtectedAction({ purpose: 'clinical_emergency_access_grant' })
  async grantEmergencyClinicalAccess(
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/governance/emergency-access', body);
    await this.assertOperationalClinicalAccess(currentUser, context);
    return this.consultations.grantEmergencyClinicalAccessDurable({
      ...body,
      reason: body?.reason || context.accessReason,
      grantedById: currentUser?.id,
      grantedByRole: currentUser?.role,
    });
  }

  // Same gap as the governance-requests list below: the service always
  // supported listing grants, nothing exposed it, so an operator could grant
  // break-glass access but never see the audit trail of grants afterward.
  @Get('governance/emergency-access')
  async listEmergencyClinicalAccess(
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext('GET /consultations/governance/emergency-access', query);
    await this.assertOperationalClinicalAccess(currentUser, context);
    return this.consultations.listEmergencyClinicalAccessGrants(query?.patientId);
  }

  @Post('patients/:patientId/export-requests')
  @ProtectedAction({ purpose: 'clinical_export_request' })
  async requestPatientContinuityExport(
    @Param('patientId') patientId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/patients/:patientId/export-requests', body);
    await this.assertCanGovernPatientData(patientId, currentUser, context);
    return this.consultations.requestClinicalDataGovernanceDurable({
      ...body,
      requestType: 'export',
      patientId,
      actorId: currentUser!.id,
      actorRole: currentUser!.role,
      reason: body?.reason || context.accessReason,
    });
  }

  @Post('patients/:patientId/deletion-requests')
  @ProtectedAction({ purpose: 'clinical_deletion_request' })
  async requestPatientContinuityDeletion(
    @Param('patientId') patientId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/patients/:patientId/deletion-requests', body);
    await this.assertCanGovernPatientData(patientId, currentUser, context);
    return this.consultations.requestClinicalDataGovernanceDurable({
      ...body,
      requestType: 'delete',
      patientId,
      actorId: currentUser!.id,
      actorRole: currentUser!.role,
      reason: body?.reason || context.accessReason,
    });
  }

  // The export/deletion POST endpoints above had no way to check the
  // resulting request's status afterward — the service always supported
  // listing them, nothing exposed it. Same authorization as filing one: the
  // patient themselves, a guardian acting for them, or operational access.
  @Get('patients/:patientId/governance-requests')
  async listPatientContinuityGovernanceRequests(
    @Param('patientId') patientId: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext(
      'GET /consultations/patients/:patientId/governance-requests',
      query,
    );
    await this.assertCanGovernPatientData(patientId, currentUser, context);
    return this.consultations.listClinicalDataGovernanceRequests(patientId);
  }

  @Get(':id')
  async get(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    return this.assertCanAccessLegacyConsultation(
      id,
      currentUser,
      this.accessContext('GET /consultations/:id', query),
    );
  }

  @Post(':id/confirm')
  async confirm(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    await this.assertCanManageLegacyConsultationLifecycle(
      id,
      currentUser,
      this.accessContext('POST /consultations/:id/confirm', body),
    );
    return this.consultations.confirmConsultation(id);
  }

  @Post(':id/pay')
  async markPaid(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    await this.assertCanAccessLegacyConsultation(
      id,
      currentUser,
      this.accessContext('POST /consultations/:id/pay', body),
    );
    return this.consultations.markConsultationPaid(id);
  }

  @Post(':id/start')
  @ProtectedAction({ purpose: 'consultation_start' })
  async start(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    await this.assertCanManageLegacyConsultationLifecycle(
      id,
      currentUser,
      this.accessContext('POST /consultations/:id/start', body),
    );
    return this.consultations.startConsultation(id);
  }

  @Post(':id/complete')
  @ProtectedAction({ purpose: 'consultation_complete' })
  async complete(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    await this.assertCanManageLegacyConsultationLifecycle(
      id,
      currentUser,
      this.accessContext('POST /consultations/:id/complete', body),
    );
    return this.consultations.completeConsultation(id);
  }

  @Post(':id/cancel')
  async cancel(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    await this.assertCanAccessLegacyConsultation(
      id,
      currentUser,
      this.accessContext('POST /consultations/:id/cancel', body),
    );
    const reason = typeof body === 'string' ? body : body?.reason;
    return this.consultations.cancelConsultation(id, reason);
  }

  @Post(':id/reschedule')
  async reschedule(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    await this.assertCanAccessLegacyConsultation(
      id,
      currentUser,
      this.accessContext('POST /consultations/:id/reschedule', body),
    );
    const scheduledFor = typeof body === 'string' ? body : body?.scheduledFor;
    return this.consultations.rescheduleConsultation(id, scheduledFor);
  }

  @Post(':id/prescriptions')
  @ProtectedAction({ purpose: 'prescription_issue' })
  @PilotFreezeCheck('disable_prescriptions')
  async issuePrescription(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/:id/prescriptions', body);
    const booking = await this.assertCanWriteClinicalProviderAction(id, currentUser, context);
    const prescription = await this.consultations.issuePrescriptionDurable(id, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
      prescribingProviderId:
        body?.prescribingProviderId || booking.professionalId,
    });
    await this.recordAccessLineage({
      currentUser,
      action: 'prescription_write',
      context,
      booking,
    });
    return prescription;
  }

  // Pharmacy-side queue: every prescription sent to this organization, for a
  // pharmacist to review and dispense. Distinct from the per-consultation
  // listing below (that one is patient/clinician-scoped).
  @Get('prescriptions/pharmacy')
  listPrescriptionsForPharmacy(
    @Query('organizationId') organizationId: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertPharmacyOrgAccess(organizationId, currentUser);
    return this.consultations.listPrescriptions(undefined, undefined, organizationId);
  }

  // Clinic-side routing queue: prescriptions written by clinicians who belong to
  // this organization and are ready to be sent to a pharmacy (approved/issued,
  // not yet routed or dispensed). This is the upstream half of the dispensing
  // flow — a clinic routes here, the pharmacy dispenses from the queue above.
  @Get('prescriptions/clinic')
  listPrescriptionsForClinic(
    @Query('organizationId') organizationId: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertClinicOrgAccess(organizationId, currentUser);
    const memberIds = this.clinicPrescriberIds(organizationId);
    return this.consultations
      .listPrescriptions()
      .filter((p) => {
        const prescriber = p.prescribingProviderId || p.professionalId;
        return Boolean(prescriber && memberIds.has(prescriber));
      });
  }

  @Get(':id/prescriptions')
  async listPrescriptions(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext('GET /consultations/:id/prescriptions', query);
    const booking = await this.assertCanAccessClinicalConsultation(id, currentUser, context);
    const prescriptions = this.consultations.listPrescriptions(id);
    await this.recordAccessLineage({
      currentUser,
      action: 'prescription_read',
      context,
      booking,
    });
    return prescriptions;
  }

  @Post('prescriptions/:prescriptionId/cancel')
  @ProtectedAction({ purpose: 'prescription_cancel' })
  async cancelPrescription(
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const reason = typeof body === 'string' ? body : body?.reason;
    const context = this.accessContext(
      'POST /consultations/prescriptions/:prescriptionId/cancel',
      typeof body === 'string' ? { reason: body } : body,
    );
    const prescription = await this.assertCanManagePrescription(prescriptionId, currentUser, context);
    const updated = await this.consultations.cancelPrescriptionDurable(
      prescriptionId,
      reason,
    );
    await this.recordAccessLineage({
      currentUser,
      action: 'prescription_cancel',
      context,
      patientId: prescription.patientId,
      professionalId: prescription.professionalId,
      consultationId: prescription.consultationId,
    });
    return updated;
  }

  @Post('prescriptions/:prescriptionId/review-request')
  @ProtectedAction({ purpose: 'prescription_review_request' })
  async requestPrescriptionReview(
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext(
      'POST /consultations/prescriptions/:prescriptionId/review-request',
      body,
    );
    const prescription = await this.assertCanManagePrescription(prescriptionId, currentUser, context);
    const updated = await this.consultations.requestPrescriptionReviewDurable(prescriptionId, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
    });
    await this.recordPrescriptionLifecycleAccess(
      currentUser,
      context,
      prescription,
      'prescription_review_request',
    );
    return updated;
  }

  @Post('prescriptions/:prescriptionId/clinician-review')
  @ProtectedAction({ purpose: 'prescription_clinician_review' })
  async beginPrescriptionClinicianReview(
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext(
      'POST /consultations/prescriptions/:prescriptionId/clinician-review',
      body,
    );
    const prescription = await this.assertCanManagePrescription(prescriptionId, currentUser, context);
    const updated = await this.consultations.beginPrescriptionClinicianReviewDurable(prescriptionId, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
      reviewerId: body?.reviewerId || currentUser?.id,
      reviewerRole: body?.reviewerRole || currentUser?.role,
    });
    await this.recordPrescriptionLifecycleAccess(
      currentUser,
      context,
      prescription,
      'prescription_clinician_review',
    );
    return updated;
  }

  @Post('prescriptions/:prescriptionId/approve')
  @ProtectedAction({ purpose: 'prescription_approve' })
  async approvePrescription(
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext(
      'POST /consultations/prescriptions/:prescriptionId/approve',
      body,
    );
    const prescription = await this.assertCanManagePrescription(prescriptionId, currentUser, context);
    const updated = await this.consultations.approvePrescriptionDurable(prescriptionId, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
      reviewerId: body?.reviewerId || currentUser?.id,
      reviewerRole: body?.reviewerRole || currentUser?.role,
    });
    await this.recordPrescriptionLifecycleAccess(
      currentUser,
      context,
      prescription,
      'prescription_approve',
    );
    return updated;
  }

  @Post('prescriptions/:prescriptionId/reject')
  @ProtectedAction({ purpose: 'prescription_reject' })
  async rejectPrescription(
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext(
      'POST /consultations/prescriptions/:prescriptionId/reject',
      body,
    );
    const prescription = await this.assertCanManagePrescription(prescriptionId, currentUser, context);
    const updated = await this.consultations.rejectPrescriptionDurable(prescriptionId, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
      reviewerId: body?.reviewerId || currentUser?.id,
      reviewerRole: body?.reviewerRole || currentUser?.role,
    });
    await this.recordPrescriptionLifecycleAccess(
      currentUser,
      context,
      prescription,
      'prescription_reject',
    );
    return updated;
  }

  @Post('prescriptions/:prescriptionId/request-revision')
  @ProtectedAction({ purpose: 'prescription_revision_request' })
  async requestPrescriptionRevision(
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext(
      'POST /consultations/prescriptions/:prescriptionId/request-revision',
      body,
    );
    const prescription = await this.assertCanManagePrescription(prescriptionId, currentUser, context);
    const updated = await this.consultations.requestPrescriptionRevisionDurable(prescriptionId, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
      reviewerId: body?.reviewerId || currentUser?.id,
      reviewerRole: body?.reviewerRole || currentUser?.role,
    });
    await this.recordPrescriptionLifecycleAccess(
      currentUser,
      context,
      prescription,
      'prescription_revision_request',
    );
    return updated;
  }

  @Post('prescriptions/:prescriptionId/issue')
  @ProtectedAction({ purpose: 'prescription_issue_approved' })
  async issueApprovedPrescription(
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext(
      'POST /consultations/prescriptions/:prescriptionId/issue',
      body,
    );
    const prescription = await this.assertCanManagePrescription(prescriptionId, currentUser, context);
    const updated = await this.consultations.issueApprovedPrescriptionDurable(prescriptionId, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
    });
    await this.recordPrescriptionLifecycleAccess(
      currentUser,
      context,
      prescription,
      'prescription_issue_approved',
    );
    return updated;
  }

  @Post('prescriptions/:prescriptionId/send-to-pharmacy')
  @ProtectedAction({ purpose: 'prescription_send_to_pharmacy' })
  async sendPrescriptionToPharmacy(
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext(
      'POST /consultations/prescriptions/:prescriptionId/send-to-pharmacy',
      body,
    );
    const prescription = await this.assertCanRoutePrescriptionToPharmacy(
      prescriptionId,
      currentUser,
      context,
      body?.providerOrganizationId,
    );
    const updated = await this.consultations.sendPrescriptionToPharmacyDurable(prescriptionId, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
      reviewerId: body?.reviewerId || currentUser?.id,
      reviewerRole: body?.reviewerRole || currentUser?.role,
      accessReason: body?.accessReason || context.accessReason,
    });
    await this.recordPrescriptionLifecycleAccess(
      currentUser,
      context,
      prescription,
      'prescription_send_to_pharmacy',
    );
    return updated;
  }

  @Post('prescriptions/:prescriptionId/dispense')
  @ProtectedAction({ purpose: 'prescription_dispense' })
  async markPrescriptionDispensed(
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext(
      'POST /consultations/prescriptions/:prescriptionId/dispense',
      body,
    );
    const prescription = await this.assertCanDispensePrescription(prescriptionId, currentUser, context);
    const updated = await this.consultations.markPrescriptionDispensedDurable(prescriptionId, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
    });
    await this.recordPrescriptionLifecycleAccess(
      currentUser,
      context,
      prescription,
      'prescription_dispense',
    );
    return updated;
  }

  @Post(':id/tests')
  @ProtectedAction({ purpose: 'lab_test_order' })
  async orderLabTests(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/:id/tests', body);
    const booking = await this.assertCanWriteClinicalProviderAction(id, currentUser, context);
    const order = await this.consultations.orderLabTestsDurable(id, {
      ...body,
      actorId: body?.actorId || currentUser?.id,
      actorRole: body?.actorRole || currentUser?.role,
    });
    await this.recordAccessLineage({
      currentUser,
      action: 'lab_order_write',
      context,
      booking,
    });
    return order;
  }

  @Get(':id/tests')
  async listLabTestOrders(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query() query: any = {},
  ) {
    const context = this.accessContext('GET /consultations/:id/tests', query);
    const booking = await this.assertCanAccessClinicalConsultation(id, currentUser, context);
    const orders = this.consultations.listLabTestOrders(id);
    await this.recordAccessLineage({
      currentUser,
      action: 'lab_order_read',
      context,
      booking,
    });
    return this.labOrdersForActor(orders, currentUser, context);
  }

  @Post('tests/:orderId/status')
  async updateLabTestOrderStatus(
    @Param('orderId') orderId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/tests/:orderId/status', body);
    const order = await this.assertCanManageLabTestOrder(orderId, currentUser, context);
    const update: LabTestOrderLifecycleUpdateInput =
      typeof body === 'string'
        ? { status: body as LabTestOrderLifecycleUpdateInput['status'] }
        : {
            ...body,
            actorId: body?.actorId || currentUser?.id,
            actorRole: body?.actorRole || currentUser?.role,
            reviewedById: body?.reviewedById || currentUser?.id,
            reviewedByRole: body?.reviewedByRole || currentUser?.role,
          };
    const updated = await this.consultations.updateLabTestOrderStatusDurable(
      orderId,
      update,
    );
    await this.recordAccessLineage({
      currentUser,
      action: 'lab_order_status_write',
      context,
      patientId: order.patientId,
      professionalId: order.professionalId,
      consultationId: order.consultationId,
    });
    return updated;
  }

  @Post('triage/specialist')
  suggestSpecialist(@Body() body: any = {}, @Query() query: any = {}) {
    return this.consultations.suggestSpecialist({
      symptom: body.symptom || query.symptom || '',
      source: body.source || query.source,
      reportId: body.reportId || query.reportId,
    });
  }

  private patientIdForWrite(patientId?: string, currentUser?: RequestUser) {
    if (!currentUser) {
      return patientId;
    }

    if (canManageSecurity(currentUser.role)) {
      return patientId || currentUser.id;
    }

    if (patientId && patientId !== currentUser.id) {
      if (this.canActForDependent(currentUser, patientId)) {
        return patientId;
      }
      if (this.hasGuardianScope(currentUser)) {
        throw new ForbiddenException('Guardian access is limited to active dependent grants.');
      }
      this.assertMinorHasGuardianForSensitiveHealthcare(currentUser);
      return currentUser.id;
    }

    this.assertMinorHasGuardianForSensitiveHealthcare(currentUser);
    return currentUser.id;
  }

  private patientIdForRead(patientId?: string, currentUser?: RequestUser) {
    if (!currentUser) {
      return patientId;
    }

    if (canManageSecurity(currentUser.role)) {
      return patientId;
    }
    if (!patientId || patientId === currentUser.id) {
      return currentUser.id;
    }
    if (this.canActForDependent(currentUser, patientId)) {
      return patientId;
    }
    if (this.hasGuardianScope(currentUser)) {
      throw new ForbiddenException('Guardian access is limited to active dependent grants.');
    }
    return currentUser.id;
  }

  private listConsultationsForActor(
    patientId?: string,
    professionalId?: string,
    currentUser?: RequestUser,
  ) {
    if (!currentUser) {
      throw new ForbiddenException('Consultation access requires a signed-in participant.');
    }

    const isAdmin = canManageSecurity(currentUser.role);
    if (
      patientId &&
      !isAdmin &&
      patientId !== currentUser.id &&
      this.hasGuardianScope(currentUser) &&
      !this.canActForDependent(currentUser, patientId)
    ) {
      throw new ForbiddenException('Guardian access is limited to active dependent grants.');
    }
    const bookings = this.consultations.listConsultations(isAdmin ? patientId : undefined);

    return bookings.filter((booking) => {
      if (patientId && booking.patientId !== patientId) {
        return false;
      }
      if (professionalId && booking.professionalId !== professionalId) {
        return false;
      }
      return (
        isAdmin ||
        booking.patientId === currentUser.id ||
        booking.professionalId === currentUser.id ||
        this.canActForDependent(currentUser, booking.patientId)
      );
    });
  }

  private assertCanManageHold(holdId: string, currentUser?: RequestUser) {
    if (!currentUser || canManageSecurity(currentUser.role)) {
      return;
    }

    const hold = this.consultations.getSlotHold(holdId);
    if (
      hold.patientId !== currentUser.id &&
      !this.canActForDependent(currentUser, hold.patientId)
    ) {
      throw new ForbiddenException('You do not have access to this consultation hold.');
    }
  }

  private async assertCanAccessPatientContinuity(
    patientId: string,
    professionalId?: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<void> {
    if (!currentUser) {
      await this.denyClinicalAccess('Clinical continuity access requires a signed-in user.', {
        currentUser,
        action: 'continuity_summary_read',
        context,
        patientId,
        professionalId,
      });
    }
    if (
      currentUser.id === patientId ||
      this.canActForDependent(currentUser, patientId) ||
      (professionalId && currentUser.id === professionalId) ||
      this.hasOperationalClinicalAccess(currentUser, context) ||
      (context.emergencyOverride &&
        this.consultations.hasActiveEmergencyClinicalAccess({
          actorId: currentUser.id,
          patientId,
          professionalId,
        }))
    ) {
      return;
    }

    await this.denyClinicalAccess('You do not have access to this patient continuity timeline.', {
      currentUser,
      action: 'continuity_summary_read',
      context,
      patientId,
      professionalId,
    });
  }

  private labOrdersForActor(
    orders: ReadonlyArray<ConsultationLabTestOrder>,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): ReadonlyArray<ConsultationLabTestOrder> {
    return orders.map((order) => {
      if (
        currentUser &&
        (currentUser.id === order.professionalId ||
          this.hasOperationalClinicalAccess(currentUser, context) ||
          order.status === 'released_to_patient')
      ) {
        return order;
      }

      const {
        resultMetadata,
        resultSummary,
        reviewLineage,
        statusHistory,
        metadata,
        ...safeOrder
      } = order;
      void resultMetadata;
      void resultSummary;
      void reviewLineage;
      void statusHistory;
      void metadata;
      return safeOrder;
    });
  }

  private async assertCanAccessClinicalConsultation(
    consultationId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationBooking> {
    const booking = this.requireClinicalConsultation(consultationId);
    if (!currentUser) {
      return this.denyClinicalAccess('Clinical continuity access requires a signed-in user.', {
        currentUser,
        action: 'clinical_consultation_access',
        context,
        booking,
      });
    }
    if (
      currentUser.id === booking.patientId ||
      this.canActForDependent(currentUser, booking.patientId) ||
      currentUser.id === booking.professionalId ||
      this.hasOperationalClinicalAccess(currentUser, context) ||
      (context.emergencyOverride &&
        this.consultations.hasActiveEmergencyClinicalAccess({
          actorId: currentUser.id,
          consultationId,
          patientId: booking.patientId,
          professionalId: booking.professionalId,
        }))
    ) {
      return booking;
    }

    return this.denyClinicalAccess('You do not have access to this clinical consultation.', {
      currentUser,
      action: 'clinical_consultation_access',
      context,
      booking,
    });
  }

  private async assertCanAccessLegacyConsultation(
    consultationId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationBooking> {
    const booking = this.requireClinicalConsultation(consultationId);
    if (!currentUser) {
      return this.denyClinicalAccess('Consultation access requires a signed-in participant.', {
        currentUser,
        action: 'legacy_consultation_access',
        context,
        booking,
      });
    }
    if (
      currentUser.id === booking.patientId ||
      this.canActForDependent(currentUser, booking.patientId) ||
      currentUser.id === booking.professionalId ||
      canManageSecurity(currentUser.role) ||
      (context.emergencyOverride &&
        this.consultations.hasActiveEmergencyClinicalAccess({
          actorId: currentUser.id,
          consultationId,
          patientId: booking.patientId,
          professionalId: booking.professionalId,
        }))
    ) {
      return booking;
    }

    return this.denyClinicalAccess('You do not have access to this consultation.', {
      currentUser,
      action: 'legacy_consultation_access',
      context,
      booking,
    });
  }

  private async assertCanManageLegacyConsultationLifecycle(
    consultationId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationBooking> {
    const booking = this.requireClinicalConsultation(consultationId);
    if (!currentUser) {
      return this.denyClinicalAccess('Consultation lifecycle access requires a signed-in provider.', {
        currentUser,
        action: 'legacy_consultation_lifecycle',
        context,
        booking,
      });
    }
    if (currentUser.id === booking.professionalId || canManageSecurity(currentUser.role)) {
      return booking;
    }

    return this.denyClinicalAccess('Only the consultation provider can change this consultation lifecycle.', {
      currentUser,
      action: 'legacy_consultation_lifecycle',
      context,
      booking,
    });
  }

  private async assertCanWriteClinicalIntake(
    consultationId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationBooking> {
    const booking = await this.assertCanAccessClinicalConsultation(consultationId, currentUser, context);
    if (currentUser?.id === booking.patientId) {
      this.assertMinorHasGuardianForSensitiveHealthcare(currentUser);
    }
    return booking;
  }

  private async assertCanWriteClinicalProviderAction(
    consultationId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationBooking> {
    const booking = this.requireClinicalConsultation(consultationId);
    if (!currentUser) {
      return this.denyClinicalAccess('Clinical continuity access requires a signed-in user.', {
        currentUser,
        action: 'clinical_provider_action',
        context,
        booking,
      });
    }
    if (
      currentUser.id === booking.professionalId ||
      this.hasOperationalClinicalAccess(currentUser, context)
    ) {
      return booking;
    }

    return this.denyClinicalAccess('Only the consultation provider can perform this clinical action.', {
      currentUser,
      action: 'clinical_provider_action',
      context,
      booking,
    });
  }

  private async assertCanReadClinicalProviderNotes(
    consultationId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationBooking> {
    const booking = this.requireClinicalConsultation(consultationId);
    if (!currentUser) {
      return this.denyClinicalAccess('Clinical note access requires a signed-in user.', {
        currentUser,
        action: 'clinical_note_read',
        context,
        booking,
      });
    }
    if (
      currentUser.id === booking.professionalId ||
      this.hasOperationalClinicalAccess(currentUser, context)
    ) {
      return booking;
    }

    return this.denyClinicalAccess('Provider clinical notes are restricted to clinical staff.', {
      currentUser,
      action: 'clinical_note_read',
      context,
      booking,
    });
  }

  private async assertCanManagePrescription(
    prescriptionId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationPrescription> {
    const prescription = this.consultations
      .listPrescriptions()
      .find((item) => item.id === prescriptionId);
    if (!currentUser) {
      return this.denyClinicalAccess('Clinical continuity access requires a signed-in user.', {
        currentUser,
        action: 'prescription_action',
        context,
        patientId: prescription?.patientId,
        professionalId: prescription?.professionalId,
        consultationId: prescription?.consultationId,
      });
    }
    if (
      prescription &&
      (currentUser.id === prescription.professionalId ||
        this.hasOperationalClinicalAccess(currentUser, context) ||
        currentUser.id === prescription.prescribingProviderId)
    ) {
      return prescription;
    }

    return this.denyClinicalAccess('You do not have access to this prescription action.', {
      currentUser,
      action: 'prescription_action',
      context,
      patientId: prescription?.patientId,
      professionalId: prescription?.professionalId,
      consultationId: prescription?.consultationId,
    });
  }

  // Dispense is the one prescription action a PHARMACY (not the prescribing
  // clinician) performs. Falls back to the same clinician/operational checks as
  // assertCanManagePrescription, then additionally allows a member of the
  // organization the prescription was sent to (prescription.pharmacyId), gated
  // on that org holding the `prescriptions` capability.
  private async assertCanDispensePrescription(
    prescriptionId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationPrescription> {
    const prescription = this.consultations
      .listPrescriptions()
      .find((item) => item.id === prescriptionId);
    if (!currentUser) {
      return this.denyClinicalAccess('Clinical continuity access requires a signed-in user.', {
        currentUser,
        action: 'prescription_dispense',
        context,
        patientId: prescription?.patientId,
        professionalId: prescription?.professionalId,
        consultationId: prescription?.consultationId,
      });
    }
    const clinicianOrOperational =
      prescription &&
      (currentUser.id === prescription.professionalId ||
        this.hasOperationalClinicalAccess(currentUser, context) ||
        currentUser.id === prescription.prescribingProviderId);
    const pharmacyStaff =
      prescription?.pharmacyId &&
      this.isMemberOfPharmacyOrg(prescription.pharmacyId, currentUser.id);
    if (clinicianOrOperational || pharmacyStaff) {
      return prescription!;
    }

    return this.denyClinicalAccess('You do not have access to dispense this prescription.', {
      currentUser,
      action: 'prescription_dispense',
      context,
      patientId: prescription?.patientId,
      professionalId: prescription?.professionalId,
      consultationId: prescription?.consultationId,
    });
  }

  // `prescription.pharmacyId` is the target organization's id (the org the
  // prescription was sent to). hasCapability safely returns false — never
  // throws — for an id that isn't a real organization, so this is safe to call
  // with an arbitrary/legacy string.
  private isMemberOfPharmacyOrg(pharmacyId: string, userId: string): boolean {
    if (!this.organizations || !this.organizations.hasCapability(pharmacyId, 'prescriptions')) {
      return false;
    }
    const org = this.organizations.getOrganization(pharmacyId);
    return (
      org.ownerUserId === userId ||
      this.organizations.listMembers(pharmacyId).some((m) => m.userId === userId)
    );
  }

  // Institution-side check for the pharmacy prescriptions list: signed-in,
  // a member of the org, and the org holds the `prescriptions` capability.
  private assertPharmacyOrgAccess(organizationId: string, currentUser?: RequestUser): void {
    if (!currentUser?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    if (!organizationId) {
      throw new ForbiddenException('An organization is required.');
    }
    if (!this.organizations) {
      throw new ForbiddenException('Pharmacy prescriptions are not available.');
    }
    if (canManageSecurity(currentUser.role)) {
      return;
    }
    this.organizations.assertCapability(organizationId, 'prescriptions');
    const org = this.organizations.getOrganization(organizationId);
    const isMember =
      org.ownerUserId === currentUser.id ||
      this.organizations.listMembers(organizationId).some((m) => m.userId === currentUser.id);
    if (!isMember) {
      throw new ForbiddenException('You are not a member of this organization.');
    }
  }

  // Clinic-side check for the routing queue: signed-in, a member of the org, and
  // the org holds the `telemedicine` capability (a clinic/hospital that runs
  // consultations). Symmetric to assertPharmacyOrgAccess, but for the upstream
  // (routing) half rather than the downstream (dispensing) half.
  private assertClinicOrgAccess(organizationId: string, currentUser?: RequestUser): void {
    if (!currentUser?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    if (!organizationId) {
      throw new ForbiddenException('An organization is required.');
    }
    if (!this.organizations) {
      throw new ForbiddenException('Clinic prescriptions are not available.');
    }
    if (canManageSecurity(currentUser.role)) {
      return;
    }
    this.organizations.assertCapability(organizationId, 'telemedicine');
    const org = this.organizations.getOrganization(organizationId);
    const isMember =
      org.ownerUserId === currentUser.id ||
      this.organizations.listMembers(organizationId).some((m) => m.userId === currentUser.id);
    if (!isMember) {
      throw new ForbiddenException('You are not a member of this organization.');
    }
  }

  // The user ids that count as prescribers for a clinic org: the owner plus all
  // members. A prescription belongs on this clinic's routing queue when the
  // clinician who wrote it is one of these.
  private clinicPrescriberIds(organizationId: string): Set<string> {
    const ids = new Set<string>();
    if (!this.organizations) {
      return ids;
    }
    const org = this.organizations.getOrganization(organizationId);
    if (org.ownerUserId) {
      ids.add(org.ownerUserId);
    }
    for (const member of this.organizations.listMembers(organizationId)) {
      if (member.userId) {
        ids.add(member.userId);
      }
    }
    return ids;
  }

  // Routing authorization: the prescribing clinician (or a security operator)
  // may always route. Additionally, a member of a `telemedicine` org may route a
  // prescription written by one of that org's own clinicians — this is what
  // lets a clinic route from the web Console. `providerOrganizationId` names the
  // clinic acting on the clinician's behalf.
  private async assertCanRoutePrescriptionToPharmacy(
    prescriptionId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
    providerOrganizationId?: string,
  ): Promise<ConsultationPrescription> {
    const prescription = this.consultations
      .listPrescriptions()
      .find((item) => item.id === prescriptionId);
    const clinicianOrOperational =
      currentUser &&
      prescription &&
      (currentUser.id === prescription.professionalId ||
        this.hasOperationalClinicalAccess(currentUser, context) ||
        currentUser.id === prescription.prescribingProviderId);
    if (clinicianOrOperational) {
      return prescription!;
    }
    if (currentUser?.id && prescription && providerOrganizationId) {
      this.assertClinicOrgAccess(providerOrganizationId, currentUser);
      const prescriber = prescription.prescribingProviderId || prescription.professionalId;
      if (prescriber && this.clinicPrescriberIds(providerOrganizationId).has(prescriber)) {
        return prescription;
      }
      throw new ForbiddenException(
        'This prescription was not written by a clinician in this organization.',
      );
    }
    return this.denyClinicalAccess('You do not have access to this prescription action.', {
      currentUser,
      action: 'prescription_action',
      context,
      patientId: prescription?.patientId,
      professionalId: prescription?.professionalId,
      consultationId: prescription?.consultationId,
    });
  }

  private async assertCanManageLabTestOrder(
    orderId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationLabTestOrder> {
    const order = this.consultations
      .listLabTestOrders()
      .find((item) => item.id === orderId);
    if (!currentUser) {
      return this.denyClinicalAccess('Clinical continuity access requires a signed-in user.', {
        currentUser,
        action: 'lab_order_action',
        context,
        patientId: order?.patientId,
        professionalId: order?.professionalId,
        consultationId: order?.consultationId,
      });
    }
    if (
      order &&
      (currentUser.id === order.professionalId ||
        this.hasOperationalClinicalAccess(currentUser, context))
    ) {
      return order;
    }

    return this.denyClinicalAccess('You do not have access to this lab test action.', {
      currentUser,
      action: 'lab_order_action',
      context,
      patientId: order?.patientId,
      professionalId: order?.professionalId,
      consultationId: order?.consultationId,
    });
  }

  private requireClinicalConsultation(consultationId: string): ConsultationBooking {
    const booking = this.consultations.getConsultation(consultationId);
    if (!booking) {
      throw new ForbiddenException('Clinical consultation is not available.');
    }
    return booking;
  }

  private requireClinicalAttachment(
    attachmentId: string,
  ): ConsultationClinicalAttachmentRecord {
    const attachment = this.consultations.getClinicalAttachment(attachmentId);
    if (!attachment) {
      throw new ForbiddenException('Clinical attachment is not available.');
    }
    return attachment;
  }

  private requireCrisisHandoff(
    handoffId: string,
  ): ConsultationCrisisHandoffRecord {
    const handoff = this.consultations.getCrisisHandoff(handoffId);
    if (!handoff) {
      throw new ForbiddenException('Crisis handoff is not available.');
    }
    return handoff;
  }

  private async assertCanManageCrisisHandoff(
    handoff: ConsultationCrisisHandoffRecord,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<void> {
    if (!currentUser) {
      await this.denyClinicalAccess('Crisis handoff access requires a signed-in clinical responder.', {
        currentUser,
        action: 'crisis_handoff_status_write',
        context,
        consultationId: handoff.consultationId,
        patientId: handoff.patientId,
        professionalId: handoff.professionalId,
      });
    }

    if (
      currentUser.id === handoff.professionalId ||
      currentUser.id === handoff.assignedToId ||
      this.hasOperationalClinicalAccess(currentUser, context)
    ) {
      return;
    }

    await this.denyClinicalAccess('Only the assigned responder, consultation provider, or operational clinical reviewer can update crisis handoffs.', {
      currentUser,
      action: 'crisis_handoff_status_write',
      context,
      consultationId: handoff.consultationId,
      patientId: handoff.patientId,
      professionalId: handoff.professionalId,
    });
  }

  private async assertCanAccessClinicalAttachmentObject(
    attachmentId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationClinicalAttachmentRecord> {
    const attachment = this.requireClinicalAttachment(attachmentId);
    await this.assertCanAccessClinicalConsultation(
      attachment.consultationId,
      currentUser,
      context,
    );

    if (
      ['quarantined', 'suspended', 'deleted'].includes(attachment.visibilityStatus) ||
      ['quarantined', 'rejected'].includes(attachment.moderationStatus || '') ||
      ['quarantined', 'malicious'].includes(attachment.malwareReviewStatus || '')
    ) {
      return this.denyClinicalAccess('Clinical attachment is not available for object access.', {
        currentUser,
        action: 'clinical_attachment_object_access',
        context,
        consultationId: attachment.consultationId,
        patientId: attachment.patientId,
        professionalId: attachment.professionalId,
        attachmentId,
        metadata: {
          visibilityStatus: attachment.visibilityStatus,
          moderationStatus: attachment.moderationStatus,
          malwareReviewStatus: attachment.malwareReviewStatus,
        },
      });
    }

    return attachment;
  }

  private async assertCanGovernPatientData(
    patientId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<void> {
    if (!currentUser) {
      await this.denyClinicalAccess('Clinical continuity access requires a signed-in user.', {
        currentUser,
        action: 'clinical_data_governance',
        context,
        patientId,
      });
    }
    if (
      currentUser.id === patientId ||
      this.canActForDependent(currentUser, patientId) ||
      this.hasOperationalClinicalAccess(currentUser, context)
    ) {
      return;
    }

    await this.denyClinicalAccess('You do not have access to govern this patient data.', {
      currentUser,
      action: 'clinical_data_governance',
      context,
      patientId,
    });
  }

  private async assertOperationalClinicalAccess(
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<void> {
    if (!currentUser) {
      await this.denyClinicalAccess('Clinical continuity access requires a signed-in user.', {
        currentUser,
        action: 'clinical_operational_access',
        context,
      });
    }
    if (this.hasOperationalClinicalAccess(currentUser, context)) {
      return;
    }

    await this.denyClinicalAccess('Operational clinical access requires privileged role and reason.', {
      currentUser,
      action: 'clinical_operational_access',
      context,
    });
  }

  private hasOperationalClinicalAccess(
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): boolean {
    return Boolean(
      currentUser &&
        canManageSecurity(currentUser.role) &&
        context.accessReason,
    );
  }

  private async recordPrescriptionLifecycleAccess(
    currentUser: RequestUser | undefined,
    context: ClinicalAccessRequestContext,
    prescription: ConsultationPrescription,
    action: string,
  ) {
    await this.recordAccessLineage({
      currentUser,
      action,
      context,
      patientId: prescription.patientId,
      professionalId: prescription.professionalId,
      consultationId: prescription.consultationId,
      metadata: { prescriptionId: prescription.id },
    });
  }

  private canActForDependent(
    currentUser: RequestUser | undefined,
    patientId: string | undefined,
  ): boolean {
    if (!currentUser || !patientId) {
      return false;
    }

    const status = currentUser.guardianAccessStatus;
    return Boolean(
      isGuardianAccessStatus(status) &&
        status === 'active' &&
        currentUser.dependentIds?.includes(patientId),
    );
  }

  private hasGuardianScope(currentUser: RequestUser | undefined): boolean {
    return Boolean(
      currentUser &&
        (currentUser.guardianAccessStatus ||
          currentUser.dependentIds?.length ||
          currentUser.guardianId),
    );
  }

  private assertMinorHasGuardianForSensitiveHealthcare(
    currentUser: RequestUser,
  ): void {
    if (currentUser.isMinor && !currentUser.guardianId) {
      throw new ForbiddenException('Minor healthcare actions require an active guardian linkage.');
    }
  }

  private async recordAccessLineage(input: {
    readonly currentUser?: RequestUser;
    readonly action: string;
    readonly context: ClinicalAccessRequestContext;
    readonly outcome?: string;
    readonly booking?: ConsultationBooking;
    readonly consultationId?: string;
    readonly patientId?: string;
    readonly professionalId?: string;
    readonly attachmentId?: string;
    readonly metadata?: Record<string, unknown>;
  }) {
    await this.consultations.recordClinicalAccessLineageDurable({
      actorId: input.currentUser?.id || 'anonymous',
      actorRole: input.currentUser?.role || 'anonymous',
      action: input.action,
      source: input.context.source,
      outcome: input.outcome || 'allowed',
      consultationId: input.booking?.id || input.consultationId,
      patientId: input.booking?.patientId || input.patientId,
      professionalId: input.booking?.professionalId || input.professionalId,
      attachmentId: input.attachmentId,
      accessReason: input.context.accessReason,
      emergencyOverride: input.context.emergencyOverride,
      metadata: input.metadata,
    });
  }

  private async denyClinicalAccess(
    message: string,
    input: {
      readonly currentUser?: RequestUser;
      readonly action: string;
      readonly context: ClinicalAccessRequestContext;
      readonly booking?: ConsultationBooking;
      readonly consultationId?: string;
      readonly patientId?: string;
      readonly professionalId?: string;
      readonly attachmentId?: string;
      readonly metadata?: Record<string, unknown>;
    },
  ): Promise<never> {
    await this.recordAccessLineage({
      ...input,
      outcome: 'denied',
    });
    throw new ForbiddenException(message);
  }

  private accessContext(
    source: string,
    input: any = {},
  ): ClinicalAccessRequestContext {
    return {
      source,
      accessReason:
        typeof input?.accessReason === 'string'
          ? input.accessReason
          : typeof input?.reason === 'string'
            ? input.reason
            : undefined,
      emergencyOverride: this.queryBoolean(input?.emergencyOverride),
    };
  }

  private assertSignedInClinicalActor(
    currentUser?: RequestUser,
  ): asserts currentUser is RequestUser {
    if (!currentUser) {
      throw new ForbiddenException('Clinical continuity access requires a signed-in user.');
    }
  }

  private queryBoolean(value: unknown) {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }

    if (typeof value === 'boolean') {
      return value;
    }

    return ['1', 'true', 'yes', 'on'].includes(`${value}`.trim().toLowerCase());
  }
}

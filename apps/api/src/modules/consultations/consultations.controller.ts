import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canAdministerPlatform } from '../../common/auth/roles';
import { ProtectedAction } from '../../common/decorators/protected-action.decorator';
import { PilotFreezeCheck } from '../healthcare-marketplace-ops/healthcare-pilot-freeze.decorator';
import { ConsultationService } from './consultation.service';
import { CareCircleService } from '../care-circle/care-circle.service';
import { BookConsultationDto } from './dto/book-consultation.dto';
import type {
  ConsultationBooking,
  ConsultationClinicalAttachmentRecord,
  ConsultationLabTestOrder,
  ConsultationPrescription,
  ConsultationSlotHold,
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
    private readonly careCircle: CareCircleService,
  ) {}

  @Post()
  @PilotFreezeCheck('disable_consultations')
  async book(@Body() body: BookConsultationDto, @CurrentUser() currentUser?: RequestUser) {
    const patientId = await this.patientIdForWrite(body?.patientId, currentUser);
    const booking = await this.consultations.bookConsultation({ ...body, patientId } as any);
    return patientId === currentUser?.id ? booking : this.caregiverAppointmentSummary(booking);
  }

  @Get()
  async list(@Query('patientId') patientId: string | undefined, @CurrentUser() currentUser?: RequestUser) {
    this.assertSignedInConsultationActor(currentUser);
    if (canAdministerPlatform(currentUser.role)) {
      return patientId
        ? this.consultations.listConsultationsAuthoritative(patientId)
        : this.consultations.listConsultationsAuthoritative();
    }
    if (patientId && patientId !== currentUser.id) {
      await this.careCircle.assertAppointmentPermission(patientId, currentUser.id);
      const bookings = await this.consultations.listConsultationsAuthoritative(patientId);
      return bookings.map((booking) => this.caregiverAppointmentSummary(booking));
    }
    return this.consultations.listConsultationsForActor(currentUser.id);
  }

  @Get('availability')
  async availability(@Query() query: any) {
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
  async createSlotHold(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const patientId = await this.patientIdForWrite(body?.patientId, currentUser);
    const hold = await this.consultations.createSlotHold({ ...body, patientId });
    return this.presentHold(hold, currentUser);
  }

  @Get('holds')
  async listSlotHolds(@Query('patientId') patientId?: string, @CurrentUser() currentUser?: RequestUser) {
    const targetPatientId = await this.patientIdForHoldRead(patientId, currentUser);
    const holds = await this.consultations.listSlotHolds(targetPatientId);
    return holds.map((hold) => this.presentHold(hold, currentUser));
  }

  @Post('holds/:holdId/release')
  async releaseSlotHold(
    @Param('holdId') holdId: string,
    @Body('reason') reason?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    await this.assertCanManageHold(holdId, currentUser);
    const released = await this.consultations.releaseSlotHold(holdId, reason);
    return this.presentHold(released, currentUser);
  }

  @Post('availability/check')
  async checkAvailability(@Body() body: any) {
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
    return continuity;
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

  @Get(':id')
  async get(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const access = await this.requireParticipantBooking(id, currentUser, {
      allowAppointmentCaregiver: true,
    });
    return access.redacted ? this.caregiverAppointmentSummary(access.booking) : access.booking;
  }

  @Post(':id/confirm')
  async confirm(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const access = await this.requireParticipantBooking(id, currentUser, {
      allowAppointmentCaregiver: true,
    });
    const updated = await this.consultations.confirmConsultation(id);
    return access.redacted ? this.caregiverAppointmentSummary(updated) : updated;
  }

  @Post(':id/pay')
  markPaid(@Param('id') _id: string) {
    throw new ForbiddenException(
      'Consultation payment is recorded only by the payment settlement path.',
    );
  }

  @Post(':id/start')
  @ProtectedAction({ purpose: 'consultation_start' })
  async start(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    await this.requireProfessionalBooking(id, currentUser);
    return this.consultations.startConsultation(id);
  }

  @Post(':id/complete')
  @ProtectedAction({ purpose: 'consultation_complete' })
  async complete(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    await this.requireProfessionalBooking(id, currentUser);
    return this.consultations.completeConsultation(id);
  }

  @Post(':id/cancel')
  async cancel(
    @Param('id') id: string,
    @Body('reason') reason?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const access = await this.requireParticipantBooking(id, currentUser, {
      allowAppointmentCaregiver: true,
    });
    const updated = await this.consultations.cancelConsultation(id, reason);
    return access.redacted ? this.caregiverAppointmentSummary(updated) : updated;
  }

  @Post(':id/reschedule')
  async reschedule(
    @Param('id') id: string,
    @Body('scheduledFor') scheduledFor: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const access = await this.requireParticipantBooking(id, currentUser, {
      allowAppointmentCaregiver: true,
    });
    const updated = await this.consultations.rescheduleConsultation(id, scheduledFor);
    return access.redacted ? this.caregiverAppointmentSummary(updated) : updated;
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

  @Post(':id/tests')
  @ProtectedAction({ purpose: 'lab_test_order' })
  async orderLabTests(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/:id/tests', body);
    const booking = await this.assertCanWriteClinicalProviderAction(id, currentUser, context);
    const order = await this.consultations.orderLabTestsDurable(id, body);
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
    return orders;
  }

  @Post('tests/:orderId/status')
  async updateLabTestOrderStatus(
    @Param('orderId') orderId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const context = this.accessContext('POST /consultations/tests/:orderId/status', body);
    const order = await this.assertCanManageLabTestOrder(orderId, currentUser, context);
    const updated = await this.consultations.updateLabTestOrderStatusDurable(orderId, body.status, body.reason);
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

  private caregiverAppointmentSummary(booking: ConsultationBooking) {
    return {
      id: booking.id,
      professionalId: booking.professionalId,
      scheduledFor: booking.scheduledFor,
      endsAt: booking.endsAt,
      durationMinutes: booking.durationMinutes,
      mode: booking.mode,
      deliveryType: booking.deliveryType,
      urgency: booking.urgency,
      status: booking.status,
      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,
    };
  }

  private caregiverHoldSummary(hold: ConsultationSlotHold) {
    return {
      id: hold.id,
      patientId: hold.patientId,
      professionalId: hold.professionalId,
      serviceOfferingId: hold.serviceOfferingId,
      startsAt: hold.startsAt,
      endsAt: hold.endsAt,
      durationMinutes: hold.durationMinutes,
      mode: hold.mode,
      deliveryType: hold.deliveryType,
      urgency: hold.urgency,
      status: hold.status,
      expiresAt: hold.expiresAt,
      createdAt: hold.createdAt,
      updatedAt: hold.updatedAt,
    };
  }

  private presentHold(hold: ConsultationSlotHold, currentUser?: RequestUser) {
    if (
      !currentUser ||
      hold.patientId === currentUser.id ||
      canAdministerPlatform(currentUser.role)
    ) {
      return hold;
    }
    return this.caregiverHoldSummary(hold);
  }

  private async patientIdForWrite(patientId?: string, currentUser?: RequestUser) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Consultation booking requires a signed-in user.');
    }
    const targetPatientId = patientId || currentUser.id;
    if (targetPatientId === currentUser.id || canAdministerPlatform(currentUser.role)) {
      return targetPatientId;
    }
    await this.careCircle.assertAppointmentPermission(targetPatientId, currentUser.id);
    return targetPatientId;
  }

  private async patientIdForHoldRead(patientId?: string, currentUser?: RequestUser) {
    if (!currentUser) {
      return patientId;
    }
    if (canAdministerPlatform(currentUser.role)) {
      return patientId;
    }
    const targetPatientId = patientId || currentUser.id;
    if (targetPatientId === currentUser.id) {
      return targetPatientId;
    }
    await this.careCircle.assertAppointmentPermission(targetPatientId, currentUser.id);
    return targetPatientId;
  }

  private assertSignedInConsultationActor(
    currentUser?: RequestUser,
  ): asserts currentUser is RequestUser {
    if (!currentUser?.id) {
      throw new ForbiddenException('Clinical consultation access requires a signed-in user.');
    }
  }

  private async requireParticipantBooking(
    id: string,
    currentUser?: RequestUser,
    options?: { allowAppointmentCaregiver?: boolean },
  ): Promise<{ booking: ConsultationBooking; redacted: boolean }> {
    this.assertSignedInConsultationActor(currentUser);
    const booking = await this.consultations.getConsultationAuthoritative(id);
    if (!booking) {
      throw new NotFoundException('Consultation was not found.');
    }
    if (
      currentUser.id === booking.patientId ||
      currentUser.id === booking.professionalId ||
      canAdministerPlatform(currentUser.role)
    ) {
      return { booking, redacted: false };
    }
    if (options?.allowAppointmentCaregiver) {
      try {
        await this.careCircle.assertAppointmentPermission(booking.patientId, currentUser.id);
        return { booking, redacted: true };
      } catch (error) {
        if (error instanceof ForbiddenException || error instanceof NotFoundException) {
          throw new NotFoundException('Consultation was not found.');
        }
        throw error;
      }
    }
    // Same NotFound as a missing id so strangers cannot probe clinical booking existence.
    throw new NotFoundException('Consultation was not found.');
  }

  private async requireProfessionalBooking(id: string, currentUser?: RequestUser): Promise<ConsultationBooking> {
    this.assertSignedInConsultationActor(currentUser);
    const booking = await this.consultations.getConsultationAuthoritative(id);
    if (!booking) {
      throw new NotFoundException('Consultation was not found.');
    }
    if (currentUser.id === booking.professionalId) {
      return booking;
    }

    let knownScheduleActor =
      currentUser.id === booking.patientId || canAdministerPlatform(currentUser.role);
    if (!knownScheduleActor) {
      try {
        await this.careCircle.assertAppointmentPermission(booking.patientId, currentUser.id);
        knownScheduleActor = true;
      } catch (error) {
        if (!(error instanceof ForbiddenException || error instanceof NotFoundException)) {
          throw error;
        }
      }
    }
    if (knownScheduleActor) {
      throw new ForbiddenException('Only the consultation provider can perform this clinical action.');
    }
    throw new NotFoundException('Consultation was not found.');
  }

  private async assertCanManageHold(holdId: string, currentUser?: RequestUser) {
    if (!currentUser || canAdministerPlatform(currentUser.role)) {
      return;
    }

    const hold = await this.consultations.getSlotHoldAuthoritative(holdId);
    if (hold.patientId === currentUser.id) {
      return;
    }
    await this.careCircle.assertAppointmentPermission(hold.patientId, currentUser.id);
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

  private async assertCanWriteClinicalIntake(
    consultationId: string,
    currentUser?: RequestUser,
    context: ClinicalAccessRequestContext = { source: 'unknown' },
  ): Promise<ConsultationBooking> {
    return this.assertCanAccessClinicalConsultation(consultationId, currentUser, context);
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
    if (currentUser.id === patientId || this.hasOperationalClinicalAccess(currentUser, context)) {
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
        canAdministerPlatform(currentUser.role) &&
        context.accessReason,
    );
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

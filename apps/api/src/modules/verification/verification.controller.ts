import { Body, Controller, Get, Param, Post, Query, UnauthorizedException } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  VerificationRecord,
  VerificationService,
  VerificationState,
  VerificationSubjectType,
} from './verification.service';

@Controller('verification')
export class VerificationController {
  constructor(private readonly verification: VerificationService) {}

  @Post()
  submit(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    this.assertAuthenticated(currentUser);
    return this.toSubmitterVerification(
      this.verification.submitVerification({
        ...body,
        submittedBy: currentUser?.id,
      }),
    );
  }

  @Post('credentials/upload-intents')
  createCredentialUploadIntent(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    this.assertAuthenticated(currentUser);
    return this.verification.createCredentialUploadIntent({
      ...body,
      ownerId: currentUser?.id,
    });
  }

  @Post('requests')
  submitRequest(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    this.assertAuthenticated(currentUser);
    return this.toSubmitterVerification(
      this.verification.submitVerification({
        ...body,
        submittedBy: currentUser?.id,
      }),
    );
  }

  @Get('requests/mine')
  mine(@CurrentUser() currentUser?: RequestUser) {
    return this.verification
      .listMine(currentUser?.id)
      .map((record) => this.toSubmitterVerification(record));
  }

  @Roles('admin', 'moderator')
  @Get('expiring')
  expiring(@Query('withinDays') withinDays?: string) {
    return this.verification.listExpiring(withinDays ? Number(withinDays) : undefined);
  }

  @Get('subjects/:subjectType/:subjectId/trust')
  subjectTrust(
    @Param('subjectType') subjectType: VerificationSubjectType,
    @Param('subjectId') subjectId: string,
  ) {
    return this.verification.subjectTrust(subjectType, subjectId);
  }

  @Roles('admin', 'moderator')
  @Get()
  list(
    @Query('status') status?: VerificationState,
    @Query('subjectType') subjectType?: VerificationSubjectType,
  ) {
    const records = this.verification.listVerifications(status);
    return subjectType
      ? records.filter((record) => record.subjectType === subjectType)
      : records;
  }

  @Roles('admin', 'moderator')
  @Get('transitions/:status')
  allowedTransitions(@Param('status') status: VerificationState) {
    return this.verification.getAllowedTransitions(status);
  }

  @Roles('admin', 'moderator')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.verification.getVerification(id);
  }

  @Roles('admin', 'moderator')
  @Post('credentials/documents/:id/status')
  updateCredentialDocumentStatus(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.verification.updateCredentialDocumentStatus(id, body, {
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Roles('admin', 'moderator')
  @Post(':id/review')
  beginReview(@Param('id') id: string, @Body('note') note?: string, @CurrentUser() currentUser?: RequestUser) {
    return this.verification.beginReview(id, note, {
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Roles('admin', 'moderator')
  @Post(':id/approve')
  approve(@Param('id') id: string, @Body('note') note?: string, @CurrentUser() currentUser?: RequestUser) {
    return this.verification.approve(id, note, {
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Roles('admin', 'moderator')
  @Post(':id/reject')
  reject(@Param('id') id: string, @Body('note') note?: string, @CurrentUser() currentUser?: RequestUser) {
    return this.verification.reject(id, note, {
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Roles('admin', 'moderator')
  @Post(':id/suspend')
  suspend(@Param('id') id: string, @Body('note') note?: string, @CurrentUser() currentUser?: RequestUser) {
    return this.verification.suspend(id, note, {
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Roles('admin', 'moderator')
  @Post(':id/revoke')
  revoke(@Param('id') id: string, @Body('note') note?: string, @CurrentUser() currentUser?: RequestUser) {
    return this.verification.revoke(id, note, {
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Roles('admin', 'moderator')
  @Post(':id/expire')
  expire(@Param('id') id: string, @Body('note') note?: string, @CurrentUser() currentUser?: RequestUser) {
    return this.verification.expire(id, note, {
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Roles('admin', 'moderator')
  @Post(':id/resubmit')
  resubmit(
    @Param('id') id: string,
    @Body('evidence') evidence?: Record<string, unknown>,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.verification.resubmit(id, evidence, {
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Roles('admin', 'moderator')
  @Post('professionals/license')
  verifyProfessionalLicense(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.verification.verifyProfessionalLicense({
      ...body,
      submittedBy: currentUser?.id,
    });
  }

  @Roles('admin', 'moderator')
  @Post('hospitals/registration')
  verifyHospital(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.verification.verifyHospital({
      ...body,
      submittedBy: currentUser?.id,
    });
  }

  private toSubmitterVerification(record: VerificationRecord) {
    const { evidence, notes, ...safeRecord } = record;
    void evidence;
    void notes;
    return safeRecord;
  }

  private assertAuthenticated(currentUser?: RequestUser): asserts currentUser is RequestUser {
    if (!currentUser?.id) {
      throw new UnauthorizedException('Authentication is required for credential verification.');
    }
  }
}

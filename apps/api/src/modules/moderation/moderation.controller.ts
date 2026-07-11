import { Body, Controller, ForbiddenException, Get, Param, Post, Query } from '@nestjs/common';
import {
  ModerationCaseActionInput,
  CreatorUploadMetadataInput,
  ModerationCaseStatus,
  ModerationReportInput,
  ModerationService,
} from './moderation.service';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('moderation')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Post('analyze')
  analyze(@Body('content') content = '') {
    return this.moderation.flagContent(content);
  }

  @Post('medical-misinformation')
  medicalMisinformation(@Body('content') content = '') {
    return this.moderation.detectMedicalMisinformation(content);
  }

  @Post('healthcare-marketplace')
  healthcareMarketplace(@Body('content') content = '') {
    return this.moderation.assessHealthcareMarketplaceProfile(content);
  }

  @Post('creator-upload-submissions')
  submitCreatorUploadMetadata(@Body() body: CreatorUploadMetadataInput = {}) {
    return this.moderation.submitCreatorUploadMetadata(body);
  }

  @Post('reports')
  reportContent(
    @Body() body: ModerationReportInput = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }

    return this.moderation.ingestReport({ ...body, reporterId: currentUser.id });
  }

  @Get('cases')
  @Roles('admin', 'moderator')
  listCases(@Query('status') status?: ModerationCaseStatus) {
    return this.moderation.listCases(status);
  }

  @Get('cases/:id')
  @Roles('admin', 'moderator')
  getCase(@Param('id') id: string) {
    return this.moderation.getCase(id);
  }

  @Post('cases/:id/status')
  @Roles('admin', 'moderator')
  transitionCase(
    @Param('id') id: string,
    @Body('status') status: ModerationCaseStatus,
    @Body('note') note?: string,
    @Body('expectedVersion') expectedVersion?: number,
    @Body('idempotencyKey') idempotencyKey?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.moderation.transitionCase(id, status, {
      note,
      expectedVersion,
      idempotencyKey,
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Post('cases/:id/actions')
  @Roles('admin', 'moderator')
  applyCaseAction(
    @Param('id') id: string,
    @Body() body: ModerationCaseActionInput,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.moderation.applyCaseAction(id, {
      ...body,
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }
}

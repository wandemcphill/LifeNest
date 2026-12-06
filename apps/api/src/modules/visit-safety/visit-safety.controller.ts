import { Body, Controller, ForbiddenException, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { RequiresConsent } from '../../common/decorators/requires-consent.decorator';
import { Roles } from '../auth/guards/roles.decorator';
import { VisitSafetyService, VisitSafetySessionStatus } from './visit-safety.service';

@Controller('visit-safety')
export class VisitSafetyController {
  constructor(private readonly visitSafety: VisitSafetyService) {}

  @Post('sessions')
  @RequiresConsent('visit_safety_location')
  createSession(@Body() body: any = {}, @CurrentUser() currentUser?: RequestUser) {
    const participantId = this.requireActorId(currentUser);
    return this.visitSafety.createSession({
      ...body,
      participantId,
      expectedDurationMinutes:
        body.expectedDurationMinutes === undefined
          ? undefined
          : Number(body.expectedDurationMinutes),
    });
  }

  @Get('sessions')
  listSessions(
    @Query('status') status?: VisitSafetySessionStatus,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.visitSafety.listSessions(status, currentUser?.id, currentUser?.role);
  }

  @Roles('admin', 'moderator')
  @Get('logs')
  listLogs(@Query('sessionId') sessionId?: string) {
    return this.visitSafety.listLogs(sessionId);
  }

  @Roles('admin', 'moderator')
  @Get('sessions/:id/logs')
  listSessionLogs(@Param('id') id: string) {
    return this.visitSafety.listLogs(id);
  }

  @Roles('admin', 'moderator')
  @Post('no-checkout/run')
  detectNoCheckouts(@Body('now') now?: string) {
    return this.visitSafety.detectNoCheckouts(now);
  }

  @Get('sessions/:id')
  getSession(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    return this.visitSafety.getSession(id, currentUser?.id, currentUser?.role);
  }

  @Post('sessions/:id/check-in')
  @RequiresConsent('visit_safety_location')
  checkIn(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.visitSafety.checkIn(id, {
      ...body,
      actorId: this.requireActorId(currentUser),
      latitude: body.latitude === undefined ? undefined : Number(body.latitude),
      longitude: body.longitude === undefined ? undefined : Number(body.longitude),
      accuracyMeters:
        body.accuracyMeters === undefined ? undefined : Number(body.accuracyMeters),
    });
  }

  @Post('sessions/:id/gps')
  @RequiresConsent('visit_safety_location')
  logGps(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.visitSafety.logGps(id, {
      ...body,
      actorId: this.requireActorId(currentUser),
      latitude: body.latitude === undefined ? undefined : Number(body.latitude),
      longitude: body.longitude === undefined ? undefined : Number(body.longitude),
      accuracyMeters:
        body.accuracyMeters === undefined ? undefined : Number(body.accuracyMeters),
    });
  }

  @Post('sessions/:id/check-out')
  @RequiresConsent('visit_safety_location')
  checkOut(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.visitSafety.checkOut(id, {
      ...body,
      actorId: this.requireActorId(currentUser),
      latitude: body.latitude === undefined ? undefined : Number(body.latitude),
      longitude: body.longitude === undefined ? undefined : Number(body.longitude),
      accuracyMeters:
        body.accuracyMeters === undefined ? undefined : Number(body.accuracyMeters),
    });
  }

  @Roles('admin', 'moderator')
  @Post('sessions/:id/admin-notes')
  addAdminNote(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.visitSafety.addAdminNote(id, {
      ...body,
      actorId: this.requireActorId(currentUser),
    });
  }

  private requireActorId(currentUser?: RequestUser): string {
    const id = `${currentUser?.id || ''}`.trim();
    if (!id) {
      throw new ForbiddenException('Visit safety actions require a signed-in user.');
    }
    return id;
  }
}

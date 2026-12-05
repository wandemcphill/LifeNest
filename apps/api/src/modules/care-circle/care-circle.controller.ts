import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { CareCircleService } from './care-circle.service';

@Controller('care-circle')
export class CareCircleController {
  constructor(private readonly careCircle: CareCircleService) {}

  @Post('invitations')
  invite(@Body() body: any, @CurrentUser() user: RequestUser) {
    return this.careCircle.invite(user.id, {
      patientId: body?.patientId,
      caregiverId: body?.caregiverId,
      caregiverEmail: body?.caregiverEmail,
      permissions: body?.permissions,
      expiresAt: body?.expiresAt,
    });
  }

  @Post('invitations/:grantId/accept')
  accept(@Param('grantId') grantId: string, @CurrentUser() user: RequestUser) {
    return this.careCircle.accept(user.id, grantId);
  }

  @Post('grants/:grantId/revoke')
  revoke(@Param('grantId') grantId: string, @CurrentUser() user: RequestUser) {
    return this.careCircle.revoke(user.id, grantId);
  }

  @Get()
  list(@CurrentUser() user: RequestUser) {
    return this.careCircle.list(user.id);
  }

  @Get('appointment-patients')
  listAppointmentPatients(@CurrentUser() user: RequestUser) {
    return this.careCircle.listAppointmentPatients(user.id);
  }

  @Get('tasks')
  listTasks(
    @Query('patientId') patientId: string | undefined,
    @CurrentUser() user: RequestUser,
  ) {
    return this.careCircle.listTasks(user.id, patientId);
  }

  @Post('tasks')
  createTask(@Body() body: any, @CurrentUser() user: RequestUser) {
    return this.careCircle.createTask(user.id, {
      patientId: body?.patientId,
      title: body?.title,
      description: body?.description,
      dueAt: body?.dueAt,
    });
  }

  @Patch('tasks/:taskId/status')
  updateTaskStatus(
    @Param('taskId') taskId: string,
    @Body('status') status: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.careCircle.updateTaskStatus(user.id, taskId, status);
  }
}

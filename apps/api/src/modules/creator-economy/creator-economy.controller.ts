import { Body, Controller, ForbiddenException, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canAdministerPlatform } from '../../common/auth/roles';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreatorEconomyService } from './creator-economy.service';

@UseGuards(JwtAuthGuard)
@Controller('creator-economy')
export class CreatorEconomyController {
  constructor(private readonly creatorEconomy: CreatorEconomyService) {}

  @Post('events')
  recordEvent(@CurrentUser() user: RequestUser | undefined, @Body() body: any) {
    this.assertSignedInOwner(user, body?.creatorId);
    return this.creatorEconomy.recordEvent(body);
  }

  @Post('tips')
  recordTip(@CurrentUser() user: RequestUser | undefined, @Body() body: any) {
    this.assertSignedInOwner(user, body?.creatorId);
    return this.creatorEconomy.recordTip(body);
  }

  @Post('room-rentals')
  recordRoomRental(@CurrentUser() user: RequestUser | undefined, @Body() body: any) {
    this.assertSignedInOwner(user, body?.creatorId);
    return this.creatorEconomy.recordRoomRental(body);
  }

  @Get('metrics')
  metrics(@CurrentUser() user: RequestUser | undefined, @Query('creatorId') creatorId?: string) {
    this.assertSignedInOwner(user, creatorId);
    return this.creatorEconomy.creatorMetrics(creatorId || user?.id);
  }

  @Get('creators/:creatorId/can-host')
  canHost(@CurrentUser() user: RequestUser | undefined, @Param('creatorId') creatorId: string) {
    this.assertSignedInOwner(user, creatorId);
    return this.creatorEconomy.canHostCreatorRoom(creatorId);
  }

  private assertSignedInOwner(user: RequestUser | undefined, creatorId?: string) {
    if (!user?.id) {
      throw new ForbiddenException('Sign in is required.');
    }
    const requested = `${creatorId || ''}`.trim();
    if (!requested || requested === user.id || canAdministerPlatform(user.role)) {
      return;
    }
    throw new ForbiddenException('Creator economy actions stay on the signed-in account.');
  }
}

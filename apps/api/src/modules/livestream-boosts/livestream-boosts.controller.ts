import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LivestreamBoostService } from './livestream-boost.service';

@UseGuards(JwtAuthGuard)
@Controller('livestream-boosts')
export class LivestreamBoostsController {
  constructor(private readonly boosts: LivestreamBoostService) {}

  @Post()
  send(@Body() body: any, @CurrentUser() user: RequestUser) {
    return this.boosts.sendBoost({
      senderId: user.id as string,
      recipientId: body?.recipientId,
      roomId: body?.roomId,
      currency: body?.currency,
      amount: Number(body?.amount),
      boostType: body?.boostType,
      reference: body?.reference || body?.idempotencyKey,
      surface: body?.surface,
    });
  }

  @Get('rooms/:roomId')
  listRoom(@Param('roomId') roomId: string) {
    return this.boosts.listRoomBoosts(roomId);
  }
}

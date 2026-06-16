import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RoomAccessService, ROOM_ACCESS_TYPES } from '../room-access.service';

@Controller('rooms/:roomId/access')
export class RoomAccessController {
  constructor(private readonly access: RoomAccessService) {}

  @Get('types')
  listTypes() {
    return { accessTypes: ROOM_ACCESS_TYPES };
  }

  @UseGuards(JwtAuthGuard)
  @Post('purchase')
  async purchase(
    @Param('roomId') roomId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    await this.access.grantPurchase({
      roomId,
      userId: currentUser?.id as string,
      reference: body?.reference || body?.idempotencyKey,
      amountNgn: body?.amountNgn !== undefined ? Number(body.amountNgn) : undefined,
      actorId: currentUser?.id,
    });
    return { roomId, userId: currentUser?.id, granted: 'purchase' };
  }

  @UseGuards(JwtAuthGuard)
  @Post('invite')
  async invite(
    @Param('roomId') roomId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    await this.access.grantInvite({
      roomId,
      userId: body?.userId,
      invitedBy: currentUser?.id as string,
    });
    return { roomId, userId: body?.userId, granted: 'invite' };
  }
}

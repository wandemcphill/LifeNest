import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RoomService } from '../room.service';
import { RoomAccessService, ROOM_ACCESS_TYPES } from '../room-access.service';

@Controller('rooms/:roomId/access')
export class RoomAccessController {
  constructor(
    private readonly access: RoomAccessService,
    private readonly rooms: RoomService,
  ) {}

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
    // Price + host are resolved SERVER-SIDE from the room — never trust a
    // client-supplied amount (a buyer could otherwise set their own price).
    const info = await this.rooms.getRoomAccessInfo(roomId);
    if (info.accessType !== 'ONE_TIME') {
      throw new BadRequestException('This room is not sold as a one-time purchase.');
    }
    await this.access.grantPurchase({
      roomId,
      userId: currentUser?.id as string,
      hostId: info.hostId,
      reference: body?.reference || body?.idempotencyKey,
      amountNgn: info.accessPriceNgn,
      actorId: currentUser?.id,
    });
    return {
      roomId,
      userId: currentUser?.id,
      granted: 'purchase',
      amountNgn: info.accessPriceNgn,
    };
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

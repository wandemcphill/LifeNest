import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LivestreamGiftService } from './livestream-gift.service';

@UseGuards(JwtAuthGuard)
@Controller('livestream-gifts')
export class LivestreamGiftsController {
  constructor(private readonly gifts: LivestreamGiftService) {}

  @Post()
  send(@Body() body: any, @CurrentUser() user: RequestUser) {
    return this.gifts.sendGift({
      senderId: user.id as string,
      recipientId: body?.recipientId,
      roomId: body?.roomId,
      currency: body?.currency,
      amount: Number(body?.amount),
      giftType: body?.giftType,
      reference: body?.reference || body?.idempotencyKey,
      surface: body?.surface,
    });
  }

  @Get('rooms/:roomId')
  listRoom(@Param('roomId') roomId: string) {
    return this.gifts.listRoomGifts(roomId);
  }
}

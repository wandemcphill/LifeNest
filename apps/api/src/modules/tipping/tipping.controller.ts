import { Body, Controller, Headers, Post } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { SendAppreciationInput, TippingService } from './tipping.service';

@Controller('tipping')
export class TippingController {
  constructor(private readonly tipping: TippingService) {}

  @Post('appreciations')
  sendAppreciation(
    @Body() body: SendAppreciationInput,
    @Headers('idempotency-key') idempotencyKey?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.tipping.sendAppreciation({
      ...(body || {}),
      idempotencyKey: idempotencyKey?.trim() || body?.idempotencyKey,
      senderId: currentUser?.id,
      senderRole: currentUser?.role,
    });
  }
}

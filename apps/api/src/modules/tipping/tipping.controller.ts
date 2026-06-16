import { Body, Controller, Get, Headers, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SendAppreciationInput, TippingService } from './tipping.service';
import { TIP_TARGET_TYPES } from './tip-target-type';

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

  @Get('target-types')
  listTargetTypes() {
    return { targetTypes: TIP_TARGET_TYPES };
  }

  @Get('commission')
  getCommission() {
    return { tipCommissionPercent: this.tipping.getCommissionPercent() };
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Post('commission')
  setCommission(@Body() body: any) {
    return { tipCommissionPercent: this.tipping.setCommissionPercent(Number(body?.percent)) };
  }
}

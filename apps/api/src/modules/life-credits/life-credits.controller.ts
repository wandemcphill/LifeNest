import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequireFeature } from '../feature-flags/feature-flag.decorator';
import { FeatureFlagsGuard } from '../feature-flags/feature-flags.guard';
import {
  LifeCreditReason,
  LifeCreditRedemption,
  LifeCreditsService,
} from './life-credits.service';

@UseGuards(JwtAuthGuard, FeatureFlagsGuard)
@RequireFeature('life_credits')
@Controller('life-credits')
export class LifeCreditsController {
  constructor(private readonly credits: LifeCreditsService) {}

  @Get('balance')
  balance(@CurrentUser() actor: RequestUser) {
    return { userId: actor.id, balance: this.credits.getBalance(actor.id) };
  }

  @Get()
  list(@CurrentUser() actor: RequestUser) {
    return this.credits.listEntries(actor.id);
  }

  // Earning is system/admin-attributed (triggered by a completed health action),
  // never a user self-award.
  @Post('earn')
  earn(
    @Body() body: { userId?: string; reason: LifeCreditReason; reference: string },
    @CurrentUser() actor: RequestUser,
  ) {
    if (!canManageSecurity(actor?.role)) {
      throw new ForbiddenException('Only the system can award Life Credits.');
    }
    if (!body?.reference) {
      throw new BadRequestException('An idempotency reference is required.');
    }
    return this.credits.earn({
      userId: body.userId ?? actor.id,
      reason: body.reason,
      reference: body.reference,
    });
  }

  @Post('redeem')
  redeem(
    @Body()
    body: { redemption: LifeCreditRedemption; amount: number; reference: string },
    @CurrentUser() actor: RequestUser,
  ) {
    if (!body?.reference) {
      throw new BadRequestException('An idempotency reference is required.');
    }
    return this.credits.redeem({
      userId: actor.id,
      redemption: body.redemption,
      amount: Number(body.amount),
      reference: body.reference,
    });
  }
}

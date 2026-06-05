import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  NestPulseCreditInput,
  NestPulseService,
  NestPulseVisibilityActionInput,
} from './nestpulse.service';

@Controller('nestpulse')
export class NestPulseController {
  constructor(private readonly nestPulse: NestPulseService) {}

  @Get('policy')
  policy() {
    return this.nestPulse.getPolicy();
  }

  @Get('accounts/:accountId/balance')
  balance(@Param('accountId') accountId: string) {
    return this.nestPulse.getCoinBalance(accountId);
  }

  @Post('accounts/:accountId/credits')
  credit(
    @Param('accountId') accountId: string,
    @Body() body: NestPulseCreditInput = {},
  ) {
    return this.nestPulse.creditCoins(accountId, body);
  }

  @Get('accounts/:accountId/ledger')
  coinLedger(
    @Param('accountId') accountId: string,
    @Query('limit') limit?: string,
  ) {
    return this.nestPulse.listCoinLedger({ accountId, limit });
  }

  @Get('actions')
  actions(
    @Query('accountId') accountId?: string,
    @Query('actorId') actorId?: string,
    @Query('reelId') reelId?: string,
    @Query('action') action?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.nestPulse.listActionLedger({
      accountId,
      actorId,
      reelId,
      action,
      status,
      limit,
    });
  }

  @Get('actions/:actionId')
  action(@Param('actionId') actionId: string) {
    return this.nestPulse.getAction(actionId);
  }

  @Get('reels/:reelId/visibility')
  visibility(@Param('reelId') reelId: string) {
    return this.nestPulse.getVisibility(reelId);
  }

  @Post('reels/:reelId/actions')
  recordAction(
    @Param('reelId') reelId: string,
    @Body() body: NestPulseVisibilityActionInput = {},
  ) {
    return this.nestPulse.recordVisibilityAction(reelId, body);
  }
}

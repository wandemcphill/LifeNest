import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CoinConversionService } from './coin-conversion.service';
import { CoinLedgerService } from './coin-ledger.service';
import { CoinPurchaseService } from './coin-purchase.service';
import { CoinTippingService } from './coin-tipping.service';

@Controller('coins')
export class CoinsController {
  constructor(
    private readonly purchases: CoinPurchaseService,
    private readonly ledger: CoinLedgerService,
    private readonly conversions: CoinConversionService,
    private readonly coinTips: CoinTippingService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post('tips')
  async sendCoinTip(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.coinTips.sendCoinTip({
      senderId: currentUser?.id as string,
      recipientId: body?.recipientId,
      coins: Number(body?.coins),
      targetType: body?.targetType,
      contentId: body?.contentId,
      reference: body?.reference || body?.idempotencyKey,
      idempotencyKey: body?.idempotencyKey,
      note: body?.note,
    });
  }

  @Public()
  @Get('packages')
  listPackages() {
    return this.purchases.listPackages();
  }

  @UseGuards(JwtAuthGuard)
  @Get('balance')
  getBalance(@CurrentUser() currentUser?: RequestUser) {
    return this.ledger.getBalance(currentUser?.id as string);
  }

  @UseGuards(JwtAuthGuard)
  @Get('purchases')
  listPurchases(@CurrentUser() currentUser?: RequestUser) {
    return this.purchases.listPurchases(currentUser?.id as string);
  }

  @UseGuards(JwtAuthGuard)
  @Post('purchases')
  async initiatePurchase(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.purchases.initiatePurchase({
      userId: currentUser?.id as string,
      coins: Number(body?.coins),
      provider: body?.provider,
      email: body?.email,
      callbackUrl: body?.callbackUrl,
      reference: body?.reference || body?.idempotencyKey,
      metadata: body?.metadata,
    });
  }

  @Public()
  @Get('conversions/quote')
  quoteConversion(@Query('coins') coins?: string) {
    return this.conversions.quote(Number(coins));
  }

  @UseGuards(JwtAuthGuard)
  @Get('conversions')
  listConversions(@CurrentUser() currentUser?: RequestUser) {
    return this.conversions.listConversions(currentUser?.id as string);
  }

  @UseGuards(JwtAuthGuard)
  @Post('conversions')
  async convert(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.conversions.convert({
      userId: currentUser?.id as string,
      coins: Number(body?.coins),
      reference: body?.reference || body?.idempotencyKey,
      metadata: body?.metadata,
    });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('conversions/config')
  getConversionConfig() {
    return this.conversions.getConfig();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Post('conversions/config')
  updateConversionConfig(@Body() body: any) {
    return this.conversions.setConfig({
      ...(body?.rate !== undefined ? { rate: Number(body.rate) } : {}),
      ...(body?.feePercent !== undefined ? { feePercent: Number(body.feePercent) } : {}),
    });
  }
}

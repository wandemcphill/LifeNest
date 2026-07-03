import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../../common/auth/roles';
import { ProtectedAction } from '../../../common/decorators/protected-action.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ResourceOwnerGuard } from '../../../common/guards/resource-owner.guard';
import { PilotFreezeCheck } from '../../healthcare-marketplace-ops/healthcare-pilot-freeze.decorator';
import { WalletAccountType, WalletService } from '../wallet.service';

@UseGuards(ResourceOwnerGuard)
@Controller('wallets')
export class WalletController {
  constructor(private readonly wallets: WalletService) {}

  @Get('ledger-integrity')
  @Roles('admin', 'moderator')
  verifyLedgerIntegrity() {
    return this.wallets.verifyLedgerIntegrity();
  }

  @Get('ledger-reconciliation')
  reconcileLedgerBalances(
    @Query('accountId') accountId?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertAccountScope(accountId, currentUser);
    return this.wallets.reconcileLedgerBalances(accountId, currentUser?.id);
  }

  @Post('settlements')
  @Roles('admin', 'moderator')
  settlePayment(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.wallets.settlePayment({
      ...body,
      actorId: currentUser?.id,
    });
  }

  @Post('settlements/subscriptions')
  @Roles('admin', 'moderator')
  settleSubscription(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.wallets.settleSubscription({
      ...body,
      actorId: currentUser?.id,
    });
  }

  @Post('settlements/room-rentals')
  @Roles('admin', 'moderator')
  settleRoomRental(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.wallets.settleRoomRental({
      ...body,
      actorId: currentUser?.id,
    });
  }

  @Get('payouts')
  listPayouts(
    @Query('accountId') accountId?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const scopedAccountId = this.scopedAccountId(accountId, currentUser);
    return this.wallets.listPayouts(scopedAccountId);
  }

  @Post('payouts')
  @ProtectedAction({ purpose: 'wallet_payout' })
  @PilotFreezeCheck('freeze_payouts')
  requestPayout(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const reference = this.requiredIdempotencyKey(body, 'Wallet payout requests require reference or idempotencyKey.');
    return this.wallets.requestPayout({
      ...body,
      accountId: this.scopedAccountId(body?.accountId, currentUser),
      actorId: currentUser?.id,
      reference,
    });
  }

  @Get('payouts/:payoutId')
  getPayout(
    @Param('payoutId') payoutId: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const payout = this.wallets.getPayout(payoutId);

    if (payout) {
      this.assertAccountScope(payout.accountId, currentUser);
    }

    return payout;
  }

  @Post('payouts/:payoutId/transitions')
  @Roles('admin', 'moderator')
  @PilotFreezeCheck('freeze_payouts')
  transitionPayout(
    @Param('payoutId') payoutId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.wallets.transitionPayout({
      ...body,
      payoutId,
      actorId: currentUser?.id,
    });
  }

  @Get(':accountId')
  getWallet(
    @Param('accountId') accountId: string,
    @Query('accountType') accountType: WalletAccountType = 'customer',
  ) {
    return this.wallets.getWallet(accountId, accountType);
  }

  @Get(':accountId/ledger')
  getLedger(@Param('accountId') accountId: string) {
    return this.wallets.getLedger(accountId);
  }

  @Post(':accountId/credits')
  @Roles('admin', 'moderator')
  credit(
    @Param('accountId') accountId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.wallets.recordCredit({
      accountId,
      amount: Number(body.amount),
      reason: body.reason,
      reference: this.requiredIdempotencyKey(body, 'Manual wallet credits require reference or idempotencyKey.'),
      actorId: currentUser?.id,
      metadata: {
        ...(body.metadata || {}),
        actorId: currentUser?.id,
      },
    });
  }

  @Post(':accountId/withdrawals')
  @ProtectedAction({ purpose: 'wallet_withdrawal' })
  @PilotFreezeCheck('freeze_payouts')
  withdraw(
    @Param('accountId') accountId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.wallets.withdraw(
      accountId,
      Number(body.amount),
      currentUser?.id,
      this.requiredIdempotencyKey(body, 'Wallet withdrawals require reference or idempotencyKey.'),
      this.walletAccountTypeForRole(currentUser?.role),
    );
  }

  private walletAccountTypeForRole(role?: string): WalletAccountType {
    switch (role) {
      case 'creator':
        return 'creator';
      case 'doctor':
      case 'pharmacist':
      case 'hospital':
      case 'laboratory':
        return 'professional';
      default:
        return 'customer';
    }
  }

  private requiredIdempotencyKey(body: any, message: string): string {
    const candidate = body?.idempotencyKey || body?.reference;
    if (typeof candidate !== 'string' || !candidate.trim()) {
      throw new BadRequestException(message);
    }

    return candidate.trim();
  }

  private scopedAccountId(
    requestedAccountId: string | undefined,
    currentUser?: RequestUser,
  ) {
    if (canManageSecurity(currentUser?.role)) {
      return requestedAccountId;
    }

    if (!currentUser?.id) {
      throw new ForbiddenException('Wallet access requires a signed-in user.');
    }

    if (requestedAccountId && requestedAccountId !== currentUser.id) {
      throw new ForbiddenException('You do not have access to this wallet resource.');
    }

    return currentUser.id;
  }

  private assertAccountScope(
    accountId: string | undefined,
    currentUser?: RequestUser,
  ) {
    if (canManageSecurity(currentUser?.role)) {
      return;
    }

    if (accountId && accountId === currentUser?.id) {
      return;
    }

    throw new ForbiddenException('You do not have access to this wallet resource.');
  }
}

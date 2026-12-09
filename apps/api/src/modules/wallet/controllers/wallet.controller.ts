import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../../common/auth/current-user.decorator';
import { canAdministerPlatform } from '../../../common/auth/roles';
import { ProtectedAction } from '../../../common/decorators/protected-action.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ResourceOwner } from '../../../common/decorators/resource-owner.decorator';
import { ResourceOwnerGuard } from '../../../common/guards/resource-owner.guard';
import { PilotFreezeCheck } from '../../healthcare-marketplace-ops/healthcare-pilot-freeze.decorator';
import { assertTransferConfigured, executeProviderTransfer } from '../../payments/provider-transfer';
import { WalletAccountType, WalletService } from '../wallet.service';
import {
  WalletCreditDto,
  WalletPayoutDto,
  WalletPayoutTransitionDto,
  WalletSettlementDto,
  WalletWithdrawalDto,
} from '../dto/wallet-command.dto';

@UseGuards(ResourceOwnerGuard)
@Controller('wallets')
export class WalletController {
  constructor(private readonly wallets: WalletService) {}

  @Get('ledger-integrity')
  @Roles('admin')
  @ResourceOwner({ skip: true })
  verifyLedgerIntegrity() {
    return this.wallets.verifyLedgerIntegrity();
  }

  @Get('ledger-reconciliation')
  @ResourceOwner({ skip: true })
  reconcileLedgerBalances(
    @Query('accountId') accountId?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertAccountScope(accountId, currentUser);
    return this.wallets.reconcileLedgerBalances(accountId, currentUser?.id);
  }

  @Post('settlements')
  @Roles('admin')
  @ResourceOwner({ skip: true })
  settlePayment(@Body() body: WalletSettlementDto, @CurrentUser() currentUser?: RequestUser) {
    return this.wallets.settlePayment({
      ...body,
      actorId: currentUser?.id,
    } as any);
  }

  @Post('settlements/subscriptions')
  @Roles('admin')
  @ResourceOwner({ skip: true })
  settleSubscription(@Body() body: WalletSettlementDto, @CurrentUser() currentUser?: RequestUser) {
    return this.wallets.settleSubscription({
      ...body,
      actorId: currentUser?.id,
    } as any);
  }

  @Post('settlements/room-rentals')
  @Roles('admin')
  @ResourceOwner({ skip: true })
  settleRoomRental(@Body() body: WalletSettlementDto, @CurrentUser() currentUser?: RequestUser) {
    return this.wallets.settleRoomRental({
      ...body,
      actorId: currentUser?.id,
    } as any);
  }

  @Get('payouts')
  @ResourceOwner({ skip: true })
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
  @ResourceOwner({ skip: true })
  requestPayout(@Body() body: WalletPayoutDto, @CurrentUser() currentUser?: RequestUser) {
    const reference = this.requiredIdempotencyKey(body, 'Wallet payout requests require reference or idempotencyKey.');
    return this.wallets.requestPayout({
      ...body,
      accountId: this.scopedAccountId(body?.accountId, currentUser),
      actorId: currentUser?.id,
      reference,
    } as any);
  }

  @Get('payouts/:payoutId')
  @ResourceOwner({ skip: true })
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
  @Roles('admin')
  @PilotFreezeCheck('freeze_payouts')
  @ResourceOwner({ skip: true })
  transitionPayout(
    @Param('payoutId') payoutId: string,
    @Body() body: WalletPayoutTransitionDto,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.wallets.transitionPayout({
      ...body,
      payoutId,
      actorId: currentUser?.id,
    } as any);
  }

  @Get(':accountId')
  getWallet(
    @Param('accountId') accountId: string,
    @Query('accountType') accountType: WalletAccountType = 'customer',
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertAccountScope(accountId, currentUser);
    return this.wallets.getWallet(accountId, accountType);
  }

  @Get(':accountId/ledger')
  getLedger(@Param('accountId') accountId: string, @CurrentUser() currentUser?: RequestUser) {
    this.assertAccountScope(accountId, currentUser);
    return this.wallets.getLedger(accountId);
  }

  @Post(':accountId/credits')
  @Roles('admin')
  credit(
    @Param('accountId') accountId: string,
    @Body() body: WalletCreditDto,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.wallets.recordCredit({
      accountId,
      amount: Number(body.amount),
      reason: body.reason as any,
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
  async withdraw(
    @Param('accountId') accountId: string,
    @Body() body: WalletWithdrawalDto,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const reference = this.requiredIdempotencyKey(body, 'Wallet withdrawals require reference or idempotencyKey.');
    const provider = body.provider === 'paystack' || body.provider === 'korapay' ? body.provider : undefined;
    if (body.provider && !provider) {
      throw new BadRequestException('Withdrawal provider must be paystack or korapay.');
    }
    if (provider) {
      const accountNumber = `${body.accountNumber || ''}`.trim();
      const bankCode = `${body.bankCode || ''}`.trim();
      const accountName = `${body.accountName || ''}`.trim();
      if (!accountNumber || !bankCode || !accountName) {
        throw new BadRequestException('A provider transfer needs account number, bank code, and account name.');
      }
      assertTransferConfigured(provider);
      const result = await this.wallets.withdraw(accountId, Number(body.amount), currentUser?.id, reference);
      if (result && typeof result === 'object' && 'success' in result && result.success === false) {
        return result;
      }
      const transfer = await executeProviderTransfer({
        provider,
        amount: Number(body.amount),
        reference,
        accountNumber,
        bankCode,
        accountName,
        reason: 'LifeNest wallet withdrawal',
      });
      return {
        ...result,
        success: transfer.sent,
        providerTransfer: transfer,
      };
    }
    return this.wallets.withdraw(accountId, Number(body.amount), currentUser?.id, reference);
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
    if (canAdministerPlatform(currentUser?.role)) {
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
    if (canAdministerPlatform(currentUser?.role)) {
      return;
    }

    if (accountId && accountId === currentUser?.id) {
      return;
    }

    throw new ForbiddenException('You do not have access to this wallet resource.');
  }
}

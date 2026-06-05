import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { ProtectedAction } from '../../common/decorators/protected-action.decorator';
import { PilotFreezeCheck } from '../healthcare-marketplace-ops/healthcare-pilot-freeze.decorator';
import { Roles } from '../auth/guards/roles.decorator';
import {
  EscrowDisputeStatus,
  EscrowTransactionStatus,
  ProtectedTransactionEntityType,
  ProtectedTransactionsService,
  TransactionProtectionPolicyScope,
} from './protected-transactions.service';

@Controller('protected-transactions')
export class ProtectedTransactionsController {
  constructor(private readonly protectedTransactions: ProtectedTransactionsService) {}

  @Post('quote')
  quote(@Body() body: any) {
    return this.protectedTransactions.quote({
      ...body,
      amount: Number(body?.amount),
    });
  }

  @Post('checkout')
  checkout(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.protectedTransactions.checkout({
      ...body,
      buyerId: currentUser?.id || body?.buyerId,
      amount: Number(body?.amount),
      autoReleaseHours:
        body?.autoReleaseHours === undefined ? undefined : Number(body.autoReleaseHours),
      paymentExpiresMinutes:
        body?.paymentExpiresMinutes === undefined
          ? undefined
          : Number(body.paymentExpiresMinutes),
    });
  }

  @Get()
  list(@Query('status') status?: EscrowTransactionStatus, @CurrentUser() currentUser?: RequestUser) {
    return this.protectedTransactions.listTransactions({
      status,
      actorId: currentUser?.id,
      actorRole: currentUser?.role,
    });
  }

  @Get('fee-tiers')
  listFeeTiers() {
    return this.protectedTransactions.listFeeTiers();
  }

  @Roles('admin', 'moderator')
  @Post('fee-tiers')
  configureFeeTiers(@Body('tiers') tiers: any[] = []) {
    return this.protectedTransactions.configureFeeTiers(
      tiers.map((tier) => ({
        ...tier,
        minAmount: Number(tier.minAmount),
        maxAmount: tier.maxAmount === undefined ? undefined : Number(tier.maxAmount),
        feeAmount: Number(tier.feeAmount),
      })),
    );
  }

  @Get('policies')
  listPolicies() {
    return this.protectedTransactions.listPolicies();
  }

  @Roles('admin', 'moderator')
  @Post('policies')
  upsertPolicy(@Body() body: any) {
    return this.protectedTransactions.upsertPolicy({
      scope: body.scope as TransactionProtectionPolicyScope,
      scopeId: body.scopeId,
      mode: body.mode,
      metadata: body.metadata,
    });
  }

  @Roles('admin', 'moderator')
  @Post('timeouts/run')
  @PilotFreezeCheck('freeze_escrow_release')
  runTimeouts(@Body('now') now?: string) {
    return this.protectedTransactions.runTimeouts(now);
  }

  @Roles('admin', 'moderator')
  @Post('reconciliation-reports')
  createReconciliationReport(@Body() body: any = {}) {
    return this.protectedTransactions.createReconciliationReport(body);
  }

  @Roles('admin', 'moderator')
  @Get('reconciliation-reports')
  listReconciliationReports() {
    return this.protectedTransactions.listReconciliationReports();
  }

  @Roles('admin', 'moderator')
  @Get('reconciliation-reports/:reportId')
  getReconciliationReport(@Param('reportId') reportId: string) {
    return this.protectedTransactions.getReconciliationReport(reportId);
  }

  @Roles('admin', 'moderator')
  @Get('disputes')
  listDisputes(@Query('status') status?: EscrowDisputeStatus) {
    return this.protectedTransactions.listDisputes(status);
  }

  @Get('trust-signals')
  trustSignals(
    @Query('entityType') entityType: ProtectedTransactionEntityType,
    @Query('entityId') entityId: string,
  ) {
    return this.protectedTransactions.signalsFor(entityType, entityId);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    return this.protectedTransactions.getTransaction(id, currentUser?.id, currentUser?.role);
  }

  @Post(':id/release-challenges')
  @PilotFreezeCheck('freeze_escrow_release')
  createReleaseChallenge(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.protectedTransactions.createReleaseChallenge(id, {
      ...body,
      actorId: currentUser?.id || body.actorId,
      actorRole: currentUser?.role,
    });
  }

  @Post(':id/release')
  @ProtectedAction({ purpose: 'escrow_release' })
  @PilotFreezeCheck('freeze_escrow_release')
  release(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.protectedTransactions.release(id, {
      ...body,
      actorId: currentUser?.id || body.actorId,
      actorRole: currentUser?.role,
    });
  }

  @Post(':id/disputes')
  openDispute(
    @Param('id') id: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.protectedTransactions.openDispute(id, {
      ...body,
      openedById: currentUser?.id || body.openedById,
    });
  }

  @Post('disputes/:disputeId/evidence')
  createEvidenceUploadIntent(
    @Param('disputeId') disputeId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.protectedTransactions.createEvidenceUploadIntent(disputeId, {
      ...body,
      submittedById: currentUser?.id || body.submittedById,
      actorRole: currentUser?.role,
    });
  }

  @Roles('admin', 'moderator')
  @Post('disputes/:disputeId/transitions')
  transitionDispute(
    @Param('disputeId') disputeId: string,
    @Body() body: any = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.protectedTransactions.transitionDispute(disputeId, {
      ...body,
      actorId: currentUser?.id || body.actorId,
      actorRole: currentUser?.role,
    });
  }
}

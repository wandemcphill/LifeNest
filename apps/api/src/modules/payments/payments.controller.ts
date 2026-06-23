import { Body, Controller, ForbiddenException, Get, Headers, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity, hasAnyRole } from '../../common/auth/roles';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PaymentProviderName, PaymentService, PaymentStatus, PaymentTransaction } from './payment.service';
import { PayoutService } from './payout.service';
import { PlatformPayoutService } from './platform-payout.service';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentService,
    private readonly payouts: PayoutService,
    private readonly platformPayouts: PlatformPayoutService,
  ) {}

  @Post('intents')
  async initializePayment(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const metadata = {
      ...(body?.metadata || {}),
      ...(currentUser?.id ? { userId: currentUser.id } : {}),
    };

    return this.payments.initializePaymentProviderBacked({
      ...(body || {}),
      metadata,
    });
  }

  @Get('providers/status')
  getProviderStatus() {
    return this.payments.getProviderStatus();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('providers/config')
  getProviderConfig() {
    return this.payments.getProviderConfig();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Post('providers/config')
  updateProviderConfig(@Body() body: any) {
    return this.payments.updateProviderConfig({
      ...(typeof body?.paystackEnabled === 'boolean' ? { paystackEnabled: body.paystackEnabled } : {}),
      ...(typeof body?.korapayEnabled === 'boolean' ? { korapayEnabled: body.korapayEnabled } : {}),
      ...(body?.defaultProvider ? { defaultProvider: body.defaultProvider } : {}),
      ...(typeof body?.autoFailover === 'boolean' ? { autoFailover: body.autoFailover } : {}),
    });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'moderator')
  @Get('transactions')
  listTransactions(
    @Query('provider') provider?: PaymentProviderName,
    @Query('status') status?: PaymentStatus,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.payments.listTransactions({ provider, status, from, to });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'moderator')
  @Get('webhook-receipts')
  listWebhookReceipts(@Query('provider') provider?: PaymentProviderName) {
    return this.payments.listWebhookReceipts(provider);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'moderator')
  @Get('webhook-receipts/summary')
  summarizeWebhookReceipts(@Query('provider') provider?: PaymentProviderName) {
    return this.payments.summarizeWebhookReceipts(provider);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'moderator')
  @Get('webhook-receipts/idempotency/:provider/:eventId')
  getWebhookIdempotencyStatus(
    @Param('provider') provider: PaymentProviderName,
    @Param('eventId') eventId: string,
  ) {
    return this.payments.getWebhookIdempotencyStatus(provider, eventId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'moderator')
  @Post('reconciliation-reports')
  createReconciliationReport(@Body() body: any) {
    return this.payments.createReconciliationReport(body || {});
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'moderator')
  @Get('reconciliation-reports')
  listReconciliationReports() {
    return this.payments.listReconciliationReports();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'moderator')
  @Get('reconciliation-reports/:reportId')
  getReconciliationReport(@Param('reportId') reportId: string) {
    return this.payments.getReconciliationReport(reportId);
  }

  @Get(':reference')
  getTransaction(
    @Param('reference') reference: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const transaction = this.payments.getTransaction(reference);
    this.assertCanAccessTransaction(transaction, currentUser);
    return transaction;
  }

  @Public()
  @Post('webhooks/:provider')
  async processWebhook(
    @Param('provider') provider: any,
    @Body() body: any,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() request: any,
  ) {
    const event = this.webhookEvent(body);

    if (this.isTransferEvent(event)) {
      return this.payouts.handlePayoutWebhook({
        provider,
        eventId: body.eventId || body.id || body.data?.id || body.data?.reference,
        payoutId: body.data?.metadata?.payoutId,
        reference: body.data?.reference || body.reference || body.data?.merchant_reference,
        status: this.webhookStatus(body) || '',
        providerReference: body.data?.transfer_code || body.data?.reference,
        failureReason: body.data?.message || body.data?.failure_reason,
      });
    }

    const result = await this.payments.processWebhook({
      provider,
      requestId: request?.requestId,
      eventId: body.eventId || body.id || body.reference || body.data?.id || body.data?.reference,
      event,
      reference: this.webhookReference(body, event),
      status: this.webhookStatus(body),
      payload: body,
      rawPayload: request.rawBody,
      headers,
    });

    if (result.reason === 'invalid_signature') {
      throw new ForbiddenException('Invalid payment webhook signature.');
    }

    return result;
  }

  @UseGuards(JwtAuthGuard)
  @Post('payouts/execute')
  async executePayout(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Authentication required to execute a payout');
    }

    // Authorize by identity, not static role: any authenticated earner may
    // withdraw from their OWN wallet (their role string is irrelevant and is
    // never elevated past 'user' on verification). Only admins may target
    // another account or a non-user account type (e.g. platform sweeps).
    const isAdmin = hasAnyRole(currentUser.role, ['admin']);
    const requestedAccountId = body?.accountId || currentUser.id;
    if (!isAdmin && requestedAccountId !== currentUser.id) {
      throw new ForbiddenException('You can only execute payouts for your own account');
    }
    const requestedAccountType = body?.accountType;
    if (!isAdmin && requestedAccountType === 'platform') {
      throw new ForbiddenException('Platform payouts require an administrator');
    }

    return this.payouts.executePayout({
      accountId: requestedAccountId,
      accountType: requestedAccountType,
      amount: Number(body?.amount),
      currency: body?.currency,
      reference: body?.reference || body?.idempotencyKey,
      provider: body?.provider,
      actorId: currentUser?.id,
      destination: {
        accountNumber: body?.destination?.accountNumber,
        bankCode: body?.destination?.bankCode,
        accountName: body?.destination?.accountName,
        recipientCode: body?.destination?.recipientCode,
        email: body?.destination?.email,
        narration: body?.destination?.narration,
      },
      metadata: body?.metadata,
    });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Post('payouts/:payoutId/retry')
  async retryPayout(@Param('payoutId') payoutId: string, @CurrentUser() currentUser?: RequestUser) {
    return this.payouts.retryPayout(payoutId, currentUser?.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Post('platform-payouts')
  async withdrawPlatformFees(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.platformPayouts.withdraw({
      amount: Number(body?.amount),
      currency: body?.currency,
      provider: body?.provider,
      reference: body?.reference || body?.idempotencyKey,
      adminId: currentUser?.id as string,
      destination: {
        accountNumber: body?.destination?.accountNumber,
        bankCode: body?.destination?.bankCode,
        accountName: body?.destination?.accountName,
        recipientCode: body?.destination?.recipientCode,
        email: body?.destination?.email,
        narration: body?.destination?.narration,
      },
      metadata: body?.metadata,
    });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('platform-payouts')
  listPlatformPayouts() {
    return this.platformPayouts.listPlatformPayouts();
  }

  @Post('split-preview')
  splitPreview(@Body() body: any) {
    return this.payments.calculateSplit(Number(body.amount));
  }

  private assertCanAccessTransaction(
    transaction: PaymentTransaction | undefined,
    currentUser?: RequestUser,
  ) {
    if (!transaction || canManageSecurity(currentUser?.role)) {
      return;
    }

    const ownerId = this.transactionOwnerId(transaction);
    if (ownerId && ownerId === currentUser?.id) {
      return;
    }

    throw new ForbiddenException('You do not have access to this payment transaction.');
  }

  private transactionOwnerId(transaction: PaymentTransaction): string | undefined {
    const userId = transaction.metadata?.userId;
    return typeof userId === 'string' && userId.trim() ? userId : undefined;
  }

  private isTransferEvent(event?: string): boolean {
    const normalized = `${event || ''}`.toLowerCase();
    return normalized.includes('transfer') || normalized.includes('disburse') || normalized.includes('payout');
  }

  private webhookEvent(body: any): string {
    return body?.event || body?.data?.event || body?.status || body?.data?.status || 'unknown';
  }

  private webhookStatus(body: any): string | undefined {
    return (
      body?.status ||
      body?.transaction_status ||
      body?.data?.status ||
      body?.data?.transaction_status
    );
  }

  private webhookReference(body: any, event?: string): string | undefined {
    const normalizedEvent = `${event || ''}`.toLowerCase();
    if (
      normalizedEvent.includes('refund') ||
      normalizedEvent.includes('revers') ||
      normalizedEvent.includes('chargeback') ||
      normalizedEvent.includes('dispute')
    ) {
      return (
        body?.payment_reference ||
        body?.transaction_reference ||
        body?.data?.payment_reference ||
        body?.data?.transaction_reference ||
        body?.data?.payment?.reference ||
        body?.data?.transaction?.reference ||
        body?.reference ||
        body?.data?.reference
      );
    }

    return (
      body?.reference ||
      body?.transaction_reference ||
      body?.payment_reference ||
      body?.data?.reference ||
      body?.data?.transaction_reference ||
      body?.data?.payment_reference ||
      body?.data?.transaction?.reference
    );
  }
}

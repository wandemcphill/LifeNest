import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, NotFoundException, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canAdministerPlatform } from '../../common/auth/roles';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PaymentProviderName, PaymentService, PaymentStatus, PaymentTransaction, RefundStatus } from './payment.service';
import { InitializePaymentDto } from './dto/initialize-payment.dto';
import { InitiateRefundDto } from './dto/initiate-refund.dto';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentService) {}

  @Post('intents')
  async initializePayment(@Body() body: InitializePaymentDto, @CurrentUser() currentUser?: RequestUser) {
    const metadata = {
      ...(body?.metadata || {}),
      ...(currentUser?.id ? { userId: currentUser.id } : {}),
    };

    const email = `${body?.email || currentUser?.email || ''}`.trim();
    return this.payments.initializePaymentProviderBacked({
      ...(body || {}),
      ...(email ? { email } : {}),
      metadata,
    } as any);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('transactions')
  async listTransactions(
    @Query('provider') provider?: PaymentProviderName,
    @Query('status') status?: PaymentStatus,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.payments.listTransactionsResolved({ provider, status, from, to });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('webhook-receipts')
  listWebhookReceipts(@Query('provider') provider?: PaymentProviderName) {
    return this.payments.listWebhookReceipts(provider);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('webhook-receipts/summary')
  summarizeWebhookReceipts(@Query('provider') provider?: PaymentProviderName) {
    return this.payments.summarizeWebhookReceipts(provider);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('webhook-receipts/idempotency/:provider/:eventId')
  getWebhookIdempotencyStatus(
    @Param('provider') provider: PaymentProviderName,
    @Param('eventId') eventId: string,
  ) {
    return this.payments.getWebhookIdempotencyStatus(provider, eventId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Post('reconciliation-reports')
  createReconciliationReport(@Body() body: any) {
    return this.payments.createReconciliationReport(body || {});
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('reconciliation-reports')
  listReconciliationReports() {
    return this.payments.listReconciliationReports();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('reconciliation-reports/:reportId')
  getReconciliationReport(@Param('reportId') reportId: string) {
    return this.payments.getReconciliationReport(reportId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Post('refunds')
  async initiateRefund(@Body() body: InitiateRefundDto, @CurrentUser() currentUser?: RequestUser) {
    if (!canAdministerPlatform(currentUser?.role)) {
      throw new ForbiddenException('Administrator access is required for refunds.');
    }
    if (!`${body?.paymentReference || ''}`.trim() || !`${body?.idempotencyKey || ''}`.trim()) {
      throw new BadRequestException('paymentReference and idempotencyKey are required.');
    }
    if (body.amount != null && !(Number.isFinite(body.amount) && body.amount > 0)) {
      throw new BadRequestException('amount must be a positive number when provided.');
    }
    // Never trust caller-supplied requestedByUserId; identity comes from the JWT principal only.
    const refund = await this.payments.initiateRefund({
      paymentReference: body.paymentReference,
      idempotencyKey: body.idempotencyKey,
      amount: body.amount,
      reason: body.reason,
      requestedByUserId: currentUser?.id,
      metadata: body.metadata,
    });
    return this.sanitizeRefund(refund);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('refunds')
  listRefunds(
    @Query('paymentReference') paymentReference?: string,
    @Query('provider') provider?: PaymentProviderName,
    @Query('status') status?: RefundStatus,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    if (!canAdministerPlatform(currentUser?.role)) {
      throw new ForbiddenException('Administrator access is required for refunds.');
    }
    return this.payments
      .listRefunds({ paymentReference, provider, status })
      .map((refund) => this.sanitizeRefund(refund));
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('refunds/accounting/:paymentReference')
  async getRefundAccounting(
    @Param('paymentReference') paymentReference: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    if (!canAdministerPlatform(currentUser?.role)) {
      throw new ForbiddenException('Administrator access is required for refunds.');
    }
    const accounting = await this.payments.getRefundAccounting(paymentReference);
    if (!accounting) {
      throw new NotFoundException(`Payment transaction ${paymentReference} not found`);
    }
    return {
      ...accounting,
      refunds: accounting.refunds.map((refund) => this.sanitizeRefund(refund)),
    };
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('refunds/unresolved')
  async listUnresolvedRefunds(@CurrentUser() currentUser?: RequestUser) {
    if (!canAdministerPlatform(currentUser?.role)) {
      throw new ForbiddenException('Administrator access is required for refunds.');
    }
    const [refunds, cases] = await Promise.all([
      this.payments.listUnresolvedRefunds(),
      this.payments.listOpenRefundReconciliationCases(),
    ]);
    return {
      refunds: refunds.map((refund) => this.sanitizeRefund(refund)),
      reconciliationCases: cases,
    };
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Post('refunds/:refundReference/reconcile')
  async reconcileRefund(
    @Param('refundReference') refundReference: string,
    @Body()
    body?: {
      readonly allowAuthoritativeNotFoundRetry?: boolean;
    },
    @CurrentUser() currentUser?: RequestUser,
  ) {
    if (!canAdministerPlatform(currentUser?.role)) {
      throw new ForbiddenException('Administrator access is required for refunds.');
    }
    const existing = await this.payments.getRefundResolved(refundReference);
    if (!existing) {
      throw new NotFoundException(`Refund ${refundReference} not found`);
    }
    // Lookup-first reconciliation. Authoritative-not-found retry is opt-in only and
    // reuses the same merchant refund reference — never a fresh refund identity.
    const refund = await this.payments.reconcileRefundSubmission(existing, undefined, {
      actorId: currentUser?.id,
      reason: 'admin_reconcile',
      allowAuthoritativeNotFoundRetry: body?.allowAuthoritativeNotFoundRetry === true,
    });
    return this.sanitizeRefund(refund);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('refunds/:refundReference')
  async getRefund(
    @Param('refundReference') refundReference: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    if (!canAdministerPlatform(currentUser?.role)) {
      throw new ForbiddenException('Administrator access is required for refunds.');
    }
    const refund = await this.payments.getRefundResolved(refundReference);
    if (!refund) {
      throw new NotFoundException(`Refund ${refundReference} not found`);
    }
    return this.sanitizeRefund(refund);
  }

  @Get(':reference')
  async getTransaction(
    @Param('reference') reference: string,
    @Query('verify') verify?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const shouldVerify = verify === '1' || `${verify || ''}`.toLowerCase() === 'true';
    // Authorize before any live provider verification round-trip.
    const transaction = await this.payments.getTransactionResolved(reference);
    this.assertCanAccessTransaction(transaction, currentUser);
    if (shouldVerify) {
      return this.payments.refreshPaymentStatus(reference);
    }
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

  @Post('split-preview')
  splitPreview(@Body() body: any) {
    return this.payments.calculateSplit(Number(body.amount));
  }

  private sanitizeRefund(refund: Record<string, unknown> | any) {
    const providerPayload =
      refund.providerPayload && typeof refund.providerPayload === 'object'
        ? Object.fromEntries(
            Object.entries(refund.providerPayload as Record<string, unknown>).filter(
              ([key]) => !/secret|authorization|token|password|api[_-]?key/i.test(key),
            ),
          )
        : refund.providerPayload;
    return {
      ...refund,
      providerPayload,
    };
  }

  private assertCanAccessTransaction(
    transaction: PaymentTransaction | undefined,
    currentUser?: RequestUser,
  ) {
    if (!transaction || canAdministerPlatform(currentUser?.role)) {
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

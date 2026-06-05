import { Body, Controller, ForbiddenException, Get, Headers, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PaymentProviderName, PaymentService, PaymentStatus, PaymentTransaction } from './payment.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentService) {}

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
    const result = await this.payments.processWebhook({
      provider,
      requestId: request?.requestId,
      eventId: body.eventId || body.event_id || body.id || body.data?.eventId || body.data?.event_id || body.data?.id,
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
        body?.paymentReference ||
        body?.transaction_reference ||
        body?.transactionReference ||
        body?.charge_reference ||
        body?.chargeReference ||
        body?.data?.payment_reference ||
        body?.data?.paymentReference ||
        body?.data?.transaction_reference ||
        body?.data?.transactionReference ||
        body?.data?.charge_reference ||
        body?.data?.chargeReference ||
        body?.data?.payment?.reference ||
        body?.data?.transaction?.reference ||
        body?.data?.charge?.reference ||
        body?.reference ||
        body?.data?.reference
      );
    }

    return (
      body?.reference ||
      body?.transaction_reference ||
      body?.transactionReference ||
      body?.payment_reference ||
      body?.paymentReference ||
      body?.charge_reference ||
      body?.chargeReference ||
      body?.data?.reference ||
      body?.data?.transaction_reference ||
      body?.data?.transactionReference ||
      body?.data?.payment_reference ||
      body?.data?.paymentReference ||
      body?.data?.charge_reference ||
      body?.data?.chargeReference ||
      body?.data?.payment?.reference ||
      body?.data?.charge?.reference ||
      body?.data?.transaction?.reference
    );
  }
}

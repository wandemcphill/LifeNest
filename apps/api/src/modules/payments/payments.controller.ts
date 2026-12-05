import { Body, Controller, ForbiddenException, Get, Headers, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canAdministerPlatform } from '../../common/auth/roles';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PaymentProviderName, PaymentService, PaymentStatus, PaymentTransaction } from './payment.service';
import { InitializePaymentDto } from './dto/initialize-payment.dto';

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

  @Get(':reference')
  async getTransaction(
    @Param('reference') reference: string,
    @Query('verify') verify?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const shouldVerify = verify === '1' || `${verify || ''}`.toLowerCase() === 'true';
    if (shouldVerify) {
      const refreshed = await this.payments.refreshPaymentStatus(reference);
      this.assertCanAccessTransaction(refreshed.transaction, currentUser);
      return refreshed;
    }

    const transaction = await this.payments.getTransactionResolved(reference);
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

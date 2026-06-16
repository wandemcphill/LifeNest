
import { createHmac, timingSafeEqual } from 'crypto';
import type {
  ProviderDisbursementInput,
  ProviderDisbursementResult,
  ProviderDisbursementStatus,
} from './disbursement.types';

type ProviderFetch = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: string;
  },
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

export interface PaystackInitializeTransactionInput {
  readonly amount: number;
  readonly currency?: string;
  readonly reference?: string;
  readonly email?: string;
  readonly callbackUrl?: string;
  readonly webhookUrl?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface PaystackProviderOptions {
  readonly secretKey?: string;
  readonly baseUrl?: string;
  readonly fetch?: ProviderFetch;
}

export interface PaystackWebhookSignatureInput {
  readonly payload: Buffer | string | Record<string, unknown>;
  readonly signature?: string | string[];
  readonly secret: string;
}

export class PaystackProvider {
  constructor(private readonly options: PaystackProviderOptions = {}) {}

  initializeTransaction(input: number | PaystackInitializeTransactionInput) {
    const request = typeof input === 'number' ? { amount: input } : input;

    return Object.freeze({
      provider: 'paystack' as const,
      amount: request.amount,
      currency: request.currency || 'NGN',
      reference: request.reference,
      email: request.email,
      callbackUrl: request.callbackUrl,
      authorizationUrl: request.reference
        ? `https://checkout.paystack.com/${request.reference}`
        : undefined,
      metadata: request.metadata ? Object.freeze({ ...request.metadata }) : undefined,
    });
  }

  async initializeTransactionLive(input: PaystackInitializeTransactionInput) {
    const secretKey = this.secretKey();
    const email = this.requiredText(input.email, 'Paystack customer email');
    const reference = this.requiredText(input.reference, 'Paystack reference');
    const fetchImpl = this.fetchImpl();
    const requestBody = {
      amount: this.toSubunitAmount(input.amount),
      email,
      currency: (input.currency || 'NGN').trim().toUpperCase(),
      reference,
      ...(input.callbackUrl ? { callback_url: input.callbackUrl } : {}),
      ...(input.metadata ? { metadata: JSON.stringify(input.metadata) } : {}),
    };
    const response = await fetchImpl(`${this.baseUrl()}/transaction/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });
    const body = await this.parseResponse(response);
    const data = this.recordValue(body, 'data');
    const authorizationUrl = this.stringValue(data, 'authorization_url');
    const accessCode = this.stringValue(data, 'access_code');
    const providerReference = this.stringValue(data, 'reference') || reference;

    if (!response.ok || !this.booleanValue(body, 'status') || !authorizationUrl) {
      throw new Error(
        `Paystack initialize failed (${response.status}): ${this.stringValue(body, 'message') || 'provider rejected request'}`,
      );
    }

    return Object.freeze({
      provider: 'paystack' as const,
      providerExecution: 'live' as const,
      amount: input.amount,
      currency: requestBody.currency,
      reference,
      providerReference,
      email,
      callbackUrl: input.callbackUrl,
      authorizationUrl,
      accessCode,
      request: Object.freeze({
        endpoint: '/transaction/initialize',
        amount: requestBody.amount,
        currency: requestBody.currency,
        reference,
        callbackUrl: input.callbackUrl,
        metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
      }),
      response: Object.freeze({
        status: this.booleanValue(body, 'status'),
        message: this.stringValue(body, 'message'),
      }),
    });
  }

  async verifyTransaction(reference: string) {
    const secretKey = this.secretKey();
    const safeReference = encodeURIComponent(this.requiredText(reference, 'Paystack reference'));
    const response = await this.fetchImpl()(`${this.baseUrl()}/transaction/verify/${safeReference}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
    });
    return this.parseResponse(response);
  }

  async createRefund(input: {
    readonly transaction: string;
    readonly amount?: number;
    readonly currency?: string;
    readonly customerNote?: string;
    readonly merchantNote?: string;
  }) {
    const secretKey = this.secretKey();
    const requestBody = {
      transaction: this.requiredText(input.transaction, 'Paystack refund transaction'),
      ...(typeof input.amount === 'number'
        ? { amount: this.toSubunitAmount(input.amount) }
        : {}),
      ...(input.currency ? { currency: input.currency.trim().toUpperCase() } : {}),
      ...(input.customerNote ? { customer_note: input.customerNote } : {}),
      ...(input.merchantNote ? { merchant_note: input.merchantNote } : {}),
    };
    const response = await this.fetchImpl()(`${this.baseUrl()}/refund`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });
    return this.parseResponse(response);
  }

  async createTransferRecipient(input: {
    readonly accountNumber: string;
    readonly bankCode: string;
    readonly accountName?: string;
    readonly currency?: string;
  }): Promise<string> {
    const response = await this.fetchImpl()(`${this.baseUrl()}/transferrecipient`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'nuban',
        name: this.requiredText(input.accountName || input.accountNumber, 'Paystack recipient name'),
        account_number: this.requiredText(input.accountNumber, 'Paystack account number'),
        bank_code: this.requiredText(input.bankCode, 'Paystack bank code'),
        currency: (input.currency || 'NGN').trim().toUpperCase(),
      }),
    });
    const body = await this.parseResponse(response);
    const data = this.recordValue(body, 'data');
    const recipientCode = this.stringValue(data, 'recipient_code');
    if (!response.ok || !this.booleanValue(body, 'status') || !recipientCode) {
      throw new Error(
        `Paystack transfer recipient failed (${response.status}): ${this.stringValue(body, 'message') || 'provider rejected request'}`,
      );
    }
    return recipientCode;
  }

  /**
   * Initiates a bank payout. `reference` is the provider idempotency key — replaying
   * the same reference returns the existing transfer rather than double-sending.
   */
  async disburse(input: ProviderDisbursementInput): Promise<ProviderDisbursementResult> {
    const reference = this.requiredText(input.reference, 'Paystack transfer reference');
    const recipient =
      input.recipientCode ||
      (await this.createTransferRecipient({
        accountNumber: input.accountNumber!,
        bankCode: input.bankCode!,
        accountName: input.accountName,
        currency: input.currency,
      }));
    const response = await this.fetchImpl()(`${this.baseUrl()}/transfer`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source: 'balance',
        amount: this.toSubunitAmount(input.amount),
        recipient,
        reference,
        currency: (input.currency || 'NGN').trim().toUpperCase(),
        ...(input.narration ? { reason: input.narration } : {}),
      }),
    });
    const body = await this.parseResponse(response);
    const data = this.recordValue(body, 'data');
    const providerStatus = this.stringValue(data, 'status');
    if (!response.ok || !this.booleanValue(body, 'status')) {
      throw new Error(
        `Paystack transfer failed (${response.status}): ${this.stringValue(body, 'message') || 'provider rejected request'}`,
      );
    }
    return Object.freeze({
      provider: 'paystack' as const,
      status: this.normalizeTransferStatus(providerStatus),
      providerReference: this.stringValue(data, 'transfer_code') || reference,
      raw: body,
    });
  }

  private normalizeTransferStatus(status?: string): ProviderDisbursementStatus {
    const value = (status || '').toLowerCase();
    if (value === 'success' || value === 'completed') {
      return 'success';
    }
    if (value === 'failed' || value === 'reversed' || value === 'abandoned') {
      return 'failed';
    }
    return 'pending';
  }

  createWebhookSignature(payload: PaystackWebhookSignatureInput['payload'], secret: string): string {
    return createHmac('sha512', secret).update(this.serializePayload(payload)).digest('hex');
  }

  verifyWebhookSignature(input: PaystackWebhookSignatureInput): boolean {
    const signature = this.normalizeSignature(input.signature);

    if (!signature || !input.secret) {
      return false;
    }

    return this.safeCompare(signature, this.createWebhookSignature(input.payload, input.secret));
  }

  private serializePayload(payload: PaystackWebhookSignatureInput['payload']): Buffer | string {
    if (Buffer.isBuffer(payload) || typeof payload === 'string') {
      return payload;
    }

    return JSON.stringify(payload);
  }

  private normalizeSignature(signature?: string | string[]): string | undefined {
    const value = Array.isArray(signature) ? signature[0] : signature;
    return value ? value.trim().toLowerCase().replace(/^sha512=/, '') : undefined;
  }

  private safeCompare(received: string, expected: string): boolean {
    try {
      const receivedBuffer = Buffer.from(received, 'hex');
      const expectedBuffer = Buffer.from(expected, 'hex');

      return (
        receivedBuffer.length === expectedBuffer.length &&
        timingSafeEqual(receivedBuffer, expectedBuffer)
      );
    } catch {
      return false;
    }
  }

  private secretKey(): string {
    const key = this.options.secretKey || process.env.PAYSTACK_SECRET_KEY;
    if (!key || !key.trim()) {
      throw new Error('PAYSTACK_SECRET_KEY is required for live Paystack execution');
    }
    return key.trim();
  }

  private baseUrl(): string {
    return (this.options.baseUrl || process.env.PAYSTACK_BASE_URL || 'https://api.paystack.co').replace(/\/+$/, '');
  }

  private fetchImpl(): ProviderFetch {
    const fetchImpl = this.options.fetch || (globalThis as any).fetch;
    if (typeof fetchImpl !== 'function') {
      throw new Error('A fetch implementation is required for live Paystack execution');
    }
    return fetchImpl as ProviderFetch;
  }

  private toSubunitAmount(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Paystack amount must be a positive number');
    }
    return Math.round(amount * 100);
  }

  private requiredText(value: unknown, label: string): string {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) {
      throw new Error(`${label} is required`);
    }
    return text;
  }

  private async parseResponse(response: Awaited<ReturnType<ProviderFetch>>): Promise<Record<string, unknown>> {
    try {
      const parsed = await response.json();
      return this.isRecord(parsed) ? parsed : {};
    } catch {
      return {
        status: false,
        message: await response.text().catch(() => ''),
      };
    }
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private recordValue(value: unknown, key: string): Record<string, unknown> | undefined {
    return this.isRecord(value) && this.isRecord(value[key])
      ? (value[key] as Record<string, unknown>)
      : undefined;
  }

  private stringValue(value: unknown, key: string): string | undefined {
    if (!this.isRecord(value)) {
      return undefined;
    }
    const candidate = value[key];
    return typeof candidate === 'string' && candidate.trim()
      ? candidate.trim()
      : undefined;
  }

  private booleanValue(value: unknown, key: string): boolean | undefined {
    return this.isRecord(value) && typeof value[key] === 'boolean'
      ? (value[key] as boolean)
      : undefined;
  }
}

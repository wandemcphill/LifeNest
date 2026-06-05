
import { createHmac, timingSafeEqual } from 'crypto';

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
    const transaction = this.requiredText(input.transaction, 'Paystack refund transaction');
    const requestBody = {
      transaction,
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
    const body = await this.parseResponse(response);
    return this.withRefundMapping(body, {
      transaction,
      amount: input.amount,
      currency: input.currency,
      endpoint: '/refund',
    });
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

  private fromSubunitAmount(amount: unknown): number | undefined {
    const parsed = typeof amount === 'number' ? amount : Number(amount);
    return Number.isFinite(parsed) ? Math.round(parsed) / 100 : undefined;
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

  private numberValue(value: unknown, key: string): number | undefined {
    if (!this.isRecord(value)) {
      return undefined;
    }
    const parsed = typeof value[key] === 'number' ? value[key] : Number(value[key]);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  private booleanValue(value: unknown, key: string): boolean | undefined {
    return this.isRecord(value) && typeof value[key] === 'boolean'
      ? (value[key] as boolean)
      : undefined;
  }

  private withRefundMapping(
    body: Record<string, unknown>,
    request: {
      readonly transaction: string;
      readonly amount?: number;
      readonly currency?: string;
      readonly endpoint: string;
    },
  ): Readonly<Record<string, unknown>> {
    const data = this.recordValue(body, 'data') || {};
    const transaction = this.recordValue(data, 'transaction');
    const providerReference =
      this.stringValue(data, 'reference') ||
      this.stringValue(data, 'refund_code') ||
      this.stringValue(data, 'id');
    const transactionReference =
      this.stringValue(transaction, 'reference') ||
      this.stringValue(data, 'transaction_reference') ||
      request.transaction;
    const rawAmount = this.numberValue(data, 'amount');
    const mappedAmount = rawAmount === undefined ? request.amount : this.fromSubunitAmount(rawAmount);

    return Object.freeze({
      ...body,
      provider: 'paystack',
      refundStatus:
        this.stringValue(data, 'status') ||
        (this.booleanValue(body, 'status') ? 'submitted' : 'failed'),
      providerReference,
      transactionReference,
      amount: mappedAmount,
      currency:
        this.stringValue(data, 'currency') ||
        (request.currency ? request.currency.trim().toUpperCase() : undefined),
      request: Object.freeze({
        endpoint: request.endpoint,
        transaction: request.transaction,
        amount: request.amount,
        currency: request.currency ? request.currency.trim().toUpperCase() : undefined,
      }),
      rawResponse: Object.freeze({ ...body }),
    });
  }
}

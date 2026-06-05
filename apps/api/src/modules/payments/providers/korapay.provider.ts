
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

export interface KorapayInitializeTransactionInput {
  readonly amount: number;
  readonly currency?: string;
  readonly reference?: string;
  readonly email?: string;
  readonly callbackUrl?: string;
  readonly webhookUrl?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface KorapayProviderOptions {
  readonly secretKey?: string;
  readonly baseUrl?: string;
  readonly fetch?: ProviderFetch;
}

export interface KorapayWebhookSignatureInput {
  readonly payload: Buffer | string | Record<string, unknown>;
  readonly signature?: string | string[];
  readonly secret: string;
}

export class KorapayProvider {
  constructor(private readonly options: KorapayProviderOptions = {}) {}

  initializeTransaction(input: number | KorapayInitializeTransactionInput) {
    const request = typeof input === 'number' ? { amount: input } : input;

    return Object.freeze({
      provider: 'korapay' as const,
      amount: request.amount,
      currency: request.currency || 'NGN',
      reference: request.reference,
      email: request.email,
      callbackUrl: request.callbackUrl,
      authorizationUrl: request.reference
        ? `https://checkout.korapay.com/pay/${request.reference}`
        : undefined,
      metadata: request.metadata ? Object.freeze({ ...request.metadata }) : undefined,
    });
  }

  async initializeTransactionLive(input: KorapayInitializeTransactionInput) {
    const secretKey = this.secretKey();
    const email = this.requiredText(input.email, 'Korapay customer email');
    const reference = this.requiredText(input.reference, 'Korapay reference');
    const currency = (input.currency || 'NGN').trim().toUpperCase();
    const metadata = this.safeMetadata(input.metadata);
    const requestBody = {
      amount: this.toMajorAmount(input.amount),
      currency,
      reference,
      ...(input.callbackUrl ? { redirect_url: input.callbackUrl } : {}),
      ...(input.webhookUrl ? { notification_url: input.webhookUrl } : {}),
      ...(metadata ? { metadata } : {}),
      customer: {
        email,
        ...(typeof input.metadata?.customerName === 'string'
          ? { name: input.metadata.customerName.slice(0, 120) }
          : {}),
      },
    };
    const response = await this.fetchImpl()(`${this.baseUrl()}/api/v1/charges/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });
    const body = await this.parseResponse(response);
    const data = this.recordValue(body, 'data');
    const checkoutUrl = this.stringValue(data, 'checkout_url');
    const providerReference = this.stringValue(data, 'reference') || reference;

    if (!response.ok || !this.booleanValue(body, 'status') || !checkoutUrl) {
      throw new Error(
        `Korapay initialize failed (${response.status}): ${this.stringValue(body, 'message') || 'provider rejected request'}`,
      );
    }

    return Object.freeze({
      provider: 'korapay' as const,
      providerExecution: 'live' as const,
      amount: input.amount,
      currency,
      reference,
      providerReference,
      email,
      callbackUrl: input.callbackUrl,
      webhookUrl: input.webhookUrl,
      authorizationUrl: checkoutUrl,
      checkoutUrl,
      request: Object.freeze({
        endpoint: '/api/v1/charges/initialize',
        amount: requestBody.amount,
        currency,
        reference,
        callbackUrl: input.callbackUrl,
        webhookUrl: input.webhookUrl,
        metadata,
      }),
      response: Object.freeze({
        status: this.booleanValue(body, 'status'),
        message: this.stringValue(body, 'message'),
      }),
    });
  }

  async verifyTransaction(reference: string) {
    const safeReference = encodeURIComponent(this.requiredText(reference, 'Korapay reference'));
    const response = await this.fetchImpl()(`${this.baseUrl()}/api/v1/charges/${safeReference}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.secretKey()}`,
        'Content-Type': 'application/json',
      },
    });
    return this.parseResponse(response);
  }

  async createRefund(input: {
    readonly transaction: string;
    readonly amount?: number;
    readonly currency?: string;
    readonly reason?: string;
    readonly reference?: string;
  }) {
    const transaction = this.requiredText(input.transaction, 'Korapay refund transaction');
    const reference = this.requiredText(
      input.reference || this.generateRefundReference(transaction),
      'Korapay refund reference',
    );
    const requestBody = {
      payment_reference: transaction,
      ...(typeof input.amount === 'number' ? { amount: this.toMajorAmount(input.amount) } : {}),
      ...(input.currency ? { currency: input.currency.trim().toUpperCase() } : {}),
      reference,
      ...(input.reason ? { reason: input.reason } : {}),
    };
    const response = await this.fetchImpl()(`${this.baseUrl()}/api/v1/refunds/initiate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });
    const body = await this.parseResponse(response);
    return this.withRefundMapping(body, {
      transaction,
      amount: input.amount,
      currency: input.currency,
      reference,
      endpoint: '/api/v1/refunds/initiate',
    });
  }

  createWebhookSignature(payload: KorapayWebhookSignatureInput['payload'], secret: string): string {
    return createHmac('sha256', secret).update(this.serializeDataPayload(payload)).digest('hex');
  }

  verifyWebhookSignature(input: KorapayWebhookSignatureInput): boolean {
    const signature = this.normalizeSignature(input.signature);

    if (!signature || !input.secret) {
      return false;
    }

    return this.safeCompare(signature, this.createWebhookSignature(input.payload, input.secret));
  }

  private serializeDataPayload(payload: KorapayWebhookSignatureInput['payload']): Buffer | string {
    if (Buffer.isBuffer(payload) || typeof payload === 'string') {
      const raw = Buffer.isBuffer(payload) ? payload.toString('utf8') : payload;
      try {
        const parsed = JSON.parse(raw);
        if (this.isRecord(parsed) && this.isRecord(parsed.data)) {
          return JSON.stringify(parsed.data);
        }
      } catch {
        // Korapay signs the data payload when the full JSON webhook body is available.
      }
      return payload;
    }

    const candidate = this.isRecord(payload.data) ? payload.data : payload;

    return JSON.stringify(candidate);
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private normalizeSignature(signature?: string | string[]): string | undefined {
    const value = Array.isArray(signature) ? signature[0] : signature;
    return value ? value.trim().toLowerCase().replace(/^sha256=/, '') : undefined;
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
    const key =
      this.options.secretKey ||
      process.env.KORAPAY_SECRET_KEY ||
      process.env.KORA_SECRET_KEY;
    if (!key || !key.trim()) {
      throw new Error('KORAPAY_SECRET_KEY is required for live Korapay execution');
    }
    return key.trim();
  }

  private baseUrl(): string {
    return (
      this.options.baseUrl ||
      process.env.KORAPAY_BASE_URL ||
      'https://api.korapay.com/merchant'
    ).replace(/\/+$/, '');
  }

  private fetchImpl(): ProviderFetch {
    const fetchImpl = this.options.fetch || (globalThis as any).fetch;
    if (typeof fetchImpl !== 'function') {
      throw new Error('A fetch implementation is required for live Korapay execution');
    }
    return fetchImpl as ProviderFetch;
  }

  private toMajorAmount(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Korapay amount must be a positive number');
    }
    return Math.round(amount * 100) / 100;
  }

  private generateRefundReference(transaction: string): string {
    const suffix = createHmac('sha256', transaction)
      .update(`${Date.now()}:${Math.random()}`)
      .digest('hex')
      .slice(0, 12)
      .toUpperCase();
    return `LN-RFND-${suffix}`;
  }

  private numberValue(value: unknown, key: string): number | undefined {
    if (!this.isRecord(value)) {
      return undefined;
    }
    const parsed = typeof value[key] === 'number' ? value[key] : Number(value[key]);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : undefined;
  }

  private requiredText(value: unknown, label: string): string {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) {
      throw new Error(`${label} is required`);
    }
    return text;
  }

  private safeMetadata(value: unknown): Record<string, unknown> | undefined {
    if (!this.isRecord(value)) {
      return undefined;
    }
    const entries = Object.entries(value)
      .filter(([key, candidate]) => {
        return (
          /^[A-Za-z0-9-]{1,20}$/.test(key) &&
          candidate !== undefined &&
          candidate !== null &&
          typeof candidate !== 'object'
        );
      })
      .slice(0, 5);
    return entries.length ? Object.fromEntries(entries) : undefined;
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

  private withRefundMapping(
    body: Record<string, unknown>,
    request: {
      readonly transaction: string;
      readonly amount?: number;
      readonly currency?: string;
      readonly reference?: string;
      readonly endpoint: string;
    },
  ): Readonly<Record<string, unknown>> {
    const data = this.recordValue(body, 'data') || {};
    const providerReference =
      this.stringValue(data, 'reference') ||
      this.stringValue(data, 'refund_reference') ||
      this.stringValue(data, 'refundReference') ||
      request.reference;
    const transactionReference =
      this.stringValue(data, 'payment_reference') ||
      this.stringValue(data, 'paymentReference') ||
      this.stringValue(data, 'transaction_reference') ||
      request.transaction;

    return Object.freeze({
      ...body,
      provider: 'korapay',
      refundStatus:
        this.stringValue(data, 'status') ||
        this.stringValue(data, 'refund_status') ||
        (this.booleanValue(body, 'status') ? 'submitted' : 'failed'),
      providerReference,
      transactionReference,
      amount: this.numberValue(data, 'amount') ?? request.amount,
      currency:
        this.stringValue(data, 'currency') ||
        (request.currency ? request.currency.trim().toUpperCase() : undefined),
      request: Object.freeze({
        endpoint: request.endpoint,
        paymentReference: request.transaction,
        reference: request.reference,
        amount: request.amount,
        currency: request.currency ? request.currency.trim().toUpperCase() : undefined,
      }),
      rawResponse: Object.freeze({ ...body }),
    });
  }
}

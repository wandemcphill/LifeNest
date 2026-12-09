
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
    const requestBody = {
      payment_reference: this.requiredText(input.transaction, 'Korapay refund transaction'),
      ...(typeof input.amount === 'number' ? { amount: this.toMajorAmount(input.amount) } : {}),
      ...(input.currency ? { currency: input.currency.trim().toUpperCase() } : {}),
      ...(input.reference ? { reference: input.reference } : {}),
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
    return this.parseResponse(response);
  }

  /**
   * Official Korapay refund lookup: GET /merchant/api/v1/refunds/:reference
   * Uses the merchant refund reference persisted at submission time.
   * Distinguishes authoritative not-found from auth/network/malformed failures.
   */
  async fetchRefund(input: { readonly reference?: string; readonly id?: string | number }) {
    const reference = this.requiredText(
      input.reference || (input.id != null ? String(input.id) : ''),
      'Korapay refund reference',
    );
    let response: Awaited<ReturnType<ProviderFetch>>;
    try {
      response = await this.fetchImpl()(
        `${this.baseUrl()}/api/v1/refunds/${encodeURIComponent(reference)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${this.secretKey()}`,
            'Content-Type': 'application/json',
          },
        },
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Korapay refund lookup network error: ${message}`);
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error('Korapay refund lookup authentication failed');
    }
    if (response.status === 404) {
      throw new Error('Korapay refund not found');
    }
    if (response.status >= 500) {
      throw new Error(`Korapay refund lookup provider outage (${response.status})`);
    }

    let body: Record<string, unknown>;
    try {
      const parsed = await response.json();
      if (!this.isRecord(parsed)) {
        throw new Error('Korapay refund lookup returned non-object JSON');
      }
      body = parsed;
    } catch (error) {
      if (error instanceof Error && error.message.includes('non-object')) {
        throw error;
      }
      throw new Error('Korapay refund lookup returned invalid JSON');
    }

    if (body.status === false) {
      const message = this.stringValue(body, 'message') || '';
      if (/not found/i.test(message)) {
        throw new Error('Korapay refund not found');
      }
      throw new Error(`Korapay refund lookup failed: ${message || 'unknown provider error'}`);
    }

    const data = this.recordValue(body, 'data') || body;
    const returnedReference =
      this.stringValue(data, 'reference') || this.stringValue(data, 'refund_reference');
    if (!returnedReference) {
      throw new Error('Korapay refund lookup missing reference');
    }
    if (returnedReference !== reference) {
      throw new Error('Korapay refund lookup reference mismatch');
    }

    const status = `${this.stringValue(data, 'status') || ''}`.trim().toLowerCase();
    if (status && !['processing', 'success', 'failed', 'pending'].includes(status)) {
      throw new Error(`Korapay refund lookup unknown status: ${status}`);
    }

    return Object.freeze({
      ...body,
      data: Object.freeze({ ...data }),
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

    try {
      return this.safeCompare(signature, this.createWebhookSignature(input.payload, input.secret));
    } catch {
      return false;
    }
  }

  private serializeDataPayload(payload: KorapayWebhookSignatureInput['payload']): Buffer | string {
    // Korapay signs only the JSON-serialized `data` object, never the full envelope.
    if (Buffer.isBuffer(payload) || typeof payload === 'string') {
      const parsed = this.parseJsonRecord(payload);
      if (!parsed || !this.isRecord(parsed.data)) {
        throw new Error('Korapay webhook payload must contain a JSON data object');
      }
      return JSON.stringify(parsed.data);
    }

    if (!this.isRecord(payload.data)) {
      throw new Error('Korapay webhook payload must contain a JSON data object');
    }

    return JSON.stringify(payload.data);
  }

  private parseJsonRecord(payload: Buffer | string): Record<string, unknown> | null {
    try {
      const text = Buffer.isBuffer(payload) ? payload.toString('utf8') : payload;
      const parsed = JSON.parse(text);
      return this.isRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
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

  async createTransferLive(input: {
    amount: number;
    currency?: string;
    reference: string;
    accountNumber: string;
    bankCode: string;
    accountName: string;
    reason?: string;
  }) {
    const secretKey = this.secretKey();
    const fetchImpl = this.fetchImpl();
    const currency = (input.currency || 'NGN').trim().toUpperCase();
    const response = await fetchImpl(`${this.baseUrl()}/merchant/api/v1/transactions/disburse`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        reference: input.reference,
        destination: {
          type: 'bank_account',
          amount: input.amount,
          currency,
          narration: input.reason || 'LifeNest withdrawal',
          bank_account: {
            bank: input.bankCode,
            account: input.accountNumber,
          },
          customer: { name: input.accountName },
        },
      }),
    });
    const body = await this.parseResponse(response);
    if (!response.ok || this.booleanValue(body, 'status') === false) {
      return {
        sent: false as const,
        provider: 'korapay' as const,
        reference: input.reference,
        reason: `Korapay transfer was not accepted (${response.status}).`,
      };
    }
    const data = this.recordValue(body, 'data');
    return {
      sent: true as const,
      provider: 'korapay' as const,
      reference: input.reference,
      providerReference: this.stringValue(data, 'reference') || input.reference,
      reason: 'Korapay accepted the transfer.',
    };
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
}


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
  /** Optional modern Paystack-Signature header (t=...,v1=whk_...:hex). */
  readonly signedHeader?: string | string[];
  /** Unix seconds used for timestamp skew checks (defaults to Date.now()/1000). */
  readonly nowSeconds?: number;
  /** Allowed skew for Paystack-Signature timestamps (defaults to 300s). */
  readonly toleranceSeconds?: number;
}

const PAYSTACK_SIGNATURE_TOLERANCE_SECONDS = 300;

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
    readonly reference?: string;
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
      // Official Paystack Create Refund supports merchant `reference` (8–64 chars).
      ...(input.reference ? { reference: input.reference.trim() } : {}),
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

  /**
   * Look up an existing refund by merchant reference or provider id.
   * GET /refund?reference=… is the documented recovery path after a 409 conflict.
   */
  async fetchRefund(input: { readonly reference?: string; readonly id?: string | number }) {
    const secretKey = this.secretKey();
    const reference = input.reference?.trim();
    const id = input.id != null ? String(input.id).trim() : '';
    const url = reference
      ? `${this.baseUrl()}/refund?reference=${encodeURIComponent(reference)}`
      : id
        ? `${this.baseUrl()}/refund/${encodeURIComponent(id)}`
        : (() => {
            throw new Error('Paystack refund lookup requires reference or id');
          })();
    const response = await this.fetchImpl()(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
    });
    return this.parseResponse(response);
  }

  createWebhookSignature(payload: PaystackWebhookSignatureInput['payload'], secret: string): string {
    return createHmac('sha512', secret).update(this.serializePayload(payload)).digest('hex');
  }

  /**
   * Verifies either the modern `Paystack-Signature` header (preferred when present)
   * or the legacy `x-paystack-signature` HMAC over the raw body.
   *
   * Modern signing uses the dedicated webhook signing secret (`whsec_...`).
   * Legacy signing uses the API secret key and must not reuse `whsec_`.
   */
  verifyWebhookSignature(input: PaystackWebhookSignatureInput): boolean {
    const signedHeader = this.headerString(input.signedHeader);
    if (signedHeader) {
      return this.verifySignedHeader({
        payload: input.payload,
        header: signedHeader,
        secret: input.secret,
        nowSeconds: input.nowSeconds,
        toleranceSeconds: input.toleranceSeconds,
      });
    }

    const signature = this.normalizeSignature(input.signature);
    if (!signature || !input.secret || input.secret.trim().startsWith('whsec_')) {
      return false;
    }

    return this.safeCompareHex(
      signature,
      this.createWebhookSignature(input.payload, input.secret),
    );
  }

  createSignedHeader(input: {
    payload: PaystackWebhookSignatureInput['payload'];
    secret: string;
    timestampSeconds: number;
    keyId?: string;
  }): string {
    const hex = this.createTimestampedSignature(
      input.payload,
      input.secret,
      input.timestampSeconds,
    );
    const kid = (input.keyId || 'whk_test').trim() || 'whk_test';
    return `t=${input.timestampSeconds},v1=${kid}:${hex}`;
  }

  private verifySignedHeader(input: {
    payload: PaystackWebhookSignatureInput['payload'];
    header: string;
    secret: string;
    nowSeconds?: number;
    toleranceSeconds?: number;
  }): boolean {
    if (!input.secret?.trim()) {
      return false;
    }

    let timestamp: number | null = null;
    const signatures: string[] = [];
    for (const part of input.header.split(',')) {
      const separator = part.indexOf('=');
      if (separator < 0) continue;
      const key = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      if (key === 't') {
        if (timestamp !== null || !/^[0-9]+$/.test(value)) {
          return false;
        }
        timestamp = Number(value);
      } else if (key === 'v1') {
        const colon = value.indexOf(':');
        const hex = colon >= 0 ? value.slice(colon + 1).trim() : value.trim();
        if (/^[0-9a-f]{128}$/i.test(hex)) {
          signatures.push(hex.toLowerCase());
        }
      }
    }

    if (timestamp === null || signatures.length === 0) {
      return false;
    }

    const now = Number.isFinite(input.nowSeconds)
      ? Number(input.nowSeconds)
      : Math.floor(Date.now() / 1000);
    const tolerance = Number.isFinite(input.toleranceSeconds)
      ? Math.max(0, Number(input.toleranceSeconds))
      : PAYSTACK_SIGNATURE_TOLERANCE_SECONDS;
    if (Math.abs(now - timestamp) > tolerance) {
      return false;
    }

    const expected = this.createTimestampedSignature(input.payload, input.secret, timestamp);
    return signatures.some((candidate) => this.safeCompareHex(candidate, expected));
  }

  private createTimestampedSignature(
    payload: PaystackWebhookSignatureInput['payload'],
    secret: string,
    timestampSeconds: number,
  ): string {
    const body = this.serializePayload(payload);
    const prefix = `${timestampSeconds}.`;
    return createHmac('sha512', secret).update(prefix).update(body).digest('hex');
  }

  private serializePayload(payload: PaystackWebhookSignatureInput['payload']): Buffer | string {
    if (Buffer.isBuffer(payload) || typeof payload === 'string') {
      return payload;
    }

    return JSON.stringify(payload);
  }

  private headerString(value?: string | string[]): string | undefined {
    const raw = Array.isArray(value) ? value[0] : value;
    const text = typeof raw === 'string' ? raw.trim() : '';
    return text || undefined;
  }

  private normalizeSignature(signature?: string | string[]): string | undefined {
    const value = Array.isArray(signature) ? signature[0] : signature;
    return value ? value.trim().toLowerCase().replace(/^sha512=/, '') : undefined;
  }

  private safeCompareHex(received: string, expected: string): boolean {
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
    const recipientResponse = await fetchImpl(`${this.baseUrl()}/transferrecipient`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'nuban',
        name: input.accountName,
        account_number: input.accountNumber,
        bank_code: input.bankCode,
        currency,
      }),
    });
    const recipientBody = await this.parseResponse(recipientResponse);
    const recipientCode = this.stringValue(this.recordValue(recipientBody, 'data'), 'recipient_code');
    if (!recipientResponse.ok || !recipientCode) {
      return {
        sent: false as const,
        provider: 'paystack' as const,
        reference: input.reference,
        reason: `Paystack recipient was not created (${recipientResponse.status}).`,
      };
    }
    const transferResponse = await fetchImpl(`${this.baseUrl()}/transfer`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source: 'balance',
        amount: this.toSubunitAmount(input.amount),
        recipient: recipientCode,
        reference: input.reference,
        reason: input.reason || 'LifeNest withdrawal',
      }),
    });
    const transferBody = await this.parseResponse(transferResponse);
    const transferData = this.recordValue(transferBody, 'data');
    if (!transferResponse.ok || !this.booleanValue(transferBody, 'status')) {
      return {
        sent: false as const,
        provider: 'paystack' as const,
        reference: input.reference,
        reason: `Paystack transfer was not accepted (${transferResponse.status}).`,
      };
    }
    return {
      sent: true as const,
      provider: 'paystack' as const,
      reference: input.reference,
      providerReference: this.stringValue(transferData, 'transfer_code') || this.stringValue(transferData, 'reference'),
      reason: 'Paystack accepted the transfer.',
    };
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

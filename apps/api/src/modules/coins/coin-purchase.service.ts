import { randomUUID } from 'crypto';
import type { OnModuleInit } from '@nestjs/common';
import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/notification.service';
import {
  PaymentService,
  type PaymentProviderName,
  type PaymentTransaction,
} from '../payments/payment.service';
import { WalletService } from '../wallet/wallet.service';
import { CoinLedgerService } from './coin-ledger.service';

export const PLATFORM_COIN_FLOAT_ACCOUNT = 'platform:fees';

export interface CoinPackage {
  readonly id: string;
  readonly coins: number;
  readonly priceNgn: number;
}

export type CoinPurchaseStatus = 'pending' | 'processing' | 'succeeded' | 'failed' | 'reversed';

export interface CoinPurchaseRecord {
  id: string;
  userId: string;
  coins: number;
  amount: number;
  currency: string;
  provider: PaymentProviderName;
  packageId: string;
  reference: string;
  paymentReference: string;
  status: CoinPurchaseStatus;
  providerReference?: string;
  coinLedgerEntryId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface InitiateCoinPurchaseInput {
  readonly userId: string;
  readonly coins: number;
  readonly provider?: PaymentProviderName;
  readonly email?: string;
  readonly callbackUrl?: string;
  readonly reference?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface InitiateCoinPurchaseResult {
  readonly coinPurchase: CoinPurchaseRecord;
  readonly payment: PaymentTransaction;
  readonly package: CoinPackage;
}

// Supported coin packages. Price is derived from the admin-configurable per-coin
// rate so the catalogue stays consistent with COIN economy settings.
const PACKAGE_COIN_TIERS = [100, 500, 1000, 5000, 10000] as const;

/**
 * Phase 4 — Coin Economy. Sells coin packages: the user pays NGN through a
 * provider checkout, and only a verified payment webhook fulfills the purchase by
 * crediting the hash-chained CoinWallet (via {@link CoinLedgerService}) exactly
 * once. The NGN proceeds settle into the platform float wallet so the coins are
 * fully backed. Fulfillment and reversal are registered as handlers on
 * {@link PaymentService} (no circular construction dependency).
 */
@Injectable()
export class CoinPurchaseService implements OnModuleInit {
  private readonly byPaymentReference = new Map<string, CoinPurchaseRecord>();

  constructor(
    private readonly payments: PaymentService,
    private readonly coins: CoinLedgerService,
    @Optional() private readonly wallet?: WalletService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  onModuleInit(): void {
    this.payments.registerCoinPurchaseSettlementHandler((transaction) => this.fulfill(transaction));
    this.payments.registerCoinPurchaseReversalHandler((transaction) => this.reverse(transaction));
  }

  /** Per-coin price in NGN (admin/env configurable via COIN_PRICE_NGN_PER_COIN). */
  private coinPriceNgn(): number {
    const parsed = Number(process.env.COIN_PRICE_NGN_PER_COIN);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  }

  listPackages(): ReadonlyArray<CoinPackage> {
    const rate = this.coinPriceNgn();
    return Object.freeze(
      PACKAGE_COIN_TIERS.map((coins) =>
        Object.freeze({ id: `coins_${coins}`, coins, priceNgn: Math.round(coins * rate * 100) / 100 }),
      ),
    );
  }

  private resolvePackage(coins: number): CoinPackage {
    const pkg = this.listPackages().find((candidate) => candidate.coins === coins);
    if (!pkg) {
      throw new Error(
        `Unsupported coin package: ${coins}. Supported: ${PACKAGE_COIN_TIERS.join(', ')}`,
      );
    }
    return pkg;
  }

  async initiatePurchase(input: InitiateCoinPurchaseInput): Promise<InitiateCoinPurchaseResult> {
    if (!input.userId) {
      throw new Error('Coin purchases require an authenticated user');
    }
    const pkg = this.resolvePackage(input.coins);
    const provider = input.provider ?? 'paystack';
    const id = randomUUID();
    const paymentReference = input.reference?.trim() || `coinpay:${id}`;

    const existing = await this.findByPaymentReference(paymentReference);
    if (existing) {
      const payment =
        this.payments.getTransaction(existing.paymentReference) ??
        (await this.initPayment({
          amount: existing.amount,
          provider: existing.provider,
          email: input.email,
          callbackUrl: input.callbackUrl,
          userId: existing.userId,
          reference: existing.paymentReference,
          metadata: existing.metadata,
        }));
      return { coinPurchase: existing, payment, package: pkg };
    }

    const now = new Date().toISOString();
    const record: CoinPurchaseRecord = {
      id,
      userId: input.userId,
      coins: pkg.coins,
      amount: pkg.priceNgn,
      currency: 'NGN',
      provider,
      packageId: pkg.id,
      reference: `coin-purchase:${id}`,
      paymentReference,
      status: 'pending',
      metadata: {
        ...(input.metadata || {}),
        coinPurchaseId: id,
        coins: pkg.coins,
        packageId: pkg.id,
        userId: input.userId,
      },
      createdAt: now,
      updatedAt: now,
    };
    await this.persist(record);
    this.audit?.log({
      actorId: input.userId,
      action: 'coin.purchase.initiated',
      entityType: 'coin_purchase',
      entityId: id,
      metadata: { coins: pkg.coins, amount: pkg.priceNgn, provider, packageId: pkg.id },
    });

    const payment = await this.initPayment({
      amount: pkg.priceNgn,
      provider,
      email: input.email,
      callbackUrl: input.callbackUrl,
      userId: input.userId,
      reference: paymentReference,
      metadata: record.metadata,
    });

    return { coinPurchase: record, payment, package: pkg };
  }

  /**
   * Initialize the checkout. Uses a real provider API call when that provider's
   * secret is configured (production); otherwise the sandbox initializer so
   * lower environments and tests work without live keys or network access.
   */
  private async initPayment(input: {
    amount: number;
    provider: PaymentProviderName;
    email?: string;
    callbackUrl?: string;
    userId: string;
    reference: string;
    metadata?: Record<string, unknown>;
  }): Promise<PaymentTransaction> {
    const common = {
      amount: input.amount,
      provider: input.provider,
      currency: 'NGN',
      email: input.email,
      callbackUrl: input.callbackUrl,
      purpose: 'coin_purchase' as const,
      recipientType: 'customer' as const,
      recipientId: input.userId,
      reference: input.reference,
      metadata: input.metadata,
    };
    if (this.providerSecretConfigured(input.provider)) {
      return this.payments.initializePaymentProviderBacked(common);
    }
    return this.payments.initializeTransaction(common);
  }

  private providerSecretConfigured(provider: PaymentProviderName): boolean {
    const key = provider === 'paystack' ? process.env.PAYSTACK_SECRET_KEY : process.env.KORAPAY_SECRET_KEY;
    return Boolean(key && key.trim());
  }

  /** Fulfillment hook: credit coins exactly once after a verified paid webhook. */
  async fulfill(transaction: PaymentTransaction): Promise<Record<string, unknown> | undefined> {
    if (transaction.purpose !== 'coin_purchase' || transaction.status !== 'paid') {
      return undefined;
    }
    const record = await this.resolve(transaction);
    if (!record) {
      return undefined;
    }
    if (record.status === 'succeeded') {
      return { coinPurchaseId: record.id, status: record.status, replayed: true };
    }

    const entry = await this.coins.credit({
      userId: record.userId,
      amount: record.coins,
      reason: 'purchase',
      referenceId: record.reference,
      idempotencyKey: `coin_purchase:${record.id}`,
    });

    // Back the issued coins with the NGN proceeds in the platform float wallet.
    await this.creditPlatformFloat(record).catch(() => undefined);

    const updated = await this.update(record.paymentReference, {
      status: 'succeeded',
      providerReference: this.metadataString(transaction.providerPayload?.providerReference),
      coinLedgerEntryId: entry.id,
    });
    await this.recordPurchaseLedger({
      coinPurchaseId: record.id,
      direction: 'credit',
      coins: record.coins,
      reason: 'purchase',
      coinLedgerEntryId: entry.id,
      idempotencyKey: `coin_purchase_ledger:${record.id}:credit`,
    });
    this.audit?.log({
      actorId: record.userId,
      action: 'coin.purchase.fulfilled',
      entityType: 'coin_purchase',
      entityId: record.id,
      metadata: {
        coins: record.coins,
        amount: record.amount,
        coinLedgerEntryId: entry.id,
        balanceAfter: entry.balanceAfter,
      },
    });
    await this.notify(updated, 'fulfilled');
    return { coinPurchaseId: record.id, status: updated.status, coinLedgerEntryId: entry.id };
  }

  /** Reversal hook: debit the issued coins back on refund/chargeback. */
  async reverse(transaction: PaymentTransaction): Promise<Record<string, unknown> | undefined> {
    if (transaction.purpose !== 'coin_purchase') {
      return undefined;
    }
    const record = await this.resolve(transaction);
    if (!record || record.status === 'reversed') {
      return undefined;
    }
    // Only reverse coins that were actually credited.
    if (record.status === 'succeeded') {
      const entry = await this.coins.debit({
        userId: record.userId,
        amount: record.coins,
        reason: 'purchase_reversal',
        referenceId: record.reference,
        idempotencyKey: `coin_purchase:${record.id}:reversal`,
      });
      await this.recordPurchaseLedger({
        coinPurchaseId: record.id,
        direction: 'debit',
        coins: record.coins,
        reason: 'purchase_reversal',
        coinLedgerEntryId: entry.id,
        idempotencyKey: `coin_purchase_ledger:${record.id}:reversal`,
      });
      // Unwind the NGN float that backed the issued coins.
      await this.reversePlatformFloat(record).catch(() => undefined);
    }
    const updated = await this.update(record.paymentReference, { status: 'reversed' });
    this.audit?.log({
      actorId: record.userId,
      action: 'coin.purchase.reversed',
      entityType: 'coin_purchase',
      entityId: record.id,
      metadata: { coins: record.coins, amount: record.amount },
    });
    await this.notify(updated, 'reversed');
    return { coinPurchaseId: record.id, status: updated.status };
  }

  getPurchase(paymentReference: string): CoinPurchaseRecord | undefined {
    return this.byPaymentReference.get(paymentReference);
  }

  async listPurchases(userId: string): Promise<CoinPurchaseRecord[]> {
    const client: any = this.prisma;
    if (client?.coinPurchase?.findMany) {
      const rows = await client.coinPurchase
        .findMany({ where: { userId }, orderBy: { createdAt: 'desc' } })
        .catch(() => null);
      if (rows) {
        return rows.map((row: any) => this.fromRow(row));
      }
    }
    return Array.from(this.byPaymentReference.values())
      .filter((record) => record.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private async creditPlatformFloat(record: CoinPurchaseRecord): Promise<void> {
    if (!this.wallet?.recordCredit) {
      return;
    }
    await this.wallet.recordCredit({
      accountId: PLATFORM_COIN_FLOAT_ACCOUNT,
      accountType: 'platform',
      amount: record.amount,
      currency: record.currency,
      reference: `coin-float:${record.id}`,
      reason: 'manual_credit',
      metadata: { coinPurchaseId: record.id, coins: record.coins, source: 'coin_purchase' },
    });
  }

  private async reversePlatformFloat(record: CoinPurchaseRecord): Promise<void> {
    if (!this.wallet?.reverseCredit) {
      return;
    }
    await this.wallet.reverseCredit({
      accountId: PLATFORM_COIN_FLOAT_ACCOUNT,
      accountType: 'platform',
      amount: record.amount,
      currency: record.currency,
      reference: `coin-float:${record.id}:reversal`,
      reason: 'refund',
      originalReference: `coin-float:${record.id}`,
      metadata: { coinPurchaseId: record.id, coins: record.coins, source: 'coin_purchase_reversal' },
    });
  }

  private async resolve(transaction: PaymentTransaction): Promise<CoinPurchaseRecord | undefined> {
    const byMeta = this.metadataString(transaction.metadata?.coinPurchaseId);
    if (byMeta) {
      const local = Array.from(this.byPaymentReference.values()).find((record) => record.id === byMeta);
      if (local) {
        return local;
      }
    }
    return this.findByPaymentReference(transaction.reference);
  }

  private async findByPaymentReference(paymentReference: string): Promise<CoinPurchaseRecord | undefined> {
    const local = this.byPaymentReference.get(paymentReference);
    if (local) {
      return local;
    }
    const client: any = this.prisma;
    if (client?.coinPurchase?.findUnique) {
      const row = await client.coinPurchase.findUnique({ where: { paymentReference } }).catch(() => null);
      if (row) {
        const record = this.fromRow(row);
        this.byPaymentReference.set(record.paymentReference, record);
        return record;
      }
    }
    return undefined;
  }

  private async persist(record: CoinPurchaseRecord): Promise<void> {
    this.byPaymentReference.set(record.paymentReference, record);
    const client: any = this.prisma;
    if (client?.coinPurchase?.create) {
      await client.coinPurchase
        .create({
          data: {
            id: record.id,
            userId: record.userId,
            coins: record.coins,
            amount: record.amount,
            currency: record.currency,
            provider: record.provider,
            packageId: record.packageId,
            reference: record.reference,
            paymentReference: record.paymentReference,
            status: record.status,
            metadata: record.metadata ?? undefined,
          },
        })
        .catch(() => undefined);
    }
  }

  private async update(paymentReference: string, patch: Partial<CoinPurchaseRecord>): Promise<CoinPurchaseRecord> {
    const current = this.byPaymentReference.get(paymentReference) as CoinPurchaseRecord;
    const merged: CoinPurchaseRecord = { ...current, ...patch, updatedAt: new Date().toISOString() };
    this.byPaymentReference.set(paymentReference, merged);
    const client: any = this.prisma;
    if (client?.coinPurchase?.update) {
      await client.coinPurchase
        .update({
          where: { paymentReference },
          data: {
            status: merged.status,
            providerReference: merged.providerReference ?? null,
            coinLedgerEntryId: merged.coinLedgerEntryId ?? null,
          },
        })
        .catch(() => undefined);
    }
    return merged;
  }

  private async recordPurchaseLedger(input: {
    coinPurchaseId: string;
    direction: 'credit' | 'debit';
    coins: number;
    reason: 'purchase' | 'purchase_reversal';
    coinLedgerEntryId?: string;
    idempotencyKey: string;
  }): Promise<void> {
    const client: any = this.prisma;
    if (client?.coinPurchaseLedger?.create) {
      await client.coinPurchaseLedger
        .create({
          data: {
            coinPurchaseId: input.coinPurchaseId,
            direction: input.direction,
            coins: input.coins,
            reason: input.reason,
            coinLedgerEntryId: input.coinLedgerEntryId ?? null,
            idempotencyKey: input.idempotencyKey,
          },
        })
        .catch(() => undefined);
    }
  }

  private async notify(record: CoinPurchaseRecord, phase: 'fulfilled' | 'reversed'): Promise<void> {
    if (!this.notifications?.enqueueDurable) {
      return;
    }
    const title = phase === 'fulfilled' ? 'Coins added' : 'Coin purchase reversed';
    const body =
      phase === 'fulfilled'
        ? `${record.coins} coins have been added to your wallet.`
        : `Your purchase of ${record.coins} coins was reversed.`;
    await this.notifications
      .enqueueDurable({
        userId: record.userId,
        title,
        body,
        dedupeKey: `coin_purchase:${record.id}:${phase}`,
        payload: { coinPurchaseId: record.id, coins: record.coins, status: record.status },
      })
      .catch(() => undefined);
  }

  private fromRow(row: any): CoinPurchaseRecord {
    return {
      id: row.id,
      userId: row.userId,
      coins: Number(row.coins),
      amount: Number(row.amount),
      currency: row.currency,
      provider: row.provider,
      packageId: row.packageId,
      reference: row.reference,
      paymentReference: row.paymentReference,
      status: row.status,
      providerReference: row.providerReference ?? undefined,
      coinLedgerEntryId: row.coinLedgerEntryId ?? undefined,
      metadata: row.metadata ?? undefined,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    };
  }

  private metadataString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }
}

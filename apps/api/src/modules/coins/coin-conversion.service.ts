import { randomUUID } from 'crypto';
import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/notification.service';
import { WalletService, type WalletAccountType } from '../wallet/wallet.service';
import { CoinLedgerService } from './coin-ledger.service';

export const PLATFORM_COIN_FLOAT_ACCOUNT = 'platform:fees';

export interface CoinConversionConfig {
  /** NGN paid per coin converted. */
  readonly rate: number;
  /** Platform fee as a percentage of the gross NGN value. */
  readonly feePercent: number;
}

export interface CoinConversionQuote {
  readonly coins: number;
  readonly rate: number;
  readonly feePercent: number;
  readonly grossAmount: number;
  readonly feeAmount: number;
  readonly netAmount: number;
  readonly currency: string;
}

export type CoinConversionStatus = 'pending' | 'succeeded' | 'failed';

export interface CoinConversionRecord extends CoinConversionQuote {
  id: string;
  userId: string;
  status: CoinConversionStatus;
  reference: string;
  coinLedgerEntryId?: string;
  walletLedgerEntryId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ConvertCoinsInput {
  readonly userId: string;
  readonly coins: number;
  readonly accountType?: WalletAccountType;
  readonly reference?: string;
  readonly metadata?: Record<string, unknown>;
}

/**
 * Phase 5 — Coin → Money conversion. A creator burns coins for withdrawable NGN:
 *   gross = coins * rate, fee = gross * feePercent, net = gross - fee.
 *
 * Money conservation: the `net` NGN is credited to the creator's wallet and the
 * same `net` is debited from the platform float (`platform:fees`) that backs the
 * coins — the platform fee is simply retained in the float. The whole thing is
 * keyed by `reference`/idempotencyKey so coins can never be double-converted, and
 * if any leg fails the coin debit is the single authoritative burn.
 */
@Injectable()
export class CoinConversionService {
  private readonly byReference = new Map<string, CoinConversionRecord>();
  private config: CoinConversionConfig;

  constructor(
    private readonly coins: CoinLedgerService,
    @Optional() private readonly wallet?: WalletService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly notifications?: NotificationService,
  ) {
    this.config = this.loadEnvConfig();
  }

  getConfig(): CoinConversionConfig {
    return { ...this.config };
  }

  /** Admin economy panel (Phase 13) overrides the rate / fee at runtime. */
  setConfig(patch: Partial<CoinConversionConfig>): CoinConversionConfig {
    if (patch.rate !== undefined) {
      if (!Number.isFinite(patch.rate) || patch.rate <= 0) {
        throw new Error('COIN_CONVERSION_RATE must be a positive number');
      }
      this.config = { ...this.config, rate: patch.rate };
    }
    if (patch.feePercent !== undefined) {
      if (!Number.isFinite(patch.feePercent) || patch.feePercent < 0 || patch.feePercent >= 100) {
        throw new Error('COIN_CONVERSION_FEE_PERCENT must be between 0 and 100');
      }
      this.config = { ...this.config, feePercent: patch.feePercent };
    }
    this.audit?.log({
      action: 'coin.conversion.config_updated',
      entityType: 'coin_conversion_config',
      entityId: 'global',
      metadata: { ...this.config },
    });
    return { ...this.config };
  }

  quote(coins: number): CoinConversionQuote {
    this.assertPositiveInteger(coins);
    const { rate, feePercent } = this.config;
    const grossAmount = this.round2(coins * rate);
    const feeAmount = this.round2((grossAmount * feePercent) / 100);
    const netAmount = this.round2(grossAmount - feeAmount);
    return Object.freeze({ coins, rate, feePercent, grossAmount, feeAmount, netAmount, currency: 'NGN' });
  }

  async convert(input: ConvertCoinsInput): Promise<CoinConversionRecord> {
    if (!input.userId) {
      throw new Error('Coin conversions require an authenticated user');
    }
    this.assertPositiveInteger(input.coins);
    const id = randomUUID();
    const reference = input.reference?.trim() || `coin-conversion:${id}`;

    const existing = await this.findByReference(reference);
    if (existing) {
      return existing;
    }

    const quote = this.quote(input.coins);
    const accountType: WalletAccountType = input.accountType ?? 'creator';
    const now = new Date().toISOString();

    // 1) Authoritative burn of the coins (idempotent on reference).
    const coinEntry = await this.coins.debit({
      userId: input.userId,
      amount: input.coins,
      reason: 'conversion',
      referenceId: reference,
      idempotencyKey: `coin_conversion:${reference}`,
    });

    // 2) Pay the creator their net NGN, sourced from the platform float.
    let walletEntryId: string | undefined;
    if (this.wallet) {
      if (this.wallet.recordDebit) {
        await this.wallet.recordDebit({
          accountId: PLATFORM_COIN_FLOAT_ACCOUNT,
          accountType: 'platform',
          amount: quote.netAmount,
          currency: quote.currency,
          reference: `coin-conversion:${id}:float`,
          reason: 'withdrawal',
          metadata: { coinConversionId: id, coins: input.coins, source: 'coin_conversion' },
        });
      }
      const credit = await this.wallet.recordCredit({
        accountId: input.userId,
        accountType,
        amount: quote.netAmount,
        currency: quote.currency,
        reference: `coin-conversion:${id}`,
        reason: 'manual_credit',
        metadata: {
          coinConversionId: id,
          coins: input.coins,
          grossAmount: quote.grossAmount,
          feeAmount: quote.feeAmount,
          source: 'coin_conversion',
        },
      });
      walletEntryId = credit.id;
    }

    const record: CoinConversionRecord = {
      ...quote,
      id,
      userId: input.userId,
      status: 'succeeded',
      reference,
      coinLedgerEntryId: coinEntry.id,
      walletLedgerEntryId: walletEntryId,
      metadata: input.metadata,
      createdAt: now,
      updatedAt: now,
    };
    await this.persist(record);
    this.audit?.log({
      actorId: input.userId,
      action: 'coin.conversion.succeeded',
      entityType: 'coin_conversion',
      entityId: id,
      metadata: {
        coins: input.coins,
        rate: quote.rate,
        feePercent: quote.feePercent,
        grossAmount: quote.grossAmount,
        feeAmount: quote.feeAmount,
        netAmount: quote.netAmount,
        coinLedgerEntryId: coinEntry.id,
        walletLedgerEntryId: walletEntryId,
      },
    });
    await this.notify(record);
    return record;
  }

  getConversion(reference: string): CoinConversionRecord | undefined {
    return this.byReference.get(reference);
  }

  async listConversions(userId: string): Promise<CoinConversionRecord[]> {
    const client: any = this.prisma;
    if (client?.coinConversion?.findMany) {
      const rows = await client.coinConversion
        .findMany({ where: { userId }, orderBy: { createdAt: 'desc' } })
        .catch(() => null);
      if (rows) {
        return rows.map((row: any) => this.fromRow(row));
      }
    }
    return Array.from(this.byReference.values())
      .filter((record) => record.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private async findByReference(reference: string): Promise<CoinConversionRecord | undefined> {
    const local = this.byReference.get(reference);
    if (local) {
      return local;
    }
    const client: any = this.prisma;
    if (client?.coinConversion?.findUnique) {
      const row = await client.coinConversion.findUnique({ where: { reference } }).catch(() => null);
      if (row) {
        const record = this.fromRow(row);
        this.byReference.set(record.reference, record);
        return record;
      }
    }
    return undefined;
  }

  private async persist(record: CoinConversionRecord): Promise<void> {
    this.byReference.set(record.reference, record);
    const client: any = this.prisma;
    if (client?.coinConversion?.create) {
      await client.coinConversion
        .create({
          data: {
            id: record.id,
            userId: record.userId,
            coins: record.coins,
            rate: record.rate,
            feePercent: record.feePercent,
            grossAmount: record.grossAmount,
            feeAmount: record.feeAmount,
            netAmount: record.netAmount,
            currency: record.currency,
            status: record.status,
            reference: record.reference,
            coinLedgerEntryId: record.coinLedgerEntryId ?? null,
            walletLedgerEntryId: record.walletLedgerEntryId ?? null,
            metadata: record.metadata ?? undefined,
          },
        })
        .catch(() => undefined);
    }
  }

  private async notify(record: CoinConversionRecord): Promise<void> {
    if (!this.notifications?.enqueueDurable) {
      return;
    }
    await this.notifications
      .enqueueDurable({
        userId: record.userId,
        title: 'Coins converted',
        body: `${record.coins} coins were converted to ${record.netAmount} ${record.currency} in your wallet.`,
        dedupeKey: `coin_conversion:${record.id}`,
        payload: { coinConversionId: record.id, coins: record.coins, netAmount: record.netAmount },
      })
      .catch(() => undefined);
  }

  private fromRow(row: any): CoinConversionRecord {
    return {
      id: row.id,
      userId: row.userId,
      coins: Number(row.coins),
      rate: Number(row.rate),
      feePercent: Number(row.feePercent),
      grossAmount: Number(row.grossAmount),
      feeAmount: Number(row.feeAmount),
      netAmount: Number(row.netAmount),
      currency: row.currency,
      status: row.status,
      reference: row.reference,
      coinLedgerEntryId: row.coinLedgerEntryId ?? undefined,
      walletLedgerEntryId: row.walletLedgerEntryId ?? undefined,
      metadata: row.metadata ?? undefined,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    };
  }

  private loadEnvConfig(): CoinConversionConfig {
    const rate = Number(process.env.COIN_CONVERSION_RATE);
    const feePercent = Number(process.env.COIN_CONVERSION_FEE_PERCENT);
    return {
      rate: Number.isFinite(rate) && rate > 0 ? rate : 0.8,
      feePercent: Number.isFinite(feePercent) && feePercent >= 0 && feePercent < 100 ? feePercent : 10,
    };
  }

  private round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private assertPositiveInteger(coins: number): void {
    if (!Number.isInteger(coins) || coins <= 0) {
      throw new Error('Coin amount must be a positive integer');
    }
  }
}

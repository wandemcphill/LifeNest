import { randomUUID } from 'crypto';
import { Injectable, Optional } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import { WalletService } from '../wallet/wallet.service';
import { CoinTippingService } from '../coins/coin-tipping.service';
import { TipCommissionConfig } from '../tipping/tip-commission.config';

export const PLATFORM_FEES_ACCOUNT = 'platform:fees';

export type BoostCurrency = 'NGN' | 'COINS';

/**
 * The live surface a boost is sent on. Each maps to a polymorphic tip target type
 * so coin boosts settle against the authoritative coin ledger with the right
 * provenance: a live audio/video stream, an interactive room, or a replay (VOD).
 */
export type BoostSurface = 'LIVESTREAM' | 'ROOM' | 'REPLAY';

const SURFACE_TARGET_TYPE: Record<BoostSurface, 'LIVESTREAM' | 'ROOM' | 'REPLAY'> = {
  LIVESTREAM: 'LIVESTREAM',
  ROOM: 'ROOM',
  REPLAY: 'REPLAY',
};

export interface SendBoostInput {
  readonly senderId: string;
  readonly recipientId: string;
  readonly roomId: string;
  readonly currency: BoostCurrency;
  readonly amount: number;
  readonly boostType?: string;
  readonly reference?: string;
  readonly senderAccountType?: 'customer' | 'creator' | 'professional';
  /** Defaults to LIVESTREAM for backwards compatibility. */
  readonly surface?: BoostSurface;
}

export interface BoostReceipt {
  readonly reference: string;
  readonly roomId: string;
  readonly surface: BoostSurface;
  readonly senderId: string;
  readonly recipientId: string;
  readonly currency: BoostCurrency;
  readonly amount: number;
  readonly creatorShare: number;
  readonly platformShare: number;
  readonly boostType?: string;
}

/**
 * Phase 12 — livestream boosting. Coin boosts route through the authoritative
 * {@link CoinTippingService}; NGN boosts split the wallet (creator share +
 * platform commission via {@link TipCommissionConfig}). Every boost is persisted
 * for creator analytics, reflected in wallet history (the ledger movements), and
 * surfaced to the creator as a notification.
 */
@Injectable()
export class LivestreamBoostService {
  private readonly boosts: BoostReceipt[] = [];
  private readonly seen = new Set<string>();

  constructor(
    private readonly wallet: WalletService,
    private readonly coinTips: CoinTippingService,
    @Optional() private readonly commission?: TipCommissionConfig,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async sendBoost(input: SendBoostInput): Promise<BoostReceipt> {
    if (!input.senderId || !input.recipientId) {
      throw new Error('Boosts require a sender and recipient');
    }
    if (input.senderId === input.recipientId) {
      throw new Error('You cannot boost yourself');
    }
    if (!input.roomId) {
      throw new Error('Livestream boosts require a roomId');
    }
    if (!(input.amount > 0)) {
      throw new Error('Boost amount must be positive');
    }

    const surface: BoostSurface = input.surface ?? 'LIVESTREAM';
    const targetType = SURFACE_TARGET_TYPE[surface];
    const reference = `boost:${input.reference?.trim() || randomUUID()}`;
    if (this.seen.has(reference)) {
      return this.boosts.find((b) => b.reference === reference)!;
    }

    let creatorShare: number;
    let platformShare: number;

    if (input.currency === 'COINS') {
      const result = await this.coinTips.sendCoinTip({
        senderId: input.senderId,
        recipientId: input.recipientId,
        coins: input.amount,
        targetType,
        contentId: input.roomId,
        reference,
      });
      creatorShare = result.creatorAmount;
      platformShare = result.platformCut;
    } else if (input.currency === 'NGN') {
      const percent = this.commission?.getPercent() ?? 40;
      platformShare = Math.round(input.amount * (percent / 100) * 100) / 100;
      creatorShare = Math.round((input.amount - platformShare) * 100) / 100;

      await this.wallet.recordDebit({
        accountId: input.senderId,
        accountType: input.senderAccountType ?? 'customer',
        amount: input.amount,
        reference: `${reference}:debit`,
        reason: 'adjustment',
        metadata: { kind: 'livestream_boost', roomId: input.roomId },
      });
      if (creatorShare > 0) {
        await this.wallet.recordCredit({
          accountId: input.recipientId,
          accountType: 'creator',
          amount: creatorShare,
          reference: `${reference}:creator`,
          reason: 'payment_split',
          metadata: { kind: 'livestream_boost', roomId: input.roomId, senderId: input.senderId },
        });
      }
      if (platformShare > 0) {
        await this.wallet.recordCredit({
          accountId: PLATFORM_FEES_ACCOUNT,
          accountType: 'platform',
          amount: platformShare,
          reference: `${reference}:platform`,
          reason: 'payment_split',
          metadata: { kind: 'livestream_boost', roomId: input.roomId },
        });
      }
    } else {
      throw new Error('Unsupported boost currency');
    }

    const receipt: BoostReceipt = Object.freeze({
      reference,
      roomId: input.roomId,
      surface,
      senderId: input.senderId,
      recipientId: input.recipientId,
      currency: input.currency,
      amount: input.amount,
      creatorShare,
      platformShare,
      boostType: input.boostType,
    });
    this.seen.add(reference);
    this.boosts.push(receipt);
    await this.persist(receipt);
    await this.notify(receipt);
    this.audit?.log({
      actorId: input.senderId,
      action: 'livestream.boost.sent',
      entityType: 'livestream_boost',
      entityId: reference,
      metadata: { ...receipt },
    });
    return receipt;
  }

  listRoomBoosts(roomId: string): BoostReceipt[] {
    return this.boosts.filter((b) => b.roomId === roomId);
  }

  creatorBoostTotals(creatorId: string): { count: number; ngn: number; coins: number } {
    const received = this.boosts.filter((b) => b.recipientId === creatorId);
    return {
      count: received.length,
      ngn: received.filter((b) => b.currency === 'NGN').reduce((sum, b) => sum + b.creatorShare, 0),
      coins: received.filter((b) => b.currency === 'COINS').reduce((sum, b) => sum + b.creatorShare, 0),
    };
  }

  private async persist(receipt: BoostReceipt): Promise<void> {
    const client: any = this.prisma;
    if (client?.livestreamBoost?.create) {
      await client.livestreamBoost
        .create({
          data: {
            id: randomUUID(),
            roomId: receipt.roomId,
            senderId: receipt.senderId,
            recipientId: receipt.recipientId,
            currency: receipt.currency,
            amount: receipt.amount,
            creatorShare: receipt.creatorShare,
            platformShare: receipt.platformShare,
            boostType: receipt.boostType ?? null,
            reference: receipt.reference,
            metadata: { surface: receipt.surface },
          },
        })
        .catch(() => undefined);
    }
  }

  private async notify(receipt: BoostReceipt): Promise<void> {
    if (!this.notifications) {
      return;
    }
    await this.notifications
      .enqueueDurable({
        userId: receipt.recipientId,
        title: 'You received a livestream boost',
        body: `You received a ${receipt.currency === 'COINS' ? `${receipt.amount} coin` : `₦${receipt.amount}`} boost.`,
        dedupeKey: `${receipt.reference}:received`,
        payload: { ...receipt },
      })
      .catch(() => undefined);
  }
}

import { randomUUID } from 'crypto';
import { Injectable, Optional } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import { WalletService } from '../wallet/wallet.service';
import { CoinTippingService } from '../coins/coin-tipping.service';
import { TipCommissionConfig } from '../tipping/tip-commission.config';

export const PLATFORM_FEES_ACCOUNT = 'platform:fees';

export type GiftCurrency = 'NGN' | 'COINS';

/**
 * The live surface a gift is sent on. Each maps to a polymorphic tip target type
 * so coin gifts settle against the authoritative coin ledger with the right
 * provenance: a live audio/video stream, an interactive room, or a replay (VOD).
 */
export type GiftSurface = 'LIVESTREAM' | 'ROOM' | 'REPLAY';

const SURFACE_TARGET_TYPE: Record<GiftSurface, 'LIVESTREAM' | 'ROOM' | 'REPLAY'> = {
  LIVESTREAM: 'LIVESTREAM',
  ROOM: 'ROOM',
  REPLAY: 'REPLAY',
};

export interface SendGiftInput {
  readonly senderId: string;
  readonly recipientId: string;
  readonly roomId: string;
  readonly currency: GiftCurrency;
  readonly amount: number;
  readonly giftType?: string;
  readonly reference?: string;
  readonly senderAccountType?: 'customer' | 'creator' | 'professional';
  /** Defaults to LIVESTREAM for backwards compatibility. */
  readonly surface?: GiftSurface;
}

export interface GiftReceipt {
  readonly reference: string;
  readonly roomId: string;
  readonly surface: GiftSurface;
  readonly senderId: string;
  readonly recipientId: string;
  readonly currency: GiftCurrency;
  readonly amount: number;
  readonly creatorShare: number;
  readonly platformShare: number;
  readonly giftType?: string;
}

/**
 * Phase 12 — livestream gifting. Coin gifts route through the authoritative
 * {@link CoinTippingService}; NGN gifts split the wallet (creator share +
 * platform commission via {@link TipCommissionConfig}). Every gift is persisted
 * for creator analytics, reflected in wallet history (the ledger movements), and
 * surfaced to the creator as a notification.
 */
@Injectable()
export class LivestreamGiftService {
  private readonly gifts: GiftReceipt[] = [];
  private readonly seen = new Set<string>();

  constructor(
    private readonly wallet: WalletService,
    private readonly coinTips: CoinTippingService,
    @Optional() private readonly commission?: TipCommissionConfig,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async sendGift(input: SendGiftInput): Promise<GiftReceipt> {
    if (!input.senderId || !input.recipientId) {
      throw new Error('Gifts require a sender and recipient');
    }
    if (input.senderId === input.recipientId) {
      throw new Error('You cannot gift yourself');
    }
    if (!input.roomId) {
      throw new Error('Livestream gifts require a roomId');
    }
    if (!(input.amount > 0)) {
      throw new Error('Gift amount must be positive');
    }

    const surface: GiftSurface = input.surface ?? 'LIVESTREAM';
    const targetType = SURFACE_TARGET_TYPE[surface];
    const reference = `gift:${input.reference?.trim() || randomUUID()}`;
    if (this.seen.has(reference)) {
      return this.gifts.find((g) => g.reference === reference)!;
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
        metadata: { kind: 'livestream_gift', roomId: input.roomId },
      });
      if (creatorShare > 0) {
        await this.wallet.recordCredit({
          accountId: input.recipientId,
          accountType: 'creator',
          amount: creatorShare,
          reference: `${reference}:creator`,
          reason: 'payment_split',
          metadata: { kind: 'livestream_gift', roomId: input.roomId, senderId: input.senderId },
        });
      }
      if (platformShare > 0) {
        await this.wallet.recordCredit({
          accountId: PLATFORM_FEES_ACCOUNT,
          accountType: 'platform',
          amount: platformShare,
          reference: `${reference}:platform`,
          reason: 'payment_split',
          metadata: { kind: 'livestream_gift', roomId: input.roomId },
        });
      }
    } else {
      throw new Error('Unsupported gift currency');
    }

    const receipt: GiftReceipt = Object.freeze({
      reference,
      roomId: input.roomId,
      surface,
      senderId: input.senderId,
      recipientId: input.recipientId,
      currency: input.currency,
      amount: input.amount,
      creatorShare,
      platformShare,
      giftType: input.giftType,
    });
    this.seen.add(reference);
    this.gifts.push(receipt);
    await this.persist(receipt);
    await this.notify(receipt);
    this.audit?.log({
      actorId: input.senderId,
      action: 'livestream.gift.sent',
      entityType: 'livestream_gift',
      entityId: reference,
      metadata: { ...receipt },
    });
    return receipt;
  }

  listRoomGifts(roomId: string): GiftReceipt[] {
    return this.gifts.filter((g) => g.roomId === roomId);
  }

  creatorGiftTotals(creatorId: string): { count: number; ngn: number; coins: number } {
    const received = this.gifts.filter((g) => g.recipientId === creatorId);
    return {
      count: received.length,
      ngn: received.filter((g) => g.currency === 'NGN').reduce((sum, g) => sum + g.creatorShare, 0),
      coins: received.filter((g) => g.currency === 'COINS').reduce((sum, g) => sum + g.creatorShare, 0),
    };
  }

  private async persist(receipt: GiftReceipt): Promise<void> {
    const client: any = this.prisma;
    if (client?.livestreamGift?.create) {
      await client.livestreamGift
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
            giftType: receipt.giftType ?? null,
            reference: receipt.reference,
            metadata: { surface: receipt.surface },
          },
        })
        .catch(() => undefined);
    }
  }

  private async notify(receipt: GiftReceipt): Promise<void> {
    if (!this.notifications) {
      return;
    }
    await this.notifications
      .enqueueDurable({
        userId: receipt.recipientId,
        title: 'You received a livestream gift',
        body: `You received a ${receipt.currency === 'COINS' ? `${receipt.amount} coin` : `₦${receipt.amount}`} gift.`,
        dedupeKey: `${receipt.reference}:received`,
        payload: { ...receipt },
      })
      .catch(() => undefined);
  }
}

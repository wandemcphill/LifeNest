import { randomUUID } from 'crypto';
import { Injectable, Optional } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/notification.service';
import { TipCommissionConfig } from '../tipping/tip-commission.config';
import { normalizeTipTargetType, type TipTargetType } from '../tipping/tip-target-type';
import { CoinLedgerService } from './coin-ledger.service';

export const PLATFORM_COINS_ACCOUNT = 'platform:coins';

export interface SendCoinTipInput {
  readonly senderId: string;
  readonly recipientId: string;
  readonly coins: number;
  readonly targetType?: string;
  readonly contentId?: string;
  readonly reference?: string;
  readonly idempotencyKey?: string;
  readonly note?: string;
}

export interface CoinTipResult {
  readonly status: 'accepted';
  readonly reference: string;
  readonly currency: 'COINS';
  readonly targetType: TipTargetType;
  readonly coins: number;
  readonly platformCut: number;
  readonly creatorAmount: number;
  readonly platformPercentage: number;
  readonly senderBalance: number;
  readonly creatorBalance: number;
}

/**
 * Phase 6 — coin-denominated universal tipping. Mirrors the NGN appreciation
 * flow (platform cut → creator credit → notification) against the authoritative,
 * hash-chained {@link CoinLedgerService}. Coins are conserved: the sender is
 * debited the full amount; creator + platform credits sum back to it. Idempotent
 * per reference via the coin ledger's idempotencyKey replay guard.
 */
@Injectable()
export class CoinTippingService {
  constructor(
    private readonly coins: CoinLedgerService,
    @Optional() private readonly commission?: TipCommissionConfig,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async sendCoinTip(input: SendCoinTipInput): Promise<CoinTipResult> {
    const senderId = this.requireText(input.senderId, 'senderId');
    const recipientId = this.requireText(input.recipientId, 'recipientId');
    if (senderId === recipientId) {
      throw new Error('Coin tips cannot be sent to yourself');
    }
    if (!Number.isInteger(input.coins) || input.coins <= 0) {
      throw new Error('Coin tip amount must be a positive integer');
    }

    const reference = (input.idempotencyKey || input.reference || `coin_tip:${randomUUID()}`).trim();
    const targetType = normalizeTipTargetType(input.targetType) ?? 'REEL';
    const platformPercentage = this.commission?.getPercent() ?? 40;
    // floor keeps coin amounts integral; creator gets the remainder so coins are conserved.
    const platformCut = Math.floor((input.coins * platformPercentage) / 100);
    const creatorAmount = input.coins - platformCut;

    await this.coins.debit({
      userId: senderId,
      amount: input.coins,
      reason: 'tip_sent',
      idempotencyKey: `${reference}:debit`,
      referenceId: reference,
    });
    if (creatorAmount > 0) {
      await this.coins.credit({
        userId: recipientId,
        amount: creatorAmount,
        reason: 'tip_received',
        idempotencyKey: `${reference}:credit`,
        referenceId: reference,
      });
    }
    if (platformCut > 0) {
      await this.coins.credit({
        userId: PLATFORM_COINS_ACCOUNT,
        amount: platformCut,
        reason: 'tip_received',
        idempotencyKey: `${reference}:platform`,
        referenceId: reference,
      });
    }

    this.audit?.log({
      actorId: senderId,
      action: 'coin.tip.sent',
      entityType: 'coin_tip',
      entityId: reference,
      metadata: { senderId, recipientId, coins: input.coins, creatorAmount, platformCut, targetType, contentId: input.contentId },
    });
    await this.notify(recipientId, creatorAmount, targetType, reference);

    return Object.freeze({
      status: 'accepted' as const,
      reference,
      currency: 'COINS' as const,
      targetType,
      coins: input.coins,
      platformCut,
      creatorAmount,
      platformPercentage,
      senderBalance: this.coins.getBalance(senderId).balance,
      creatorBalance: this.coins.getBalance(recipientId).balance,
    });
  }

  private async notify(recipientId: string, coins: number, targetType: TipTargetType, reference: string): Promise<void> {
    if (!this.notifications) {
      return;
    }
    await this.notifications
      .enqueueDurable({
        userId: recipientId,
        title: 'You received a coin tip',
        body: `You received ${coins} coins on your ${targetType.toLowerCase()}.`,
        dedupeKey: `coin_tip:${reference}:received`,
        payload: { coins, targetType, reference, currency: 'COINS' },
      })
      .catch(() => undefined);
  }

  private requireText(value: string | undefined, label: string): string {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) {
      throw new Error(`${label} is required`);
    }
    return text;
  }
}

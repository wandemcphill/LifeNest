import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { OperationalOutboxService } from '../operational-outbox/operational-outbox.service';
import { WalletService, type WalletAccountType } from '../wallet/wallet.service';
import { TipCommissionConfig } from './tip-commission.config';
import { normalizeTipTargetType, type TipTargetType } from './tip-target-type';

export type AppreciationRecipientType = 'creator' | 'professional';

export interface AppreciationContentSafetyInput {
  readonly moderationState?: string;
  readonly moderationStatus?: string;
  readonly status?: string;
  readonly misinformationRisk?: number;
  readonly misinformationScore?: number;
  readonly unsafe?: boolean;
  readonly flagged?: boolean;
  readonly amplificationAllowed?: boolean;
  readonly source?: string;
}

export interface SendAppreciationInput {
  readonly idempotencyKey?: string;
  readonly senderId?: string;
  readonly senderRole?: string;
  readonly recipientId?: string;
  readonly recipientType?: string;
  readonly amount?: number;
  readonly currency?: string;
  readonly contextType?: string;
  readonly contentType?: string;
  readonly contentId?: string;
  readonly targetType?: string;
  readonly roomId?: string;
  readonly note?: string;
  readonly contentSafety?: AppreciationContentSafetyInput;
  readonly metadata?: Record<string, unknown>;
  readonly offline?: boolean;
  readonly deferred?: boolean;
  readonly paymentDeferred?: boolean;
  readonly deferredFinancialRequest?: boolean;
  readonly allowOffline?: boolean;
}

export interface AppreciationResult {
  readonly status: 'accepted';
  readonly accepted: true;
  readonly paymentStatus: 'charged';
  readonly deduped: boolean;
  readonly appreciationId: string;
  readonly reference: string;
  readonly amount: number;
  readonly currency: string;
  readonly platformFee: number;
  readonly creatorAmount: number;
  readonly recipient: {
    readonly id: string;
    readonly type: AppreciationRecipientType;
    readonly displayName?: string;
  };
  readonly receipt: Record<string, unknown>;
  readonly creatorReceipt: Record<string, unknown>;
  readonly earnings: {
    readonly id: string;
    readonly status: 'pending';
    readonly holdUntil: string;
  };
  readonly safety: {
    readonly moderationState: string;
    readonly misinformationRisk: number;
  };
  readonly rankingIsolation: {
    readonly affectsRanking: false;
    readonly affectsVisibility: false;
    readonly affectsRecommendations: false;
    readonly signal: 'none';
  };
}

export type AppreciationFailureCode =
  | 'safety_blocked'
  | 'insufficient_funds'
  | 'idempotency_conflict';

export interface AppreciationFailureResult {
  readonly status: 'failed';
  readonly accepted: false;
  readonly paymentStatus: 'not_charged';
  readonly failure: AppreciationFailureCode;
  readonly message: string;
}

interface NormalizedAppreciationCommand {
  readonly idempotencyKey: string;
  readonly senderId: string;
  readonly senderRole?: string;
  readonly recipientId: string;
  readonly recipientType: AppreciationRecipientType;
  readonly amount: number;
  readonly currency: string;
  readonly contextType: string;
  readonly contentType?: string;
  readonly contentId?: string;
  readonly note?: string;
  readonly contentSafety?: AppreciationContentSafetyInput;
  readonly metadata?: Record<string, unknown>;
}

interface RecipientEligibility {
  readonly id: string;
  readonly type: AppreciationRecipientType;
  readonly displayName?: string;
  readonly walletAccountType: WalletAccountType;
}

interface ContentSafetySnapshot {
  readonly moderationState: string;
  readonly misinformationRisk: number;
  readonly threshold: 0.35;
  readonly source: string;
  readonly contentType?: string;
  readonly contentId?: string;
}

interface LedgerAppendInput {
  readonly accountId: string;
  readonly accountType: WalletAccountType;
  readonly walletId: string;
  readonly direction: 'credit' | 'debit';
  readonly amount: number;
  readonly currency: string;
  readonly balanceAfter: number;
  readonly reference: string;
  readonly reason: 'payment_split' | 'adjustment';
  readonly entryType: 'tip' | 'platform_commission';
  readonly metadata: Record<string, unknown>;
}

const PLATFORM_ACCOUNT_ID = 'platform:fees';
const GENESIS_HASH = 'genesis';
const APPRECIATION_MIN_AMOUNT = 1;
const APPRECIATION_MAX_AMOUNT = 500;
const CREATOR_HOLD_DAYS = 7;
const MISINFORMATION_THRESHOLD = 0.35;
const APPRECIATION_UNAVAILABLE_MESSAGE = "Appreciation isn't available right now.";
const APPRECIATION_CONTENT_UNAVAILABLE_MESSAGE =
  "Appreciation isn't available for this content.";
const APPRECIATION_INSUFFICIENT_FUNDS_MESSAGE = 'Insufficient wallet balance.';
const IDEMPOTENCY_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class TippingService {
  private readonly commissionConfig: TipCommissionConfig;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly outbox?: OperationalOutboxService,
    @Optional() private readonly wallets?: WalletService,
    @Optional() commissionConfig?: TipCommissionConfig,
  ) {
    this.commissionConfig = commissionConfig ?? new TipCommissionConfig();
  }

  getCommissionPercent(): number {
    return this.commissionConfig.getPercent();
  }

  setCommissionPercent(percent: number): number {
    return this.commissionConfig.setPercent(percent);
  }

  sendTip(amount: number) {
    const split = this.calculateAppreciationSplit(amount);

    return {
      creatorShare: split.creatorAmount,
      platformShare: split.platformFee,
    };
  }

  async sendAppreciation(
    input: SendAppreciationInput = {},
  ): Promise<AppreciationResult> {
    const prisma = this.requirePrisma();
    const command = this.normalizeCommand(input);
    const requestHash = this.hashRequest(command);
    const replay = await this.findIdempotentReplay(
      prisma,
      command.idempotencyKey,
      requestHash,
    );

    if (replay) {
      return replay;
    }

    try {
      const result = await this.runDurableTransaction(prisma, async (tx) => {
        const inTransactionReplay = await this.findIdempotentReplay(
          tx,
          command.idempotencyKey,
          requestHash,
        );

        if (inTransactionReplay) {
          return inTransactionReplay;
        }

        const sender = await this.requireSender(tx, command.senderId);
        const recipient = await this.requireRecipientEligibility(tx, command);
        const safety = await this.requireContentSafety(tx, command, recipient);
        const split = this.calculateAppreciationSplit(command.amount);
        const reference = this.createReference('appreciation');
        const now = new Date();
        const holdUntil = new Date(
          now.getTime() + CREATOR_HOLD_DAYS * 24 * 60 * 60 * 1000,
        );

        const senderWallet = await this.requireSenderWallet(tx, command);
        const debitedSenderWallet = await this.debitSenderWallet(
          tx,
          senderWallet,
          split.grossAmount,
          command.currency,
        );
        const platformWallet = await this.creditPlatformWallet(
          tx,
          split.platformFee,
          command.currency,
        );
        const ledgerMetadata = {
          appreciationReference: reference,
          idempotencyKey: command.idempotencyKey,
          senderId: command.senderId,
          recipientId: command.recipientId,
          recipientType: command.recipientType,
          contextType: command.contextType,
          contentType: command.contentType,
          contentId: command.contentId,
          grossAmount: split.grossAmount,
          platformFee: split.platformFee,
          creatorAmount: split.creatorAmount,
          split: '40/60',
          rankingIsolation: 'not_a_visibility_signal',
        };
        const senderLedgerEntry = await this.appendDurableLedgerEntry(tx, {
          accountId: command.senderId,
          accountType: 'customer',
          walletId: senderWallet.id,
          direction: 'debit',
          amount: split.grossAmount,
          currency: command.currency,
          balanceAfter: debitedSenderWallet.availableBalance,
          reference: `${reference}:sender_debit`,
          reason: 'adjustment',
          entryType: 'tip',
          metadata: {
            ...ledgerMetadata,
            ledgerRole: 'sender_debit',
          },
        });
        const platformLedgerEntry = await this.appendDurableLedgerEntry(tx, {
          accountId: PLATFORM_ACCOUNT_ID,
          accountType: 'platform',
          walletId: platformWallet.id,
          direction: 'credit',
          amount: split.platformFee,
          currency: command.currency,
          balanceAfter: platformWallet.availableBalance,
          reference: `${reference}:platform_fee`,
          reason: 'payment_split',
          entryType: 'platform_commission',
          metadata: {
            ...ledgerMetadata,
            ledgerRole: 'platform_fee',
          },
        });
        const auditEvent = this.auditEvent(command, reference, split, safety, now);
        const senderReceipt = this.senderReceipt(
          command,
          recipient,
          reference,
          split,
          safety,
          now,
        );
        const creatorReceipt = this.creatorReceipt(
          command,
          reference,
          split,
          holdUntil,
          now,
        );

        await tx.auditLog.create({
          data: {
            id: auditEvent.id,
            actorId: auditEvent.actorId,
            action: auditEvent.action,
            entityType: auditEvent.entityType,
            entityId: auditEvent.entityId,
            metadata: auditEvent.metadata,
            createdAt: now,
          },
        });

        const tip = await tx.tip.create({
          data: {
            senderId: command.senderId,
            recipientId: command.recipientId,
            recipientType: command.recipientType,
            amount: split.grossAmount,
            currency: command.currency,
            platformFee: split.platformFee,
            creatorAmount: split.creatorAmount,
            reference,
            idempotencyKey: command.idempotencyKey,
            requestHash,
            status: 'accepted',
            contextType: command.contextType,
            contentType: command.contentType,
            contentId: command.contentId,
            note: command.note,
            senderReceipt,
            creatorReceipt,
            safetySnapshot: safety,
            walletLedgerEntryIds: [senderLedgerEntry.id, platformLedgerEntry.id],
            auditEventId: auditEvent.id,
            metadata: this.jsonObject({
              source: 'creator_appreciation',
              senderRole: command.senderRole,
              recipientDisplayName: recipient.displayName,
              senderEmailDomain: this.emailDomain(sender.email),
              rankingIsolation: 'not_connected_to_nestreel_ranker',
              ...(command.metadata || {}),
            }),
          },
        });

        const earnings = await tx.creatorEarningsEntry.create({
          data: {
            tipId: tip.id,
            recipientId: command.recipientId,
            recipientType: command.recipientType,
            grossAmount: split.grossAmount,
            platformFee: split.platformFee,
            creatorAmount: split.creatorAmount,
            currency: command.currency,
            status: 'pending',
            holdUntil,
            receipt: creatorReceipt,
            metadata: this.jsonObject({
              appreciationReference: reference,
              contentType: command.contentType,
              contentId: command.contentId,
              anonymousSenderLabel: 'a LifeNest member',
              rankingIsolation: 'not_visible_to_ranking_or_recommendations',
            }),
          },
        });

        const response = this.responseFromRows({
          tip,
          earnings,
          command,
          recipient,
          split,
          safety,
          senderReceipt,
          creatorReceipt,
          deduped: false,
        });

        await tx.appreciationIdempotencyRecord.create({
          data: {
            key: command.idempotencyKey,
            senderId: command.senderId,
            requestHash,
            status: 'accepted',
            tipId: tip.id,
            response,
          },
        });

        await this.outbox?.enqueueAuditEvent(auditEvent, tx);
        await this.outbox?.enqueueDomainEvent(
          'tipping',
          'appreciation.accepted',
          tip.id,
          {
            appreciationId: tip.id,
            reference,
            recipientId: command.recipientId,
            recipientType: command.recipientType,
            amount: split.grossAmount,
            currency: command.currency,
            platformFee: split.platformFee,
            creatorAmount: split.creatorAmount,
            holdUntil: holdUntil.toISOString(),
            contentType: command.contentType,
            contentId: command.contentId,
            safety,
            auditEventId: auditEvent.id,
            walletLedgerEntryIds: [senderLedgerEntry.id, platformLedgerEntry.id],
            rankingIsolation: response.rankingIsolation,
          },
          {
            aggregateType: 'tipping',
            idempotencyKey: `tipping:appreciation:${command.idempotencyKey}`,
            correlationId: command.idempotencyKey,
            causationId: auditEvent.id,
            client: tx,
          },
        );

        return response;
      });

      await this.wallets?.hydrateDurableState().catch(() => undefined);
      return result;
    } catch (error) {
      if (this.isUniqueError(error)) {
        const replayAfterConflict = await this.findIdempotentReplay(
          prisma,
          command.idempotencyKey,
          requestHash,
        );

        if (replayAfterConflict) {
          return replayAfterConflict;
        }
      }

      throw error;
    }
  }

  private normalizeCommand(input: SendAppreciationInput): NormalizedAppreciationCommand {
    const idempotencyKey = this.requiredText(input.idempotencyKey, 'Idempotency-Key');
    if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
      throw new BadRequestException('Idempotency-Key must be a UUID v4 value.');
    }

    const senderId = this.requiredText(input.senderId, 'authenticated sender');
    const recipientId = this.requiredText(input.recipientId, 'recipientId');
    const recipientType = this.toRecipientType(input.recipientType);
    const amount = this.roundMoney(Number(input.amount));
    const currency = (input.currency || 'NGN').trim().toUpperCase();
    const contextType = (input.contextType || input.contentType || 'nestreel')
      .trim()
      .toLowerCase();

    if (!senderId) {
      throw new UnauthorizedException('Appreciation requires a signed-in sender.');
    }

    if (senderId === recipientId) {
      throw this.safetyBlockedException('Appreciation cannot be sent to yourself.');
    }

    if (!Number.isFinite(amount) || amount < APPRECIATION_MIN_AMOUNT) {
      throw new BadRequestException('Minimum appreciation is 1.00.');
    }

    if (amount > APPRECIATION_MAX_AMOUNT) {
      throw new BadRequestException('Single appreciations are limited to 500.00.');
    }

    if (currency !== 'NGN') {
      throw new BadRequestException('Only NGN wallet appreciation is supported.');
    }

    if (
      input.offline ||
      input.deferred ||
      input.paymentDeferred ||
      input.deferredFinancialRequest ||
      input.allowOffline
    ) {
      throw this.safetyBlockedException(
        'Offline or deferred financial appreciation requests are not accepted.',
      );
    }

    // Room / livestream / replay appreciation is supported. Moderation
    // protections are preserved downstream: requireContentSafety() still gates
    // every appreciation on an approved moderation state + misinformation
    // threshold, so an unsafe room/replay surface fails closed.
    const targetType: TipTargetType =
      normalizeTipTargetType(
        input.targetType ?? (input.roomId ? 'room' : undefined) ?? input.contentType ?? contextType,
      ) ?? 'REEL';
    const baseMetadata = this.safeMetadata(input.metadata) || {};

    return Object.freeze({
      idempotencyKey,
      senderId,
      senderRole: input.senderRole,
      recipientId,
      recipientType,
      amount,
      currency,
      contextType,
      contentType: this.optionalText(input.contentType, 80),
      contentId: this.optionalText(input.contentId, 160),
      targetType,
      note: this.normalizeNote(input.note),
      contentSafety: input.contentSafety,
      metadata: Object.freeze({ ...baseMetadata, targetType }),
    });
  }

  private async requireSender(tx: any, senderId: string): Promise<any> {
    const sender = await tx.user.findUnique({
      where: { id: senderId },
      select: {
        id: true,
        email: true,
        trustState: true,
      },
    });

    if (!sender) {
      throw new UnauthorizedException('Appreciation requires a signed-in sender.');
    }

    if (sender.trustState && sender.trustState !== 'continuity_active') {
      throw this.safetyBlockedException(
        'Appreciation is not available for this account right now.',
      );
    }

    return sender;
  }

  private async requireRecipientEligibility(
    tx: any,
    command: NormalizedAppreciationCommand,
  ): Promise<RecipientEligibility> {
    const recipient = await tx.user.findUnique({
      where: { id: command.recipientId },
      include: {
        creatorProfile: true,
        professionalProfile: true,
      },
    });

    if (!recipient) {
      throw this.safetyBlockedException('Appreciation recipient is not available.');
    }

    if (
      recipient.trustState &&
      recipient.trustState !== 'continuity_active'
    ) {
      throw this.safetyBlockedException(
        'This provider appreciation is not available right now.',
      );
    }

    if (command.recipientType === 'creator') {
      const profile = recipient.creatorProfile;
      if (
        recipient.role !== 'creator' ||
        !recipient.isVerified ||
        recipient.verificationStatus !== 'approved' ||
        !profile ||
        profile.verifiedStatus !== 'approved' ||
        profile.tippingEnabled !== true
      ) {
        throw this.safetyBlockedException(
          APPRECIATION_UNAVAILABLE_MESSAGE,
        );
      }

      await this.assertNoActiveModerationFlag(tx, [
        recipient.id,
        profile.id,
        profile.handle,
      ]);

      return Object.freeze({
        id: recipient.id,
        type: 'creator' as const,
        displayName:
          profile.displayName ||
          recipient.displayName ||
          recipient.fullName,
        walletAccountType: 'creator' as const,
      });
    }

    const profile = recipient.professionalProfile;
    const professionalRoles = new Set([
      'doctor',
      'pharmacist',
      'hospital',
      'laboratory',
    ]);

    if (
      !professionalRoles.has(String(recipient.role)) ||
      !recipient.isVerified ||
      recipient.verificationStatus !== 'approved' ||
      !profile ||
      profile.verificationStatus !== 'approved' ||
      profile.tippingEnabled !== true ||
      !this.isSafeProfileModerationState(profile.moderationStatus)
    ) {
      throw this.safetyBlockedException(
        APPRECIATION_UNAVAILABLE_MESSAGE,
      );
    }

    await this.assertNoActiveModerationFlag(tx, [recipient.id, profile.id]);

    return Object.freeze({
      id: recipient.id,
      type: 'professional' as const,
      displayName:
        profile.displayName ||
        recipient.displayName ||
        recipient.fullName,
      walletAccountType: 'professional' as const,
    });
  }

  private async assertNoActiveModerationFlag(
    tx: any,
    subjectIds: ReadonlyArray<string | undefined>,
  ): Promise<void> {
    const ids = subjectIds.filter(
      (id): id is string => typeof id === 'string' && id.trim().length > 0,
    );

    if (!ids.length || !tx.moderationCase?.findFirst) {
      return;
    }

    const active = await tx.moderationCase.findFirst({
      where: {
        subjectId: { in: ids },
        status: {
          in: [
            'open',
            'pending',
            'triaged',
            'in_review',
            'escalated',
            'crisis_escalated',
            'medical_escalated',
          ],
        },
      },
      select: { id: true },
    });

    if (active) {
      throw this.safetyBlockedException(
        APPRECIATION_UNAVAILABLE_MESSAGE,
      );
    }
  }

  private async requireContentSafety(
    tx: any,
    command: NormalizedAppreciationCommand,
    recipient: RecipientEligibility,
  ): Promise<ContentSafetySnapshot> {
    if (command.contentId && this.isNestReelContext(command)) {
      const reel = await tx.nestReel?.findUnique?.({
        where: { id: command.contentId },
      });

      if (!reel) {
        throw this.safetyBlockedException(
          APPRECIATION_CONTENT_UNAVAILABLE_MESSAGE,
        );
      }

      if (reel.creatorId && reel.creatorId !== recipient.id) {
        throw this.safetyBlockedException(
          APPRECIATION_CONTENT_UNAVAILABLE_MESSAGE,
        );
      }

      return this.assertSafeContent({
        moderationState: reel.moderationStatus,
        misinformationRisk: Number(reel.misinformationRisk),
        unsafe: reel.healthClaimReviewRequired && !reel.professionalEscalationAvailable,
        source: 'nestreel',
        contentType: 'nestreel',
        contentId: reel.id,
      });
    }

    return this.assertSafeContent({
      moderationState:
        command.contentSafety?.moderationState ||
        command.contentSafety?.moderationStatus ||
        command.contentSafety?.status,
      misinformationRisk:
        command.contentSafety?.misinformationRisk ??
        command.contentSafety?.misinformationScore,
      unsafe:
        command.contentSafety?.unsafe ||
        command.contentSafety?.flagged ||
        command.contentSafety?.amplificationAllowed === false,
      source: command.contentSafety?.source || 'request_content_safety_snapshot',
      contentType: command.contentType,
      contentId: command.contentId,
    });
  }

  private assertSafeContent(input: {
    readonly moderationState?: string;
    readonly misinformationRisk?: number;
    readonly unsafe?: boolean;
    readonly source: string;
    readonly contentType?: string;
    readonly contentId?: string;
  }): ContentSafetySnapshot {
    const moderationState = `${input.moderationState || ''}`.trim().toLowerCase();
    const misinformationRisk = this.cap(Number(input.misinformationRisk));

    if (!['approved', 'clear', 'safe'].includes(moderationState)) {
      throw this.safetyBlockedException(
        APPRECIATION_CONTENT_UNAVAILABLE_MESSAGE,
      );
    }

    if (input.unsafe) {
      throw this.safetyBlockedException(
        APPRECIATION_CONTENT_UNAVAILABLE_MESSAGE,
      );
    }

    if (misinformationRisk > MISINFORMATION_THRESHOLD) {
      throw this.safetyBlockedException(
        APPRECIATION_CONTENT_UNAVAILABLE_MESSAGE,
      );
    }

    return Object.freeze({
      moderationState,
      misinformationRisk,
      threshold: MISINFORMATION_THRESHOLD as 0.35,
      source: input.source,
      contentType: input.contentType,
      contentId: input.contentId,
    });
  }

  private async requireSenderWallet(
    tx: any,
    command: NormalizedAppreciationCommand,
  ): Promise<any> {
    const wallet = await tx.wallet.findUnique({
      where: {
        userId_accountType_currency: {
          userId: command.senderId,
          accountType: 'customer',
          currency: command.currency,
        },
      },
    });

    if (!wallet || this.decimalNumber(wallet.availableBalance) < command.amount) {
      throw this.insufficientFundsException();
    }

    return wallet;
  }

  private async debitSenderWallet(
    tx: any,
    wallet: any,
    amount: number,
    currency: string,
  ): Promise<{ availableBalance: number }> {
    const result = await tx.wallet.updateMany({
      where: {
        id: wallet.id,
        currency,
        availableBalance: { gte: amount },
      },
      data: {
        availableBalance: { decrement: amount },
      },
    });

    if (Number(result?.count || 0) !== 1) {
      throw this.insufficientFundsException();
    }

    const updated = await tx.wallet.findUnique({
      where: { id: wallet.id },
      select: { availableBalance: true },
    });

    return Object.freeze({
      availableBalance: this.decimalNumber(updated?.availableBalance),
    });
  }

  private async creditPlatformWallet(
    tx: any,
    amount: number,
    currency: string,
  ): Promise<{ id: string; availableBalance: number }> {
    await tx.user.upsert({
      where: { id: PLATFORM_ACCOUNT_ID },
      update: {},
      create: {
        id: PLATFORM_ACCOUNT_ID,
        email: 'platform-ledger@lifenest.local',
        fullName: 'LifeNest Platform Ledger',
        displayName: 'Platform Ledger',
        passwordHash: 'system-account',
        role: 'admin',
        isVerified: true,
        verificationStatus: 'approved',
        onboardingCompleted: true,
      },
    });

    const wallet = await tx.wallet.upsert({
      where: {
        userId_accountType_currency: {
          userId: PLATFORM_ACCOUNT_ID,
          accountType: 'platform',
          currency,
        },
      },
      update: {
        availableBalance: { increment: amount },
      },
      create: {
        userId: PLATFORM_ACCOUNT_ID,
        accountType: 'platform',
        currency,
        availableBalance: amount,
      },
    });

    return Object.freeze({
      id: wallet.id,
      availableBalance: this.decimalNumber(wallet.availableBalance),
    });
  }

  private async appendDurableLedgerEntry(
    tx: any,
    input: LedgerAppendInput,
  ): Promise<{ id: string; hash: string }> {
    const previous = await tx.ledgerEntry.findFirst({
      orderBy: { createdAt: 'desc' },
      select: {
        metadata: true,
        entryHash: true,
      },
    });
    const previousPayload = this.recordFromJson(previous?.metadata)?.durableWalletLedger;
    const previousSequence = Number((previousPayload as any)?.sequence);
    const count = Number.isFinite(previousSequence)
      ? previousSequence
      : await tx.ledgerEntry.count();
    const entryId = this.createReference('ledger');
    const createdAt = new Date().toISOString();
    const metadata = this.jsonObject(input.metadata);
    const businessKey = [
      input.accountId,
      input.accountType,
      input.direction,
      input.currency,
      input.reason,
      input.reference,
    ].join('|');
    const unsignedEntry = {
      id: entryId,
      sequence: count + 1,
      accountId: input.accountId,
      accountType: input.accountType,
      direction: input.direction,
      amount: input.amount,
      currency: input.currency,
      balanceAfter: input.balanceAfter,
      reference: input.reference,
      reason: input.reason,
      previousHash: previous?.entryHash || GENESIS_HASH,
      createdAt,
      metadata,
    };
    const hash = this.hashLedgerEntry(unsignedEntry);

    await tx.ledgerEntry.create({
      data: {
        walletId: input.walletId,
        reference: `${input.reference}:${entryId}`,
        idempotencyKey: entryId,
        businessKey,
        entryType: input.entryType,
        direction: input.direction,
        amount: input.amount,
        currency: input.currency,
        runningBalance: input.balanceAfter,
        metadata: this.jsonObject({
          ...metadata,
          sourceLedgerId: entryId,
          sourceSequence: unsignedEntry.sequence,
          sourceCreatedAt: createdAt,
          originalReference: input.reference,
          accountType: input.accountType,
          walletLedgerBusinessKey: businessKey,
          durableWalletLedger: {
            ...unsignedEntry,
            hash,
          },
        }),
        previousHash: unsignedEntry.previousHash,
        entryHash: hash,
        createdAt: new Date(createdAt),
      },
    });

    await tx.wallet.update({
      where: { id: input.walletId },
      data: { lastEntryHash: hash },
    });

    return Object.freeze({ id: entryId, hash });
  }

  private async findIdempotentReplay(
    prisma: any,
    key: string,
    requestHash: string,
  ): Promise<AppreciationResult | undefined> {
    const row = await prisma.appreciationIdempotencyRecord?.findUnique?.({
      where: { key },
    });

    if (!row) {
      return undefined;
    }

    if (row.requestHash !== requestHash) {
      throw this.idempotencyConflictException(
        'Idempotency-Key was already used for a different appreciation request.',
      );
    }

    return Object.freeze({
      ...this.jsonObject(row.response),
      deduped: true,
    }) as AppreciationResult;
  }

  private responseFromRows(input: {
    readonly tip: any;
    readonly earnings: any;
    readonly command: NormalizedAppreciationCommand;
    readonly recipient: RecipientEligibility;
    readonly split: ReturnType<TippingService['calculateAppreciationSplit']>;
    readonly safety: ContentSafetySnapshot;
    readonly senderReceipt: Record<string, unknown>;
    readonly creatorReceipt: Record<string, unknown>;
    readonly deduped: boolean;
  }): AppreciationResult {
    return Object.freeze({
      status: 'accepted' as const,
      accepted: true as const,
      paymentStatus: 'charged' as const,
      deduped: input.deduped,
      appreciationId: input.tip.id,
      reference: input.tip.reference,
      amount: input.split.grossAmount,
      currency: input.command.currency,
      platformFee: input.split.platformFee,
      creatorAmount: input.split.creatorAmount,
      recipient: {
        id: input.recipient.id,
        type: input.recipient.type,
        displayName: input.recipient.displayName,
      },
      receipt: input.senderReceipt,
      creatorReceipt: input.creatorReceipt,
      earnings: {
        id: input.earnings.id,
        status: 'pending' as const,
        holdUntil: this.toIso(input.earnings.holdUntil),
      },
      safety: {
        moderationState: input.safety.moderationState,
        misinformationRisk: input.safety.misinformationRisk,
      },
      rankingIsolation: {
        affectsRanking: false as const,
        affectsVisibility: false as const,
        affectsRecommendations: false as const,
        signal: 'none' as const,
      },
    });
  }

  private senderReceipt(
    command: NormalizedAppreciationCommand,
    recipient: RecipientEligibility,
    reference: string,
    split: ReturnType<TippingService['calculateAppreciationSplit']>,
    safety: ContentSafetySnapshot,
    now: Date,
  ): Record<string, unknown> {
    return this.jsonObject({
      receiptType: 'sender_appreciation_receipt',
      reference,
      amount: split.grossAmount,
      currency: command.currency,
      recipientId: recipient.id,
      recipientType: recipient.type,
      recipientDisplayName: recipient.displayName,
      oneTime: true,
      noteIncluded: Boolean(command.note),
      contentType: command.contentType,
      contentId: command.contentId,
      safety,
      sentAt: now.toISOString(),
      disclosure:
        "This is a one-time appreciation. You won't be charged again unless you send another.",
    });
  }

  private creatorReceipt(
    command: NormalizedAppreciationCommand,
    reference: string,
    split: ReturnType<TippingService['calculateAppreciationSplit']>,
    holdUntil: Date,
    now: Date,
  ): Record<string, unknown> {
    return this.jsonObject({
      receiptType: 'creator_appreciation_receipt',
      reference,
      senderLabel: 'a LifeNest member',
      senderId: undefined,
      amount: split.grossAmount,
      currency: command.currency,
      platformFee: split.platformFee,
      creatorAmount: split.creatorAmount,
      status: 'pending',
      holdUntil: holdUntil.toISOString(),
      note: command.note,
      contentType: command.contentType,
      contentId: command.contentId,
      receivedAt: now.toISOString(),
      disclosure:
        'Appreciation is private, anonymous to the recipient, and not a ranking or reach signal.',
    });
  }

  private auditEvent(
    command: NormalizedAppreciationCommand,
    reference: string,
    split: ReturnType<TippingService['calculateAppreciationSplit']>,
    safety: ContentSafetySnapshot,
    now: Date,
  ) {
    const id = randomUUID();

    return Object.freeze({
      id,
      actorId: command.senderId,
      action: 'tipping.appreciation.accepted',
      entityType: 'tip',
      entityId: reference,
      createdAt: now.toISOString(),
      metadata: this.jsonObject({
        appreciationReference: reference,
        recipientId: command.recipientId,
        recipientType: command.recipientType,
        amount: split.grossAmount,
        currency: command.currency,
        platformFee: split.platformFee,
        creatorAmount: split.creatorAmount,
        idempotencyKey: command.idempotencyKey,
        requestHash: this.hashRequest(command),
        contentType: command.contentType,
        contentId: command.contentId,
        safety,
        rankingIsolation: 'not_ranker_input',
      }),
    });
  }

  private calculateAppreciationSplit(amount: number) {
    const grossAmount = this.roundMoney(amount);
    if (!Number.isFinite(grossAmount) || grossAmount <= 0) {
      throw new BadRequestException('Amount must be a positive number.');
    }

    const platformPercentage = this.commissionConfig.getPercent();
    const platformFee = this.roundMoney(grossAmount * (platformPercentage / 100));
    const creatorAmount = this.roundMoney(grossAmount - platformFee);

    return Object.freeze({
      grossAmount,
      platformFee,
      creatorAmount,
      platformPercentage,
      recipientPercentage: this.roundMoney(100 - platformPercentage),
    });
  }

  private toRecipientType(value?: string): AppreciationRecipientType {
    const normalized = `${value || ''}`.trim().toLowerCase();

    if (normalized === 'creator') {
      return 'creator';
    }

    if (
      normalized === 'professional' ||
      normalized === 'provider' ||
      normalized === 'doctor' ||
      normalized === 'pharmacist' ||
      normalized === 'hospital' ||
      normalized === 'laboratory'
    ) {
      return 'professional';
    }

    if (
      normalized === 'user' ||
      normalized === 'store' ||
      normalized === 'storefront' ||
      normalized === 'merchant'
    ) {
      throw this.safetyBlockedException(
        'Appreciation recipients must be verified providers or creators.',
      );
    }

    throw new BadRequestException('recipientType must be creator or professional.');
  }

  private isSafeProfileModerationState(value?: string): boolean {
    return ['approved', 'clear', 'safe'].includes(
      `${value || ''}`.trim().toLowerCase(),
    );
  }

  private isNestReelContext(command: NormalizedAppreciationCommand): boolean {
    const context = `${command.contextType} ${command.contentType || ''}`.toLowerCase();
    return context.includes('nestreel') || context.includes('reel');
  }

  private hashRequest(command: NormalizedAppreciationCommand): string {
    return createHash('sha256')
      .update(
        this.stableStringify({
          senderId: command.senderId,
          recipientId: command.recipientId,
          recipientType: command.recipientType,
          amount: command.amount,
          currency: command.currency,
          contextType: command.contextType,
          contentType: command.contentType,
          contentId: command.contentId,
          note: command.note,
          contentSafety: command.contentSafety || {},
        }),
      )
      .digest('hex');
  }

  private hashLedgerEntry(entry: Record<string, unknown>): string {
    return createHash('sha256').update(this.stableStringify(entry)).digest('hex');
  }

  private stableStringify(value: unknown): string {
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.stableStringify(item)).join(',')}]`;
    }

    if (value && typeof value === 'object') {
      return `{${Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => {
          const record = value as Record<string, unknown>;
          return `${JSON.stringify(key)}:${this.stableStringify(record[key])}`;
        })
        .join(',')}}`;
    }

    return JSON.stringify(value);
  }

  private async runDurableTransaction<T>(
    prisma: any,
    operation: (tx: any) => Promise<T>,
  ): Promise<T> {
    if (typeof prisma.$transaction !== 'function') {
      return operation(prisma);
    }

    try {
      return await prisma.$transaction(operation, {
        isolationLevel: 'Serializable',
      });
    } catch (error) {
      if (`${(error as any)?.message || ''}`.includes('isolationLevel')) {
        return prisma.$transaction(operation);
      }

      throw error;
    }
  }

  private requirePrisma(): any {
    if (!this.prisma) {
      throw new ServiceUnavailableException(
        'Durable appreciation storage is unavailable.',
      );
    }

    return this.prisma as any;
  }

  private safetyBlockedException(message = APPRECIATION_UNAVAILABLE_MESSAGE) {
    return new UnprocessableEntityException(
      this.failureResponse('safety_blocked', message),
    );
  }

  private insufficientFundsException() {
    return new HttpException(
      this.failureResponse(
        'insufficient_funds',
        APPRECIATION_INSUFFICIENT_FUNDS_MESSAGE,
      ),
      HttpStatus.PAYMENT_REQUIRED,
    );
  }

  private idempotencyConflictException(message: string) {
    return new ConflictException(
      this.failureResponse('idempotency_conflict', message),
    );
  }

  private failureResponse(
    failure: AppreciationFailureCode,
    message: string,
  ): AppreciationFailureResult {
    return Object.freeze({
      status: 'failed' as const,
      accepted: false as const,
      paymentStatus: 'not_charged' as const,
      failure,
      message,
    });
  }

  private requiredText(value: unknown, label: string): string {
    const text = this.optionalText(value, 240);

    if (!text) {
      if (label === 'authenticated sender') {
        throw new UnauthorizedException('Appreciation requires a signed-in sender.');
      }

      throw new BadRequestException(`${label} is required.`);
    }

    return text;
  }

  private optionalText(value: unknown, maxLength: number): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }

    const normalized = value.trim();
    return normalized ? normalized.slice(0, maxLength) : undefined;
  }

  private normalizeNote(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }

    const normalized = value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
    return normalized ? normalized.slice(0, 80) : undefined;
  }

  private safeMetadata(value: unknown): Record<string, unknown> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.entries(record).slice(0, 30));
  }

  private recordFromJson(value: unknown): Record<string, any> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    return JSON.parse(JSON.stringify(value));
  }

  private jsonObject(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }

    return JSON.parse(JSON.stringify(value));
  }

  private decimalNumber(value: unknown): number {
    if (typeof value === 'number') {
      return this.roundMoney(value);
    }

    if (typeof value === 'string') {
      return this.roundMoney(Number(value));
    }

    if (value && typeof value === 'object' && 'toString' in value) {
      return this.roundMoney(Number(String(value)));
    }

    return 0;
  }

  private cap(value: number): number {
    if (!Number.isFinite(value)) {
      return 1;
    }

    return Math.max(0, Math.min(1, value));
  }

  private roundMoney(amount: number): number {
    return Math.round(amount * 100) / 100;
  }

  private toIso(value: Date | string): string {
    return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
  }

  private emailDomain(email?: string): string | undefined {
    const domain = email?.split('@')[1]?.trim().toLowerCase();
    return domain || undefined;
  }

  private createReference(prefix: string): string {
    return `${prefix}_${Date.now()}_${randomUUID()}`;
  }

  private isUniqueError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }

    const code = 'code' in error ? (error as { code?: unknown }).code : undefined;
    if (code === 'P2002') {
      return true;
    }

    const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
    return /unique|duplicate/i.test(message);
  }
}

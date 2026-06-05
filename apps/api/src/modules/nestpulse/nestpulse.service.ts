import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  buildCreatorActionNotificationPayload,
  CreatorActionNotificationPayload,
  NotificationRecord,
  NotificationService,
} from '../notifications/notification.service';

export const NEST_PULSE_ACTIONS = [
  'like',
  'save',
  'completion',
  'tip',
  'boost',
  'report',
] as const;

export type NestPulseAction = (typeof NEST_PULSE_ACTIONS)[number];
export type NestPulseActionStatus = 'accepted' | 'blocked';
export type NestPulseLedgerDirection = 'credit' | 'debit' | 'neutral';
export type NestPulseLedgerReason =
  | 'manual_credit'
  | 'visibility_action'
  | 'tip_split'
  | 'boost_spend'
  | 'unsafe_amplification_blocked'
  | 'insufficient_coins';

export interface NestPulseContentSafetyInput {
  amplificationAllowed?: boolean;
  moderationStatus?: string;
  misinformationRisk?: number;
  unsafeReason?: string;
}

export interface NestPulseVisibilityActionInput {
  action?: string;
  actorId?: string;
  userId?: string;
  accountId?: string;
  creatorId?: string;
  amountCoins?: number;
  amount?: number;
  idempotencyKey?: string;
  contentSafety?: NestPulseContentSafetyInput;
  metadata?: Record<string, unknown>;
}

export interface NestPulseCreditInput {
  amountCoins?: number;
  amount?: number;
  reference?: string;
  metadata?: Record<string, unknown>;
}

export interface NestPulseBalance {
  accountId: string;
  availableCoins: number;
  updatedAt: string;
}

export interface NestPulseCoinLedgerEntry {
  id: string;
  sequence: number;
  accountId: string;
  direction: Exclude<NestPulseLedgerDirection, 'neutral'>;
  amountCoins: number;
  balanceAfter: number;
  reference: string;
  reason: NestPulseLedgerReason;
  createdAt: string;
  metadata?: Readonly<Record<string, unknown>>;
  previousHash: string;
  hash: string;
}

export interface NestPulseVisibilityState {
  reelId: string;
  likes: number;
  saves: number;
  completions: number;
  reports: number;
  tipCoins: number;
  boostCoins: number;
  communitySupportDelta: number;
  saveRateDelta: number;
  completionRateDelta: number;
  tipSupportDelta: number;
  boostEffectiveScore: number;
  amplificationBlocked: boolean;
  lastActionAt?: string;
}

export interface NestPulseTipSplit {
  grossCoins: number;
  platformCoins: number;
  creatorCoins: number;
  platformPercentage: 40;
  creatorPercentage: 60;
  note: string;
}

export interface NestPulseBoostMetadata {
  grossCoins: number;
  previousBoostCoins: number;
  totalBoostCoins: number;
  effectiveBoostBefore: number;
  effectiveBoostAfter: number;
  incrementalEffectiveBoost: number;
  diminishingFormula: '1 - exp(-coins / 90)';
  note: string;
}

export interface NestPulseActionLedgerEntry {
  id: string;
  sequence: number;
  reelId: string;
  action: NestPulseAction;
  actorId: string;
  creatorId?: string;
  status: NestPulseActionStatus;
  direction: NestPulseLedgerDirection;
  amountCoins: number;
  visibilityDelta: Readonly<Record<string, number>>;
  amplificationBlocked: boolean;
  blockReason?: string;
  contentSafety: Required<NestPulseContentSafetyInput>;
  tipSplit?: NestPulseTipSplit;
  boost?: NestPulseBoostMetadata;
  coinLedgerEntryIds: ReadonlyArray<string>;
  metadata?: Readonly<Record<string, unknown>>;
  idempotencyKey?: string;
  createdAt: string;
}

export interface NestPulseActionResult {
  accepted: boolean;
  action: NestPulseActionLedgerEntry;
  visibility: NestPulseVisibilityState;
  actorBalance?: NestPulseBalance;
  creatorBalance?: NestPulseBalance;
  notification?: NestPulseCreatorActionNotificationResult;
  policy: {
    unsafeAmplificationBlocked: true;
    tipSplit: '40/60';
    tipNote: string;
    boostCurve: 'diminishing_returns';
    boostFormula: '1 - exp(-coins / 90)';
    misinformationRiskBlockThreshold: 0.35;
  };
}

export interface NestPulseCreatorActionNotificationResult {
  payload: CreatorActionNotificationPayload;
  enqueued?: NotificationRecord;
}

interface AppendCoinLedgerInput {
  accountId: string;
  direction: Exclude<NestPulseLedgerDirection, 'neutral'>;
  amountCoins: number;
  reference: string;
  reason: NestPulseLedgerReason;
  metadata?: Record<string, unknown>;
}

interface ActionBuildInput {
  reelId: string;
  action: NestPulseAction;
  actorId: string;
  creatorId?: string;
  status: NestPulseActionStatus;
  direction: NestPulseLedgerDirection;
  amountCoins: number;
  visibilityDelta: Record<string, number>;
  amplificationBlocked: boolean;
  blockReason?: string;
  contentSafety: Required<NestPulseContentSafetyInput>;
  tipSplit?: NestPulseTipSplit;
  boost?: NestPulseBoostMetadata;
  coinLedgerEntries?: ReadonlyArray<NestPulseCoinLedgerEntry>;
  metadata?: Record<string, unknown>;
  idempotencyKey?: string;
}

interface NormalizedActionInput {
  reelId: string;
  action: NestPulseAction;
  actorId: string;
  creatorId?: string;
  amountCoins: number;
  idempotencyKey?: string;
  contentSafety: Required<NestPulseContentSafetyInput>;
  metadata?: Record<string, unknown>;
}

const AMPLIFYING_ACTIONS = new Set<NestPulseAction>([
  'like',
  'save',
  'completion',
  'tip',
  'boost',
]);

const PLATFORM_ACCOUNT_ID = 'platform:nestpulse';
const TIP_PLATFORM_PERCENTAGE = 40;
const TIP_CREATOR_PERCENTAGE = 60;
const TIP_NOTE =
  'NestPulse records tips with a 40/60 note: 40% platform, 60% creator.';
const BOOST_NOTE =
  'Paid boost uses diminishing returns and never overrides content safety gates.';
const LEGACY_PAID_REACH_ACTION: NestPulseAction = 'boost';
const BOOST_CURVE_DIVISOR = 90;
const MISINFORMATION_RISK_BLOCK_THRESHOLD = 0.35;
const UNSAFE_AMPLIFICATION_BLOCK_REASON =
  'unsafe_content_amplification_blocked';
const MISINFORMATION_AMPLIFICATION_BLOCK_REASON =
  'misinformation_risk_amplification_blocked';
const MAX_ACTION_COINS = 50000;
const MAX_ACTION_LEDGER_ENTRIES = 5000;
const MAX_COIN_LEDGER_ENTRIES = 10000;
const DEFAULT_QUERY_LIMIT = 50;
const MAX_QUERY_LIMIT = 200;
const GENESIS_HASH = 'genesis';
const PAID_REACH_COIN_FIELD = 'boostCoins' as const;
const PAID_REACH_VALUE_FIELD = 'boostEffectiveScore' as const;
const PAID_REACH_DELTA_FIELD = 'boostEffectiveScoreDelta' as const;

@Injectable()
export class NestPulseService {
  private readonly balances = new Map<string, NestPulseBalance>();
  private readonly visibilityByReel = new Map<
    string,
    NestPulseVisibilityState
  >();
  private readonly actionLedger: NestPulseActionLedgerEntry[] = [];
  private readonly actionById = new Map<string, NestPulseActionLedgerEntry>();
  private readonly coinLedger: NestPulseCoinLedgerEntry[] = [];
  private readonly idempotencyIndex = new Map<string, string>();
  private actionSequence = 0;
  private coinSequence = 0;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  getPolicy() {
    return {
      actions: [...NEST_PULSE_ACTIONS],
      unsafeAmplificationBlocked: true as const,
      amplificationActions: [...AMPLIFYING_ACTIONS],
      tipSplit: {
        platformPercentage: TIP_PLATFORM_PERCENTAGE as 40,
        creatorPercentage: TIP_CREATOR_PERCENTAGE as 60,
        note: TIP_NOTE,
      },
      boost: {
        curve: 'diminishing_returns' as const,
        formula: '1 - exp(-coins / 90)' as const,
        note: BOOST_NOTE,
      },
      contentSafety: {
        misinformationAmplification: 'blocked' as const,
        misinformationRiskBlockThreshold:
          MISINFORMATION_RISK_BLOCK_THRESHOLD as 0.35,
      },
      bounds: {
        maxActionCoins: MAX_ACTION_COINS,
        maxActionLedgerEntries: MAX_ACTION_LEDGER_ENTRIES,
      },
    };
  }

  async getCoinBalance(accountId: string): Promise<NestPulseBalance> {
    const normalizedAccountId = this.normalizeId(accountId, 'accountId');
    const persisted = await this.tryPrisma((prisma) =>
      this.getPrismaBalance(prisma, normalizedAccountId),
    );

    return persisted ?? this.cloneBalance(this.getBalanceRecord(normalizedAccountId));
  }

  async creditCoins(
    accountId: string,
    input: NestPulseCreditInput,
  ): Promise<NestPulseBalance> {
    const normalizedAccountId = this.normalizeId(accountId, 'accountId');
    const amountCoins = this.normalizeCoinAmount(
      input.amountCoins ?? input.amount,
    );
    const reference = this.normalizeReference(
      input.reference || this.createId('nestpulse_credit'),
    );
    const metadata = this.safeMetadata(input.metadata);
    const persisted = await this.tryPrisma(async (prisma) => {
      await prisma.$transaction(async (tx) => {
        await this.appendCoinLedgerPrisma(tx, {
          accountId: normalizedAccountId,
          direction: 'credit',
          amountCoins,
          reference,
          reason: 'manual_credit',
          metadata,
        });
      });

      return this.getPrismaBalance(prisma, normalizedAccountId);
    });

    if (persisted) {
      return persisted;
    }

    this.appendCoinLedger({
      accountId: normalizedAccountId,
      direction: 'credit',
      amountCoins,
      reference,
      reason: 'manual_credit',
      metadata,
    });

    return this.getCoinBalanceFromMemory(normalizedAccountId);
  }

  async listCoinLedger(
    input: {
      accountId?: string;
      limit?: number | string;
    } = {},
  ): Promise<ReadonlyArray<NestPulseCoinLedgerEntry>> {
    const accountId = input.accountId?.trim();
    const limit = this.normalizeLimit(input.limit);
    const persisted = await this.tryPrisma(async (prisma) => {
      const entries = await prisma.nestPulseCoinLedgerEntry.findMany({
        where: accountId ? { accountId } : undefined,
        orderBy: [{ sequence: 'desc' }, { createdAt: 'desc' }],
        take: limit,
      });

      return entries.reverse().map((entry) => this.toCoinLedgerEntry(entry));
    });

    if (persisted) {
      return persisted;
    }

    return this.coinLedger
      .filter((entry) => !accountId || entry.accountId === accountId)
      .slice(-limit)
      .map((entry) => this.cloneCoinLedgerEntry(entry));
  }

  async getVisibility(reelId: string): Promise<NestPulseVisibilityState> {
    const normalizedReelId = this.normalizeId(reelId, 'reelId');
    const persisted = await this.tryPrisma((prisma) =>
      this.getPrismaVisibility(prisma, normalizedReelId),
    );

    return (
      persisted ?? this.cloneVisibility(this.getVisibilityRecord(normalizedReelId))
    );
  }

  async listActionLedger(
    input: {
      accountId?: string;
      actorId?: string;
      reelId?: string;
      action?: string;
      status?: string;
      limit?: number | string;
    } = {},
  ): Promise<ReadonlyArray<NestPulseActionLedgerEntry>> {
    const accountId = input.accountId?.trim();
    const actorId = input.actorId?.trim();
    const reelId = input.reelId?.trim();
    const action = input.action ? this.toAction(input.action) : undefined;
    const status =
      input.status === 'accepted' || input.status === 'blocked'
        ? input.status
        : undefined;
    const limit = this.normalizeLimit(input.limit);
    const persisted = await this.tryPrisma(async (prisma) => {
      const entries = await prisma.nestPulseActionLedgerEntry.findMany({
        where: {
          ...(accountId
            ? {
                OR: [{ actorId: accountId }, { creatorId: accountId }],
              }
            : {}),
          ...(actorId ? { actorId } : {}),
          ...(reelId ? { reelId } : {}),
          ...(action ? { action } : {}),
          ...(status ? { status } : {}),
        },
        orderBy: [{ sequence: 'desc' }, { createdAt: 'desc' }],
        take: limit,
      });

      return entries.reverse().map((entry) => this.toActionLedgerEntry(entry));
    });

    if (persisted) {
      return persisted;
    }

    return this.actionLedger
      .filter(
        (entry) =>
          !accountId ||
          entry.actorId === accountId ||
          entry.creatorId === accountId,
      )
      .filter((entry) => !actorId || entry.actorId === actorId)
      .filter((entry) => !reelId || entry.reelId === reelId)
      .filter((entry) => !action || entry.action === action)
      .filter((entry) => !status || entry.status === status)
      .slice(-limit)
      .map((entry) => this.cloneActionLedgerEntry(entry));
  }

  async recordVisibilityAction(
    reelId: string,
    input: NestPulseVisibilityActionInput,
  ): Promise<NestPulseActionResult> {
    const normalized = this.normalizeActionInput(reelId, input);
    const persisted = await this.tryPrisma((prisma) =>
      this.recordVisibilityActionPrisma(prisma, normalized),
    );

    return await this.withCreatorActionNotification(
      persisted ?? this.recordVisibilityActionInMemory(normalized),
    );
  }

  async getAction(actionId: string): Promise<NestPulseActionLedgerEntry> {
    const id = this.normalizeId(actionId, 'actionId');
    const persisted = await this.tryPrisma(async (prisma) => {
      const entry = await prisma.nestPulseActionLedgerEntry.findUnique({
        where: { id },
      });

      return entry ? this.toActionLedgerEntry(entry) : undefined;
    });

    if (persisted) {
      return persisted;
    }

    const entry = this.actionById.get(id);

    if (!entry) {
      throw new NotFoundException('NestPulse action not found');
    }

    return this.cloneActionLedgerEntry(entry);
  }

  private normalizeActionInput(
    reelId: string,
    input: NestPulseVisibilityActionInput,
  ): NormalizedActionInput {
    const normalizedReelId = this.normalizeId(
      reelId || input?.metadata?.reelId,
      'reelId',
    );
    const action = this.toAction(input.action);
    const actorId = this.normalizeId(
      input.actorId || input.userId || input.accountId || 'anonymous',
      'actorId',
    );
    const creatorId = input.creatorId?.trim() || undefined;
    const contentSafety = this.normalizeContentSafety(input.contentSafety);
    const idempotencyKey = input.idempotencyKey?.trim() || undefined;

    if (action === 'tip' && !creatorId) {
      throw new BadRequestException('creatorId is required for tip actions');
    }

    const amountCoins =
      action === 'tip' || action === 'boost'
        ? this.normalizeCoinAmount(input.amountCoins ?? input.amount)
        : 0;

    return {
      reelId: normalizedReelId,
      action,
      actorId,
      creatorId,
      amountCoins,
      idempotencyKey,
      contentSafety,
      metadata: this.safeMetadata(input.metadata),
    };
  }

  private async recordVisibilityActionPrisma(
    prisma: any,
    input: NormalizedActionInput,
  ): Promise<NestPulseActionResult> {
    if (input.idempotencyKey) {
      const existing = await prisma.nestPulseActionLedgerEntry.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });

      if (existing) {
        return this.buildPrismaResult(existing);
      }
    }

    if (this.shouldBlockAmplification(input)) {
      const entry = await this.createActionLedgerPrisma(prisma, {
        reelId: input.reelId,
        action: input.action,
        actorId: input.actorId,
        creatorId: input.creatorId,
        status: 'blocked',
        direction: 'neutral',
        amountCoins: input.amountCoins,
        visibilityDelta: {},
        amplificationBlocked: true,
        blockReason: this.amplificationBlockReason(input.contentSafety),
        contentSafety: input.contentSafety,
        metadata: {
          ...(input.metadata || {}),
          ...this.amplificationBlockMetadata(input.contentSafety),
        },
        idempotencyKey: input.idempotencyKey,
      });

      return this.buildPrismaResult(entry);
    }

    if (input.action === 'tip' || input.action === 'boost') {
      const balance = await this.getPrismaBalance(prisma, input.actorId);

      if (balance.availableCoins < input.amountCoins) {
        const entry = await this.createActionLedgerPrisma(prisma, {
          reelId: input.reelId,
          action: input.action,
          actorId: input.actorId,
          creatorId: input.creatorId,
          status: 'blocked',
          direction: 'debit',
          amountCoins: input.amountCoins,
          visibilityDelta: {},
          amplificationBlocked: false,
          blockReason: 'insufficient_coins',
          contentSafety: input.contentSafety,
          metadata: {
            ...(input.metadata || {}),
            availableCoins: balance.availableCoins,
          },
          idempotencyKey: input.idempotencyKey,
        });

        return this.buildPrismaResult(entry);
      }
    }

    const entry = await prisma.$transaction(async (tx) => {
      const state = await this.ensureVisibilityPrisma(tx, input.reelId);
      const tipSplit =
        input.action === 'tip'
          ? this.buildTipSplit(input.amountCoins)
          : undefined;
      const paidReachReceipt =
        input.action === 'boost'
          ? this.buildBoostMetadata(
              state.boostCoins,
              state.boostCoins + input.amountCoins,
              input.amountCoins,
            )
          : undefined;
      const visibilityDelta = await this.applyVisibilityActionPrisma(
        tx,
        state,
        input.action,
        input.amountCoins,
      );
      const coinLedgerEntries: NestPulseCoinLedgerEntry[] = [];
      const reference = this.createId(`nestpulse_${input.action}`);

      if (input.action === 'tip' && tipSplit && input.creatorId) {
        coinLedgerEntries.push(
          await this.appendCoinLedgerPrisma(tx, {
            accountId: input.actorId,
            direction: 'debit',
            amountCoins: input.amountCoins,
            reference,
            reason: 'tip_split',
            metadata: {
              reelId: input.reelId,
              creatorId: input.creatorId,
              grossCoins: input.amountCoins,
              platformCoins: tipSplit.platformCoins,
              creatorCoins: tipSplit.creatorCoins,
              platformPercentage: tipSplit.platformPercentage,
              creatorPercentage: tipSplit.creatorPercentage,
              platformAccountId: PLATFORM_ACCOUNT_ID,
              split: '40/60',
              note: TIP_NOTE,
            },
          }),
        );
        coinLedgerEntries.push(
          await this.appendCoinLedgerPrisma(tx, {
            accountId: input.creatorId,
            direction: 'credit',
            amountCoins: tipSplit.creatorCoins,
            reference,
            reason: 'tip_split',
            metadata: {
              reelId: input.reelId,
              actorId: input.actorId,
              grossCoins: input.amountCoins,
              platformCoins: tipSplit.platformCoins,
              creatorCoins: tipSplit.creatorCoins,
              platformPercentage: tipSplit.platformPercentage,
              creatorPercentage: tipSplit.creatorPercentage,
              platformAccountId: PLATFORM_ACCOUNT_ID,
              split: '60_creator',
              note: TIP_NOTE,
            },
          }),
        );
        coinLedgerEntries.push(
          await this.appendCoinLedgerPrisma(tx, {
            accountId: PLATFORM_ACCOUNT_ID,
            direction: 'credit',
            amountCoins: tipSplit.platformCoins,
            reference,
            reason: 'tip_split',
            metadata: {
              reelId: input.reelId,
              actorId: input.actorId,
              creatorId: input.creatorId,
              grossCoins: input.amountCoins,
              platformCoins: tipSplit.platformCoins,
              creatorCoins: tipSplit.creatorCoins,
              platformPercentage: tipSplit.platformPercentage,
              creatorPercentage: tipSplit.creatorPercentage,
              platformAccountId: PLATFORM_ACCOUNT_ID,
              split: '40_platform',
              note: TIP_NOTE,
            },
          }),
        );
      }

      if (input.action === 'boost') {
        coinLedgerEntries.push(
          await this.appendCoinLedgerPrisma(tx, {
            accountId: input.actorId,
            direction: 'debit',
            amountCoins: input.amountCoins,
            reference,
            reason: 'boost_spend',
            metadata: {
              reelId: input.reelId,
              boost: paidReachReceipt,
              platformAccountId: PLATFORM_ACCOUNT_ID,
            },
          }),
        );
        coinLedgerEntries.push(
          await this.appendCoinLedgerPrisma(tx, {
            accountId: PLATFORM_ACCOUNT_ID,
            direction: 'credit',
            amountCoins: input.amountCoins,
            reference,
            reason: 'boost_spend',
            metadata: {
              reelId: input.reelId,
              boost: paidReachReceipt,
              platformAccountId: PLATFORM_ACCOUNT_ID,
            },
          }),
        );
      }

      return this.createActionLedgerPrisma(tx, {
        reelId: input.reelId,
        action: input.action,
        actorId: input.actorId,
        creatorId: input.creatorId,
        status: 'accepted',
        direction:
          input.action === 'tip' || input.action === 'boost'
            ? 'debit'
            : 'neutral',
        amountCoins: input.amountCoins,
        visibilityDelta,
        amplificationBlocked: false,
        contentSafety: input.contentSafety,
        tipSplit,
        boost: paidReachReceipt,
        coinLedgerEntries,
        metadata: input.metadata,
        idempotencyKey: input.idempotencyKey,
      });
    });

    return this.buildPrismaResult(entry);
  }

  private recordVisibilityActionInMemory(
    input: NormalizedActionInput,
  ): NestPulseActionResult {
    if (input.idempotencyKey) {
      const actionId = this.idempotencyIndex.get(input.idempotencyKey);
      const existing = actionId ? this.actionById.get(actionId) : undefined;

      if (existing) {
        return this.buildMemoryResult(existing);
      }
    }

    if (this.shouldBlockAmplification(input)) {
      const entry = this.appendActionLedger({
        reelId: input.reelId,
        action: input.action,
        actorId: input.actorId,
        creatorId: input.creatorId,
        status: 'blocked',
        direction: 'neutral',
        amountCoins: input.amountCoins,
        visibilityDelta: {},
        amplificationBlocked: true,
        blockReason: this.amplificationBlockReason(input.contentSafety),
        contentSafety: input.contentSafety,
        metadata: {
          ...(input.metadata || {}),
          ...this.amplificationBlockMetadata(input.contentSafety),
        },
        idempotencyKey: input.idempotencyKey,
      });

      return this.buildMemoryResult(entry);
    }

    if (input.action === 'tip' || input.action === 'boost') {
      const insufficient = this.insufficientCoins(input.actorId, input.amountCoins);

      if (insufficient) {
        const entry = this.appendActionLedger({
          reelId: input.reelId,
          action: input.action,
          actorId: input.actorId,
          creatorId: input.creatorId,
          status: 'blocked',
          direction: 'debit',
          amountCoins: input.amountCoins,
          visibilityDelta: {},
          amplificationBlocked: false,
          blockReason: 'insufficient_coins',
          contentSafety: input.contentSafety,
          metadata: {
            ...(input.metadata || {}),
            availableCoins: insufficient.availableCoins,
          },
          idempotencyKey: input.idempotencyKey,
        });

        return this.buildMemoryResult(entry);
      }
    }

    const coinLedgerEntries: NestPulseCoinLedgerEntry[] = [];
    const state = this.getVisibilityRecord(input.reelId);
    const visibilityDelta = this.applyVisibilityAction(
      state,
      input.action,
      input.amountCoins,
    );
    const tipSplit =
      input.action === 'tip'
        ? this.buildTipSplit(input.amountCoins)
        : undefined;
    const paidReachReceipt =
      input.action === 'boost'
        ? this.buildBoostMetadata(
            state.boostCoins - input.amountCoins,
            state.boostCoins,
            input.amountCoins,
          )
        : undefined;
    const reference = this.createId(`nestpulse_${input.action}`);

    if (input.action === 'tip' && tipSplit && input.creatorId) {
      coinLedgerEntries.push(
        this.appendCoinLedger({
          accountId: input.actorId,
          direction: 'debit',
          amountCoins: input.amountCoins,
          reference,
          reason: 'tip_split',
          metadata: {
            reelId: input.reelId,
            creatorId: input.creatorId,
            grossCoins: input.amountCoins,
            platformCoins: tipSplit.platformCoins,
            creatorCoins: tipSplit.creatorCoins,
            platformPercentage: tipSplit.platformPercentage,
            creatorPercentage: tipSplit.creatorPercentage,
            platformAccountId: PLATFORM_ACCOUNT_ID,
            split: '40/60',
            note: TIP_NOTE,
          },
        }),
      );
      coinLedgerEntries.push(
        this.appendCoinLedger({
          accountId: input.creatorId,
          direction: 'credit',
          amountCoins: tipSplit.creatorCoins,
          reference,
          reason: 'tip_split',
          metadata: {
            reelId: input.reelId,
            actorId: input.actorId,
            grossCoins: input.amountCoins,
            platformCoins: tipSplit.platformCoins,
            creatorCoins: tipSplit.creatorCoins,
            platformPercentage: tipSplit.platformPercentage,
            creatorPercentage: tipSplit.creatorPercentage,
            platformAccountId: PLATFORM_ACCOUNT_ID,
            split: '60_creator',
            note: TIP_NOTE,
          },
        }),
      );
      coinLedgerEntries.push(
        this.appendCoinLedger({
          accountId: PLATFORM_ACCOUNT_ID,
          direction: 'credit',
          amountCoins: tipSplit.platformCoins,
          reference,
          reason: 'tip_split',
          metadata: {
            reelId: input.reelId,
            actorId: input.actorId,
            creatorId: input.creatorId,
            grossCoins: input.amountCoins,
            platformCoins: tipSplit.platformCoins,
            creatorCoins: tipSplit.creatorCoins,
            platformPercentage: tipSplit.platformPercentage,
            creatorPercentage: tipSplit.creatorPercentage,
            platformAccountId: PLATFORM_ACCOUNT_ID,
            split: '40_platform',
            note: TIP_NOTE,
          },
        }),
      );
    }

    if (input.action === 'boost') {
      coinLedgerEntries.push(
        this.appendCoinLedger({
          accountId: input.actorId,
          direction: 'debit',
          amountCoins: input.amountCoins,
          reference,
          reason: 'boost_spend',
          metadata: {
            reelId: input.reelId,
            boost: paidReachReceipt,
            platformAccountId: PLATFORM_ACCOUNT_ID,
          },
        }),
      );
      coinLedgerEntries.push(
        this.appendCoinLedger({
          accountId: PLATFORM_ACCOUNT_ID,
          direction: 'credit',
          amountCoins: input.amountCoins,
          reference,
          reason: 'boost_spend',
          metadata: {
            reelId: input.reelId,
            boost: paidReachReceipt,
            platformAccountId: PLATFORM_ACCOUNT_ID,
          },
        }),
      );
    }

    const entry = this.appendActionLedger({
      reelId: input.reelId,
      action: input.action,
      actorId: input.actorId,
      creatorId: input.creatorId,
      status: 'accepted',
      direction: input.action === 'tip' || input.action === 'boost' ? 'debit' : 'neutral',
      amountCoins: input.amountCoins,
      visibilityDelta,
      amplificationBlocked: false,
      contentSafety: input.contentSafety,
      tipSplit,
      boost: paidReachReceipt,
      coinLedgerEntries,
      metadata: input.metadata,
      idempotencyKey: input.idempotencyKey,
    });

    return this.buildMemoryResult(entry);
  }

  private applyVisibilityAction(
    visibility: NestPulseVisibilityState,
    action: NestPulseAction,
    amountCoins: number,
  ): Record<string, number> {
    const now = new Date().toISOString();
    const delta: Record<string, number> = {};

    switch (action) {
      case 'like':
        visibility.likes += 1;
        visibility.communitySupportDelta = this.round(
          visibility.communitySupportDelta + 0.02,
        );
        delta.communitySupportDelta = 0.02;
        break;
      case 'save':
        visibility.saves += 1;
        visibility.saveRateDelta = this.round(visibility.saveRateDelta + 0.04);
        delta.saveRateDelta = 0.04;
        break;
      case 'completion':
        visibility.completions += 1;
        visibility.completionRateDelta = this.round(
          visibility.completionRateDelta + 0.05,
        );
        delta.completionRateDelta = 0.05;
        break;
      case 'tip':
        visibility.tipCoins += amountCoins;
        visibility.tipSupportDelta = this.round(
          visibility.tipSupportDelta + this.cap(amountCoins / 250),
        );
        visibility.communitySupportDelta = this.round(
          visibility.communitySupportDelta + 0.03,
        );
        delta.tipSupportDelta = this.cap(amountCoins / 250);
        delta.communitySupportDelta = 0.03;
        break;
      case LEGACY_PAID_REACH_ACTION:







        const paidUnitsBefore = visibility[PAID_REACH_COIN_FIELD];
        const paidCurveBefore = this.diminishingBoost(paidUnitsBefore);
        const paidUnitsAfter = paidUnitsBefore + amountCoins;
        const paidCurveAfter = this.diminishingBoost(paidUnitsAfter);
        visibility[PAID_REACH_COIN_FIELD] = paidUnitsAfter;
        visibility[PAID_REACH_VALUE_FIELD] = paidCurveAfter;
        delta[PAID_REACH_VALUE_FIELD] = paidCurveAfter;
        delta[PAID_REACH_DELTA_FIELD] = this.round(
          paidCurveAfter - paidCurveBefore,
        );
        break;
      case 'report':
        visibility.reports += 1;
        visibility.amplificationBlocked = true;
        delta.reports = 1;
        break;
    }

    visibility.lastActionAt = now;
    this.visibilityByReel.set(visibility.reelId, visibility);

    return delta;
  }

  private appendActionLedger(
    input: ActionBuildInput,
  ): NestPulseActionLedgerEntry {
    const entry = Object.freeze({
      id: this.createId('nestpulse_action'),
      sequence: ++this.actionSequence,
      reelId: input.reelId,
      action: input.action,
      actorId: input.actorId,
      creatorId: input.creatorId,
      status: input.status,
      direction: input.direction,
      amountCoins: input.amountCoins,
      visibilityDelta: Object.freeze({ ...input.visibilityDelta }),
      amplificationBlocked: input.amplificationBlocked,
      blockReason: input.blockReason,
      contentSafety: Object.freeze({ ...input.contentSafety }),
      tipSplit: input.tipSplit
        ? Object.freeze({ ...input.tipSplit })
        : undefined,
      boost: input.boost ? Object.freeze({ ...input.boost }) : undefined,
      coinLedgerEntryIds: Object.freeze(
        (input.coinLedgerEntries || []).map((entry) => entry.id),
      ),
      metadata: input.metadata
        ? Object.freeze({ ...input.metadata })
        : undefined,
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date().toISOString(),
    });

    this.actionLedger.push(entry);
    this.actionById.set(entry.id, entry);

    if (entry.idempotencyKey) {
      this.idempotencyIndex.set(entry.idempotencyKey, entry.id);
    }

    while (this.actionLedger.length > MAX_ACTION_LEDGER_ENTRIES) {
      const removed = this.actionLedger.shift();

      if (removed) {
        this.actionById.delete(removed.id);
      }
    }

    return this.cloneActionLedgerEntry(entry);
  }

  private appendCoinLedger(
    input: AppendCoinLedgerInput,
  ): NestPulseCoinLedgerEntry {
    const amountCoins = this.normalizeCoinAmount(input.amountCoins);
    const balance = this.getBalanceRecord(input.accountId);
    const nextBalance =
      input.direction === 'credit'
        ? balance.availableCoins + amountCoins
        : balance.availableCoins - amountCoins;

    if (nextBalance < 0) {
      throw new BadRequestException('insufficient coins');
    }

    const updatedBalance = Object.freeze({
      ...balance,
      availableCoins: nextBalance,
      updatedAt: new Date().toISOString(),
    });
    this.balances.set(input.accountId, updatedBalance);

    const previousHash =
      this.coinLedger.length > 0
        ? this.coinLedger[this.coinLedger.length - 1].hash
        : GENESIS_HASH;
    const entryWithoutHash = {
      id: this.createId('nestpulse_coin'),
      sequence: ++this.coinSequence,
      accountId: input.accountId,
      direction: input.direction,
      amountCoins,
      balanceAfter: nextBalance,
      reference: input.reference,
      reason: input.reason,
      createdAt: new Date().toISOString(),
      metadata: input.metadata
        ? Object.freeze({ ...input.metadata })
        : undefined,
      previousHash,
    };
    const hash = this.hashEntry(entryWithoutHash);
    const entry = Object.freeze({
      ...entryWithoutHash,
      hash,
    });

    this.coinLedger.push(entry);

    while (this.coinLedger.length > MAX_COIN_LEDGER_ENTRIES) {
      this.coinLedger.shift();
    }

    return this.cloneCoinLedgerEntry(entry);
  }

  private async buildPrismaResult(entry: any): Promise<NestPulseActionResult> {
    const action = this.toActionLedgerEntry(entry);

    return {
      accepted: action.status === 'accepted',
      action,
      visibility: await this.getVisibility(action.reelId),
      actorBalance: await this.getCoinBalance(action.actorId),
      creatorBalance: action.creatorId
        ? await this.getCoinBalance(action.creatorId)
        : undefined,
      policy: this.resultPolicy(),
    };
  }

  private buildMemoryResult(
    entry: NestPulseActionLedgerEntry,
  ): NestPulseActionResult {
    return {
      accepted: entry.status === 'accepted',
      action: this.cloneActionLedgerEntry(entry),
      visibility: this.getVisibilityFromMemory(entry.reelId),
      actorBalance: this.getCoinBalanceFromMemory(entry.actorId),
      creatorBalance: entry.creatorId
        ? this.getCoinBalanceFromMemory(entry.creatorId)
        : undefined,
      policy: this.resultPolicy(),
    };
  }

  private resultPolicy() {
    return {
      unsafeAmplificationBlocked: true as const,
      tipSplit: '40/60' as const,
      tipNote: TIP_NOTE,
      boostCurve: 'diminishing_returns' as const,
      boostFormula: '1 - exp(-coins / 90)' as const,
      misinformationRiskBlockThreshold:
        MISINFORMATION_RISK_BLOCK_THRESHOLD as 0.35,
    };
  }

  private async withCreatorActionNotification(
    result: NestPulseActionResult,
  ): Promise<NestPulseActionResult> {
    const notification = await this.buildCreatorActionNotification(result.action);

    return notification ? { ...result, notification } : result;
  }

  private async buildCreatorActionNotification(
    action: NestPulseActionLedgerEntry,
  ): Promise<NestPulseCreatorActionNotificationResult | undefined> {
    const safetyReview = this.requiresSafetyReviewNotification(action);

    if (!action.creatorId || (action.status === 'blocked' && !safetyReview)) {
      return undefined;
    }

    const payload = buildCreatorActionNotificationPayload({
      userId: action.creatorId,
      actorId: action.actorId,
      creatorId: action.creatorId,
      action: action.action,
      actionId: action.id,
      reelId: action.reelId,
      amountCoins: action.amountCoins,
      status: action.status,
      safetyReview,
      safetyReason: action.blockReason || action.contentSafety.unsafeReason,
      metadata: {
        visibilityDelta: { ...action.visibilityDelta },
        amplificationBlocked: action.amplificationBlocked,
        moderationStatus: action.contentSafety.moderationStatus,
        misinformationRisk: action.contentSafety.misinformationRisk,
        misinformationRiskBlockThreshold: MISINFORMATION_RISK_BLOCK_THRESHOLD,
        tipSplit: action.tipSplit ? { ...action.tipSplit } : undefined,
        boost: action.boost ? { ...action.boost } : undefined,
        economics: {
          platformAccountId: PLATFORM_ACCOUNT_ID,
          visibilityDelta: { ...action.visibilityDelta },
          tipSplit: action.tipSplit ? { ...action.tipSplit } : undefined,
          boost: action.boost ? { ...action.boost } : undefined,
        },
        coinLedgerEntryIds: [...action.coinLedgerEntryIds],
        idempotencyKey: action.idempotencyKey,
      },
    });

    if (!payload) {
      return undefined;
    }

    const enqueued = await this.enqueueCreatorActionNotification(action.id, payload);

    return enqueued ? { payload, enqueued } : { payload };
  }

  private async enqueueCreatorActionNotification(
    actionId: string,
    payload: CreatorActionNotificationPayload,
  ): Promise<NotificationRecord | undefined> {
    if (!this.notifications) {
      return undefined;
    }

    const enqueued = await this.notifications.enqueueDurable({
      ...payload,
      dedupeKey: `nestpulse-action:${actionId}`,
    });

    return this.cloneNotification(enqueued);
  }

  private requiresSafetyReviewNotification(action: NestPulseActionLedgerEntry) {
    const moderationStatus = action.contentSafety.moderationStatus
      .trim()
      .toLowerCase();

    return (
      action.action === 'report' ||
      action.amplificationBlocked ||
      action.blockReason === UNSAFE_AMPLIFICATION_BLOCK_REASON ||
      action.blockReason === MISINFORMATION_AMPLIFICATION_BLOCK_REASON ||
      action.contentSafety.misinformationRisk >=
        MISINFORMATION_RISK_BLOCK_THRESHOLD ||
      ['review_required', 'rejected', 'escalated'].includes(moderationStatus)
    );
  }

  private buildTipSplit(amountCoins: number): NestPulseTipSplit {
    const platformCoins = Math.round(
      amountCoins * (TIP_PLATFORM_PERCENTAGE / 100),
    );
    const creatorCoins = amountCoins - platformCoins;

    return {
      grossCoins: amountCoins,
      platformCoins,
      creatorCoins,
      platformPercentage: TIP_PLATFORM_PERCENTAGE,
      creatorPercentage: TIP_CREATOR_PERCENTAGE,
      note: TIP_NOTE,
    };
  }

  private buildBoostMetadata(
    previousBoostCoins: number,
    totalBoostCoins: number,
    grossCoins: number,
  ): NestPulseBoostMetadata {
    const effectiveBoostBefore = this.diminishingBoost(previousBoostCoins);
    const effectiveBoostAfter = this.diminishingBoost(totalBoostCoins);

    return {
      grossCoins,
      previousBoostCoins,
      totalBoostCoins,
      effectiveBoostBefore,
      effectiveBoostAfter,
      incrementalEffectiveBoost: this.round(
        effectiveBoostAfter - effectiveBoostBefore,
      ),
      diminishingFormula: '1 - exp(-coins / 90)',
      note: BOOST_NOTE,
    };
  }

  private normalizeContentSafety(
    input?: NestPulseContentSafetyInput,
  ): Required<NestPulseContentSafetyInput> {
    if (!input || typeof input.amplificationAllowed !== 'boolean') {
      throw new BadRequestException(
        'contentSafety.amplificationAllowed is required for NestPulse actions',
      );
    }

    const misinformationRisk = this.cap(Number(input.misinformationRisk) || 0);
    const misinformationBlocked =
      misinformationRisk >= MISINFORMATION_RISK_BLOCK_THRESHOLD;
    const amplificationAllowed =
      input.amplificationAllowed && !misinformationBlocked;

    return {
      amplificationAllowed,
      moderationStatus: input.moderationStatus || 'unknown',
      misinformationRisk,
      unsafeReason:
        input.unsafeReason ||
        (misinformationBlocked ? MISINFORMATION_AMPLIFICATION_BLOCK_REASON : ''),
    };
  }

  private shouldBlockAmplification(input: NormalizedActionInput): boolean {
    return (
      AMPLIFYING_ACTIONS.has(input.action) &&
      !input.contentSafety.amplificationAllowed
    );
  }

  private amplificationBlockReason(
    contentSafety: Required<NestPulseContentSafetyInput>,
  ): string {
    if (contentSafety.unsafeReason) {
      return contentSafety.unsafeReason;
    }

    if (
      contentSafety.misinformationRisk >= MISINFORMATION_RISK_BLOCK_THRESHOLD
    ) {
      return MISINFORMATION_AMPLIFICATION_BLOCK_REASON;
    }

    return UNSAFE_AMPLIFICATION_BLOCK_REASON;
  }

  private amplificationBlockMetadata(
    contentSafety: Required<NestPulseContentSafetyInput>,
  ): Record<string, unknown> {
    return {
      policy: 'unsafe or high-misinformation-risk content cannot receive NestPulse amplification',
      amplificationBlocked: true,
      amplificationBlockReason: this.amplificationBlockReason(contentSafety),
      moderationStatus: contentSafety.moderationStatus,
      misinformationRisk: contentSafety.misinformationRisk,
      misinformationRiskBlockThreshold: MISINFORMATION_RISK_BLOCK_THRESHOLD,
    };
  }

  private getBalanceRecord(accountId: string): NestPulseBalance {
    const normalizedAccountId = this.normalizeId(accountId, 'accountId');
    const existing = this.balances.get(normalizedAccountId);

    if (existing) {
      return existing;
    }

    const created = Object.freeze({
      accountId: normalizedAccountId,
      availableCoins: 0,
      updatedAt: new Date().toISOString(),
    });

    this.balances.set(normalizedAccountId, created);

    return created;
  }

  private getVisibilityRecord(reelId: string): NestPulseVisibilityState {
    const normalizedReelId = this.normalizeId(reelId, 'reelId');
    const existing = this.visibilityByReel.get(normalizedReelId);

    if (existing) {
      return existing;
    }

    const created = {
      reelId: normalizedReelId,
      likes: 0,
      saves: 0,
      completions: 0,
      reports: 0,
      tipCoins: 0,
      boostCoins: 0,
      communitySupportDelta: 0,
      saveRateDelta: 0,
      completionRateDelta: 0,
      tipSupportDelta: 0,
      boostEffectiveScore: 0,
      amplificationBlocked: false,
    };

    this.visibilityByReel.set(normalizedReelId, created);

    return created;
  }

  private insufficientCoins(accountId: string, amountCoins: number) {
    const balance = this.getBalanceRecord(accountId);

    return balance.availableCoins < amountCoins ? balance : undefined;
  }

  private async getPrismaBalance(
    prisma: any,
    accountId: string,
  ): Promise<NestPulseBalance> {
    const account = await prisma.nestPulseAccount.upsert({
      where: { accountId },
      update: {},
      create: {
        accountId,
        accountType: this.accountTypeFor(accountId),
      },
    });

    return this.toBalance(account);
  }

  private async ensureAccountPrisma(prisma: any, accountId: string) {
    return prisma.nestPulseAccount.upsert({
      where: { accountId },
      update: {},
      create: {
        accountId,
        accountType: this.accountTypeFor(accountId),
      },
    });
  }

  private async appendCoinLedgerPrisma(
    prisma: any,
    input: AppendCoinLedgerInput,
  ): Promise<NestPulseCoinLedgerEntry> {
    const amountCoins = this.normalizeCoinAmount(input.amountCoins);
    const account = await this.ensureAccountPrisma(prisma, input.accountId);
    const nextBalance =
      input.direction === 'credit'
        ? account.availableCoins + amountCoins
        : account.availableCoins - amountCoins;

    if (nextBalance < 0) {
      throw new BadRequestException('insufficient coins');
    }

    const previous = await prisma.nestPulseCoinLedgerEntry.findFirst({
      orderBy: [{ sequence: 'desc' }, { createdAt: 'desc' }],
      select: { sequence: true, entryHash: true },
    });
    const createdAt = new Date();
    const entryWithoutHash = {
      id: this.createId('nestpulse_coin'),
      sequence: (previous?.sequence ?? 0) + 1,
      accountId: input.accountId,
      direction: input.direction,
      amountCoins,
      balanceAfter: nextBalance,
      reference: input.reference,
      reason: input.reason,
      createdAt: createdAt.toISOString(),
      metadata: input.metadata ? this.jsonObject(input.metadata) : undefined,
      previousHash: previous?.entryHash ?? GENESIS_HASH,
    };
    const entryHash = this.hashEntry(entryWithoutHash);
    const entry = await prisma.nestPulseCoinLedgerEntry.create({
      data: {
        id: entryWithoutHash.id,
        sequence: entryWithoutHash.sequence,
        accountId: input.accountId,
        direction: input.direction,
        amountCoins,
        balanceAfter: nextBalance,
        reference: input.reference,
        reason: input.reason,
        metadata: input.metadata ? this.jsonObject(input.metadata) : undefined,
        previousHash: entryWithoutHash.previousHash,
        entryHash,
        createdAt,
      },
    });

    await prisma.nestPulseAccount.update({
      where: { accountId: input.accountId },
      data: {
        availableCoins: nextBalance,
        lifetimeEarned:
          account.lifetimeEarned +
          (input.direction === 'credit' ? amountCoins : 0),
        lifetimeSpent:
          account.lifetimeSpent + (input.direction === 'debit' ? amountCoins : 0),
        lastCoinLedgerHash: entryHash,
      },
    });

    return this.toCoinLedgerEntry(entry);
  }

  private async getPrismaVisibility(
    prisma: any,
    reelId: string,
  ): Promise<NestPulseVisibilityState> {
    const visibility = await this.ensureVisibilityPrisma(prisma, reelId);
    return this.toVisibilityState(visibility);
  }

  private async ensureVisibilityPrisma(prisma: any, reelId: string) {
    return prisma.nestPulseVisibilityState.upsert({
      where: { reelId },
      update: {},
      create: { reelId },
    });
  }

  private async applyVisibilityActionPrisma(
    prisma: any,
    visibility: any,
    action: NestPulseAction,
    amountCoins: number,
  ): Promise<Record<string, number>> {
    const delta: Record<string, number> = {};
    const data: Record<string, unknown> = {
      lastActionAt: new Date(),
    };

    switch (action) {
      case 'like':
        data.likes = visibility.likes + 1;
        data.communitySupportDelta = this.round(
          visibility.communitySupportDelta + 0.02,
        );
        delta.communitySupportDelta = 0.02;
        break;
      case 'save':
        data.saves = visibility.saves + 1;
        data.saveRateDelta = this.round(visibility.saveRateDelta + 0.04);
        delta.saveRateDelta = 0.04;
        break;
      case 'completion':
        data.completions = visibility.completions + 1;
        data.completionRateDelta = this.round(
          visibility.completionRateDelta + 0.05,
        );
        delta.completionRateDelta = 0.05;
        break;
      case 'tip':
        data.tipCoins = visibility.tipCoins + amountCoins;
        data.tipSupportDelta = this.round(
          visibility.tipSupportDelta + this.cap(amountCoins / 250),
        );
        data.communitySupportDelta = this.round(
          visibility.communitySupportDelta + 0.03,
        );
        delta.tipSupportDelta = this.cap(amountCoins / 250);
        delta.communitySupportDelta = 0.03;
        break;
      case LEGACY_PAID_REACH_ACTION: {







        const paidUnitsBefore = visibility[PAID_REACH_COIN_FIELD];
        const paidUnitsAfter = paidUnitsBefore + amountCoins;
        const paidCurveBefore = this.diminishingBoost(paidUnitsBefore);
        const paidCurveAfter = this.diminishingBoost(paidUnitsAfter);
        data[PAID_REACH_COIN_FIELD] = paidUnitsAfter;
        data[PAID_REACH_VALUE_FIELD] = paidCurveAfter;
        delta[PAID_REACH_VALUE_FIELD] = paidCurveAfter;
        delta[PAID_REACH_DELTA_FIELD] = this.round(
          paidCurveAfter - paidCurveBefore,
        );
        break;
      }
      case 'report':
        data.reports = visibility.reports + 1;
        data.amplificationBlocked = true;
        delta.reports = 1;
        break;
    }

    await prisma.nestPulseVisibilityState.update({
      where: { reelId: visibility.reelId },
      data,
    });

    return delta;
  }

  private async createActionLedgerPrisma(
    prisma: any,
    input: ActionBuildInput,
  ): Promise<any> {
    const previousCount = await prisma.nestPulseActionLedgerEntry.count();

    return prisma.nestPulseActionLedgerEntry.create({
      data: {
        id: this.createId('nestpulse_action'),
        sequence: previousCount + 1,
        reelId: input.reelId,
        action: input.action,
        actorId: input.actorId,
        creatorId: input.creatorId,
        status: input.status,
        direction: input.direction,
        amountCoins: input.amountCoins,
        visibilityDelta: this.jsonObject(input.visibilityDelta),
        amplificationBlocked: input.amplificationBlocked,
        blockReason: input.blockReason,
        contentSafety: this.jsonObject(input.contentSafety),
        tipSplit: input.tipSplit ? this.jsonObject(input.tipSplit) : undefined,
        boost: input.boost ? this.jsonObject(input.boost) : undefined,
        coinLedgerEntryIds: (input.coinLedgerEntries || []).map(
          (entry) => entry.id,
        ),
        metadata: input.metadata ? this.jsonObject(input.metadata) : undefined,
        idempotencyKey: input.idempotencyKey,
      },
    });
  }

  private toBalance(account: any): NestPulseBalance {
    return {
      accountId: account.accountId,
      availableCoins: account.availableCoins,
      updatedAt: this.toIso(account.updatedAt),
    };
  }

  private toVisibilityState(row: any): NestPulseVisibilityState {
    return {
      reelId: row.reelId,
      likes: row.likes,
      saves: row.saves,
      completions: row.completions,
      reports: row.reports,
      tipCoins: row.tipCoins,
      boostCoins: row.boostCoins,
      communitySupportDelta: this.round(Number(row.communitySupportDelta) || 0),
      saveRateDelta: this.round(Number(row.saveRateDelta) || 0),
      completionRateDelta: this.round(Number(row.completionRateDelta) || 0),
      tipSupportDelta: this.round(Number(row.tipSupportDelta) || 0),
      boostEffectiveScore: this.round(Number(row.boostEffectiveScore) || 0),
      amplificationBlocked: Boolean(row.amplificationBlocked),
      lastActionAt: row.lastActionAt ? this.toIso(row.lastActionAt) : undefined,
    };
  }

  private toCoinLedgerEntry(row: any): NestPulseCoinLedgerEntry {
    return {
      id: row.id,
      sequence: row.sequence,
      accountId: row.accountId,
      direction: row.direction,
      amountCoins: row.amountCoins,
      balanceAfter: row.balanceAfter,
      reference: row.reference,
      reason: row.reason,
      createdAt: this.toIso(row.createdAt),
      metadata: this.readonlyJsonRecord(row.metadata),
      previousHash: row.previousHash,
      hash: row.entryHash,
    };
  }

  private toActionLedgerEntry(row: any): NestPulseActionLedgerEntry {
    return {
      id: row.id,
      sequence: row.sequence,
      reelId: row.reelId,
      action: row.action,
      actorId: row.actorId,
      creatorId: row.creatorId ?? undefined,
      status: row.status,
      direction: row.direction,
      amountCoins: row.amountCoins,
      visibilityDelta: Object.freeze(this.numberRecord(row.visibilityDelta)),
      amplificationBlocked: Boolean(row.amplificationBlocked),
      blockReason: row.blockReason ?? undefined,
      contentSafety: Object.freeze(this.contentSafetyFromJson(row.contentSafety)),
      tipSplit: this.tipSplitFromJson(row.tipSplit),
      boost: this.boostFromJson(row.boost),
      coinLedgerEntryIds: Object.freeze([...(row.coinLedgerEntryIds || [])]),
      metadata: this.readonlyJsonRecord(row.metadata),
      idempotencyKey: row.idempotencyKey ?? undefined,
      createdAt: this.toIso(row.createdAt),
    };
  }

  private contentSafetyFromJson(value: unknown): Required<NestPulseContentSafetyInput> {
    const record = this.jsonRecord(value);
    const misinformationRisk = this.cap(Number(record.misinformationRisk) || 0);
    const misinformationBlocked =
      misinformationRisk >= MISINFORMATION_RISK_BLOCK_THRESHOLD;
    const amplificationAllowed =
      record.amplificationAllowed === true && !misinformationBlocked;

    return {
      amplificationAllowed,
      moderationStatus:
        typeof record.moderationStatus === 'string'
          ? record.moderationStatus
          : 'unknown',
      misinformationRisk,
      unsafeReason:
        typeof record.unsafeReason === 'string'
          ? record.unsafeReason
          : misinformationBlocked
            ? MISINFORMATION_AMPLIFICATION_BLOCK_REASON
            : '',
    };
  }

  private tipSplitFromJson(value: unknown): NestPulseTipSplit | undefined {
    const record = this.jsonRecord(value);

    if (!Object.keys(record).length) {
      return undefined;
    }

    return {
      grossCoins: Number(record.grossCoins) || 0,
      platformCoins: Number(record.platformCoins) || 0,
      creatorCoins: Number(record.creatorCoins) || 0,
      platformPercentage: TIP_PLATFORM_PERCENTAGE,
      creatorPercentage: TIP_CREATOR_PERCENTAGE,
      note: typeof record.note === 'string' ? record.note : TIP_NOTE,
    };
  }

  private boostFromJson(value: unknown): NestPulseBoostMetadata | undefined {
    const record = this.jsonRecord(value);

    if (!Object.keys(record).length) {
      return undefined;
    }

    return {
      grossCoins: Number(record.grossCoins) || 0,
      previousBoostCoins: Number(record.previousBoostCoins) || 0,
      totalBoostCoins: Number(record.totalBoostCoins) || 0,
      effectiveBoostBefore: this.round(Number(record.effectiveBoostBefore) || 0),
      effectiveBoostAfter: this.round(Number(record.effectiveBoostAfter) || 0),
      incrementalEffectiveBoost: this.round(
        Number(record.incrementalEffectiveBoost) || 0,
      ),
      diminishingFormula: '1 - exp(-coins / 90)',
      note: typeof record.note === 'string' ? record.note : BOOST_NOTE,
    };
  }

  private toAction(action?: string): NestPulseAction {
    const normalized = action?.trim() as NestPulseAction | undefined;

    if (!normalized || !NEST_PULSE_ACTIONS.includes(normalized)) {
      throw new BadRequestException(
        `unsupported NestPulse action: ${action || 'missing'}`,
      );
    }

    return normalized;
  }

  private normalizeId(value: unknown, label: string) {
    const normalized = typeof value === 'string' ? value.trim() : '';

    if (!normalized) {
      throw new BadRequestException(`${label} is required`);
    }

    return normalized;
  }

  private normalizeReference(reference: string) {
    return this.normalizeId(reference, 'reference').slice(0, 120);
  }

  private normalizeCoinAmount(value: unknown) {
    const amount = Math.floor(Number(value));

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('amountCoins must be a positive integer');
    }

    if (amount > MAX_ACTION_COINS) {
      throw new BadRequestException(
        `amountCoins cannot exceed ${MAX_ACTION_COINS}`,
      );
    }

    return amount;
  }

  private normalizeLimit(value: number | string | undefined) {
    const parsed = Number(value || DEFAULT_QUERY_LIMIT);

    if (!Number.isFinite(parsed) || parsed <= 0) {
      return DEFAULT_QUERY_LIMIT;
    }

    return Math.min(MAX_QUERY_LIMIT, Math.floor(parsed));
  }

  private safeMetadata(metadata?: Record<string, unknown>) {
    if (!metadata || typeof metadata !== 'object') {
      return undefined;
    }

    return Object.fromEntries(Object.entries(metadata).slice(0, 20));
  }

  private diminishingBoost(coins: number) {
    const normalizedCoins = Math.max(0, coins);
    return this.round(1 - Math.exp(-normalizedCoins / BOOST_CURVE_DIVISOR));
  }

  private cap(value: number) {
    return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  }

  private round(value: number) {
    return Math.round(value * 1000) / 1000;
  }

  private createId(prefix: string) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  private hashEntry(entry: Record<string, unknown>) {
    return createHash('sha256').update(JSON.stringify(entry)).digest('hex');
  }

  private cloneBalance(balance: NestPulseBalance): NestPulseBalance {
    return { ...balance };
  }

  private cloneVisibility(
    visibility: NestPulseVisibilityState,
  ): NestPulseVisibilityState {
    return { ...visibility };
  }

  private cloneCoinLedgerEntry(
    entry: NestPulseCoinLedgerEntry,
  ): NestPulseCoinLedgerEntry {
    return {
      ...entry,
      metadata: entry.metadata ? { ...entry.metadata } : undefined,
    };
  }

  private cloneActionLedgerEntry(
    entry: NestPulseActionLedgerEntry,
  ): NestPulseActionLedgerEntry {
    return {
      ...entry,
      visibilityDelta: { ...entry.visibilityDelta },
      contentSafety: { ...entry.contentSafety },
      tipSplit: entry.tipSplit ? { ...entry.tipSplit } : undefined,
      boost: entry.boost ? { ...entry.boost } : undefined,
      coinLedgerEntryIds: [...entry.coinLedgerEntryIds],
      metadata: entry.metadata ? { ...entry.metadata } : undefined,
    };
  }

  private cloneNotification(notification: NotificationRecord): NotificationRecord {
    return {
      ...notification,
      channels: [...notification.channels],
      tags: [...notification.tags],
      pacing: {
        ...notification.pacing,
        quietHours: { ...notification.pacing.quietHours },
      },
      metadata: notification.metadata ? { ...notification.metadata } : undefined,
    };
  }

  private getCoinBalanceFromMemory(accountId: string): NestPulseBalance {
    return this.cloneBalance(this.getBalanceRecord(accountId));
  }

  private getVisibilityFromMemory(reelId: string): NestPulseVisibilityState {
    return this.cloneVisibility(this.getVisibilityRecord(reelId));
  }

  private accountTypeFor(accountId: string) {
    return accountId.startsWith('platform:') ? 'platform' : 'user';
  }

  private async tryPrisma<T>(
    operation: (prisma: any) => Promise<T>,
  ): Promise<T | undefined> {
    if (!this.prisma) {
      return undefined;
    }

    try {
      return await operation(this.prisma);
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof NotFoundException) {
        throw error;
      }

      return undefined;
    }
  }

  private jsonObject(value: unknown): Record<string, unknown> {
    return JSON.parse(JSON.stringify(value));
  }

  private jsonRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? { ...(value as Record<string, unknown>) }
      : {};
  }

  private readonlyJsonRecord(
    value: unknown,
  ): Readonly<Record<string, unknown>> | undefined {
    const record = this.jsonRecord(value);
    return Object.keys(record).length ? Object.freeze(record) : undefined;
  }

  private numberRecord(value: unknown): Record<string, number> {
    const record = this.jsonRecord(value);

    return Object.fromEntries(
      Object.entries(record)
        .map(([key, raw]) => [key, Number(raw)])
        .filter((entry): entry is [string, number] => Number.isFinite(entry[1])),
    );
  }

  private toIso(value: Date | string): string {
    return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
  }
}

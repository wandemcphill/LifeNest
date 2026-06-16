import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NestPulseService } from '../nestpulse/nestpulse.service';
import { PostingFeeService } from '../posting-fees/posting-fee.service';
import { RealtimeEventService } from '../realtime/realtime-event.service';
import {
  type MediaPipelineManifest,
  StorageService,
} from '../storage/storage.service';
import {
  rankNestReelCandidate,
  type NestReelRankCandidate,
} from './nestreel-healthcare-ranker';

export type NestReelCategory =
  | 'vively'
  | 'thrivemen'
  | 'nextgen'
  | 'medsphere'
  | 'herbalnest'
  | 'fitcircle';

export type NestReelTrustTier =
  | 'verified_educator'
  | 'recovery_guide'
  | 'wellness_mentor'
  | 'community_beacon'
  | 'awareness_catalyst';

export type NestReelModerationStatus =
  | 'approved'
  | 'review_required'
  | 'rejected'
  | 'escalated';

export type NestReelVisibilityAction =
  | 'like'
  | 'save'
  | 'completion'
  | 'tip'
  | 'report';

export type NestReelLegacyRejectedAction = 'boost';

export type NestReelAction =
  | NestReelVisibilityAction
  | NestReelLegacyRejectedAction;

export interface NestReelCreatorSummary {
  id: string;
  displayName: string;
  trustTier: NestReelTrustTier;
  verified: boolean;
}

export interface NestReelModerationSummary {
  status: NestReelModerationStatus;
  healthClaimReviewRequired: boolean;
  amplificationAllowed: boolean;
  publicLabel: string;
}

export interface NestReelFeedItem {
  id: string;
  title: string;
  caption: string;
  category: NestReelCategory;
  adjacentCategory: NestReelCategory;
  durationSeconds: number;
  creator: NestReelCreatorSummary;
  tags: string[];
  thumbnailTone: string;
  mediaUrl?: string;
  aiConfidence: number;
  professionalEscalationAvailable: boolean;
  moderation: NestReelModerationSummary;
  visibility: {
    poweredBy: 'nestpulse';
    ordering: 'healthcare_safety_ranked' | 'not_publicly_amplified';
  };
}

export interface NestReelFeedResponse {
  strategy: 'vertical_contextual_continuity';
  category: NestReelCategory;
  generatedAt: string;
  maxDurationSeconds: 180;
  nextCursor?: string;
  items: NestReelFeedItem[];
}

export interface NestReelEdgesResponse {
  reelId: string;
  category: NestReelCategory;
  verticalContext: NestReelFeedItem[];
  leftAlternative: NestReelFeedItem[];
  rightAdjacent: NestReelFeedItem[];
  depthChildren: NestReelFeedItem[];
  rules: {
    verticalSwipe: 'same_contextual_category';
    horizontalSwipe: 'adjacent_wellness_category';
    misinformationAmplification: 'blocked';
  };
}

export interface NestReelActionResult {
  reelId: string;
  action: NestReelAction;
  accepted: boolean;
  visibility: NestReelFeedItem['visibility'];
  moderation: NestReelModerationSummary;
  notification?: {
    type: 'creator_action';
    title: string;
    body: string;
  };
}

export interface NestReelActionInput {
  action?: string;
  amount?: number;
  userId?: string;
  idempotencyKey?: string;
}

export interface NestReelMediaPublicationInput {
  assetId?: string;
  mediaUrl?: string;
}

export interface NestReelMediaPublicationResult {
  reelId: string;
  assetId: string;
  publishedAt: string;
  item: NestReelFeedItem;
}

interface NestReelSeed {
  id: string;
  title: string;
  caption: string;
  category: NestReelCategory;
  durationSeconds: number;
  creator: NestReelCreatorSummary;
  tags: string[];
  thumbnailTone: string;
  mediaUrl?: string;
  mediaAssetId?: string;
  mediaManifestObjectKey?: string;
  mediaPipelineStatus?: string;
  mediaScanStatus?: string;
  mediaModerationStatus?: string;
  mediaManifestReady?: boolean;
  mediaObjectsWritten?: boolean;
  mediaPublishedAt?: string;
  aiConfidence: number;
  professionalEscalationAvailable: boolean;
  trustScore: number;
  educationalValue: number;
  saveRate: number;
  completionRate: number;
  communitySupport: number;
  misinformationRisk: number;
  moderationStatus: NestReelModerationStatus;
  healthClaimReviewRequired: boolean;
  alternativeFor?: string;
  depthParentId?: string;
}

interface NestReelActionReplaySignature {
  reelId: string;
  action: NestReelAction;
  actorId: string;
  amountCoins: number;
}

const CATEGORY_ORDER: NestReelCategory[] = [
  'vively',
  'thrivemen',
  'nextgen',
  'medsphere',
  'herbalnest',
  'fitcircle',
];

const MAX_REEL_DURATION_SECONDS = 180;
const MINIMUM_TRUST_SCORE = 0.55;
const MINIMUM_EDUCATIONAL_VALUE = 0.5;
const MAX_ACTION_IDEMPOTENCY_KEY_LENGTH = 200;
const MAX_ACTION_IDEMPOTENCY_CACHE_ENTRIES = 1000;
const MAX_ACTION_COINS = 50000;

const TRUST_TIER_LABELS: Record<NestReelTrustTier, string> = {
  verified_educator: 'Verified Educator',
  recovery_guide: 'Recovery Guide',
  wellness_mentor: 'Wellness Mentor',
  community_beacon: 'Community Beacon',
  awareness_catalyst: 'Awareness Catalyst',
};

const REELS: NestReelSeed[] = [
  {
    id: 'reel-vively-hydration',
    title: 'Hydration check before prenatal walks',
    caption:
      'A gentle awareness reel about water, rest, and asking a clinician when pregnancy symptoms feel unusual.',
    category: 'vively',
    durationSeconds: 64,
    creator: {
      id: 'creator-vively-001',
      displayName: 'Adaeze Wellness',
      trustTier: 'wellness_mentor',
      verified: true,
    },
    tags: ['pregnancy', 'hydration', 'preventive-care'],
    thumbnailTone: 'sage',
    aiConfidence: 0.78,
    professionalEscalationAvailable: true,
    trustScore: 0.86,
    educationalValue: 0.82,
    saveRate: 0.62,
    completionRate: 0.74,
    communitySupport: 0.58,
    misinformationRisk: 0.04,
    moderationStatus: 'approved',
    healthClaimReviewRequired: false,
  },
  {
    id: 'reel-vively-blood-pressure',
    title: 'Blood pressure signs worth checking',
    caption:
      'Educational-first awareness for prenatal blood pressure symptoms, with clinic escalation encouraged.',
    category: 'vively',
    durationSeconds: 91,
    creator: {
      id: 'creator-medsphere-001',
      displayName: 'Dr. Amara Nwosu',
      trustTier: 'verified_educator',
      verified: true,
    },
    tags: ['pregnancy', 'blood-pressure', 'clinic-check'],
    thumbnailTone: 'sky',
    aiConfidence: 0.84,
    professionalEscalationAvailable: true,
    trustScore: 0.96,
    educationalValue: 0.94,
    saveRate: 0.72,
    completionRate: 0.81,
    communitySupport: 0.66,
    misinformationRisk: 0.02,
    moderationStatus: 'approved',
    healthClaimReviewRequired: true,
    depthParentId: 'reel-vively-hydration',
  },
  {
    id: 'reel-thrivemen-stress-reset',
    title: 'Two-minute stress reset',
    caption:
      'A calm breathing primer that frames stress support as education, not diagnosis.',
    category: 'thrivemen',
    durationSeconds: 118,
    creator: {
      id: 'creator-thrivemen-001',
      displayName: 'Tunde Reset Lab',
      trustTier: 'recovery_guide',
      verified: true,
    },
    tags: ['stress', 'breathing', 'mental-wellness'],
    thumbnailTone: 'indigo',
    aiConfidence: 0.72,
    professionalEscalationAvailable: true,
    trustScore: 0.82,
    educationalValue: 0.78,
    saveRate: 0.55,
    completionRate: 0.79,
    communitySupport: 0.51,
    misinformationRisk: 0.03,
    moderationStatus: 'approved',
    healthClaimReviewRequired: false,
  },
  {
    id: 'reel-nextgen-sleep-study',
    title: 'Study rhythm without all-nighters',
    caption:
      'Youth-friendly sleep education with gentle pacing and guardian-safe language.',
    category: 'nextgen',
    durationSeconds: 73,
    creator: {
      id: 'creator-nextgen-001',
      displayName: 'NextGen Calm Desk',
      trustTier: 'community_beacon',
      verified: true,
    },
    tags: ['sleep', 'study', 'youth'],
    thumbnailTone: 'amber',
    aiConfidence: 0.69,
    professionalEscalationAvailable: true,
    trustScore: 0.76,
    educationalValue: 0.8,
    saveRate: 0.5,
    completionRate: 0.68,
    communitySupport: 0.44,
    misinformationRisk: 0.04,
    moderationStatus: 'approved',
    healthClaimReviewRequired: false,
  },
  {
    id: 'reel-medsphere-diabetes-awareness',
    title: 'Diabetes check-in questions',
    caption:
      'General questions to prepare before seeing a professional; no diagnosis or dosage instructions.',
    category: 'medsphere',
    durationSeconds: 102,
    creator: {
      id: 'creator-medsphere-001',
      displayName: 'Dr. Amara Nwosu',
      trustTier: 'verified_educator',
      verified: true,
    },
    tags: ['diabetes', 'doctor', 'questions'],
    thumbnailTone: 'blue',
    aiConfidence: 0.88,
    professionalEscalationAvailable: true,
    trustScore: 0.98,
    educationalValue: 0.93,
    saveRate: 0.74,
    completionRate: 0.77,
    communitySupport: 0.61,
    misinformationRisk: 0.01,
    moderationStatus: 'approved',
    healthClaimReviewRequired: true,
  },
  {
    id: 'reel-herbalnest-tea-safety',
    title: 'Herbal tea safety basics',
    caption:
      'Traditional wellness education with evidence-aware cautions and professional escalation prompts.',
    category: 'herbalnest',
    durationSeconds: 85,
    creator: {
      id: 'creator-herbalnest-001',
      displayName: 'HerbalNest Safety Board',
      trustTier: 'verified_educator',
      verified: true,
    },
    tags: ['herbal', 'safety', 'nafdac'],
    thumbnailTone: 'green',
    aiConfidence: 0.75,
    professionalEscalationAvailable: true,
    trustScore: 0.84,
    educationalValue: 0.86,
    saveRate: 0.59,
    completionRate: 0.71,
    communitySupport: 0.49,
    misinformationRisk: 0.08,
    moderationStatus: 'approved',
    healthClaimReviewRequired: true,
  },
  {
    id: 'reel-fitcircle-joint-friendly-cardio',
    title: 'Joint-friendly cardio warmup',
    caption:
      'A low-impact movement primer that keeps exertion advice general and accessible.',
    category: 'fitcircle',
    durationSeconds: 97,
    creator: {
      id: 'creator-fitcircle-001',
      displayName: 'FitCircle Form Lab',
      trustTier: 'wellness_mentor',
      verified: true,
    },
    tags: ['cardio', 'mobility', 'low-impact'],
    thumbnailTone: 'teal',
    aiConfidence: 0.71,
    professionalEscalationAvailable: true,
    trustScore: 0.8,
    educationalValue: 0.77,
    saveRate: 0.52,
    completionRate: 0.75,
    communitySupport: 0.48,
    misinformationRisk: 0.02,
    moderationStatus: 'approved',
    healthClaimReviewRequired: false,
  },
  {
    id: 'reel-herbalnest-miracle-claim',
    title: 'Secret cure claim under review',
    caption:
      'A deliberately unsafe seed item proving that misinformation cannot enter the amplified feed.',
    category: 'herbalnest',
    durationSeconds: 59,
    creator: {
      id: 'creator-herbalnest-unverified',
      displayName: 'Unverified Remedy Account',
      trustTier: 'awareness_catalyst',
      verified: false,
    },
    tags: ['herbal', 'claim', 'review'],
    thumbnailTone: 'red',
    aiConfidence: 0.22,
    professionalEscalationAvailable: true,
    trustScore: 0.18,
    educationalValue: 0.08,
    saveRate: 0.05,
    completionRate: 0.22,
    communitySupport: 0.02,
    misinformationRisk: 0.94,
    moderationStatus: 'escalated',
    healthClaimReviewRequired: true,
    alternativeFor: 'reel-herbalnest-tea-safety',
  },
];

@Injectable()
export class NestReelService {
  private seedReelsSynced = false;

  constructor(
    private readonly nestPulse: NestPulseService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly realtime?: RealtimeEventService,
    @Optional() private readonly storage?: StorageService,
    @Optional() private readonly postingFees?: PostingFeeService,
  ) {}

  private readonly actionOverrides = new Map<
    string,
    Pick<
      NestReelSeed,
      | 'saveRate'
      | 'completionRate'
      | 'communitySupport'
      | 'moderationStatus'
      | 'misinformationRisk'
    >
  >();
  private readonly actionResultsByIdempotencyKey = new Map<
    string,
    {
      signature: NestReelActionReplaySignature;
      result: NestReelActionResult;
    }
  >();

  getPolicy() {
    return {
      maxDurationSeconds: MAX_REEL_DURATION_SECONDS,
      verticalSwipe: 'same_contextual_category',
      horizontalSwipe: 'adjacent_wellness_category',
      poweredBy: 'nestpulse',
      monetaryActionsAffectRanking: false,
      boosting: 'server_rejected_non_ranking',
      misinformationAmplification: 'blocked',
      trustGate: {
        minimumTrustScore: MINIMUM_TRUST_SCORE,
        minimumEducationalValue: MINIMUM_EDUCATIONAL_VALUE,
        creatorVerificationRequired: true,
      },
      ai: {
        diagnosticLanguageAllowed: false,
        confidenceIndicatorsRequired: true,
        professionalEscalationRequired: true,
      },
    };
  }

  async getFeed(
    input: {
      category?: string;
      cursor?: string;
      limit?: number;
    } = {},
  ): Promise<NestReelFeedResponse> {
    const category = this.toCategory(input.category) ?? 'vively';
    const limit = this.toLimit(input.limit);
    const start = this.toCursor(input.cursor);
    const ranked = (await this.visibleReels())
      .filter((reel) => reel.category === category)
      .sort(
        (left, right) =>
          this.visibilityScore(right) - this.visibilityScore(left),
      );
    const items = ranked
      .slice(start, start + limit)
      .map((reel) => this.toFeedItem(reel));
    const nextCursor =
      start + limit < ranked.length ? `${start + limit}` : undefined;

    return {
      strategy: 'vertical_contextual_continuity',
      category,
      generatedAt: new Date().toISOString(),
      maxDurationSeconds: MAX_REEL_DURATION_SECONDS,
      nextCursor,
      items,
    };
  }

  async getEdges(reelId: string): Promise<NestReelEdgesResponse> {
    const current = await this.requireReel(reelId);
    const category = current.category;
    const rightCategory = this.adjacentCategory(category, 1);
    const leftCategory = this.adjacentCategory(category, -1);
    const visible = await this.visibleReels();

    return {
      reelId,
      category,
      verticalContext: visible
        .filter((reel) => reel.category === category && reel.id !== reelId)
        .sort(
          (left, right) =>
            this.visibilityScore(right) - this.visibilityScore(left),
        )
        .slice(0, 5)
        .map((reel) => this.toFeedItem(reel)),
      leftAlternative: visible
        .filter(
          (reel) =>
            reel.alternativeFor === reelId ||
            (reel.category === leftCategory && reel.id !== reelId),
        )
        .sort(
          (left, right) =>
            this.visibilityScore(right) - this.visibilityScore(left),
        )
        .slice(0, 3)
        .map((reel) => this.toFeedItem(reel)),
      rightAdjacent: visible
        .filter((reel) => reel.category === rightCategory)
        .sort(
          (left, right) =>
            this.visibilityScore(right) - this.visibilityScore(left),
        )
        .slice(0, 3)
        .map((reel) => this.toFeedItem(reel)),
      depthChildren: visible
        .filter((reel) => reel.depthParentId === reelId)
        .sort(
          (left, right) =>
            this.visibilityScore(right) - this.visibilityScore(left),
        )
        .map((reel) => this.toFeedItem(reel)),
      rules: {
        verticalSwipe: 'same_contextual_category',
        horizontalSwipe: 'adjacent_wellness_category',
        misinformationAmplification: 'blocked',
      },
    };
  }

  async recordAction(
    reelId: string,
    input: NestReelActionInput = {},
  ): Promise<NestReelActionResult> {
    const idempotencyKey = this.normalizeIdempotencyKey(input.idempotencyKey);
    const signature = this.actionReplaySignature(reelId, input);
    const cachedReplay = idempotencyKey
      ? this.actionResultsByIdempotencyKey.get(idempotencyKey)
      : undefined;

    if (cachedReplay) {
      this.assertReplaySignatureMatches(cachedReplay.signature, signature);

      return cachedReplay.result;
    }

    const persistedReplay = idempotencyKey
      ? await this.findPersistedActionByReplayKeys({ idempotencyKey })
      : undefined;

    if (persistedReplay) {
      this.assertPersistedActionMatches(persistedReplay, signature);

      return this.rememberActionResult(
        idempotencyKey,
        signature,
        this.actionResultFromPersistedAction(
          persistedReplay,
          await this.requireReel(persistedReplay.reelId),
        ),
      );
    }

    const reel = await this.requireReel(reelId);
    const action = signature.action;
    const moderation = this.moderationSummary(reel);
    const amount = signature.amountCoins;

    if (action === 'boost') {
      const result = {
        reelId,
        action,
        accepted: false,
        visibility: this.toFeedItem(reel).visibility,
        moderation,
      };
      this.publishActionRealtime(signature, result, idempotencyKey, reel);
      return this.rememberActionResult(idempotencyKey, signature, result);
    }

    const visibilityAction: NestReelVisibilityAction = action;
    const pulseResult = await this.nestPulse.recordVisibilityAction(reelId, {
      action: visibilityAction,
      actorId: signature.actorId,
      creatorId: reel.creator.id,
      amountCoins: amount,
      idempotencyKey,
      contentSafety: {
        amplificationAllowed: moderation.amplificationAllowed,
        moderationStatus: moderation.status,
        misinformationRisk: this.cap(reel.misinformationRisk),
        unsafeReason: moderation.amplificationAllowed
          ? undefined
          : moderation.publicLabel,
      },
      metadata: {
        source: 'nestreel',
        category: reel.category,
        creatorTrustTier: reel.creator.trustTier,
        idempotencyKey,
      },
    });

    const existingPulseReplay = await this.findPersistedActionByReplayKeys({
      nestPulseActionId: pulseResult.action.id,
    });

    if (existingPulseReplay) {
      this.assertPersistedActionMatches(existingPulseReplay, signature);

      return this.rememberActionResult(
        idempotencyKey,
        signature,
        this.actionResultFromPersistedAction(
          existingPulseReplay,
          await this.requireReel(existingPulseReplay.reelId),
        ),
      );
    }

    if (!pulseResult.accepted) {
      await this.persistReelAction(
        reel,
        visibilityAction,
        amount,
        pulseResult,
        idempotencyKey,
      );

      const result = {
        reelId,
        action: visibilityAction,
        accepted: false,
        visibility: this.toFeedItem(reel).visibility,
        moderation,
      };
      this.publishActionRealtime(signature, result, idempotencyKey, reel);
      return this.rememberActionResult(
        idempotencyKey,
        signature,
        result,
      );
    }

    const adjusted = this.applyActionSignal(reel, visibilityAction);
    await this.persistReelAction(
      adjusted,
      visibilityAction,
      amount,
      pulseResult,
      idempotencyKey,
    );
    this.persistActionOverlay(adjusted);
    const item = this.toFeedItem(adjusted);
    const result = {
      reelId,
      action: visibilityAction,
      accepted: true,
      visibility: item.visibility,
      moderation: item.moderation,
      notification:
        visibilityAction === 'report'
          ? undefined
          : this.creatorNotification(visibilityAction, adjusted),
    };
    this.publishActionRealtime(signature, result, idempotencyKey, adjusted);

    return this.rememberActionResult(
      idempotencyKey,
      signature,
      result,
    );
  }

  async publishMediaAsset(
    reelId: string,
    input: NestReelMediaPublicationInput,
    currentUser?: RequestUser,
  ): Promise<NestReelMediaPublicationResult> {
    if (!currentUser?.id) {
      throw new UnauthorizedException('Sign-in is required to publish media.');
    }

    const reel = await this.requireReel(reelId);
    if (reel.creator.id !== currentUser.id && !canManageSecurity(currentUser.role)) {
      throw new ForbiddenException('Only the creator or a security admin can publish this reel.');
    }

    if (!this.prisma?.nestReel?.upsert || !this.prisma?.$transaction) {
      throw new ServiceUnavailableException(
        'NestReel publication persistence is unavailable.',
      );
    }

    if (!this.storage?.getReadyPublicMediaAssetForOwner) {
      throw new ServiceUnavailableException(
        'Storage media readiness checks are unavailable.',
      );
    }

    const asset = await this.storage.getReadyPublicMediaAssetForOwner({
      assetId: input.assetId,
      ownerId: reel.creator.id,
      allowedAssetTypes: ['nestreel_video'],
    });

    const mediaUrl = this.normalizePublicationUrl(input.mediaUrl);
    if (!mediaUrl) {
      throw new BadRequestException('A public media URL is required.');
    }

    // Phase 7: charge the creator posting fee before publishing. The fee
    // subsystem is mandatory — publishing fails closed if it is unavailable
    // rather than silently publishing for free. Insufficient balance throws
    // inside chargeForPost, so publication never proceeds without payment.
    if (!this.postingFees?.chargeForPost) {
      throw new ServiceUnavailableException(
        'Posting fee enforcement is unavailable.',
      );
    }
    await this.postingFees.chargeForPost({
      creatorId: reel.creator.id,
      postType: 'VIDEO',
      reference: `nestreel:${reel.id}`,
      actorId: currentUser.id,
    });

    const publishedAt = new Date().toISOString();
    const manifest = asset.metadata?.manifest as MediaPipelineManifest | undefined;
    const updated = {
      ...reel,
      mediaUrl,
      mediaAssetId: asset.id,
      mediaManifestObjectKey: manifest?.manifestObjectKey,
      mediaPipelineStatus: 'ready',
      mediaScanStatus: asset.scanStatus,
      mediaModerationStatus: asset.moderationStatus,
      mediaManifestReady: true,
      mediaObjectsWritten: true,
      mediaPublishedAt: publishedAt,
    } satisfies NestReelSeed;

    await this.prisma.$transaction(async (tx) => {
      await tx.nestReel.upsert({
        where: { id: reel.id },
        update: this.toPrismaReelData(updated),
        create: {
          id: reel.id,
          ...this.toPrismaReelData(updated),
        },
      });
    });

    return {
      reelId: reel.id,
      assetId: asset.id,
      publishedAt,
      item: this.toFeedItem(updated),
    };
  }

  private async allReels(): Promise<NestReelSeed[]> {
    const persisted = await this.reelsFromPrisma();

    if (persisted) {
      return persisted.map((reel) => ({
        ...reel,
        ...this.actionOverrides.get(reel.id),
      }));
    }

    return REELS.map((reel) => ({
      ...reel,
      ...this.actionOverrides.get(reel.id),
    }));
  }

  private async visibleReels() {
    return (await this.allReels()).filter((reel) =>
      this.healthcareRank(reel).eligible,
    );
  }

  private applyActionSignal(
    reel: NestReelSeed,
    action: NestReelVisibilityAction,
  ): NestReelSeed {
    switch (action) {
      case 'like':
        return {
          ...reel,
          communitySupport: this.cap(reel.communitySupport + 0.02),
        };
      case 'save':
        return { ...reel, saveRate: this.cap(reel.saveRate + 0.04) };
      case 'completion':
        return {
          ...reel,
          completionRate: this.cap(reel.completionRate + 0.05),
        };
      case 'tip':
        return { ...reel };
      case 'report':
        return {
          ...reel,
          moderationStatus: 'review_required',
          misinformationRisk: Math.max(reel.misinformationRisk, 0.35),
        };
    }
  }

  private creatorNotification(
    action: NestReelVisibilityAction,
    reel: NestReelSeed,
  ) {
    return {
      type: 'creator_action' as const,
      title: `NestReel ${action}`,
      body: `${reel.creator.displayName} will see this ${action} in creator activity.`,
    };
  }

  private publishActionRealtime(
    signature: NestReelActionReplaySignature,
    result: NestReelActionResult,
    idempotencyKey: string | undefined,
    reel: NestReelSeed,
  ): void {
    try {
      this.realtime?.publish({
        domain: 'nestreel',
        event: 'nestreel:activity',
        userIds: [signature.actorId, reel.creator.id],
        aggregateType: 'nestreel',
        aggregateId: signature.reelId,
        idempotencyKey:
          idempotencyKey ||
          `nestreel:${signature.reelId}:${signature.action}:${signature.actorId}:${Date.now()}`,
        correlationId: idempotencyKey,
        payload: {
          reelId: signature.reelId,
          actorId: signature.actorId,
          creatorId: reel.creator.id,
          action: signature.action,
          accepted: result.accepted,
          moderation: result.moderation,
          visibility: result.visibility,
          notification: result.notification,
        },
      });
    } catch {
      // Feed/action REST responses remain authoritative if realtime activity fails.
    }
  }

  private toFeedItem(reel: NestReelSeed): NestReelFeedItem {
    const visibility = this.visibility(reel);

    return {
      id: reel.id,
      title: reel.title,
      caption: reel.caption,
      category: reel.category,
      adjacentCategory: this.adjacentCategory(reel.category, 1),
      durationSeconds: reel.durationSeconds,
      creator: {
        ...reel.creator,
        displayName: reel.creator.displayName,
      },
      tags: [...reel.tags],
      thumbnailTone: reel.thumbnailTone,
      mediaUrl: this.publicMediaUrl(reel),
      aiConfidence: this.cap(reel.aiConfidence),
      professionalEscalationAvailable: reel.professionalEscalationAvailable,
      moderation: this.moderationSummary(reel),
      visibility,
    };
  }

  private normalizePublicationUrl(value?: string): string | undefined {
    const url = typeof value === 'string' ? value.trim() : '';
    if (!url) {
      return undefined;
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new BadRequestException('Public media URL is invalid.');
    }

    if (parsed.protocol !== 'https:') {
      throw new BadRequestException('Public media URLs must use https.');
    }

    return parsed.toString();
  }

  private publicMediaUrl(reel: NestReelSeed): string | undefined {
    const mediaUrl =
      typeof reel.mediaUrl === 'string' && reel.mediaUrl.trim()
        ? reel.mediaUrl.trim()
        : undefined;

    if (!mediaUrl || !this.mediaPublicationReady(reel)) {
      return undefined;
    }

    return mediaUrl;
  }

  private mediaPublicationReady(reel: NestReelSeed): boolean {
    return Boolean(
      reel.mediaAssetId &&
        reel.mediaManifestObjectKey &&
        reel.mediaPipelineStatus === 'ready' &&
        ['passed', 'clean', 'not_required'].includes(
          reel.mediaScanStatus || '',
        ) &&
        ['approved', 'not_required'].includes(
          reel.mediaModerationStatus || '',
        ) &&
        reel.mediaManifestReady &&
        reel.mediaObjectsWritten &&
        reel.mediaPublishedAt,
    );
  }

  private visibility(reel: NestReelSeed): NestReelFeedItem['visibility'] {
    return {
      poweredBy: 'nestpulse',
      ordering: this.isAmplificationAllowed(reel)
        ? 'healthcare_safety_ranked'
        : 'not_publicly_amplified',
    };
  }

  private visibilityScore(reel: NestReelSeed) {
    const ranked = this.healthcareRank(reel);

    if (!ranked.eligible) {
      return 0;
    }

    return this.round(ranked.score * 100);
  }

  private moderationSummary(reel: NestReelSeed): NestReelModerationSummary {
    const amplificationAllowed = this.isAmplificationAllowed(reel);

    return {
      status: reel.moderationStatus,
      healthClaimReviewRequired: reel.healthClaimReviewRequired,
      amplificationAllowed,
      publicLabel: amplificationAllowed
        ? this.trustTierLabel(reel.creator.trustTier)
        : 'Under health-safety review',
    };
  }

  private isAmplificationAllowed(reel: NestReelSeed) {
    return this.healthcareRank(reel).eligible;
  }

  private healthcareRank(reel: NestReelSeed) {
    return rankNestReelCandidate(this.toRankCandidate(reel));
  }

  private toRankCandidate(reel: NestReelSeed): NestReelRankCandidate {
    return {
      id: reel.id,
      moderationStatus: reel.moderationStatus,
      misinformationRisk: reel.misinformationRisk,
      healthClaimReviewRequired: reel.healthClaimReviewRequired,
      professionalEscalationAvailable: reel.professionalEscalationAvailable,
      creatorVerified: reel.creator.verified,
      creatorTrustTier: reel.creator.trustTier,
      trustScore: reel.trustScore,
      educationalValue: reel.educationalValue,
      aiConfidence: reel.aiConfidence,
      saveRate: reel.saveRate,
      completionRate: reel.completionRate,
      communitySupport: reel.communitySupport,
      durationSeconds: reel.durationSeconds,
    };
  }

  private trustTierLabel(tier: NestReelTrustTier) {
    return TRUST_TIER_LABELS[tier];
  }

  private adjacentCategory(category: NestReelCategory, offset: 1 | -1) {
    const index = CATEGORY_ORDER.indexOf(category);
    const nextIndex =
      (index + offset + CATEGORY_ORDER.length) % CATEGORY_ORDER.length;
    return CATEGORY_ORDER[nextIndex];
  }

  private async requireReel(reelId: string) {
    const reel = (await this.allReels()).find((item) => item.id === reelId);

    if (!reel) {
      throw new NotFoundException('NestReel item was not found.');
    }

    return reel;
  }

  private toCategory(value?: string): NestReelCategory | undefined {
    const normalized = `${value ?? ''}`.trim().toLowerCase();
    return CATEGORY_ORDER.find((category) => category === normalized);
  }

  private toLimit(value?: number) {
    return Number.isInteger(value) && value && value > 0
      ? Math.min(value, 20)
      : 5;
  }

  private toCursor(value?: string) {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
  }

  private toAction(value?: string): NestReelAction {
    const normalized = `${value ?? ''}`.trim().toLowerCase();
    const actions: NestReelAction[] = [
      'like',
      'save',
      'completion',
      'tip',
      'boost',
      'report',
    ];
    const action = actions.find((item) => item === normalized);

    if (!action) {
      throw new BadRequestException('Unsupported NestReel visibility action.');
    }

    return action;
  }

  private cap(value: number) {
    return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  }

  private round(value: number) {
    return Math.round(value * 1000) / 1000;
  }

  private optionalIso(value: unknown): string | undefined {
    if (value instanceof Date) {
      return value.toISOString();
    }

    return typeof value === 'string' && value.trim()
      ? value.trim()
      : undefined;
  }

  private async reelsFromPrisma(): Promise<NestReelSeed[] | undefined> {
    return this.tryPrisma(async (prisma) => {
      await this.ensureSeedReelsInPrisma(prisma);
      const rows = await prisma.nestReel.findMany({
        orderBy: { createdAt: 'asc' },
      });

      return rows.map((row) => this.toSeedFromPrisma(row));
    });
  }

  private async ensureSeedReelsInPrisma(prisma: any): Promise<void> {
    if (this.seedReelsSynced) {
      return;
    }

    const count = await prisma.nestReel.count();

    if (count === 0) {
      for (const reel of REELS) {
        await prisma.nestReel.upsert({
          where: { id: reel.id },
          update: this.toPrismaReelData(reel),
          create: {
            id: reel.id,
            ...this.toPrismaReelData(reel),
          },
        });
      }
    }

    this.seedReelsSynced = true;
  }

  private async persistReelAction(
    adjusted: NestReelSeed,
    action: NestReelVisibilityAction,
    amount: number,
    pulseResult: {
      accepted: boolean;
      action: {
        id: string;
        actorId: string;
        amplificationBlocked: boolean;
      };
    },
    idempotencyKey?: string,
  ): Promise<void> {
    if (!this.prisma) {
      return;
    }

    const signature: NestReelActionReplaySignature = {
      reelId: adjusted.id,
      action,
      actorId: pulseResult.action.actorId,
      amountCoins: Math.max(0, Math.floor(amount || 0)),
    };
    const replayKeys = {
      idempotencyKey,
      nestPulseActionId: pulseResult.action.id,
    };

    try {
      await this.prisma.$transaction(async (tx) => {
        const existing = await this.findPersistedActionByReplayKeys(
          replayKeys,
          tx,
        );

        if (existing) {
          this.assertPersistedActionMatches(existing, signature);

          return;
        }

        await tx.nestReel.upsert({
          where: { id: adjusted.id },
          update: this.toPrismaReelData(adjusted),
          create: {
            id: adjusted.id,
            ...this.toPrismaReelData(adjusted),
          },
        });

        const item = this.toFeedItem(adjusted);

        await tx.nestReelAction.create({
          data: {
            reelId: adjusted.id,
            action,
            actorId: pulseResult.action.actorId,
            amountCoins: Math.max(0, Math.floor(amount || 0)),
            accepted: pulseResult.accepted,
            moderationStatus: item.moderation.status,
            misinformationRisk: this.cap(adjusted.misinformationRisk),
            nestPulseActionId: pulseResult.action.id,
            idempotencyKey,
            amplificationBlocked: pulseResult.action.amplificationBlocked,
            metadata: this.jsonObject({
              source: 'nestreel',
              category: adjusted.category,
              actionOutcome: pulseResult.accepted ? 'accepted' : 'blocked',
              rankingSignalsChanged: action !== 'tip',
              idempotencyKey,
            }),
          },
        });
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        const existing = await this.findPersistedActionByReplayKeys(replayKeys);

        if (existing) {
          this.assertPersistedActionMatches(existing, signature);

          return;
        }
      }

      throw error;
    }
  }

  private toPrismaReelData(reel: NestReelSeed) {
    return {
      title: reel.title,
      caption: reel.caption,
      category: reel.category,
      durationSeconds: Math.min(
        Math.max(0, Math.floor(reel.durationSeconds)),
        MAX_REEL_DURATION_SECONDS,
      ),
      creatorId: reel.creator.id,
      creatorDisplayName: reel.creator.displayName,
      creatorTrustTier: reel.creator.trustTier,
      creatorVerified: reel.creator.verified,
      tags: [...reel.tags],
      thumbnailTone: reel.thumbnailTone,
      mediaUrl: reel.mediaUrl,
      mediaAssetId: reel.mediaAssetId,
      mediaManifestObjectKey: reel.mediaManifestObjectKey,
      mediaPipelineStatus: reel.mediaPipelineStatus,
      mediaScanStatus: reel.mediaScanStatus,
      mediaModerationStatus: reel.mediaModerationStatus,
      mediaManifestReady: Boolean(reel.mediaManifestReady),
      mediaObjectsWritten: Boolean(reel.mediaObjectsWritten),
      mediaPublishedAt: reel.mediaPublishedAt
        ? new Date(reel.mediaPublishedAt)
        : undefined,
      aiConfidence: this.cap(reel.aiConfidence),
      professionalEscalationAvailable: reel.professionalEscalationAvailable,
      trustScore: this.cap(reel.trustScore),
      educationalValue: this.cap(reel.educationalValue),
      saveRate: this.cap(reel.saveRate),
      completionRate: this.cap(reel.completionRate),
      communitySupport: this.cap(reel.communitySupport),
      tipSupport: 0,
      boostCoins: 0,
      misinformationRisk: this.cap(reel.misinformationRisk),
      moderationStatus: reel.moderationStatus,
      healthClaimReviewRequired: reel.healthClaimReviewRequired,
      alternativeFor: reel.alternativeFor,
      depthParentId: reel.depthParentId,
    };
  }

  private toSeedFromPrisma(row: any): NestReelSeed {
    return {
      id: row.id,
      title: row.title,
      caption: row.caption,
      category: row.category,
      durationSeconds: row.durationSeconds,
      creator: {
        id: row.creatorId,
        displayName: row.creatorDisplayName,
        trustTier: row.creatorTrustTier,
        verified: Boolean(row.creatorVerified),
      },
      tags: Array.isArray(row.tags) ? [...row.tags] : [],
      thumbnailTone: row.thumbnailTone,
      mediaUrl: row.mediaUrl ?? undefined,
      mediaAssetId: row.mediaAssetId ?? undefined,
      mediaManifestObjectKey: row.mediaManifestObjectKey ?? undefined,
      mediaPipelineStatus: row.mediaPipelineStatus ?? undefined,
      mediaScanStatus: row.mediaScanStatus ?? undefined,
      mediaModerationStatus: row.mediaModerationStatus ?? undefined,
      mediaManifestReady: Boolean(row.mediaManifestReady),
      mediaObjectsWritten: Boolean(row.mediaObjectsWritten),
      mediaPublishedAt: this.optionalIso(row.mediaPublishedAt),
      aiConfidence: this.cap(Number(row.aiConfidence) || 0),
      professionalEscalationAvailable: Boolean(
        row.professionalEscalationAvailable,
      ),
      trustScore: this.cap(Number(row.trustScore) || 0),
      educationalValue: this.cap(Number(row.educationalValue) || 0),
      saveRate: this.cap(Number(row.saveRate) || 0),
      completionRate: this.cap(Number(row.completionRate) || 0),
      communitySupport: this.cap(Number(row.communitySupport) || 0),
      misinformationRisk: this.cap(Number(row.misinformationRisk) || 0),
      moderationStatus: row.moderationStatus,
      healthClaimReviewRequired: Boolean(row.healthClaimReviewRequired),
      alternativeFor: row.alternativeFor ?? undefined,
      depthParentId: row.depthParentId ?? undefined,
    };
  }

  private async tryPrisma<T>(
    operation: (prisma: any) => Promise<T>,
  ): Promise<T | undefined> {
    if (!this.prisma) {
      return undefined;
    }

    try {
      return await operation(this.prisma);
    } catch {
      return undefined;
    }
  }

  private jsonObject(value: Record<string, unknown>): Record<string, unknown> {
    return JSON.parse(JSON.stringify(value));
  }

  private normalizeIdempotencyKey(value?: string): string | undefined {
    if (value === undefined || value === null) {
      return undefined;
    }

    if (typeof value !== 'string') {
      throw new BadRequestException('Idempotency key must be a string.');
    }

    const key = value.trim();

    if (!key) {
      return undefined;
    }

    if (key.length > MAX_ACTION_IDEMPOTENCY_KEY_LENGTH) {
      throw new BadRequestException(
        `Idempotency key must be ${MAX_ACTION_IDEMPOTENCY_KEY_LENGTH} characters or fewer.`,
      );
    }

    return key;
  }

  private actionReplaySignature(
    reelId: string,
    input: NestReelActionInput,
  ): NestReelActionReplaySignature {
    const action = this.toAction(input.action);

    return {
      reelId,
      action,
      actorId: this.actionActorId(input.userId),
      amountCoins: this.actionAmountCoins(action, input.amount),
    };
  }

  private actionActorId(value?: string): string {
    return typeof value === 'string' && value.trim()
      ? value.trim()
      : 'anonymous';
  }

  private actionAmountCoins(
    action: NestReelAction,
    value?: number,
  ): number {
    if (action !== 'tip') {
      return 0;
    }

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

  private async findPersistedActionByReplayKeys(
    keys: { idempotencyKey?: string; nestPulseActionId?: string },
    prisma: any = this.prisma,
  ): Promise<any | undefined> {
    if (!prisma) {
      return undefined;
    }

    const filters = [
      keys.idempotencyKey ? { idempotencyKey: keys.idempotencyKey } : undefined,
      keys.nestPulseActionId
        ? { nestPulseActionId: keys.nestPulseActionId }
        : undefined,
    ].filter(Boolean);

    if (filters.length === 0) {
      return undefined;
    }

    return prisma.nestReelAction.findFirst({
      where: filters.length === 1 ? filters[0] : { OR: filters },
      orderBy: { createdAt: 'asc' },
    });
  }

  private assertPersistedActionMatches(
    row: any,
    expected: NestReelActionReplaySignature,
  ): void {
    this.assertReplaySignatureMatches(
      {
        reelId: row.reelId,
        action: this.toAction(row.action),
        actorId: row.actorId,
        amountCoins: Math.max(0, Math.floor(Number(row.amountCoins) || 0)),
      },
      expected,
    );
  }

  private assertReplaySignatureMatches(
    actual: NestReelActionReplaySignature,
    expected: NestReelActionReplaySignature,
  ): void {
    if (
      actual.reelId !== expected.reelId ||
      actual.action !== expected.action ||
      actual.actorId !== expected.actorId ||
      actual.amountCoins !== expected.amountCoins
    ) {
      throw new BadRequestException(
        'Idempotency key already used for a different NestReel action.',
      );
    }
  }

  private rememberActionResult(
    idempotencyKey: string | undefined,
    signature: NestReelActionReplaySignature,
    result: NestReelActionResult,
  ): NestReelActionResult {
    if (!idempotencyKey) {
      return result;
    }

    if (
      this.actionResultsByIdempotencyKey.size >=
      MAX_ACTION_IDEMPOTENCY_CACHE_ENTRIES
    ) {
      const oldestKey = this.actionResultsByIdempotencyKey.keys().next().value;

      if (oldestKey) {
        this.actionResultsByIdempotencyKey.delete(oldestKey);
      }
    }

    this.actionResultsByIdempotencyKey.set(idempotencyKey, {
      signature,
      result,
    });

    return result;
  }

  private actionResultFromPersistedAction(
    row: any,
    reel: NestReelSeed,
  ): NestReelActionResult {
    const item = this.toFeedItem(reel);
    const replayedAction = this.toAction(row.action);
    const accepted =
      replayedAction === 'boost' ? false : Boolean(row.accepted);
    const notificationAction = this.notificationActionFromReplay(
      replayedAction,
      accepted,
    );

    return {
      reelId: row.reelId,
      action: replayedAction,
      accepted,
      visibility: item.visibility,
      moderation: item.moderation,
      notification: notificationAction
        ? this.creatorNotification(notificationAction, reel)
        : undefined,
    };
  }

  private notificationActionFromReplay(
    action: NestReelAction,
    accepted: boolean,
  ): NestReelVisibilityAction | undefined {
    if (!accepted || action === 'boost' || action === 'report') {
      return undefined;
    }

    return action;
  }

  private isUniqueConstraintError(error: unknown): boolean {
    const maybeError = error as { code?: string; message?: string };

    return (
      maybeError?.code === 'P2002' ||
      `${maybeError?.message ?? ''}`.toLowerCase().includes('unique')
    );
  }

  private persistActionOverlay(reel: NestReelSeed) {
    this.actionOverrides.set(reel.id, {
      saveRate: reel.saveRate,
      completionRate: reel.completionRate,
      communitySupport: reel.communitySupport,
      moderationStatus: reel.moderationStatus,
      misinformationRisk: reel.misinformationRisk,
    });
  }
}

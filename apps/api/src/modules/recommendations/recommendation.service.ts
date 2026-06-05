import { Injectable } from '@nestjs/common';
import {
  ActiveEntity,
  AnalyticsService,
  RecommendationRankingInputs,
} from '../analytics/analytics.service';

type DistrictCode =
  | 'vively'
  | 'thrivemen'
  | 'nextgen'
  | 'medsphere'
  | 'herbalnest'
  | 'fitcircle';

type RecommendationKind = 'room' | 'replay';
type RecommendationIntent = 'feed' | 'active';

interface RecommendationContext {
  userId?: string;
  district?: string;
  limit?: number;
}

interface RecommendationCandidate {
  id: string;
  type: RecommendationKind;
  title: string;
  district: DistrictCode;
  creatorId: string;
  tags: string[];
  baselineScore: number;
  roomId?: string;
  replayId?: string;
}

interface CandidateSignals {
  baseline: number;
  trend: number;
  districtMatch: number;
  districtAffinity: number;
  creatorAffinity: number;
  tagAffinity: number;
  recentEntityAffinity: number;
  creatorQuality: number;
  engagement: number;
  retention: number;
  completion: number;
  recency: number;
}

export interface RankedRecommendation {
  id: string;
  type: RecommendationKind;
  title: string;
  district: DistrictCode;
  creatorId: string;
  score: number;
  rank: number;
  tags: string[];
  roomId?: string;
  replayId?: string;
  reasons: string[];
  signals: CandidateSignals;
}

export interface RecommendationFeedResponse {
  context: {
    userId?: string;
    district?: DistrictCode;
    limit: number;
  };
  generatedAt: string;
  items: RankedRecommendation[];
}

const CANON_DISTRICTS: DistrictCode[] = [
  'vively',
  'thrivemen',
  'nextgen',
  'medsphere',
  'herbalnest',
  'fitcircle',
];

const BASELINE_CANDIDATES: RecommendationCandidate[] = [
  {
    id: 'room-001',
    type: 'room',
    title: 'LifeNest Prenatal Thread Room',
    district: 'vively',
    creatorId: 'creator-vively-001',
    tags: ['pregnancy', 'prenatal', 'nutrition'],
    baselineScore: 42,
    roomId: 'room-001',
  },
  {
    id: 'room-002',
    type: 'room',
    title: 'Men Wellness Circle',
    district: 'thrivemen',
    creatorId: 'creator-vively-002',
    tags: ['men', 'fitness', 'stress'],
    baselineScore: 39,
    roomId: 'room-002',
  },
  {
    id: 'room-003',
    type: 'room',
    title: 'Live Cardio Reset',
    district: 'fitcircle',
    creatorId: 'creator-vively-003',
    tags: ['cardio', 'fitness', 'energy'],
    baselineScore: 40,
    roomId: 'room-003',
  },
  {
    id: 'room-004',
    type: 'room',
    title: 'NextGen Study Sprint',
    district: 'nextgen',
    creatorId: 'creator-nextgen-001',
    tags: ['study', 'youth', 'mentorship'],
    baselineScore: 32,
    roomId: 'room-004',
  },
  {
    id: 'room-005',
    type: 'room',
    title: 'MedSphere Care Q&A',
    district: 'medsphere',
    creatorId: 'creator-medsphere-001',
    tags: ['medical', 'doctor', 'consultation'],
    baselineScore: 34,
    roomId: 'room-005',
  },
  {
    id: 'room-006',
    type: 'room',
    title: 'HerbalNest Safe Remedies Circle',
    district: 'herbalnest',
    creatorId: 'creator-herbalnest-001',
    tags: ['herbal', 'wellness', 'safety'],
    baselineScore: 33,
    roomId: 'room-006',
  },
  {
    id: 'replay-001',
    type: 'replay',
    title: 'Prenatal Nutrition Replay',
    district: 'vively',
    creatorId: 'creator-vively-001',
    tags: ['pregnancy', 'prenatal', 'nutrition'],
    baselineScore: 38,
    roomId: 'room-001',
    replayId: 'replay-001',
  },
  {
    id: 'replay-002',
    type: 'replay',
    title: 'Cardio Reset Replay',
    district: 'fitcircle',
    creatorId: 'creator-vively-003',
    tags: ['cardio', 'fitness', 'energy'],
    baselineScore: 35,
    roomId: 'room-003',
    replayId: 'replay-002',
  },
  {
    id: 'replay-003',
    type: 'replay',
    title: 'Stress Reset Replay',
    district: 'thrivemen',
    creatorId: 'creator-vively-002',
    tags: ['men', 'stress', 'fitness'],
    baselineScore: 31,
    roomId: 'room-002',
    replayId: 'replay-003',
  },
  {
    id: 'replay-004',
    type: 'replay',
    title: 'NextGen Exam Calm Replay',
    district: 'nextgen',
    creatorId: 'creator-nextgen-001',
    tags: ['study', 'youth', 'mental-health'],
    baselineScore: 29,
    roomId: 'room-004',
    replayId: 'replay-004',
  },
  {
    id: 'replay-005',
    type: 'replay',
    title: 'MedSphere Diabetes Care Replay',
    district: 'medsphere',
    creatorId: 'creator-medsphere-001',
    tags: ['medical', 'doctor', 'diabetes'],
    baselineScore: 30,
    roomId: 'room-005',
    replayId: 'replay-005',
  },
  {
    id: 'replay-006',
    type: 'replay',
    title: 'HerbalNest Tea Safety Replay',
    district: 'herbalnest',
    creatorId: 'creator-herbalnest-001',
    tags: ['herbal', 'wellness', 'safety'],
    baselineScore: 30,
    roomId: 'room-006',
    replayId: 'replay-006',
  },
];

@Injectable()
export class RecommendationService {
  constructor(private readonly analytics: AnalyticsService) {}

  getRecommendationFeed(context: RecommendationContext = {}): RecommendationFeedResponse {
    return this.buildResponse(context, this.rankCandidates(context));
  }

  getDistrictFeed(
    district: string,
    context: Omit<RecommendationContext, 'district'> = {},
  ): RecommendationFeedResponse {
    return this.getRecommendationFeed({ ...context, district });
  }

  getRecommendedRooms(context: RecommendationContext = {}) {
    return this.rankCandidates(context, 'room');
  }

  getReplayRecommendations(context: RecommendationContext = {}) {
    return this.rankCandidates(context, 'replay');
  }

  getActiveRecommendations(context: RecommendationContext = {}) {
    return this.rankCandidates(context, undefined, 'active');
  }

  getCanonicalDistricts() {
    return [...CANON_DISTRICTS];
  }

  private rankCandidates(
    context: RecommendationContext,
    type?: RecommendationKind,
    intent: RecommendationIntent = 'feed',
  ): RankedRecommendation[] {
    const normalizedContext = this.normalizeContext(context);
    const rankingInputs = this.analytics.getRecommendationRankingInputs({
      userId: normalizedContext.userId,
      district: normalizedContext.district,
      limit: normalizedContext.limit,
    });
    const candidates = this.candidatesFromRankingInputs(rankingInputs)
      .filter((candidate) => !type || candidate.type === type)
      .filter(
        (candidate) =>
          !normalizedContext.district || candidate.district === normalizedContext.district,
      );
    const maxTrendScore = this.maxTrendScore(rankingInputs, type);

    return candidates
      .map((candidate) =>
        this.scoreCandidate(candidate, rankingInputs, normalizedContext, {
          intent,
          maxTrendScore,
        }),
      )
      .sort((left, right) => right.score - left.score || left.id.localeCompare(right.id))
      .slice(0, normalizedContext.limit)
      .map((item, index) => ({
        ...item,
        rank: index + 1,
      }));
  }

  private buildResponse(
    context: RecommendationContext,
    items: RankedRecommendation[],
  ): RecommendationFeedResponse {
    const normalizedContext = this.normalizeContext(context);
    const rankingInputs = this.analytics.getRecommendationRankingInputs({
      userId: normalizedContext.userId,
      district: normalizedContext.district,
      limit: normalizedContext.limit,
    });

    return {
      context: normalizedContext,
      generatedAt: rankingInputs.generatedAt,
      items,
    };
  }

  private candidatesFromRankingInputs(
    rankingInputs: RecommendationRankingInputs,
  ): RecommendationCandidate[] {
    const candidates = new Map<string, RecommendationCandidate>(
      BASELINE_CANDIDATES.map((candidate) => [candidate.id, candidate]),
    );

    for (const activeEntity of [
      ...rankingInputs.activeRooms,
      ...rankingInputs.activeReplays,
    ]) {
      const district = this.toDistrictCode(activeEntity.district);

      if (!district || candidates.has(activeEntity.id)) {
        continue;
      }

      candidates.set(activeEntity.id, this.candidateFromActive(activeEntity, district));
    }

    return [...candidates.values()];
  }

  private candidateFromActive(
    activeEntity: ActiveEntity,
    district: DistrictCode,
  ): RecommendationCandidate {
    return {
      id: activeEntity.id,
      type: activeEntity.type,
      title: activeEntity.title,
      district,
      creatorId: activeEntity.creatorId ?? `creator-${district}-baseline`,
      tags: [district],
      baselineScore: 28,
      roomId: activeEntity.type === 'room' ? activeEntity.id : undefined,
      replayId: activeEntity.type === 'replay' ? activeEntity.id : undefined,
    };
  }

  private scoreCandidate(
    candidate: RecommendationCandidate,
    rankingInputs: RecommendationRankingInputs,
    context: RecommendationFeedResponse['context'],
    options: { intent: RecommendationIntent; maxTrendScore: number },
  ): RankedRecommendation {
    const activeEntity = this.findActiveEntity(candidate, rankingInputs);
    const creatorQuality = rankingInputs.creatorQuality[candidate.creatorId];
    const signals: CandidateSignals = {
      baseline: this.round(candidate.baselineScore / 100),
      trend: this.round((activeEntity?.score ?? 0) / Math.max(options.maxTrendScore, 1)),
      districtMatch: context.district === candidate.district ? 1 : 0,
      districtAffinity: rankingInputs.userSignals.districtAffinity[candidate.district] ?? 0,
      creatorAffinity: rankingInputs.userSignals.creatorAffinity[candidate.creatorId] ?? 0,
      tagAffinity: this.averageAffinity(candidate.tags, rankingInputs.userSignals.tagAffinity),
      recentEntityAffinity: this.maxRecentEntityAffinity(candidate, rankingInputs),
      creatorQuality: creatorQuality
        ? this.round(
            creatorQuality.audienceRetentionRate * 0.5 +
              this.cap(creatorQuality.averageWatchTimeMinutes / 30) * 0.35 +
              this.cap(creatorQuality.trackedEvents / 25) * 0.15,
          )
        : 0,
      engagement: this.cap((activeEntity?.metrics.engagementEvents ?? 0) / 8),
      retention: activeEntity?.metrics.retentionRate ?? 0,
      completion:
        candidate.type === 'replay' ? activeEntity?.metrics.completionRate ?? 0 : 0,
      recency: activeEntity?.metrics.recencyScore ?? 0,
    };
    const score = this.round(
      signals.baseline * 40 +
        signals.trend * (options.intent === 'active' ? 34 : 24) +
        signals.districtMatch * 14 +
        signals.districtAffinity * 12 +
        signals.creatorAffinity * 14 +
        signals.tagAffinity * 12 +
        signals.recentEntityAffinity * 8 +
        signals.creatorQuality * 10 +
        signals.engagement * 8 +
        signals.retention * 10 +
        signals.completion * 8 +
        signals.recency * 8 +
        (rankingInputs.userSignals.returningUser ? 2 : 0),
    );

    return {
      id: candidate.id,
      type: candidate.type,
      title: candidate.title,
      district: candidate.district,
      creatorId: candidate.creatorId,
      score,
      rank: 0,
      tags: [...candidate.tags],
      roomId: candidate.roomId,
      replayId: candidate.replayId,
      reasons: this.rankReasons(candidate, signals, activeEntity),
      signals,
    };
  }

  private rankReasons(
    candidate: RecommendationCandidate,
    signals: CandidateSignals,
    activeEntity?: ActiveEntity,
  ) {
    const reasons: string[] = [];

    if (signals.districtMatch > 0) {
      reasons.push(`district match: ${candidate.district}`);
    }

    if (activeEntity) {
      reasons.push(`analytics activity score ${activeEntity.score}`);
    }

    if (signals.creatorAffinity > 0) {
      reasons.push('creator affinity');
    }

    if (signals.tagAffinity > 0) {
      reasons.push('tag affinity');
    }

    if (signals.recentEntityAffinity > 0) {
      reasons.push('recent activity affinity');
    }

    if (signals.creatorQuality > 0) {
      reasons.push('creator quality signals');
    }

    if (signals.retention > 0) {
      reasons.push('returning audience');
    }

    if (signals.completion > 0) {
      reasons.push('replay completion signal');
    }

    return reasons.length ? reasons : ['canon district baseline'];
  }

  private findActiveEntity(
    candidate: RecommendationCandidate,
    rankingInputs: RecommendationRankingInputs,
  ) {
    const pool =
      candidate.type === 'room'
        ? rankingInputs.activeRooms
        : rankingInputs.activeReplays;

    return pool.find((entity) => entity.id === candidate.id);
  }

  private maxTrendScore(
    rankingInputs: RecommendationRankingInputs,
    type?: RecommendationKind,
  ) {
    const pool = [
      ...(type !== 'replay' ? rankingInputs.activeRooms : []),
      ...(type !== 'room' ? rankingInputs.activeReplays : []),
    ];

    return Math.max(1, ...pool.map((entity) => entity.score));
  }

  private averageAffinity(tags: string[], affinity: Record<string, number>) {
    if (tags.length === 0) {
      return 0;
    }

    return this.round(
      tags.reduce((sum, tag) => sum + (affinity[tag] ?? 0), 0) / tags.length,
    );
  }

  private maxRecentEntityAffinity(
    candidate: RecommendationCandidate,
    rankingInputs: RecommendationRankingInputs,
  ) {
    const affinities = [
      rankingInputs.userSignals.recentEntityAffinity[candidate.id],
      candidate.roomId
        ? rankingInputs.userSignals.recentEntityAffinity[candidate.roomId]
        : undefined,
      candidate.replayId
        ? rankingInputs.userSignals.recentEntityAffinity[candidate.replayId]
        : undefined,
    ].filter((value): value is number => typeof value === 'number');

    return affinities.length ? Math.max(...affinities) : 0;
  }

  private normalizeContext(
    context: RecommendationContext = {},
  ): RecommendationFeedResponse['context'] {
    return {
      userId: this.nonEmptyString(context.userId),
      district: this.toDistrictCode(context.district),
      limit: this.toLimit(context.limit, 10),
    };
  }

  private toDistrictCode(value?: string): DistrictCode | undefined {
    const normalized = this.nonEmptyString(value)?.toLowerCase();
    return CANON_DISTRICTS.find((district) => district === normalized);
  }

  private nonEmptyString(value?: string) {
    const normalized = `${value ?? ''}`.trim();
    return normalized || undefined;
  }

  private toLimit(value: number | undefined, fallback: number) {
    return Number.isInteger(value) && value > 0 ? Math.min(value, 50) : fallback;
  }

  private cap(value: number) {
    return Math.max(0, Math.min(1, value));
  }

  private round(value: number) {
    return Math.round(value * 1000) / 1000;
  }
}

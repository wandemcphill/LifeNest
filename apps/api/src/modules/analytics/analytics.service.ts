import { Injectable } from '@nestjs/common';

export type AnalyticsEntityType =
  | 'room'
  | 'replay'
  | 'creator'
  | 'subscription'
  | 'recommendation'
  | 'user'
  | 'search';

export interface AnalyticsEvent {
  id: string;
  userId?: string;
  creatorId?: string;
  sessionId?: string;
  eventName: string;
  district?: string;
  entityId?: string;
  entityType?: AnalyticsEntityType;
  roomId?: string;
  replayId?: string;
  value?: number;
  durationSeconds?: number;
  metadata: Record<string, unknown>;
  occurredAt: string;
  createdAt: string;
}

export type AnalyticsEventInput = Partial<
  Omit<AnalyticsEvent, 'id' | 'createdAt' | 'metadata'>
> & {
  eventName: string;
  metadata?: Record<string, unknown>;
};

export interface AnalyticsEventFilter {
  userId?: string;
  creatorId?: string;
  entityId?: string;
  entityType?: AnalyticsEntityType;
  roomId?: string;
  replayId?: string;
  eventName?: string;
  district?: string;
  since?: string;
  until?: string;
}

export interface ActiveEntity {
  id: string;
  type: 'room' | 'replay';
  title: string;
  creatorId?: string;
  district?: string;
  score: number;
  rankReasons: string[];
  metrics: Record<string, number>;
  lastActivityAt?: string;
}

export interface RecommendationRankingInputs {
  userId?: string;
  district?: string;
  generatedAt: string;
  userSignals: {
    activeDays: number;
    returningUser: boolean;
    tagAffinity: Record<string, number>;
    creatorAffinity: Record<string, number>;
    districtAffinity: Record<string, number>;
    recentEntityAffinity: Record<string, number>;
  };
  activeRooms: ActiveEntity[];
  activeReplays: ActiveEntity[];
  creatorQuality: Record<
    string,
    {
      audienceRetentionRate: number;
      averageWatchTimeMinutes: number;
      trackedEvents: number;
    }
  >;
  retention: {
    totalUsers: number;
    returningUsers: number;
    retentionRate: number;
  };
}

const BASE_TIME_MS = Date.UTC(2026, 4, 18, 9, 0, 0);
const PIPELINE_STAGE_NAMES = [
  'ingested',
  'normalized',
  'aggregated',
  'ranked',
] as const;

function timestamp(sequence: number) {
  return new Date(BASE_TIME_MS + sequence * 60_000).toISOString();
}

function dayKey(value: string) {
  return value.slice(0, 10);
}

function numberFromUnknown(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function stringArray(value: unknown) {
  return Array.isArray(value)
    ? value.map((item) => `${item}`.trim()).filter(Boolean)
    : [];
}

@Injectable()
export class AnalyticsService {
  private readonly events: AnalyticsEvent[] = [];
  private eventSequence = 0;

  constructor() {
    this.seedEventLedger();
  }

  trackEvent(input: AnalyticsEventInput) {
    const event = this.normalizeEvent(input);
    this.events.push(event);
    return this.cloneEvent(event);
  }

  trackEvents(input: AnalyticsEventInput[] | { events?: AnalyticsEventInput[] }) {
    const events = Array.isArray(input) ? input : input.events ?? [];
    const tracked = events.map((event) => this.trackEvent(event));

    return {
      accepted: tracked.length,
      rejected: 0,
      pipeline: this.pipelineSummary(),
      events: tracked,
    };
  }

  listEvents(filter: AnalyticsEventFilter = {}) {
    return this.filterEvents(filter).map((event) => this.cloneEvent(event));
  }

  pipelineSummary(filter: AnalyticsEventFilter = {}) {
    const events = this.filterEvents(filter);
    const eventCounts = this.countBy(events, (event) => event.eventName);
    const entityCounts = this.countBy(
      events,
      (event) => event.entityType ?? 'unknown',
    );
    const latestEvent = events[events.length - 1];

    return {
      totalEvents: events.length,
      uniqueUsers: this.uniqueCount(events.map((event) => event.userId)),
      latestEventId: latestEvent?.id,
      lastProcessedAt: latestEvent?.createdAt,
      stages: PIPELINE_STAGE_NAMES.map((stage) => ({
        stage,
        processed: events.length,
      })),
      eventCounts,
      entityCounts,
    };
  }

  report(filter: AnalyticsEventFilter = {}) {
    const events = this.filterEvents(filter);
    const rooms = this.activeRooms({ ...filter, limit: 5 });
    const replays = this.activeReplays({ ...filter, limit: 5 });
    const retention = this.retentionMetrics(filter);

    return {
      generatedAt: this.generatedAt(),
      filter,
      pipeline: this.pipelineSummary(filter),
      totals: {
        events: events.length,
        users: this.uniqueCount(events.map((event) => event.userId)),
        creators: this.uniqueCount(events.map((event) => event.creatorId)),
        rooms: this.uniqueCount(events.map((event) => event.roomId)),
        replays: this.uniqueCount(events.map((event) => event.replayId)),
      },
      engagement: {
        roomJoins: this.countEvents(events, 'room_joined'),
        replayViews: this.countEvents(events, 'replay_viewed'),
        replayCompletions: this.countEvents(events, 'replay_completed'),
        recommendationClicks: this.countEvents(events, 'recommendation_clicked'),
        averageWatchTimeMinutes: this.averageWatchTimeMinutes(events),
      },
      retention,
      continuity: {
        rooms,
        replays,
      },
    };
  }

  generateCreatorInsights(creatorId = 'creator-vively-001') {
    const creatorEvents = this.events.filter(
      (event) => event.creatorId === creatorId || event.userId === creatorId,
    );
    const audienceEvents = creatorEvents.filter((event) => event.userId !== creatorId);
    const subscriberAdds = new Set(
      creatorEvents
        .filter((event) => event.eventName === 'subscriber_added')
        .map((event) => event.userId)
        .filter(Boolean) as string[],
    );
    const subscriberRemovals = new Set(
      creatorEvents
        .filter((event) => event.eventName === 'subscriber_removed')
        .map((event) => event.userId)
        .filter(Boolean) as string[],
    );
    const activeSubscribers = [...subscriberAdds].filter(
      (userId) => !subscriberRemovals.has(userId),
    ).length;

    return {
      creatorId,
      activeSubscribers,
      uniqueAudience: this.uniqueCount(audienceEvents.map((event) => event.userId)),
      replayViews: this.countEvents(creatorEvents, 'replay_viewed'),
      replayCompletionRate: this.completionRate(creatorEvents),
      livestreamAttendance: this.countEvents(creatorEvents, 'room_joined'),
      averageWatchTimeMinutes: this.averageWatchTimeMinutes(creatorEvents),
      retentionRate: this.retentionRate(audienceEvents),
      trackedEvents: creatorEvents.length,
      topRooms: this.activeRooms({ creatorId, limit: 3 }),
      topReplays: this.activeReplays({ creatorId, limit: 3 }),
    };
  }

  roomAnalytics(roomId: string) {
    const roomEvents = this.events.filter(
      (event) => event.roomId === roomId || event.entityId === roomId,
    );
    const roomTitle = this.entityTitle(roomEvents, roomId);
    const joins = this.countEvents(roomEvents, 'room_joined');
    const uniqueParticipants = this.uniqueCount(
      roomEvents
        .filter((event) => event.eventName === 'room_joined')
        .map((event) => event.userId),
    );
    const explicitPeak = Math.max(
      0,
      ...roomEvents.map((event) =>
        numberFromUnknown(event.metadata.participantCount, 0),
      ),
    );

    return {
      roomId,
      title: roomTitle,
      creatorId: roomEvents.find((event) => event.creatorId)?.creatorId,
      peakParticipants: Math.max(explicitPeak, uniqueParticipants),
      uniqueParticipants,
      averageWatchTimeMinutes: this.averageWatchTimeMinutes(roomEvents),
      replayViews: this.countEvents(roomEvents, 'replay_viewed'),
      engagementEvents: roomEvents.filter((event) =>
        [
          'room_message_created',
          'room_liked',
          'room_shared',
          'recommendation_clicked',
        ].includes(event.eventName),
      ).length,
      retentionRate: this.retentionRate(roomEvents),
      trackedEvents: roomEvents.length,
    };
  }

  activeRooms(options: AnalyticsEventFilter & { limit?: number } = {}) {
    const roomEvents = this.filterEvents({
      ...options,
      entityType: undefined,
    }).filter((event) => event.roomId || event.entityType === 'room');

    return this.rankGroupedEntities(roomEvents, 'room', options.limit ?? 10);
  }

  activeReplays(options: AnalyticsEventFilter & { limit?: number } = {}) {
    const replayEvents = this.filterEvents({
      ...options,
      entityType: undefined,
    }).filter((event) => event.replayId || event.entityType === 'replay');

    return this.rankGroupedEntities(replayEvents, 'replay', options.limit ?? 10);
  }

  retentionMetrics(filter: AnalyticsEventFilter = {}) {
    const events = this.filterEvents(filter).filter((event) => event.userId);
    const datesByUser = new Map<string, Set<string>>();

    events.forEach((event) => {
      const userId = event.userId as string;
      const dates = datesByUser.get(userId) ?? new Set<string>();
      dates.add(dayKey(event.occurredAt));
      datesByUser.set(userId, dates);
    });

    const totalUsers = datesByUser.size;
    const returningUsers = [...datesByUser.values()].filter(
      (dates) => dates.size > 1,
    ).length;
    const cohortBuckets = new Map<
      string,
      { users: Set<string>; day1: Set<string>; day7: Set<string> }
    >();

    datesByUser.forEach((dates, userId) => {
      const sortedDates = [...dates].sort();
      const firstDate = sortedDates[0];
      const cohort = cohortBuckets.get(firstDate) ?? {
        users: new Set<string>(),
        day1: new Set<string>(),
        day7: new Set<string>(),
      };
      const firstTime = Date.parse(`${firstDate}T00:00:00.000Z`);

      sortedDates.forEach((date) => {
        const dayDelta = Math.floor(
          (Date.parse(`${date}T00:00:00.000Z`) - firstTime) / 86_400_000,
        );

        if (dayDelta >= 1) {
          cohort.day1.add(userId);
        }

        if (dayDelta >= 7) {
          cohort.day7.add(userId);
        }
      });

      cohort.users.add(userId);
      cohortBuckets.set(firstDate, cohort);
    });

    return {
      totalUsers,
      returningUsers,
      retentionRate: this.rate(returningUsers, totalUsers),
      cohorts: [...cohortBuckets.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([cohortDate, cohort]) => ({
          cohortDate,
          users: cohort.users.size,
          day1RetentionRate: this.rate(cohort.day1.size, cohort.users.size),
          day7RetentionRate: this.rate(cohort.day7.size, cohort.users.size),
        })),
    };
  }

  getRecommendationRankingInputs(
    context: { userId?: string; district?: string; limit?: number } = {},
  ): RecommendationRankingInputs {
    const userEvents = context.userId
      ? this.events.filter((event) => event.userId === context.userId)
      : [];
    const creatorQuality = this.creatorQualitySignals();
    const retention = this.retentionMetrics();
    const tagAffinity = this.weightedMetadataAffinity(userEvents, 'tags');

    return {
      userId: context.userId,
      district: context.district,
      generatedAt: this.generatedAt(),
      userSignals: {
        activeDays: new Set(userEvents.map((event) => dayKey(event.occurredAt))).size,
        returningUser: this.retentionRate(userEvents) > 0,
        tagAffinity,
        creatorAffinity: this.weightedFieldAffinity(userEvents, 'creatorId'),
        districtAffinity: this.weightedFieldAffinity(userEvents, 'district'),
        recentEntityAffinity: this.recentEntityAffinity(userEvents),
      },
      activeRooms: this.activeRooms({
        district: context.district,
        limit: context.limit ?? 5,
      }),
      activeReplays: this.activeReplays({
        district: context.district,
        limit: context.limit ?? 5,
      }),
      creatorQuality,
      retention: {
        totalUsers: retention.totalUsers,
        returningUsers: retention.returningUsers,
        retentionRate: retention.retentionRate,
      },
    };
  }

  private seedEventLedger() {
    const seededEvents: AnalyticsEventInput[] = [
      {
        eventName: 'room_created',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        district: 'vively',
        occurredAt: '2026-05-18T09:00:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
          participantCount: 1,
        },
      },
      {
        eventName: 'room_created',
        creatorId: 'creator-vively-002',
        entityId: 'room-002',
        entityType: 'room',
        roomId: 'room-002',
        district: 'thrivemen',
        occurredAt: '2026-05-18T10:00:00.000Z',
        metadata: {
          title: 'Men Wellness Circle',
          tags: ['men', 'fitness', 'stress'],
          participantCount: 1,
        },
      },
      {
        eventName: 'room_created',
        creatorId: 'creator-vively-003',
        entityId: 'room-003',
        entityType: 'room',
        roomId: 'room-003',
        district: 'fitcircle',
        occurredAt: '2026-05-19T08:30:00.000Z',
        metadata: {
          title: 'Live Cardio Reset',
          tags: ['cardio', 'fitness', 'energy'],
          participantCount: 1,
        },
      },
      {
        eventName: 'subscriber_added',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'creator-vively-001',
        entityType: 'subscription',
        district: 'vively',
        occurredAt: '2026-05-18T11:00:00.000Z',
        metadata: { tags: ['pregnancy', 'prenatal'] },
      },
      {
        eventName: 'subscriber_added',
        userId: 'user-002',
        creatorId: 'creator-vively-001',
        entityId: 'creator-vively-001',
        entityType: 'subscription',
        district: 'vively',
        occurredAt: '2026-05-18T11:05:00.000Z',
        metadata: { tags: ['nutrition'] },
      },
      {
        eventName: 'subscriber_added',
        userId: 'user-003',
        creatorId: 'creator-vively-002',
        entityId: 'creator-vively-002',
        entityType: 'subscription',
        district: 'thrivemen',
        occurredAt: '2026-05-18T11:10:00.000Z',
        metadata: { tags: ['men', 'stress'] },
      },
      {
        eventName: 'room_joined',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        sessionId: 'session-prenatal-001',
        district: 'vively',
        occurredAt: '2026-05-19T09:00:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
          participantCount: 8,
        },
      },
      {
        eventName: 'room_watch_time',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        sessionId: 'session-prenatal-001',
        district: 'vively',
        durationSeconds: 1620,
        occurredAt: '2026-05-19T09:28:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'room_message_created',
        userId: 'user-002',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        district: 'vively',
        occurredAt: '2026-05-19T09:30:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'room_joined',
        userId: 'user-002',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        sessionId: 'session-prenatal-002',
        district: 'vively',
        occurredAt: '2026-05-20T09:00:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
          participantCount: 11,
        },
      },
      {
        eventName: 'room_watch_time',
        userId: 'user-002',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        sessionId: 'session-prenatal-002',
        district: 'vively',
        durationSeconds: 2100,
        occurredAt: '2026-05-20T09:36:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'room_joined',
        userId: 'user-003',
        creatorId: 'creator-vively-002',
        entityId: 'room-002',
        entityType: 'room',
        roomId: 'room-002',
        district: 'thrivemen',
        occurredAt: '2026-05-20T18:00:00.000Z',
        metadata: {
          title: 'Men Wellness Circle',
          tags: ['men', 'fitness', 'stress'],
          participantCount: 7,
        },
      },
      {
        eventName: 'room_watch_time',
        userId: 'user-003',
        creatorId: 'creator-vively-002',
        entityId: 'room-002',
        entityType: 'room',
        roomId: 'room-002',
        district: 'thrivemen',
        durationSeconds: 1440,
        occurredAt: '2026-05-20T18:24:00.000Z',
        metadata: {
          title: 'Men Wellness Circle',
          tags: ['men', 'fitness', 'stress'],
        },
      },
      {
        eventName: 'room_joined',
        userId: 'user-004',
        creatorId: 'creator-vively-003',
        entityId: 'room-003',
        entityType: 'room',
        roomId: 'room-003',
        district: 'fitcircle',
        occurredAt: '2026-05-21T07:00:00.000Z',
        metadata: {
          title: 'Live Cardio Reset',
          tags: ['cardio', 'fitness', 'energy'],
          participantCount: 15,
        },
      },
      {
        eventName: 'room_watch_time',
        userId: 'user-004',
        creatorId: 'creator-vively-003',
        entityId: 'room-003',
        entityType: 'room',
        roomId: 'room-003',
        district: 'fitcircle',
        durationSeconds: 960,
        occurredAt: '2026-05-21T07:16:00.000Z',
        metadata: {
          title: 'Live Cardio Reset',
          tags: ['cardio', 'fitness', 'energy'],
        },
      },
      {
        eventName: 'room_liked',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        district: 'vively',
        occurredAt: '2026-05-21T12:00:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'room_shared',
        userId: 'user-002',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        district: 'vively',
        occurredAt: '2026-05-22T13:00:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'room_joined',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        district: 'vively',
        occurredAt: '2026-05-23T09:00:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
          participantCount: 13,
        },
      },
      {
        eventName: 'room_watch_time',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'room',
        roomId: 'room-001',
        district: 'vively',
        durationSeconds: 1980,
        occurredAt: '2026-05-23T09:33:00.000Z',
        metadata: {
          title: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'room_joined',
        userId: 'user-003',
        creatorId: 'creator-vively-002',
        entityId: 'room-002',
        entityType: 'room',
        roomId: 'room-002',
        district: 'thrivemen',
        occurredAt: '2026-05-23T18:00:00.000Z',
        metadata: {
          title: 'Men Wellness Circle',
          tags: ['men', 'fitness', 'stress'],
          participantCount: 9,
        },
      },
      {
        eventName: 'room_joined',
        userId: 'user-005',
        creatorId: 'creator-vively-003',
        entityId: 'room-003',
        entityType: 'room',
        roomId: 'room-003',
        district: 'fitcircle',
        occurredAt: '2026-05-24T07:00:00.000Z',
        metadata: {
          title: 'Live Cardio Reset',
          tags: ['cardio', 'fitness', 'energy'],
          participantCount: 18,
        },
      },
      {
        eventName: 'replay_ready',
        creatorId: 'creator-vively-001',
        entityId: 'replay-001',
        entityType: 'replay',
        roomId: 'room-001',
        replayId: 'replay-001',
        district: 'vively',
        durationSeconds: 1800,
        occurredAt: '2026-05-23T12:00:00.000Z',
        metadata: {
          title: 'Prenatal Nutrition Replay',
          roomTitle: 'LifeNest Prenatal Thread Room',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'replay_viewed',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'replay-001',
        entityType: 'replay',
        roomId: 'room-001',
        replayId: 'replay-001',
        district: 'vively',
        durationSeconds: 1320,
        occurredAt: '2026-05-24T08:00:00.000Z',
        metadata: {
          title: 'Prenatal Nutrition Replay',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'replay_completed',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'replay-001',
        entityType: 'replay',
        roomId: 'room-001',
        replayId: 'replay-001',
        district: 'vively',
        occurredAt: '2026-05-24T08:24:00.000Z',
        metadata: {
          title: 'Prenatal Nutrition Replay',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'replay_viewed',
        userId: 'user-002',
        creatorId: 'creator-vively-001',
        entityId: 'replay-001',
        entityType: 'replay',
        roomId: 'room-001',
        replayId: 'replay-001',
        district: 'vively',
        durationSeconds: 900,
        occurredAt: '2026-05-24T10:00:00.000Z',
        metadata: {
          title: 'Prenatal Nutrition Replay',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'replay_ready',
        creatorId: 'creator-vively-003',
        entityId: 'replay-002',
        entityType: 'replay',
        roomId: 'room-003',
        replayId: 'replay-002',
        district: 'fitcircle',
        durationSeconds: 1200,
        occurredAt: '2026-05-24T11:00:00.000Z',
        metadata: {
          title: 'Cardio Reset Replay',
          roomTitle: 'Live Cardio Reset',
          tags: ['cardio', 'fitness', 'energy'],
        },
      },
      {
        eventName: 'replay_viewed',
        userId: 'user-004',
        creatorId: 'creator-vively-003',
        entityId: 'replay-002',
        entityType: 'replay',
        roomId: 'room-003',
        replayId: 'replay-002',
        district: 'fitcircle',
        durationSeconds: 720,
        occurredAt: '2026-05-24T12:00:00.000Z',
        metadata: {
          title: 'Cardio Reset Replay',
          tags: ['cardio', 'fitness', 'energy'],
        },
      },
      {
        eventName: 'recommendation_impression',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'recommendation',
        roomId: 'room-001',
        district: 'vively',
        occurredAt: '2026-05-24T13:00:00.000Z',
        metadata: {
          source: 'home_feed',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
      {
        eventName: 'recommendation_clicked',
        userId: 'user-001',
        creatorId: 'creator-vively-001',
        entityId: 'room-001',
        entityType: 'recommendation',
        roomId: 'room-001',
        district: 'vively',
        occurredAt: '2026-05-24T13:01:00.000Z',
        metadata: {
          source: 'home_feed',
          tags: ['pregnancy', 'prenatal', 'nutrition'],
        },
      },
    ];

    seededEvents.forEach((event) => this.trackEvent(event));
  }

  private normalizeEvent(input: AnalyticsEventInput): AnalyticsEvent {
    const sequence = ++this.eventSequence;
    const eventName = this.normalizeEventName(input.eventName);
    const metadata = { ...(input.metadata ?? {}) };
    const roomId = input.roomId ?? this.metadataString(metadata.roomId);
    const replayId = input.replayId ?? this.metadataString(metadata.replayId);
    const entityType = input.entityType ?? this.inferEntityType(eventName, roomId, replayId);
    const entityId =
      input.entityId ??
      replayId ??
      roomId ??
      this.metadataString(metadata.entityId) ??
      input.creatorId;
    const durationSeconds =
      input.durationSeconds ??
      numberFromUnknown(metadata.durationSeconds ?? metadata.watchTimeSeconds, undefined);

    return {
      id: `analytics-${sequence.toString().padStart(4, '0')}`,
      userId: input.userId ?? this.metadataString(metadata.userId),
      creatorId: input.creatorId ?? this.metadataString(metadata.creatorId),
      sessionId: input.sessionId ?? this.metadataString(metadata.sessionId),
      eventName,
      district: input.district ?? this.metadataString(metadata.district),
      entityId,
      entityType,
      roomId,
      replayId,
      value: input.value ?? numberFromUnknown(metadata.value, undefined),
      durationSeconds,
      metadata,
      occurredAt: input.occurredAt ?? timestamp(sequence),
      createdAt: timestamp(sequence),
    };
  }

  private inferEntityType(
    eventName: string,
    roomId?: string,
    replayId?: string,
  ): AnalyticsEntityType | undefined {
    if (replayId || eventName.startsWith('replay_')) {
      return 'replay';
    }

    if (roomId || eventName.startsWith('room_')) {
      return 'room';
    }

    if (eventName.startsWith('subscriber_')) {
      return 'subscription';
    }

    if (eventName.startsWith('recommendation_')) {
      return 'recommendation';
    }

    return undefined;
  }

  private normalizeEventName(eventName: string) {
    return `${eventName || 'unknown_event'}`
      .trim()
      .toLowerCase()
      .replace(/[.\s-]+/g, '_');
  }

  private filterEvents(filter: AnalyticsEventFilter) {
    const normalizedName = filter.eventName
      ? this.normalizeEventName(filter.eventName)
      : undefined;
    const since = filter.since ? Date.parse(filter.since) : undefined;
    const until = filter.until ? Date.parse(filter.until) : undefined;

    return this.events.filter((event) => {
      if (filter.userId && event.userId !== filter.userId) {
        return false;
      }

      if (filter.creatorId && event.creatorId !== filter.creatorId) {
        return false;
      }

      if (filter.entityId && event.entityId !== filter.entityId) {
        return false;
      }

      if (filter.entityType && event.entityType !== filter.entityType) {
        return false;
      }

      if (filter.roomId && event.roomId !== filter.roomId) {
        return false;
      }

      if (filter.replayId && event.replayId !== filter.replayId) {
        return false;
      }

      if (filter.district && event.district !== filter.district) {
        return false;
      }

      if (normalizedName && event.eventName !== normalizedName) {
        return false;
      }

      const occurredAt = Date.parse(event.occurredAt);

      if (since && occurredAt < since) {
        return false;
      }

      if (until && occurredAt > until) {
        return false;
      }

      return true;
    });
  }

  private rankGroupedEntities(
    events: AnalyticsEvent[],
    type: 'room' | 'replay',
    limit: number,
  ): ActiveEntity[] {
    const groups = new Map<string, AnalyticsEvent[]>();

    events.forEach((event) => {
      const id = type === 'room' ? event.roomId ?? event.entityId : event.replayId ?? event.entityId;

      if (!id) {
        return;
      }

      groups.set(id, [...(groups.get(id) ?? []), event]);
    });

    return [...groups.entries()]
      .map(([id, groupEvents]) => this.scoreEntityGroup(id, type, groupEvents))
      .sort((left, right) => right.score - left.score || left.id.localeCompare(right.id))
      .slice(0, Math.max(0, limit));
  }

  private scoreEntityGroup(
    id: string,
    type: 'room' | 'replay',
    events: AnalyticsEvent[],
  ): ActiveEntity {
    const uniqueUsers = this.uniqueCount(events.map((event) => event.userId));
    const watchMinutes = this.averageWatchTimeMinutes(events);
    const engagementEvents = events.filter((event) =>
      [
        'room_liked',
        'room_shared',
        'room_message_created',
        'replay_liked',
        'replay_shared',
        'recommendation_clicked',
      ].includes(event.eventName),
    ).length;
    const recencyScore = this.recencyScore(events);
    const retentionRate = this.retentionRate(events);
    const views = this.countEvents(events, type === 'room' ? 'room_joined' : 'replay_viewed');
    const completions = type === 'replay' ? this.countEvents(events, 'replay_completed') : 0;
    const score = this.roundScore(
      views * 4 +
        uniqueUsers * 5 +
        watchMinutes * 0.7 +
        engagementEvents * 3 +
        completions * 5 +
        retentionRate * 18 +
        recencyScore * 10,
    );

    return {
      id,
      type,
      title: this.entityTitle(events, id),
      creatorId: events.find((event) => event.creatorId)?.creatorId,
      district: events.find((event) => event.district)?.district,
      score,
      rankReasons: this.trendingReasons({
        views,
        uniqueUsers,
        watchMinutes,
        engagementEvents,
        retentionRate,
        completions,
      }),
      metrics: {
        views,
        uniqueUsers,
        averageWatchTimeMinutes: watchMinutes,
        engagementEvents,
        retentionRate,
        completionRate: type === 'replay' ? this.rate(completions, views) : 0,
        recencyScore,
      },
      lastActivityAt: events
        .map((event) => event.occurredAt)
        .sort()
        .at(-1),
    };
  }

  private trendingReasons(metrics: {
    views: number;
    uniqueUsers: number;
    watchMinutes: number;
    engagementEvents: number;
    retentionRate: number;
    completions: number;
  }) {
    const reasons: string[] = [];

    if (metrics.views > 0) {
      reasons.push(`${metrics.views} attendance/view events`);
    }

    if (metrics.uniqueUsers > 1) {
      reasons.push(`${metrics.uniqueUsers} unique users`);
    }

    if (metrics.watchMinutes >= 15) {
      reasons.push('strong watch time');
    }

    if (metrics.engagementEvents > 0) {
      reasons.push('active engagement');
    }

    if (metrics.completions > 0) {
      reasons.push('completed replay sessions');
    }

    if (metrics.retentionRate > 0) {
      reasons.push('returning audience');
    }

    return reasons.length ? reasons : ['seeded baseline activity'];
  }

  private creatorQualitySignals() {
    const creatorIds = new Set(
      this.events.map((event) => event.creatorId).filter(Boolean) as string[],
    );
    const quality: RecommendationRankingInputs['creatorQuality'] = {};

    creatorIds.forEach((creatorId) => {
      const events = this.events.filter((event) => event.creatorId === creatorId);
      quality[creatorId] = {
        audienceRetentionRate: this.retentionRate(events),
        averageWatchTimeMinutes: this.averageWatchTimeMinutes(events),
        trackedEvents: events.length,
      };
    });

    return quality;
  }

  private weightedMetadataAffinity(events: AnalyticsEvent[], key: string) {
    const counts = new Map<string, number>();

    events.forEach((event, index) => {
      const weight = index + 1;
      stringArray(event.metadata[key]).forEach((value) => {
        counts.set(value, (counts.get(value) ?? 0) + weight);
      });
    });

    return this.normalizedCounts(counts);
  }

  private weightedFieldAffinity(
    events: AnalyticsEvent[],
    field: 'creatorId' | 'district',
  ) {
    const counts = new Map<string, number>();

    events.forEach((event, index) => {
      const value = event[field];

      if (value) {
        counts.set(value, (counts.get(value) ?? 0) + index + 1);
      }
    });

    return this.normalizedCounts(counts);
  }

  private recentEntityAffinity(events: AnalyticsEvent[]) {
    const sortedEvents = [...events].sort((left, right) =>
      left.occurredAt.localeCompare(right.occurredAt),
    );
    const counts = new Map<string, number>();

    sortedEvents.forEach((event, index) => {
      if (event.entityId) {
        counts.set(event.entityId, (counts.get(event.entityId) ?? 0) + index + 1);
      }
    });

    return this.normalizedCounts(counts);
  }

  private normalizedCounts(counts: Map<string, number>) {
    const total = [...counts.values()].reduce((sum, value) => sum + value, 0) || 1;
    return [...counts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .reduce<Record<string, number>>((output, [key, value]) => {
        output[key] = this.roundScore(value / total);
        return output;
      }, {});
  }

  private averageWatchTimeMinutes(events: AnalyticsEvent[]) {
    const durations = events
      .map((event) => event.durationSeconds ?? 0)
      .filter((duration) => duration > 0);

    if (durations.length === 0) {
      return 0;
    }

    return this.roundScore(
      durations.reduce((sum, duration) => sum + duration, 0) / durations.length / 60,
    );
  }

  private completionRate(events: AnalyticsEvent[]) {
    return this.rate(
      this.countEvents(events, 'replay_completed'),
      this.countEvents(events, 'replay_viewed'),
    );
  }

  private retentionRate(events: AnalyticsEvent[]) {
    const datesByUser = new Map<string, Set<string>>();

    events.forEach((event) => {
      if (!event.userId) {
        return;
      }

      const dates = datesByUser.get(event.userId) ?? new Set<string>();
      dates.add(dayKey(event.occurredAt));
      datesByUser.set(event.userId, dates);
    });

    return this.rate(
      [...datesByUser.values()].filter((dates) => dates.size > 1).length,
      datesByUser.size,
    );
  }

  private recencyScore(events: AnalyticsEvent[]) {
    const latestGlobal = Math.max(...this.events.map((event) => Date.parse(event.occurredAt)));
    const latestGroup = Math.max(...events.map((event) => Date.parse(event.occurredAt)));
    const ageDays = Math.max(0, (latestGlobal - latestGroup) / 86_400_000);

    return this.roundScore(Math.max(0, 1 - ageDays / 7));
  }

  private entityTitle(events: AnalyticsEvent[], fallbackId: string) {
    const titleEvent = events.find((event) => this.metadataString(event.metadata.title));
    return this.metadataString(titleEvent?.metadata.title) ?? fallbackId;
  }

  private countEvents(events: AnalyticsEvent[], eventName: string) {
    return events.filter((event) => event.eventName === eventName).length;
  }

  private countBy(events: AnalyticsEvent[], key: (event: AnalyticsEvent) => string) {
    return events.reduce<Record<string, number>>((counts, event) => {
      const value = key(event);
      counts[value] = (counts[value] ?? 0) + 1;
      return counts;
    }, {});
  }

  private uniqueCount(values: Array<string | undefined>) {
    return new Set(values.filter(Boolean)).size;
  }

  private rate(numerator: number, denominator: number) {
    if (denominator <= 0) {
      return 0;
    }

    return this.roundScore(numerator / denominator);
  }

  private roundScore(value: number) {
    return Math.round(value * 1000) / 1000;
  }

  private metadataString(value: unknown) {
    if (typeof value !== 'string') {
      return undefined;
    }

    const trimmed = value.trim();
    return trimmed || undefined;
  }

  private generatedAt() {
    return this.events
      .map((event) => event.createdAt)
      .sort()
      .at(-1) ?? timestamp(this.eventSequence);
  }

  private cloneEvent(event: AnalyticsEvent): AnalyticsEvent {
    return {
      ...event,
      metadata: { ...event.metadata },
    };
  }
}


import { Injectable } from '@nestjs/common';

export type FeedDistrict =
  | 'vively'
  | 'thrivemen'
  | 'nextgen'
  | 'medsphere'
  | 'herbalnest'
  | 'fitcircle';

export interface FeedItem {
  id: string;
  type: 'live_room' | 'support_group' | 'replay' | 'professional' | 'storefront';
  district: FeedDistrict;
  title: string;
  subtitle: string;
  route: string;
  priority: number;
  tags: string[];
}

const DISTRICTS: FeedDistrict[] = [
  'vively',
  'thrivemen',
  'nextgen',
  'medsphere',
  'herbalnest',
  'fitcircle',
];

@Injectable()
export class FeedService {
  private readonly items: FeedItem[] = [
    {
      id: 'feed-live-vively-prenatal',
      type: 'live_room',
      district: 'vively',
      title: 'Prenatal Nutrition Live',
      subtitle: 'Creator-led LifeNest class with replay support.',
      route: '/rooms/room-001',
      priority: 96,
      tags: ['pregnancy', 'prenatal', 'nutrition'],
    },
    {
      id: 'feed-support-new-parents',
      type: 'support_group',
      district: 'vively',
      title: 'New Parents Anonymous Thread',
      subtitle: 'Thread-only support with names hidden by default.',
      route: '/support-groups/support-group-001',
      priority: 94,
      tags: ['support', 'anonymous', 'postnatal'],
    },
    {
      id: 'feed-room-thrivemen-stress',
      type: 'live_room',
      district: 'thrivemen',
      title: 'Men Wellness Circle',
      subtitle: 'Fitness, stress, and fatherhood guidance.',
      route: '/rooms/room-002',
      priority: 82,
      tags: ['men', 'fitness', 'stress'],
    },
    {
      id: 'feed-replay-fitcircle-cardio',
      type: 'replay',
      district: 'fitcircle',
      title: 'Cardio Reset Replay',
      subtitle: 'Replay-ready fitness session.',
      route: '/replays/replay-002',
      priority: 80,
      tags: ['cardio', 'fitness', 'energy'],
    },
    {
      id: 'feed-medical-search',
      type: 'professional',
      district: 'medsphere',
      title: 'Verified Care Near You',
      subtitle: 'Search approved professionals, hospitals, labs, and pharmacies.',
      route: '/medical/search-documents/search',
      priority: 78,
      tags: ['verified', 'medical', 'search'],
    },
    {
      id: 'feed-herbal-safe-storefront',
      type: 'storefront',
      district: 'herbalnest',
      title: 'Approved Herbal Storefronts',
      subtitle: 'Traditional medicine storefronts with compliance checks.',
      route: '/storefronts',
      priority: 74,
      tags: ['herbal', 'storefront', 'nafdac'],
    },
    {
      id: 'feed-nextgen-calm',
      type: 'support_group',
      district: 'nextgen',
      title: 'NextGen Calm Thread',
      subtitle: 'Moderated teen wellbeing discussion.',
      route: '/support-groups',
      priority: 70,
      tags: ['teen', 'wellbeing', 'moderated'],
    },
  ];

  generateFeed(input: { district?: string; userId?: string; limit?: number } = {}) {
    const district = this.toDistrict(input.district);
    const limit = this.toLimit(input.limit);
    const rankedItems = this.items
      .filter((item) => !district || item.district === district)
      .sort((left, right) => right.priority - left.priority || left.id.localeCompare(right.id))
      .slice(0, limit);

    return {
      strategy: 'intentional_discovery',
      userId: input.userId,
      district,
      generatedAt: new Date().toISOString(),
      sections: [
        {
          id: 'live-and-support',
          title: 'Live and Support',
          items: rankedItems.filter((item) => ['live_room', 'support_group'].includes(item.type)),
        },
        {
          id: 'care-and-learning',
          title: 'Care and Learning',
          items: rankedItems.filter((item) => !['live_room', 'support_group'].includes(item.type)),
        },
      ],
      items: rankedItems,
    };
  }

  listDistrictFeeds() {
    return DISTRICTS.map((district) => ({
      district,
      count: this.items.filter((item) => item.district === district).length,
      topItems: this.generateFeed({ district, limit: 3 }).items,
    }));
  }

  private toDistrict(value?: string): FeedDistrict | undefined {
    const normalized = `${value || ''}`.trim().toLowerCase() as FeedDistrict;
    return DISTRICTS.includes(normalized) ? normalized : undefined;
  }

  private toLimit(value?: number) {
    return Number.isInteger(value) && value && value > 0 ? Math.min(value, 50) : 20;
  }
}

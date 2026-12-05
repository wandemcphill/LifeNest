import { Injectable, NotFoundException } from '@nestjs/common';
import { FeedItem, FeedService, type FeedDistrict } from '../feeds/feed.service';

const HOME_DISTRICTS = ['nextgen', 'vively', 'thrivemen', 'fitcircle'] as const;

type HomeDistrict = (typeof HOME_DISTRICTS)[number];

/**
 * District homes are a view of the existing district feed.
 * They do not invent consent, clinicians, attendance, or live sessions.
 */
@Injectable()
export class DistrictHomeService {
  constructor(private readonly feeds: FeedService) {}

  home(districtId: string) {
    const district = this.assertDistrict(districtId);
    const feed = this.feeds.generateFeed({ district, limit: 12 });
    const items = [...feed.items];
    switch (district) {
      case 'nextgen':
        return this.nextGenHome(feed.generatedAt, items);
      case 'vively':
        return this.vivelyHome(feed.generatedAt, items);
      case 'thrivemen':
        return this.noteHome(feed.generatedAt, items, 'thrivemen');
      case 'fitcircle':
        return this.noteHome(feed.generatedAt, items, 'fitcircle');
      default:
        throw new NotFoundException('District home is not available.');
    }
  }

  private nextGenHome(generatedAt: string, items: FeedItem[]) {
    return {
      generatedAt,
      source: 'feed',
      consentGranted: false,
      gate: {
        title: 'Parent settings',
        subtitle: 'Parent or guardian review is optional',
        explanation:
          'NextGen education stays open. A parent or guardian preference does not lock collections, and this home does not record legal consent.',
        ctaLabel: 'Parent settings',
      },
      previews: items.slice(0, 3).map((item) => ({
        id: item.id,
        title: item.title,
        summary: item.subtitle,
        iconName: 'school',
      })),
      collections: items.map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: item.subtitle,
        itemCount: 0,
        tags: item.tags,
      })),
      guides: [],
      safety: {
        copy:
          'NextGen shares education from the district feed. It does not diagnose, prescribe, or replace a trusted adult, clinician, counsellor, or emergency help.',
      },
    };
  }

  private vivelyHome(generatedAt: string, items: FeedItem[]) {
    const first = items[0];
    const rooms = items.filter((item) => item.type === 'live_room' || item.type === 'support_group');
    const collections = items.filter((item) => !rooms.includes(item));
    return {
      generatedAt,
      source: 'feed',
      focus: {
        phaseId: 'feed',
        phaseLabel: 'District feed',
        title: first?.title || 'No Vively feed items yet',
        summary:
          first?.subtitle ||
          'The district feed did not return items. Cycle tracking is not connected.',
        nextStep: 'Open the feed',
        progressLabel: 'Cycle tracking is not connected',
      },
      collections: (collections.length > 0 ? collections : items).map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: item.subtitle,
        itemCount: 0,
        tags: item.tags,
      })),
      circles: rooms.map((item) => ({
        id: item.id,
        title: item.title,
        host: 'Not listed on the district feed',
        schedule: item.subtitle,
        isLive: false,
        attendeeCount: 0,
        anonymousAllowed: false,
      })),
      guides: [],
      safety: {
        nonDiagnostic: true,
        escalationCopy:
          'Vively shows district feed items. It does not diagnose or replace a qualified professional or emergency services.',
      },
    };
  }

  private noteHome(generatedAt: string, items: FeedItem[], district: 'thrivemen' | 'fitcircle') {
    const first = items[0];
    const rooms = items.filter((item) => item.type === 'live_room' || item.type === 'support_group');
    return {
      generatedAt,
      source: 'feed',
      line:
        district === 'fitcircle'
          ? 'Movement notes from the FitCircle district feed.'
          : 'Everyday notes from the ThriveMen district feed.',
      focus: {
        id: first?.id || `${district}-feed`,
        kicker: 'District feed',
        title: first?.title || 'No feed items yet',
        summary: first?.subtitle || 'The district feed did not return items.',
        nextStep: 'Refresh',
      },
      topics: items.map((item) => ({
        id: item.id,
        kicker: item.type,
        title: item.title,
        detail: item.subtitle,
      })),
      rooms: rooms.map((item) => ({
        id: item.id,
        kicker: item.type,
        title: item.title,
        detail: item.subtitle,
      })),
      note: {
        title: 'Community notes',
        body:
          'These notes come from the district feed. They do not diagnose, prescribe, or replace a conversation with a qualified professional.',
      },
    };
  }

  private assertDistrict(value: string): HomeDistrict {
    const normalized = `${value || ''}`.trim().toLowerCase() as FeedDistrict;
    if ((HOME_DISTRICTS as readonly string[]).includes(normalized)) {
      return normalized as HomeDistrict;
    }
    throw new NotFoundException(
      `District home is not available for ${normalized || 'that id'}.`,
    );
  }
}


import { Injectable } from '@nestjs/common';

@Injectable()
export class DiscoveryService {
  categories = [
    'Live Now',
    'Trending',
    'Professionals',
    'Hospitals',
    'Laboratories',
    'Pharmacies',
    'Support',
    'Replays',
    'Storefronts',
  ];

  getDiscoveryHome(district?: string) {
    return {
      district,
      categories: this.categories,
      routeGroups: [
        '/rooms',
        '/support-groups',
        '/replays',
        '/medical/search-documents/search',
        '/storefronts',
        '/recommendations/feed',
      ],
      providerRule: 'Payments use Korapay and Paystack only.',
      tippingCopy: 'Tips/Tipping',
    };
  }
}

import { Injectable } from '@nestjs/common';
import { AnalyticsService } from '../analytics/analytics.service';
import {
  MedicalSearchService,
} from '../medical/medical-search.service';
import {
  PharmacyVerificationRecord,
  PharmacyVerificationService,
} from '../pharmacy-verification/pharmacy-verification.service';
import {
  ProfessionalRecord,
  ProfessionalService,
} from '../professionals/professional.service';
import {
  ProtectedTransactionEntityType,
  ProtectedTransactionsService,
  TransactionProtectionPolicyConfig,
} from '../protected-transactions/protected-transactions.service';
import {
  RankedRecommendation,
  RecommendationService,
} from '../recommendations/recommendation.service';
import {
  SearchFilters,
  SearchRankingContext,
  SearchResult,
} from '../search/search.service';
import {
  StorefrontProduct,
  StorefrontRecord,
  StorefrontService,
} from '../storefronts/storefront.service';

export type DiscoveryCardKind =
  | 'provider'
  | 'pharmacy'
  | 'storefront'
  | 'healthcare_worker'
  | 'wellness_provider'
  | 'healthcare_service'
  | 'product'
  | 'room'
  | 'replay';

export interface DiscoveryCoreQuery {
  q?: string;
  query?: string;
  district?: string;
  type?: string;
  providerCategory?: string;
  category?: string;
  lat?: string | number;
  lng?: string | number;
  latitude?: string | number;
  longitude?: string | number;
  radiusKm?: string | number;
  radius?: string | number;
  minPrice?: string | number;
  maxPrice?: string | number;
  escrowAvailable?: string | boolean;
  protectedCheckout?: string | boolean;
  verifiedOnly?: string | boolean;
  emergencyProviders?: string | boolean;
  emergency?: string | boolean;
  homeVisits?: string | boolean;
  remoteConsultations?: string | boolean;
  specializations?: string | string[];
  specialization?: string | string[];
  languages?: string | string[];
  language?: string | string[];
  qualifications?: string | string[];
  qualification?: string | string[];
  availability?: string;
  dayNightAvailability?: string;
  dayNight?: string;
  soloTeamPreference?: string;
  soloTeam?: string;
  limit?: string | number;
  offset?: string | number;
}

export interface NormalizedDiscoveryFilters {
  query: string;
  district?: string;
  type?: string;
  providerCategory?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  minPrice?: number;
  maxPrice?: number;
  escrowAvailable?: boolean;
  protectedCheckout?: boolean;
  verifiedOnly?: boolean;
  emergencyProviders?: boolean;
  homeVisits?: boolean;
  remoteConsultations?: boolean;
  specializations: ReadonlyArray<string>;
  languages: ReadonlyArray<string>;
  qualifications: ReadonlyArray<string>;
  availability?: string;
  dayNightAvailability?: 'day' | 'night';
  soloTeamPreference?: 'solo' | 'team';
  limit: number;
  offset: number;
}

export interface DiscoveryTrustBadge {
  id: string;
  label: string;
  tone: 'trust' | 'safety' | 'commerce' | 'availability' | 'neutral';
}

export interface DiscoveryTrustEnvelope {
  verified: boolean;
  verifiedProvider: boolean;
  verifiedPharmacy: boolean;
  moderationSafe: boolean;
  approved: boolean;
  escrowAvailable: boolean;
  protectedCheckoutAvailable: boolean;
  trustScore: number;
  safetyHistory: 'clear' | 'restricted';
  badges: DiscoveryTrustBadge[];
  approvedAt?: string;
}

export interface DiscoveryAvailabilityEnvelope {
  availableNow: boolean;
  emergencyAvailable: boolean;
  homeVisits: boolean;
  remoteConsultations: boolean;
  dayNight: 'day' | 'night' | 'day_night' | 'unknown';
  teamPreference?: 'solo' | 'team';
  responseSpeed?: string;
  freshness?: string;
}

export interface DiscoveryCommerceEnvelope {
  price?: number;
  currency?: string;
  escrowAvailable: boolean;
  protectedCheckoutAvailable: boolean;
  checkoutCopy?: string;
  stockStatus?: 'available' | 'low_stock' | 'out_of_stock' | 'not_applicable';
}

export interface DiscoveryHealthcareEnvelope {
  specializations: string[];
  languages: string[];
  qualifications: string[];
  yearsExperience?: number;
  completedVisits?: number;
  serviceRadiusKm?: number;
}

export interface DiscoveryCard {
  id: string;
  kind: DiscoveryCardKind;
  title: string;
  subtitle?: string;
  category?: string;
  providerCategory?: string;
  district?: string;
  distanceKm?: number;
  rating?: number;
  score: number;
  rankReasons: ReadonlyArray<string>;
  routeTarget?: string;
  trust: DiscoveryTrustEnvelope;
  availability: DiscoveryAvailabilityEnvelope;
  commerce: DiscoveryCommerceEnvelope;
  healthcare: DiscoveryHealthcareEnvelope;
  tags: ReadonlyArray<string>;
  source: 'search' | 'storefronts' | 'recommendations';
}

export interface DiscoveryRail {
  id: string;
  title: string;
  items: ReadonlyArray<DiscoveryCard>;
}

export interface MarketplaceDiscoveryResponse {
  query: string;
  filters: NormalizedDiscoveryFilters;
  rankingVersion: 'discovery-core-v1';
  generatedAt: string;
  results: ReadonlyArray<DiscoveryCard>;
  rails: ReadonlyArray<DiscoveryRail>;
  pagination: {
    limit: number;
    offset: number;
    total: number;
    hasMore: boolean;
    nextOffset?: number;
  };
  analytics: {
    accepted: number;
    events: ReadonlyArray<{
      id: string;
      eventName: string;
    }>;
  };
  safetyCopy: string;
}

const MAX_DISCOVERY_RESULTS = 30;
const DISCOVERY_MEDICAL_SEARCH_WINDOW = 25;
const DISCOVERY_RANKING_VERSION = 'discovery-core-v1' as const;
const DISCOVERY_SAFETY_COPY =
  'Discovery shows approved, verified, moderation-safe marketplace records. Healthcare results are discovery-only and do not diagnose, prescribe, or decide urgency.';
const SECURE_CHECKOUT_COPY =
  'Secure checkout uses LifeNest storefront orders and Korapay or Paystack payment rails. Escrow is shown only when a real hold/release lifecycle is available.';
const HEALTHCARE_QUERY_TERMS = [
  'pharmacy',
  'medication',
  'medicine',
  'nurse',
  'caregiver',
  'physiotherapist',
  'doctor',
  'hospital',
  'laboratory',
  'lab',
  'dementia',
  'thyroid',
  'home visit',
  'consultation',
  'emergency',
];

@Injectable()
export class DiscoveryCoreService {
  constructor(
    private readonly medicalSearch: MedicalSearchService,
    private readonly pharmacies: PharmacyVerificationService,
    private readonly professionals: ProfessionalService,
    private readonly recommendations: RecommendationService,
    private readonly storefronts: StorefrontService,
    private readonly analytics: AnalyticsService,
    private readonly protectedTransactions?: ProtectedTransactionsService,
  ) {}

  discoverMarketplace(input: DiscoveryCoreQuery = {}): MarketplaceDiscoveryResponse {
    return this.buildMarketplaceResponse(this.computeMarketplace(input), true);
  }

  getTopicDetail(topicId: string, input: DiscoveryCoreQuery = {}) {
    const title = this.titleFromTopicId(topicId);
    const limit = input.limit ?? 12;

    // Prefer a real structured match against card category/providerCategory/tags
    // (the same fields cardMatchesType/passesFilters use) over blind free-text
    // search, so a topicId that corresponds to a real category or tag returns
    // precisely those cards instead of a fuzzy title-keyword search. The
    // topicId is converted to the same underscore-joined token shape used by
    // providerCategory/tags (e.g. "home-visits" -> "home_visits") since
    // normalized() alone only folds whitespace, not hyphens — without this,
    // hyphenated topic ids (the shape real topic routes use, e.g.
    // apps/mobile's "/topics/healthy-habits") would never structurally match.
    //
    // Both attempts are computed WITHOUT firing analytics (computeMarketplace
    // has no side effects) — analytics are tracked exactly once, below, for
    // whichever attempt is actually used. Tracking both would double-count
    // discovery_marketplace_searched (and related) events on every topic-detail
    // view where the structured attempt misses.
    const taggedComputed = this.computeMarketplace({
      ...input,
      query: '',
      providerCategory: this.topicCategoryToken(topicId),
      limit,
    });
    const finalComputed = taggedComputed.cards.length > 0
      ? taggedComputed
      : this.computeMarketplace({ ...input, query: title, limit });
    const related = this.buildMarketplaceResponse(finalComputed, true);

    return Object.freeze({
      topicId,
      title,
      description: `Marketplace results related to ${title}.`,
      generatedAt: related.generatedAt,
      relatedCards: related.results,
      rails: related.rails,
      safetyCopy: DISCOVERY_SAFETY_COPY,
    });
  }

  private topicCategoryToken(topicId: string) {
    return this.normalized(topicId.replace(/-/g, '_')) ?? '';
  }

  private computeMarketplace(input: DiscoveryCoreQuery = {}): {
    filters: NormalizedDiscoveryFilters;
    rankedCards: DiscoveryCard[];
    cards: DiscoveryCard[];
  } {
    const filters = this.normalizeFilters(input);
    const searchFilters = this.searchFilters(filters);
    const searchRanking = this.searchRanking(filters);
    const medicalSearchResults = this.medicalSearchResults(filters, searchFilters, searchRanking);
    const rankedCards = [
      ...this.cardsFromMedicalSearch(medicalSearchResults),
      ...this.cardsFromStorefronts(filters),
      ...this.cardsFromRecommendations(filters),
    ]
      .filter((card) => this.matchesQuery(card, filters.query))
      .filter((card) => this.passesFilters(card, filters))
      .map((card) => this.withDiscoveryScore(card, filters))
      .sort((left, right) => right.score - left.score || left.title.localeCompare(right.title));
    const cards = rankedCards.slice(filters.offset, filters.offset + filters.limit);

    return { filters, rankedCards, cards };
  }

  private buildMarketplaceResponse(
    computed: {
      filters: NormalizedDiscoveryFilters;
      rankedCards: DiscoveryCard[];
      cards: DiscoveryCard[];
    },
    track: boolean,
  ): MarketplaceDiscoveryResponse {
    const { filters, rankedCards, cards } = computed;
    const nextOffset = filters.offset + cards.length;
    const analyticsEvents = track ? this.trackDiscoveryAnalytics(filters, cards) : [];

    return Object.freeze({
      query: filters.query,
      filters,
      rankingVersion: DISCOVERY_RANKING_VERSION,
      generatedAt: new Date().toISOString(),
      results: Object.freeze(cards.map((card) => this.cloneCard(card))),
      rails: Object.freeze(this.buildRails(cards).map((rail) => this.cloneRail(rail))),
      pagination: Object.freeze({
        limit: filters.limit,
        offset: filters.offset,
        total: rankedCards.length,
        hasMore: nextOffset < rankedCards.length,
        nextOffset: nextOffset < rankedCards.length ? nextOffset : undefined,
      }),
      analytics: Object.freeze({
        accepted: analyticsEvents.length,
        events: Object.freeze(
          analyticsEvents.map((event) =>
            Object.freeze({ id: event.id, eventName: event.eventName }),
          ),
        ),
      }),
      safetyCopy: DISCOVERY_SAFETY_COPY,
    });
  }

  private titleFromTopicId(topicId: string) {
    const words = topicId
      .replace(/[-_]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (!words.length) {
      return 'Topic';
    }

    return words
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  private medicalSearchResults(
    filters: NormalizedDiscoveryFilters,
    searchFilters: SearchFilters,
    searchRanking: SearchRankingContext,
  ) {
    const expandedSearchFilters = {
      ...searchFilters,
      limit: Math.min(
        DISCOVERY_MEDICAL_SEARCH_WINDOW,
        Math.max(filters.limit + filters.offset, filters.limit),
      ),
    };
    const primary = this.medicalSearch.searchApprovedDocuments(
      filters.query,
      expandedSearchFilters,
      searchRanking,
    ).search.results;

    if (primary.length > 0 || !filters.query) {
      return primary;
    }

    return this.medicalSearch.searchApprovedDocuments(
      '',
      expandedSearchFilters,
      searchRanking,
    ).search.results;
  }

  private cardsFromMedicalSearch(results: ReadonlyArray<SearchResult>): DiscoveryCard[] {
    const professionals = new Map(
      this.professionals
        .listDiscoveryEligibleProfessionals()
        .map((professional) => [`medical:professional:${professional.id}`, professional]),
    );
    const pharmacies = new Map(
      this.pharmacies
        .listDiscoveryEligiblePharmacyVerifications()
        .map((record) => [`medical:pharmacy:${record.pharmacyId}:${record.id}`, record]),
    );

    return results.map((result) =>
      this.cardFromSearchResult(result, {
        pharmacy: pharmacies.get(result.id),
        professional: professionals.get(result.id),
      }),
    );
  }

  private cardsFromStorefronts(filters: NormalizedDiscoveryFilters): DiscoveryCard[] {
    const cards: DiscoveryCard[] = [];
    const storefronts = this.storefronts
      .listStorefronts()
      .filter((storefront) => storefront.verified);

    for (const storefront of storefronts) {
      cards.push(this.cardFromStorefront(storefront));

      for (const product of this.storefronts.listCatalog(storefront.id)) {
        if (!this.productMatchesPrice(product, filters)) {
          continue;
        }
        cards.push(this.cardFromProduct(storefront, product));
      }
    }

    return cards;
  }

  private cardsFromRecommendations(filters: NormalizedDiscoveryFilters): DiscoveryCard[] {
    const rooms = this.recommendations.getRecommendedRooms({
      district: filters.district,
      limit: 4,
    });
    const replays = this.recommendations.getReplayRecommendations({
      district: filters.district,
      limit: 4,
    });

    return [
      ...rooms.map((recommendation) => this.cardFromRecommendation(recommendation)),
      ...replays.map((recommendation) => this.cardFromRecommendation(recommendation)),
    ];
  }

  private cardFromSearchResult(
    result: SearchResult,
    context: {
      pharmacy?: PharmacyVerificationRecord;
      professional?: ProfessionalRecord;
    },
  ): DiscoveryCard {
    const facetTags = this.facetTags(result.facets);
    const facetProviderCategories = this.facetStrings(result.facets?.providerCategories);
    let tags = this.uniqueStrings([
      ...result.tags,
      ...facetTags,
      result.type,
      result.district,
      ...this.specialtiesFromProfessional(context.professional),
      ...this.languagesFromProfessional(context.professional),
    ]);
    const kind = this.kindFromSearchResult(result, tags);
    if (context.pharmacy) {
      tags = this.publicPharmacyTags(tags, context.pharmacy);
    }
    const languages = this.uniqueStrings([
      ...(result.languages ?? []),
      ...this.facetStrings(result.facets?.languages),
      ...this.languagesFromProfessional(context.professional),
      ...this.tagValues(tags, 'language'),
    ]);
    const specializations = this.uniqueStrings([
      ...this.facetStrings(result.facets?.patientGroups),
      ...this.specialtiesFromProfessional(context.professional),
      ...this.tagValues(tags, 'specialization'),
      ...this.tagValues(tags, 'specialty'),
      ...tags.filter((tag) => this.looksLikeHealthcareSpecialization(tag)),
    ]);
    const qualifications = this.uniqueStrings([
      ...this.facetStrings(result.facets?.qualifications),
      ...this.tagValues(tags, 'qualification'),
      ...this.tagValues(tags, 'credential'),
    ]);
    const checkout = kind === 'pharmacy' || kind === 'storefront';
    const escrowAvailable = this.escrowAvailableFor({
      entityType: result.type === 'professional' ? 'provider_service' : 'platform',
      entityIds: [
        result.id,
        result.id.replace('medical:professional:', ''),
        result.id.replace('medical:hospital:', ''),
        result.id.replace('medical:laboratory:', ''),
      ],
      policyScopes: [
        { scope: 'provider', ids: [result.id, result.id.replace('medical:professional:', '')] },
        { scope: 'category', ids: [kind, result.type, ...tags] },
      ],
    });
    const protectedCheckoutAvailable = checkout || escrowAvailable;

    return {
      id: result.id,
      kind,
      title: result.title,
      subtitle: this.subtitleForSearchResult(result, kind),
      category: kind,
      providerCategory: facetProviderCategories[0] ?? this.providerCategory(kind, tags),
      district: result.district,
      distanceKm: result.distanceKm,
      rating: result.rating,
      score: this.round(result.score * 100),
      rankReasons: [...result.rankReasons],
      routeTarget: this.routeTargetForSearchResult(result, kind),
      trust: this.trustEnvelope({
        approved: result.approved === true,
        approvedAt: result.approvedAt,
        checkout: protectedCheckoutAvailable,
        escrowAvailable,
        kind,
        moderationSafe: result.moderationSafe,
        pharmacyVerified: context.pharmacy
          ? this.pharmacies.isDiscoveryEligible(context.pharmacy)
          : false,
        rating: result.rating,
        verified: result.verified,
      }),
      availability: this.availabilityEnvelope(tags, context.professional?.updatedAt),
      commerce: {
        escrowAvailable,
        protectedCheckoutAvailable,
        checkoutCopy: protectedCheckoutAvailable ? SECURE_CHECKOUT_COPY : undefined,
        stockStatus: checkout ? 'available' : 'not_applicable',
      },
      healthcare: {
        specializations,
        languages,
        qualifications,
        yearsExperience: this.numberFromTags(tags, [
          'years',
          'years_experience',
          'experience',
        ]),
        completedVisits: this.numberFromTags(tags, [
          'completed_visits',
          'completed',
          'visits',
        ]),
        serviceRadiusKm:
          this.numberFromFacet(result.facets?.serviceRadiusKm) ??
          this.numberFromTags(tags, ['radius', 'service_radius']),
      },
      tags,
      source: 'search',
    };
  }

  private cardFromStorefront(storefront: StorefrontRecord): DiscoveryCard {
    const pharmacyVerification =
      storefront.type === 'pharmacy'
        ? this.approvedPharmacyVerificationForStorefront(storefront)
        : undefined;
    const hasApprovedPharmacyVerification = Boolean(pharmacyVerification);
    const kind: DiscoveryCardKind = hasApprovedPharmacyVerification ? 'pharmacy' : 'storefront';
    const tags = this.uniqueStrings([storefront.type, 'storefront', storefront.name]);
    const checkout = true;
    const escrowAvailable = this.escrowAvailableFor({
      entityType: 'storefront_order',
      entityIds: [storefront.id, `storefront:${storefront.id}`],
      policyScopes: [
        { scope: 'provider', ids: [storefront.id, storefront.ownerId] },
        { scope: 'category', ids: [storefront.type, kind, 'storefront'] },
      ],
    });

    return {
      id: `storefront:${storefront.id}`,
      kind,
      title: storefront.name,
      subtitle: `${this.titleCase(storefront.type)} storefront`,
      category: storefront.type,
      providerCategory: storefront.type,
      rating: storefront.ratingAverage || undefined,
      score: 0,
      rankReasons: ['verified storefront', 'secure checkout available'],
      routeTarget: `/storefronts/${encodeURIComponent(storefront.id)}`,
      trust: this.trustEnvelope({
        approved: storefront.verified,
        checkout,
        escrowAvailable,
        kind,
        moderationSafe: true,
        rating: storefront.ratingAverage,
        verified: storefront.verified,
        pharmacyVerified: hasApprovedPharmacyVerification,
      }),
      availability: this.availabilityEnvelope(tags, storefront.updatedAt),
      commerce: {
        escrowAvailable,
        protectedCheckoutAvailable: checkout,
        checkoutCopy: SECURE_CHECKOUT_COPY,
        stockStatus: 'available',
      },
      healthcare: {
        specializations: storefront.type === 'pharmacy' ? ['pharmacy'] : [],
        languages: [],
        qualifications: this.uniqueStrings([
          storefront.verified ? 'verified storefront' : undefined,
          hasApprovedPharmacyVerification ? 'verified pharmacy' : undefined,
        ]),
      },
      tags,
      source: 'storefronts',
    };
  }

  private cardFromProduct(
    storefront: StorefrontRecord,
    product: StorefrontProduct,
  ): DiscoveryCard {
    const tags = this.uniqueStrings([
      product.name,
      product.description,
      storefront.type,
      'product',
      product.requiresNafdacVerification ? 'nafdac' : undefined,
      product.lowStock ? 'low_stock' : undefined,
    ]);
    const escrowAvailable = this.escrowAvailableFor({
      entityType: 'product',
      entityIds: [product.id, `storefront:${storefront.id}:product:${product.id}`],
      policyScopes: [
        { scope: 'product', ids: [product.id, `storefront:${storefront.id}:product:${product.id}`] },
        { scope: 'provider', ids: [storefront.id, storefront.ownerId] },
        { scope: 'category', ids: [storefront.type, 'product', ...tags] },
      ],
    });

    return {
      id: `storefront:${storefront.id}:product:${product.id}`,
      kind: 'product',
      title: product.name,
      subtitle: storefront.name,
      category: 'product',
      providerCategory: storefront.type,
      rating: product.ratingAverage || undefined,
      score: 0,
      rankReasons: ['approved for sale', 'secure checkout available'],
      routeTarget: `/storefronts/products/${encodeURIComponent(product.id)}`,
      trust: this.trustEnvelope({
        approved: product.approvedForSale,
        approvedAt: product.approvedAt,
        checkout: true,
        escrowAvailable,
        kind: 'product',
        moderationSafe: product.approvedForSale,
        rating: product.ratingAverage,
        verified: storefront.verified,
      }),
      availability: this.availabilityEnvelope(tags, product.updatedAt),
      commerce: {
        price: product.price,
        currency: product.currency,
        escrowAvailable,
        protectedCheckoutAvailable: true,
        checkoutCopy: SECURE_CHECKOUT_COPY,
        stockStatus: product.availableStock <= 0
          ? 'out_of_stock'
          : product.lowStock
            ? 'low_stock'
            : 'available',
      },
      healthcare: {
        specializations: storefront.type === 'pharmacy' ? ['pharmacy'] : [],
        languages: [],
        qualifications: product.requiresNafdacVerification ? ['nafdac review required'] : [],
      },
      tags,
      source: 'storefronts',
    };
  }

  private cardFromRecommendation(recommendation: RankedRecommendation): DiscoveryCard {
    return {
      id: `recommendation:${recommendation.type}:${recommendation.id}`,
      kind: recommendation.type,
      title: recommendation.title,
      subtitle: `${this.titleCase(recommendation.district)} recommendation`,
      category: recommendation.type,
      district: recommendation.district,
      score: recommendation.score,
      rankReasons: [...recommendation.reasons],
      routeTarget: recommendation.type === 'room'
        ? `/rooms/${encodeURIComponent(recommendation.roomId ?? recommendation.id)}`
        : `/replays/${encodeURIComponent(recommendation.replayId ?? recommendation.id)}`,
      trust: this.trustEnvelope({
        approved: true,
        checkout: false,
        kind: recommendation.type,
        moderationSafe: true,
        verified: true,
      }),
      availability: this.availabilityEnvelope(recommendation.tags),
      commerce: {
        escrowAvailable: false,
        protectedCheckoutAvailable: false,
        stockStatus: 'not_applicable',
      },
      healthcare: {
        specializations: recommendation.tags.filter((tag) =>
          this.looksLikeHealthcareSpecialization(tag),
        ),
        languages: [],
        qualifications: [],
      },
      tags: [...recommendation.tags],
      source: 'recommendations',
    };
  }

  private normalizeFilters(input: DiscoveryCoreQuery): NormalizedDiscoveryFilters {
    const query = this.text(input.query ?? input.q);
    const latitude = this.number(input.latitude ?? input.lat);
    const longitude = this.number(input.longitude ?? input.lng);

    return {
      query,
      district: this.text(input.district),
      type: this.normalized(input.type),
      providerCategory: this.normalized(input.providerCategory ?? input.category),
      latitude,
      longitude,
      radiusKm: this.positiveNumber(input.radiusKm ?? input.radius),
      minPrice: this.nonNegativeNumber(input.minPrice),
      maxPrice: this.nonNegativeNumber(input.maxPrice),
      escrowAvailable: this.boolean(input.escrowAvailable),
      protectedCheckout: this.boolean(input.protectedCheckout),
      verifiedOnly: this.boolean(input.verifiedOnly),
      emergencyProviders: this.boolean(input.emergencyProviders ?? input.emergency),
      homeVisits: this.boolean(input.homeVisits),
      remoteConsultations: this.boolean(input.remoteConsultations),
      specializations: this.stringList(input.specializations ?? input.specialization),
      languages: this.stringList(input.languages ?? input.language),
      qualifications: this.stringList(input.qualifications ?? input.qualification),
      availability: this.normalized(input.availability),
      dayNightAvailability: this.dayNight(input.dayNightAvailability ?? input.dayNight),
      soloTeamPreference: this.soloTeam(input.soloTeamPreference ?? input.soloTeam),
      limit: this.limit(input.limit),
      offset: this.offset(input.offset),
    };
  }

  private searchFilters(filters: NormalizedDiscoveryFilters): SearchFilters {
    const searchType = this.searchTypeFromDiscoveryType(filters.type);
    return {
      district: filters.district,
      type: searchType,
      approvalStatus: 'approved',
      limit: filters.limit,
      language: filters.languages[0],
      providerCategory: filters.providerCategory,
      specialization: filters.specializations[0],
      homeVisit: filters.homeVisits,
      remote: filters.remoteConsultations,
      emergency: filters.emergencyProviders,
      sameDay: filters.availability === 'same_day' ? true : undefined,
      priceMin: filters.minPrice,
      priceMax: filters.maxPrice,
    };
  }

  private searchRanking(filters: NormalizedDiscoveryFilters): SearchRankingContext {
    const keywords = this.queryKeywords(filters.query);
    return {
      semantic: keywords.length
        ? {
            keywords,
            weight: 0.22,
          }
        : undefined,
      geo: filters.latitude !== undefined && filters.longitude !== undefined
        ? {
            origin: {
              latitude: filters.latitude,
              longitude: filters.longitude,
            },
            radiusKm: filters.radiusKm,
            weight: 0.2,
          }
        : undefined,
      weights: {
        text: 0.38,
        semantic: 0.22,
        geo: 0.18,
        rating: 0.14,
        verified: 0.08,
      },
    };
  }

  private passesFilters(card: DiscoveryCard, filters: NormalizedDiscoveryFilters) {
    if (filters.type && !this.cardMatchesType(card, filters.type)) {
      return false;
    }
    if (
      filters.providerCategory &&
      !this.includesAny(
        [card.providerCategory, card.category, ...card.tags],
        [filters.providerCategory],
      )
    ) {
      return false;
    }
    if (filters.verifiedOnly && !card.trust.verified) {
      return false;
    }
    if (filters.escrowAvailable && !card.trust.escrowAvailable) {
      return false;
    }
    if (filters.protectedCheckout && !card.trust.protectedCheckoutAvailable) {
      return false;
    }
    if (filters.minPrice !== undefined && (card.commerce.price ?? Infinity) < filters.minPrice) {
      return false;
    }
    if (filters.maxPrice !== undefined && (card.commerce.price ?? 0) > filters.maxPrice) {
      return false;
    }
    if (
      filters.radiusKm !== undefined &&
      card.distanceKm !== undefined &&
      card.distanceKm > filters.radiusKm
    ) {
      return false;
    }
    if (filters.emergencyProviders && !card.availability.emergencyAvailable) {
      return false;
    }
    if (filters.homeVisits && !card.availability.homeVisits) {
      return false;
    }
    if (filters.remoteConsultations && !card.availability.remoteConsultations) {
      return false;
    }
    if (filters.availability && !this.matchesAvailability(card, filters.availability)) {
      return false;
    }
    if (
      filters.specializations.length > 0 &&
      !this.includesAny(card.healthcare.specializations.concat(card.tags), filters.specializations)
    ) {
      return false;
    }
    if (
      filters.languages.length > 0 &&
      !this.includesAny(card.healthcare.languages.concat(card.tags), filters.languages)
    ) {
      return false;
    }
    if (
      filters.qualifications.length > 0 &&
      !this.includesAny(card.healthcare.qualifications.concat(card.tags), filters.qualifications)
    ) {
      return false;
    }
    if (
      filters.dayNightAvailability &&
      card.availability.dayNight !== filters.dayNightAvailability &&
      card.availability.dayNight !== 'day_night'
    ) {
      return false;
    }
    if (
      filters.soloTeamPreference &&
      card.availability.teamPreference &&
      card.availability.teamPreference !== filters.soloTeamPreference
    ) {
      return false;
    }

    return true;
  }

  private matchesAvailability(card: DiscoveryCard, availability: string) {
    const normalized = this.normalized(availability);
    if (!normalized) {
      return true;
    }

    const tags = card.tags.map((tag) => this.normalized(tag)).filter(Boolean) as string[];
    const availabilityTerms = tags.concat([
      card.availability.dayNight,
      card.availability.teamPreference,
      card.availability.responseSpeed,
    ].filter(Boolean) as string[]);

    if (this.includesExact(availabilityTerms, [normalized])) {
      return true;
    }

    switch (normalized) {
      case 'now':
      case 'available_now':
      case 'open':
        return card.availability.availableNow;
      case 'same_day':
      case 'today':
        return card.availability.availableNow || this.includesExact(tags, ['same_day', 'today']);
      case 'tonight':
      case 'night':
      case 'overnight':
        return card.availability.emergencyAvailable || ['night', 'day_night'].includes(card.availability.dayNight);
      case 'day':
      case 'daytime':
        return ['day', 'day_night'].includes(card.availability.dayNight);
      case 'day_night':
      case '24_7':
      case 'round_the_clock':
        return card.availability.dayNight === 'day_night' || this.includesExact(tags, ['24_7', '24/7']);
      case 'emergency':
      case 'urgent':
        return card.availability.emergencyAvailable;
      case 'home_visit':
      case 'home_visits':
      case 'visiting':
        return card.availability.homeVisits;
      case 'remote':
      case 'telehealth':
      case 'virtual':
        return card.availability.remoteConsultations;
      default:
        return false;
    }
  }

  private matchesQuery(card: DiscoveryCard, query: string) {
    if (!query) {
      return true;
    }

    const terms = this.queryKeywords(query);
    const searchable = [
      card.title,
      card.subtitle,
      card.category,
      card.providerCategory,
      card.district,
      ...card.tags,
      ...card.healthcare.specializations,
      ...card.healthcare.languages,
      ...card.healthcare.qualifications,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return terms.some((term) => searchable.includes(term));
  }

  private withDiscoveryScore(
    card: DiscoveryCard,
    filters: NormalizedDiscoveryFilters,
  ): DiscoveryCard {
    const availabilityBoost =
      (card.availability.availableNow ? 8 : 0) +
      (card.availability.emergencyAvailable ? 10 : 0) +
      (filters.homeVisits && card.availability.homeVisits ? 7 : 0) +
      (filters.remoteConsultations && card.availability.remoteConsultations ? 7 : 0);
    const commerceBoost =
      (card.trust.protectedCheckoutAvailable ? 5 : 0) +
      (card.trust.escrowAvailable ? 8 : 0) +
      (card.commerce.stockStatus === 'available' ? 4 : 0);
    const geoBoost =
      card.distanceKm === undefined ? 0 : Math.max(0, 12 - Math.min(card.distanceKm, 12));
    const filterBoost =
      (filters.verifiedOnly && card.trust.verified ? 6 : 0) +
      (filters.specializations.length > 0 ? 4 : 0) +
      (filters.languages.length > 0 ? 3 : 0);
    const nextScore = this.round(
      card.score +
        card.trust.trustScore * 0.34 +
        availabilityBoost +
        commerceBoost +
        geoBoost +
        filterBoost,
    );
    const reasons = this.uniqueStrings([
      ...card.rankReasons,
      card.trust.trustScore >= 80 ? 'high trust score' : undefined,
      card.trust.protectedCheckoutAvailable ? 'secure checkout' : undefined,
      card.trust.escrowAvailable ? 'escrow available' : undefined,
      card.availability.emergencyAvailable ? 'emergency available' : undefined,
      card.availability.homeVisits ? 'home visits' : undefined,
      card.availability.remoteConsultations ? 'remote consultations' : undefined,
      card.distanceKm !== undefined ? `${card.distanceKm}km away` : undefined,
    ]);

    return {
      ...card,
      score: nextScore,
      rankReasons: reasons,
    };
  }

  private buildRails(cards: ReadonlyArray<DiscoveryCard>): DiscoveryRail[] {
    return [
      this.rail(
        'trusted_providers',
        'Trusted providers',
        cards.filter((card) =>
          ['provider', 'healthcare_worker', 'wellness_provider'].includes(card.kind),
        ),
      ),
      this.rail(
        'verified_pharmacies',
        'Verified pharmacies',
        cards.filter((card) => card.kind === 'pharmacy' && card.trust.verifiedPharmacy),
      ),
      this.rail(
        'emergency_ready',
        'Emergency-ready providers',
        cards.filter((card) => card.availability.emergencyAvailable),
      ),
      this.rail(
        'nearby_healthcare',
        'Nearby healthcare services',
        cards.filter((card) =>
          ['healthcare_service', 'provider', 'healthcare_worker', 'pharmacy'].includes(card.kind),
        ),
      ),
      this.rail(
        'storefronts',
        'Storefronts',
        cards.filter((card) => card.kind === 'storefront'),
      ),
      this.rail(
        'products',
        'Products',
        cards.filter((card) => card.kind === 'product'),
      ),
      this.rail(
        'recommended_rooms',
        'Recommended rooms',
        cards.filter((card) => card.kind === 'room'),
      ),
      this.rail(
        'recommended_replays',
        'Recommended replays',
        cards.filter((card) => card.kind === 'replay'),
      ),
    ].filter((rail) => rail.items.length > 0);
  }

  private trackDiscoveryAnalytics(
    filters: NormalizedDiscoveryFilters,
    cards: ReadonlyArray<DiscoveryCard>,
  ) {
    const metadata = {
      filterNames: this.activeFilterNames(filters),
      hasGeo: filters.latitude !== undefined && filters.longitude !== undefined,
      queryLength: filters.query.length,
      queryIntent: this.healthcareIntent(filters.query) ? 'healthcare' : 'marketplace',
      resultCount: cards.length,
      resultKinds: this.uniqueStrings(cards.map((card) => card.kind)),
    };
    const events = [
      this.analytics.trackEvent({
        eventName: 'discovery_marketplace_searched',
        entityType: 'search',
        entityId: 'marketplace',
        district: filters.district,
        metadata,
      }),
    ];

    if (filters.escrowAvailable) {
      events.push(
        this.analytics.trackEvent({
          eventName: 'discovery_escrow_filter_used',
          entityType: 'search',
          entityId: 'marketplace',
          district: filters.district,
          metadata: { ...metadata, escrowAvailable: true },
        }),
      );
    }
    if (filters.verifiedOnly) {
      events.push(
        this.analytics.trackEvent({
          eventName: 'discovery_trust_filter_used',
          entityType: 'search',
          entityId: 'marketplace',
          district: filters.district,
          metadata: { ...metadata, verifiedOnly: true },
        }),
      );
    }
    if (this.healthcareIntent(filters.query) || this.healthcareFilters(filters)) {
      events.push(
        this.analytics.trackEvent({
          eventName: 'discovery_healthcare_behavior',
          entityType: 'search',
          entityId: 'marketplace',
          district: filters.district,
          metadata,
        }),
      );
    }

    return events;
  }

  private trustEnvelope(input: {
    approved: boolean;
    approvedAt?: string;
    checkout: boolean;
    escrowAvailable?: boolean;
    kind: DiscoveryCardKind;
    moderationSafe: boolean;
    rating?: number;
    verified: boolean;
    pharmacyVerified?: boolean;
  }): DiscoveryTrustEnvelope {
    const verifiedProvider = [
      'provider',
      'healthcare_worker',
      'wellness_provider',
      'healthcare_service',
    ].includes(input.kind) && input.verified;
    const verifiedPharmacy = input.kind === 'pharmacy' && input.pharmacyVerified === true;
    const escrowAvailable = input.escrowAvailable === true;
    const trustScore = this.round(
      (input.approved ? 25 : 0) +
        (input.verified ? 25 : 0) +
        (input.moderationSafe ? 25 : 0) +
        Math.min(((input.rating ?? 0) / 5) * 15, 15) +
        (input.checkout ? 5 : 0) +
        (escrowAvailable ? 5 : 0),
    );
    const badges: DiscoveryTrustBadge[] = [
      input.approved ? this.badge('approved', 'Approved', 'trust') : undefined,
      input.verified ? this.badge('verified', 'Verified', 'trust') : undefined,
      verifiedProvider ? this.badge('verified_provider', 'Verified provider', 'trust') : undefined,
      verifiedPharmacy ? this.badge('verified_pharmacy', 'Verified pharmacy', 'trust') : undefined,
      input.moderationSafe ? this.badge('moderation_safe', 'Moderation-safe', 'safety') : undefined,
      input.checkout ? this.badge('secure_checkout', 'Secure checkout', 'commerce') : undefined,
      escrowAvailable ? this.badge('escrow_available', 'Escrow available', 'commerce') : undefined,
    ].filter((badge): badge is DiscoveryTrustBadge => Boolean(badge));

    return {
      verified: input.verified,
      verifiedProvider,
      verifiedPharmacy,
      moderationSafe: input.moderationSafe,
      approved: input.approved,
      escrowAvailable,
      protectedCheckoutAvailable: input.checkout,
      trustScore,
      safetyHistory: input.moderationSafe ? 'clear' : 'restricted',
      badges,
      approvedAt: input.approvedAt,
    };
  }

  private approvedPharmacyVerificationForStorefront(storefront: StorefrontRecord) {
    const storefrontIdentifiers = new Set(
      [storefront.id, storefront.name]
        .map((value) => this.entityIdentifier(value))
        .filter((value): value is string => Boolean(value)),
    );

    return this.pharmacies
      .listDiscoveryEligiblePharmacyVerifications()
      .find((record) => storefrontIdentifiers.has(this.entityIdentifier(record.pharmacyId) ?? ''));
  }

  private entityIdentifier(value?: string) {
    const identifier = this.text(value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return identifier || undefined;
  }

  private availabilityEnvelope(
    tags: ReadonlyArray<string>,
    freshness?: string,
  ): DiscoveryAvailabilityEnvelope {
    const normalizedTags = tags.map((tag) => this.normalized(tag)).filter(Boolean) as string[];
    const emergencyAvailable = this.includesExact(normalizedTags, [
      'emergency',
      'urgent',
      'tonight',
      '24_7',
      '24/7',
    ]);
    const homeVisits = this.includesExact(normalizedTags, [
      'home_visit',
      'home_visits',
      'visiting',
      'in_person',
      'at_home',
    ]);
    const remoteConsultations = this.includesExact(normalizedTags, [
      'remote',
      'telehealth',
      'video',
      'audio',
      'chat',
    ]);
    const night = this.includesExact(normalizedTags, ['night', 'tonight', 'overnight', '24_7', '24/7']);
    const day = this.includesExact(normalizedTags, ['day', 'daytime', 'morning', 'afternoon', '24_7', '24/7']);
    const responseSpeed =
      this.tagValue(normalizedTags, 'response_speed') ??
      this.tagValue(normalizedTags, 'response') ??
      (emergencyAvailable ? 'fast' : undefined);
    const teamPreference = this.includesExact(normalizedTags, ['team'])
      ? 'team'
      : this.includesExact(normalizedTags, ['solo'])
        ? 'solo'
        : undefined;

    return {
      availableNow: emergencyAvailable || this.includesExact(normalizedTags, ['available_now', 'open']),
      emergencyAvailable,
      homeVisits,
      remoteConsultations,
      dayNight: day && night ? 'day_night' : night ? 'night' : day ? 'day' : 'unknown',
      teamPreference,
      responseSpeed,
      freshness,
    };
  }

  private escrowAvailableFor(input: {
    entityType: ProtectedTransactionEntityType;
    entityIds: ReadonlyArray<string | undefined>;
    policyScopes: ReadonlyArray<{
      scope: TransactionProtectionPolicyConfig['scope'];
      ids: ReadonlyArray<string | undefined>;
    }>;
  }) {
    const entityIds = this.uniqueStrings(input.entityIds.map((id) => this.normalized(id)));
    if (entityIds.length === 0 || !this.protectedTransactions) {
      return false;
    }

    if (
      entityIds.some((entityId) =>
        this.protectedTransactions
          ?.signalsFor(input.entityType, entityId)
          .some((signal) => signal.active && signal.signal === 'escrow_available'),
      )
    ) {
      return true;
    }

    const policies = this.protectedTransactions.listPolicies();
    return input.policyScopes.some((scope) => {
      const ids = this.uniqueStrings(scope.ids.map((id) => this.normalized(id)));
      return policies.some(
        (policy) =>
          policy.scope === scope.scope &&
          ids.includes(this.normalized(policy.scopeId) ?? '') &&
          (policy.mode === 'escrow_optional' || policy.mode === 'escrow_required'),
      );
    });
  }

  private kindFromSearchResult(
    result: SearchResult,
    tags: ReadonlyArray<string>,
  ): DiscoveryCardKind {
    const normalizedTags = tags.map((tag) => this.normalized(tag)).filter(Boolean) as string[];
    if (result.type === 'storefront') {
      return this.includesAny(normalizedTags, ['pharmacy', 'pharmacies']) ? 'pharmacy' : 'storefront';
    }
    if (result.type === 'hospital' || result.type === 'laboratory') {
      return 'healthcare_service';
    }
    if (
      this.includesAny(normalizedTags, [
        'nurse',
        'caregiver',
        'physiotherapist',
        'doctor',
        'midwife',
        'pharmacist',
      ])
    ) {
      return 'healthcare_worker';
    }
    if (this.includesAny(normalizedTags, ['wellness', 'fitness', 'therapy', 'nutrition'])) {
      return 'wellness_provider';
    }
    return 'provider';
  }

  private searchTypeFromDiscoveryType(type?: string): SearchFilters['type'] | undefined {
    switch (type) {
      case 'provider':
      case 'healthcare_worker':
      case 'wellness_provider':
      case 'professional':
        return 'professional';
      case 'pharmacy':
      case 'storefront':
        return 'storefront';
      case 'hospital':
      case 'healthcare_service':
        return 'hospital';
      case 'laboratory':
      case 'lab':
        return 'laboratory';
      default:
        return undefined;
    }
  }

  private cardMatchesType(card: DiscoveryCard, type: string) {
    if (card.kind === type || card.category === type || card.providerCategory === type) {
      return true;
    }
    if (type === 'provider') {
      return ['provider', 'healthcare_worker', 'wellness_provider'].includes(card.kind);
    }
    if (type === 'service') {
      return card.kind === 'healthcare_service';
    }
    if (type === 'storefront') {
      return card.kind === 'storefront' || card.kind === 'pharmacy';
    }
    return false;
  }

  private subtitleForSearchResult(result: SearchResult, kind: DiscoveryCardKind) {
    if (kind === 'pharmacy') {
      return 'Verified pharmacy discovery result';
    }
    if (kind === 'healthcare_service') {
      return `${this.titleCase(result.type)} service`;
    }
    if (kind === 'healthcare_worker') {
      return 'Approved healthcare worker';
    }
    if (kind === 'wellness_provider') {
      return 'Approved wellness provider';
    }
    return 'Approved provider';
  }

  private providerCategory(kind: DiscoveryCardKind, tags: ReadonlyArray<string>) {
    if (kind === 'pharmacy') {
      return 'pharmacy';
    }
    if (kind === 'healthcare_service') {
      return this.includesAny(tags, ['laboratory', 'lab']) ? 'laboratory' : 'hospital';
    }
    const likelyCategory = tags.find((tag) =>
      ['doctor', 'nurse', 'caregiver', 'physiotherapist', 'midwife', 'pharmacist'].includes(
        this.normalized(tag) ?? '',
      ),
    );
    return likelyCategory ? this.normalized(likelyCategory) : kind;
  }

  private routeTargetForSearchResult(result: SearchResult, kind: DiscoveryCardKind) {
    if (kind === 'pharmacy') {
      return `/medical/search-documents/search?type=pharmacy&q=${encodeURIComponent(result.title)}`;
    }
    if (result.type === 'professional') {
      return `/medical/provider-marketplace?professionalId=${encodeURIComponent(result.id.replace('medical:professional:', ''))}`;
    }
    if (result.type === 'hospital') {
      return `/medical/hospitals/${encodeURIComponent(result.id.replace('medical:hospital:', ''))}`;
    }
    if (result.type === 'laboratory') {
      return `/medical/laboratories/${encodeURIComponent(result.id.replace('medical:laboratory:', ''))}`;
    }
    return `/search?q=${encodeURIComponent(result.title)}`;
  }

  private productMatchesPrice(
    product: StorefrontProduct,
    filters: NormalizedDiscoveryFilters,
  ) {
    if (filters.minPrice !== undefined && product.price < filters.minPrice) {
      return false;
    }
    if (filters.maxPrice !== undefined && product.price > filters.maxPrice) {
      return false;
    }
    return true;
  }

  private rail(id: string, title: string, items: DiscoveryCard[]): DiscoveryRail {
    return {
      id,
      title,
      items: items.slice(0, 6).map((item) => this.cloneCard(item)),
    };
  }

  private activeFilterNames(filters: NormalizedDiscoveryFilters) {
    const names: string[] = [];
    if (filters.type) names.push('type');
    if (filters.providerCategory) names.push('providerCategory');
    if (filters.district) names.push('district');
    if (filters.latitude !== undefined && filters.longitude !== undefined) names.push('geo');
    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) names.push('pricing');
    if (filters.escrowAvailable) names.push('escrowAvailability');
    if (filters.protectedCheckout) names.push('protectedCheckout');
    if (filters.verifiedOnly) names.push('verifiedOnly');
    if (filters.emergencyProviders) names.push('emergencyProviders');
    if (filters.homeVisits) names.push('homeVisits');
    if (filters.remoteConsultations) names.push('remoteConsultations');
    if (filters.specializations.length) names.push('specializations');
    if (filters.languages.length) names.push('languages');
    if (filters.qualifications.length) names.push('qualifications');
    if (filters.dayNightAvailability) names.push('dayNightAvailability');
    if (filters.soloTeamPreference) names.push('soloTeamPreference');
    return names;
  }

  private healthcareIntent(query: string) {
    const normalizedQuery = this.normalized(query) ?? '';
    return HEALTHCARE_QUERY_TERMS.some((term) => normalizedQuery.includes(this.normalized(term) ?? term));
  }

  private healthcareFilters(filters: NormalizedDiscoveryFilters) {
    return Boolean(
      filters.type &&
        ['provider', 'professional', 'healthcare_worker', 'wellness_provider', 'pharmacy', 'hospital', 'laboratory'].includes(
          filters.type,
        ),
    );
  }

  private queryKeywords(query: string) {
    return this.uniqueStrings(
      query
        .split(/\s+/)
        .map((term) => this.normalized(term))
        .filter((term) => term && !['in', 'near', 'nearby', 'the', 'a', 'an'].includes(term)),
    );
  }

  private looksLikeHealthcareSpecialization(value: string) {
    const normalized = this.normalized(value);
    return Boolean(
      normalized &&
        [
          'antenatal',
          'thyroid',
          'dementia',
          'caregiver',
          'nurse',
          'physiotherapist',
          'pharmacy',
          'medication',
          'wellness',
          'fitness',
          'nutrition',
          'midwife',
        ].includes(normalized),
    );
  }

  private includesAny(values: ReadonlyArray<string | undefined>, expected: ReadonlyArray<string>) {
    const normalizedValues = values
      .map((value) => this.normalized(value))
      .filter((value): value is string => Boolean(value));
    return expected
      .map((value) => this.normalized(value))
      .filter((value): value is string => Boolean(value))
      .some((value) =>
        normalizedValues.some(
          (candidate) => candidate === value || candidate.includes(value) || value.includes(candidate),
        ),
      );
  }

  private includesExact(values: ReadonlyArray<string | undefined>, expected: ReadonlyArray<string>) {
    const normalizedValues = new Set(
      values
        .map((value) => this.normalized(value))
        .filter((value): value is string => Boolean(value)),
    );
    return expected
      .map((value) => this.normalized(value))
      .filter((value): value is string => Boolean(value))
      .some((value) => normalizedValues.has(value));
  }

  private tagValues(tags: ReadonlyArray<string>, key: string) {
    return tags
      .map((tag) => this.tagValue([tag], key))
      .filter((value): value is string => Boolean(value));
  }

  private tagValue(tags: ReadonlyArray<string>, key: string) {
    const normalizedKey = this.normalized(key);
    const match = tags.find((tag) => {
      const normalized = this.normalized(tag) ?? '';
      return normalized.startsWith(`${normalizedKey}:`) || normalized.startsWith(`${normalizedKey}=`);
    });

    if (!match) {
      return undefined;
    }

    return match.split(/[:=]/).slice(1).join(':').trim() || undefined;
  }

  private facetTags(facets?: Readonly<Record<string, unknown>>) {
    if (!facets) {
      return [];
    }

    return this.uniqueStrings([
      ...this.facetStrings(facets.providerCategories),
      ...this.facetStrings(facets.patientGroups),
      ...this.facetStrings(facets.workPreferences),
      ...this.facetStrings(facets.shiftPreferences),
      ...this.facetStrings(facets.deliveryTypes),
      ...this.facetStrings(facets.urgencyTypes),
      ...this.facetStrings(facets.modes),
      ...this.facetStrings(facets.tools),
      ...this.facetStrings(facets.equipment),
      ...this.facetStrings(facets.trustBadges),
      facets.homeVisits === true ? 'home_visit' : undefined,
      facets.remoteConsultations === true ? 'remote' : undefined,
      facets.emergencyAvailability === true ? 'emergency' : undefined,
      facets.escrowPreference ? `escrow:${facets.escrowPreference}` : undefined,
      facets.serviceRadiusKm !== undefined ? `service_radius:${facets.serviceRadiusKm}` : undefined,
    ]);
  }

  private facetStrings(value: unknown) {
    const values = Array.isArray(value) ? value : [value];
    return values
      .map((item) => `${item ?? ''}`.trim())
      .filter(Boolean);
  }

  private numberFromTags(tags: ReadonlyArray<string>, keys: ReadonlyArray<string>) {
    for (const key of keys) {
      const value = this.tagValue(tags, key);
      const parsed = Number(value);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return parsed;
      }
    }
    return undefined;
  }

  private numberFromFacet(value: unknown) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
  }

  private specialtiesFromProfessional(professional?: ProfessionalRecord) {
    return professional ? [...professional.specialties, professional.role] : [];
  }

  private languagesFromProfessional(professional?: ProfessionalRecord) {
    return professional ? [...professional.languages] : [];
  }

  private publicPharmacyTags(
    tags: ReadonlyArray<string>,
    pharmacy: PharmacyVerificationRecord,
  ) {
    const sensitive = new Set(
      [
        pharmacy.premisesLicense,
        pharmacy.superintendentPharmacistLicense,
        ...pharmacy.nafdacRegistrationNumbers,
      ]
        .map((value) => this.normalized(value))
        .filter((value): value is string => Boolean(value)),
    );

    return this.uniqueStrings([
      ...tags.filter((tag) => !sensitive.has(this.normalized(tag) ?? '')),
      'pharmacy',
      this.pharmacies.isDiscoveryEligible(pharmacy) ? 'verified_pharmacy' : undefined,
      pharmacy.nafdacRegistrationNumbers.length > 0 ? 'nafdac_verified' : undefined,
    ]);
  }

  private badge(
    id: string,
    label: string,
    tone: DiscoveryTrustBadge['tone'],
  ): DiscoveryTrustBadge {
    return { id, label, tone };
  }

  private cloneRail(rail: DiscoveryRail): DiscoveryRail {
    return {
      ...rail,
      items: rail.items.map((item) => this.cloneCard(item)),
    };
  }

  private cloneCard(card: DiscoveryCard): DiscoveryCard {
    return {
      ...card,
      rankReasons: [...card.rankReasons],
      tags: [...card.tags],
      trust: {
        ...card.trust,
        badges: card.trust.badges.map((badge) => ({ ...badge })),
      },
      availability: { ...card.availability },
      commerce: { ...card.commerce },
      healthcare: {
        ...card.healthcare,
        specializations: [...card.healthcare.specializations],
        languages: [...card.healthcare.languages],
        qualifications: [...card.healthcare.qualifications],
      },
    };
  }

  private uniqueStrings(values: ReadonlyArray<string | undefined>) {
    return Array.from(
      new Set(
        values
          .map((value) => value?.trim())
          .filter((value): value is string => Boolean(value)),
      ),
    );
  }

  private stringList(value?: string | string[]) {
    const values = Array.isArray(value) ? value : `${value ?? ''}`.split(',');
    return this.uniqueStrings(
      values.map((item) => this.normalized(item)).filter((item): item is string => Boolean(item)),
    );
  }

  private text(value?: string | number) {
    return `${value ?? ''}`.trim().slice(0, 160);
  }

  private normalized(value?: string | number) {
    const text = this.text(value).toLowerCase().replace(/\s+/g, '_');
    return text || undefined;
  }

  private boolean(value?: string | boolean) {
    if (typeof value === 'boolean') {
      return value;
    }
    const normalized = this.normalized(value);
    if (normalized === undefined) {
      return undefined;
    }
    if (['true', '1', 'yes', 'y'].includes(normalized)) {
      return true;
    }
    if (['false', '0', 'no', 'n'].includes(normalized)) {
      return false;
    }
    return undefined;
  }

  private number(value?: string | number) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  private positiveNumber(value?: string | number) {
    const parsed = this.number(value);
    return parsed !== undefined && parsed > 0 ? Math.min(parsed, 100) : undefined;
  }

  private nonNegativeNumber(value?: string | number) {
    const parsed = this.number(value);
    return parsed !== undefined && parsed >= 0 ? parsed : undefined;
  }

  private limit(value?: string | number) {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return MAX_DISCOVERY_RESULTS;
    }
    return Math.min(parsed, MAX_DISCOVERY_RESULTS);
  }

  private offset(value?: string | number) {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) {
      return 0;
    }
    return Math.min(parsed, 1000);
  }

  private dayNight(value?: string) {
    const normalized = this.normalized(value);
    return normalized === 'day' || normalized === 'night' ? normalized : undefined;
  }

  private soloTeam(value?: string) {
    const normalized = this.normalized(value);
    return normalized === 'solo' || normalized === 'team' ? normalized : undefined;
  }

  private titleCase(value: string) {
    return value
      .replace(/_/g, ' ')
      .replace(/\w\S*/g, (word) => `${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()}`);
  }

  private round(value: number) {
    return Math.round(value * 1000) / 1000;
  }
}

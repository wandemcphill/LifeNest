import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { OperationalOutboxService } from '../operational-outbox/operational-outbox.service';

export type SearchEntityType =
  | 'room'
  | 'professional'
  | 'storefront'
  | 'hospital'
  | 'laboratory'
  | 'support_group';

export type EntityApprovalStatus = 'approved' | 'pending' | 'rejected';

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface SemanticRankingSignal {
  embedding?: number[];
  keywords?: string[];
  weight?: number;
}

export interface GeoRankingSignal {
  origin?: GeoPoint;
  radiusKm?: number;
  weight?: number;
}

export interface SearchRankingWeights {
  text?: number;
  semantic?: number;
  geo?: number;
  rating?: number;
  verified?: number;
}

export interface SearchRankingContext {
  semantic?: SemanticRankingSignal;
  geo?: GeoRankingSignal;
  weights?: SearchRankingWeights;
}

export interface SearchFilters {
  district?: string;
  type?: SearchEntityType;
  approvalStatus?: EntityApprovalStatus;
  limit?: number;
  language?: string;
  providerCategory?: string;
  specialization?: string;
  mode?: string;
  deliveryType?: string;
  homeVisit?: boolean;
  remote?: boolean;
  emergency?: boolean;
  sameDay?: boolean;
  priceMin?: number;
  priceMax?: number;
  escrowPreference?: string;
  trustBadge?: string;
  equipment?: string;
}

export interface SearchDocument {
  id: string;
  type: SearchEntityType;
  title: string;
  district?: string;
  verified: boolean;
  rating?: number;
  moderationSafe: boolean;
  approved?: boolean;
  approvalStatus?: EntityApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  coordinates?: GeoPoint;
  semanticVector?: number[];
  languages?: string[];
  facets?: Record<string, unknown>;
  tags: string[];
}

export interface SearchResult extends SearchDocument {
  distanceKm?: number;
  rankReasons: string[];
  score: number;
  semanticScore?: number;
  textScore: number;
}

export interface SearchIndexResult {
  indexed: boolean;
  reason?: string;
  rejectionReasons: string[];
  document: SearchDocument;
}

export interface SearchIndexBatchResult {
  attempted: number;
  indexed: number;
  rejected: number;
  results: ReadonlyArray<SearchIndexResult>;
}

type ApprovedSearchDocument = SearchDocument & {
  approvalStatus: 'approved';
  approved: true;
};

const DEFAULT_RANKING_WEIGHTS: Required<SearchRankingWeights> = {
  text: 0.42,
  semantic: 0.24,
  geo: 0.16,
  rating: 0.12,
  verified: 0.06,
};
const MAX_SEARCH_QUERY_LENGTH = 160;
const MAX_SEARCH_RESULTS = 25;
const MAX_SEMANTIC_VECTOR_DIMENSIONS = 128;
const MAX_GEO_RADIUS_KM = 100;
const HEALTHCARE_PROVIDER_BOOST_CAP = 0.08;
const HEALTHCARE_CREDENTIAL_TRUST_BADGES = new Set([
  'credential_verified',
  'professional_license_verified',
  'licensed_facility',
  'trusted_provider',
]);
const PERSISTED_DISTRICTS = new Set([
  'vively',
  'thrivemen',
  'nextgen',
  'medsphere',
  'herbalnest',
  'fitcircle',
]);

@Injectable()
export class SearchService {
  private readonly documents = new Map<string, ApprovedSearchDocument>();
  private readonly searchableEntityTypes = new Set<SearchEntityType>([
    'room',
    'professional',
    'storefront',
    'hospital',
    'laboratory',
    'support_group',
  ]);
  private persistQueue: Promise<void> = Promise.resolve();

  constructor(
    @Optional() private readonly outbox?: OperationalOutboxService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  indexDocument(document: SearchDocument): SearchIndexResult {
    const normalizedDocument = this.normalizeDocument(document);
    const rejectionReasons = this.indexingRejectionReasons(normalizedDocument);

    if (rejectionReasons.length > 0) {
      return {
        indexed: false,
        reason: rejectionReasons.join(' '),
        rejectionReasons,
        document: normalizedDocument,
      };
    }

    const approvedDocument: ApprovedSearchDocument = {
      ...normalizedDocument,
      approved: true,
      approvalStatus: 'approved',
    };

    this.documents.set(approvedDocument.id, this.cloneDocument(approvedDocument));
    this.enqueuePersist(() => this.upsertApprovedDocument(approvedDocument));
    void this.emitSearchOutbox('document.indexed', approvedDocument.id, {
      documentId: approvedDocument.id,
      type: approvedDocument.type,
      approvalStatus: approvedDocument.approvalStatus,
      verified: approvedDocument.verified,
      moderationSafe: approvedDocument.moderationSafe,
      trustBadges: approvedDocument.facets?.trustBadges,
      providerCategories: approvedDocument.facets?.providerCategories,
    }, `search:index:${approvedDocument.id}:${approvedDocument.approvedAt || 'approved'}`)
      .catch(() => undefined);
    return {
      indexed: true,
      rejectionReasons: [],
      document: this.getDocument(approvedDocument.id) ?? this.cloneDocument(approvedDocument),
    };
  }

  indexDocuments(documents: ReadonlyArray<SearchDocument>): SearchIndexBatchResult {
    const results = documents.map((document) => this.indexDocument(document));

    return {
      attempted: documents.length,
      indexed: results.filter((result) => result.indexed).length,
      rejected: results.filter((result) => !result.indexed).length,
      results,
    };
  }

  removeDocument(id: string) {
    const removed = this.documents.delete(id);
    if (removed) {
      this.enqueuePersist(() => this.deleteApprovedDocument(id));
    }
    void this.emitSearchOutbox('document.removed', id, {
      documentId: id,
      removed,
    }, `search:remove:${id}:${removed}`)
      .catch(() => undefined);
    return {
      id,
      removed,
    };
  }

  private async emitSearchOutbox(
    action: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
  ): Promise<void> {
    await this.outbox?.enqueueDomainEvent('discovery', action, aggregateId, {
      ...payload,
      emittedAt: new Date().toISOString(),
    }, {
      aggregateType: 'discovery_index',
      idempotencyKey,
      correlationId: aggregateId,
    });
  }

  async hydrateFromPersistence() {
    if (!this.prisma?.searchDocument?.findMany) {
      return;
    }

    const rows = await this.prisma.searchDocument.findMany();
    this.documents.clear();

    for (const row of rows ?? []) {
      const document = this.documentFromRow(row);
      if (document) {
        this.documents.set(document.id, document);
      }
    }
  }

  async flushPersistence() {
    await this.persistQueue;
  }

  search(query = '', filters: SearchFilters = {}, ranking: SearchRankingContext = {}) {
    const normalized = this.normalizeQuery(query);
    const limit = this.resolveResultLimit(filters.limit);
    const rankedResults = Array.from(this.documents.values())
      .filter((document) => !filters.district || document.district === filters.district)
      .filter((document) => !filters.type || document.type === filters.type)
      .filter((document) => !filters.approvalStatus || document.approvalStatus === filters.approvalStatus)
      .filter((document) => this.matchesFacets(document, filters))
      .filter((document) => this.matchesQuery(document, normalized) || this.hasSemanticIntent(ranking))
      .map((document) => this.rankDocument(document, normalized, ranking, filters))
      .filter((result) => this.withinGeoRadius(result, ranking.geo))
      .sort((a, b) => b.score - a.score || (b.rating ?? 0) - (a.rating ?? 0))
      .slice(0, limit);

    return {
      query: normalized,
      filters,
      limit,
      ranking: this.describeRanking(ranking),
      results: rankedResults,
    };
  }

  searchProfessionals(query: string) {
    return this.search(query, { type: 'professional' });
  }

  getDocument(id: string) {
    const document = this.documents.get(id);
    return document ? this.cloneDocument(document) : undefined;
  }

  searchableEntities = [
    'rooms',
    'professionals',
    'storefronts',
    'hospitals',
    'laboratories',
    'support_groups',
  ];

  indexingPolicy() {
    return {
      approvalRequired: true,
      indexedStatuses: ['approved'],
      requirements: [
        'Entity must be explicitly approved.',
        'Entity must be verified.',
        'Entity must pass moderation safety checks.',
      ],
      rankingSignals: ['text', 'semantic', 'geo', 'rating', 'verified'],
    };
  }

  private normalizeDocument(document: SearchDocument): SearchDocument {
    const approvalStatus = this.normalizeApprovalStatus(document.approvalStatus, document.approved);

    return {
      ...document,
      approvalStatus,
      approved: approvalStatus === 'approved',
      tags: Array.isArray(document.tags) ? document.tags.filter(Boolean) : [],
      semanticVector: this.cloneNumberArray(document.semanticVector),
      languages: Array.isArray(document.languages) ? [...document.languages] : undefined,
      facets: document.facets ? { ...document.facets } : undefined,
      coordinates: document.coordinates ? { ...document.coordinates } : undefined,
    };
  }

  private normalizeApprovalStatus(
    status: EntityApprovalStatus | undefined,
    approved?: boolean,
  ): EntityApprovalStatus {
    if (status === 'approved' || status === 'pending' || status === 'rejected') {
      return status;
    }

    return approved ? 'approved' : 'pending';
  }

  private indexingRejectionReasons(document: SearchDocument) {
    const reasons: string[] = [];

    if (!document.id || !document.title) {
      reasons.push('Entity id and title are required.');
    }

    if (!this.searchableEntityTypes.has(document.type)) {
      reasons.push('Unsupported entity type.');
    }

    if (document.approvalStatus !== 'approved') {
      reasons.push('Entity must be explicitly approved before indexing.');
    }

    if (!document.verified) {
      reasons.push('Entity must be verified before indexing.');
    }

    if (!document.moderationSafe) {
      reasons.push('Entity must be moderation-safe before indexing.');
    }

    if (document.coordinates && !this.validCoordinates(document.coordinates)) {
      reasons.push('Entity coordinates must be valid latitude and longitude values.');
    }

    if (document.semanticVector && document.semanticVector.some((value) => !Number.isFinite(value))) {
      reasons.push('Semantic vector must contain only finite numbers.');
    }

    if (document.semanticVector && document.semanticVector.length > MAX_SEMANTIC_VECTOR_DIMENSIONS) {
      reasons.push(`Semantic vector must be ${MAX_SEMANTIC_VECTOR_DIMENSIONS} dimensions or fewer.`);
    }

    return reasons;
  }

  private matchesQuery(document: SearchDocument, normalizedQuery: string) {
    if (!normalizedQuery) {
      return true;
    }

    const equivalentQuery = this.equivalentSearchText(normalizedQuery);
    return (
      this.matchesSearchText(document.title, normalizedQuery, equivalentQuery) ||
      this.matchesSearchText(document.type, normalizedQuery, equivalentQuery) ||
      this.matchesSearchText(document.district ?? '', normalizedQuery, equivalentQuery) ||
      document.tags.some((tag) => this.matchesSearchText(tag, normalizedQuery, equivalentQuery))
    );
  }

  private matchesFacets(document: SearchDocument, filters: SearchFilters) {
    const facets = document.facets ?? {};

    if (filters.language && !this.includesFacet(document.languages, filters.language)) {
      return false;
    }

    if (filters.providerCategory && !this.includesFacet(facets.providerCategories, filters.providerCategory)) {
      return false;
    }

    if (filters.specialization && !this.includesFacet(facets.patientGroups, filters.specialization)) {
      return false;
    }

    if (filters.mode && !this.includesFacet(facets.modes, filters.mode)) {
      return false;
    }

    if (filters.deliveryType && !this.includesFacet(facets.deliveryTypes, filters.deliveryType)) {
      return false;
    }

    if (filters.trustBadge && !this.includesFacet(facets.trustBadges, filters.trustBadge)) {
      return false;
    }

    if (
      filters.equipment &&
      !this.includesFacet(facets.tools, filters.equipment) &&
      !this.includesEquipmentFacet(facets.equipment, filters.equipment)
    ) {
      return false;
    }

    if (filters.escrowPreference && facets.escrowPreference !== filters.escrowPreference) {
      return false;
    }

    if (filters.homeVisit === true && facets.homeVisits !== true) {
      return false;
    }

    if (filters.remote === true && facets.remoteConsultations !== true) {
      return false;
    }

    if (filters.emergency === true && facets.emergencyAvailability !== true) {
      return false;
    }

    if (filters.sameDay === true && !this.includesFacet(facets.urgencyTypes, 'same_day')) {
      return false;
    }

    if (!this.matchesPriceRange(facets.priceRange, filters)) {
      return false;
    }

    return true;
  }

  private rankDocument(
    document: ApprovedSearchDocument,
    normalizedQuery: string,
    ranking: SearchRankingContext,
    filters: SearchFilters,
  ): SearchResult {
    const weights = this.resolveRankingWeights(ranking);
    const textScore = this.textScore(document, normalizedQuery);
    const semanticScore = this.semanticScore(document, ranking.semantic, normalizedQuery);
    const geoRank = this.geoScore(document, ranking.geo);
    const ratingScore = Math.min((document.rating ?? 0) / 5, 1);
    const verifiedScore = document.verified ? 1 : 0;
    const activeWeights = {
      text: weights.text,
      semantic: ranking.semantic ? weights.semantic : 0,
      geo: ranking.geo?.origin ? weights.geo : 0,
      rating: weights.rating,
      verified: weights.verified,
    };
    const totalWeight = Object.values(activeWeights).reduce((sum, weight) => sum + weight, 0) || 1;
    const baseScore =
      (textScore * activeWeights.text +
        semanticScore * activeWeights.semantic +
        geoRank.score * activeWeights.geo +
        ratingScore * activeWeights.rating +
        verifiedScore * activeWeights.verified) /
      totalWeight;
    const healthcareBoost = this.healthcareProviderBoost(document, filters);
    const score = this.roundScore(Math.min(1, baseScore + healthcareBoost.score));

    return {
      ...this.cloneDocument(document),
      distanceKm: geoRank.distanceKm,
      rankReasons: [
        ...this.rankReasons(document, textScore, semanticScore, geoRank.distanceKm),
        ...healthcareBoost.reasons,
      ],
      score,
      semanticScore: ranking.semantic ? this.roundScore(semanticScore) : undefined,
      textScore: this.roundScore(textScore),
    };
  }

  private includesFacet(value: unknown, requested: string) {
    const normalized = requested.trim().toLowerCase();

    if (!normalized) {
      return true;
    }

    if (Array.isArray(value)) {
      return value.some((item) => `${item}`.trim().toLowerCase() === normalized);
    }

    return `${value ?? ''}`.trim().toLowerCase() === normalized;
  }

  private includesAnyTrustedCredentialBadge(value: unknown) {
    return this.facetStrings(value).some((badge) =>
      HEALTHCARE_CREDENTIAL_TRUST_BADGES.has(badge),
    );
  }

  private matchesSearchText(
    value: string,
    normalizedQuery: string,
    equivalentQuery: string,
  ) {
    const normalizedValue = value.toLowerCase();
    return (
      normalizedValue.includes(normalizedQuery) ||
      this.equivalentSearchText(normalizedValue).includes(equivalentQuery)
    );
  }

  private equivalentSearchText(value: string) {
    return value
      .trim()
      .toLowerCase()
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ');
  }

  private hasFacetValues(value: unknown) {
    return this.facetStrings(value).length > 0;
  }

  private includesEquipmentFacet(value: unknown, requested: string) {
    const normalized = requested.trim().toLowerCase();

    if (!normalized) {
      return true;
    }

    return this.facetStrings(value).some(
      (item) => item === normalized || item.startsWith(`${normalized}:`),
    );
  }

  private facetStrings(value: unknown) {
    const values = Array.isArray(value) ? value : [value];

    return values
      .map((item) => `${item ?? ''}`.trim().toLowerCase())
      .filter(Boolean);
  }

  private matchesPriceRange(value: unknown, filters: SearchFilters) {
    if (filters.priceMin === undefined && filters.priceMax === undefined) {
      return true;
    }

    const range = this.priceRange(value);

    if (!range) {
      return false;
    }

    if (filters.priceMin !== undefined && range.max < filters.priceMin) {
      return false;
    }

    if (filters.priceMax !== undefined && range.min > filters.priceMax) {
      return false;
    }

    return true;
  }

  private healthcareProviderBoost(document: SearchDocument, filters: SearchFilters) {
    if (!this.isHealthcareProviderDocument(document) || !document.facets) {
      return { score: 0, reasons: [] };
    }

    const facets = document.facets;
    const reasons: string[] = [];
    let score = 0;

    if (this.includesAnyTrustedCredentialBadge(facets.trustBadges)) {
      score += 0.018;
      reasons.push('credential trust badge');
    } else if (this.hasFacetValues(facets.trustBadges)) {
      score += 0.01;
      reasons.push('trust badge');
    }

    if (facets.availableNow === true || facets.activeAvailability === true) {
      score += 0.006;
      reasons.push('active availability');
    }

    if (this.includesFacet(facets.urgencyTypes, 'same_day')) {
      score += filters.sameDay ? 0.014 : 0.007;
      reasons.push('same-day availability');
    }

    if (facets.emergencyAvailability === true || this.includesFacet(facets.urgencyTypes, 'emergency')) {
      score += filters.emergency ? 0.016 : 0.008;
      reasons.push('emergency availability');
    }

    if (
      filters.equipment &&
      (this.includesFacet(facets.tools, filters.equipment) ||
        this.includesEquipmentFacet(facets.equipment, filters.equipment))
    ) {
      score += 0.012;
      reasons.push('equipment match');
    }

    const priceBoost = this.priceFilterBoost(facets.priceRange, filters);
    if (priceBoost > 0) {
      score += priceBoost;
      reasons.push('price fit');
    }

    if ((filters.homeVisit || filters.deliveryType === 'home_visit') && facets.homeVisits === true) {
      score += 0.012;
      reasons.push('home visit fit');
    }

    if ((filters.remote || filters.deliveryType === 'remote') && facets.remoteConsultations === true) {
      score += 0.012;
      reasons.push('remote care fit');
    }

    return {
      score: Math.min(score, HEALTHCARE_PROVIDER_BOOST_CAP),
      reasons,
    };
  }

  private isHealthcareProviderDocument(document: SearchDocument) {
    return document.type === 'professional' || document.type === 'hospital';
  }

  private priceFilterBoost(value: unknown, filters: SearchFilters) {
    if (filters.priceMin === undefined && filters.priceMax === undefined) {
      return 0;
    }

    const range = this.priceRange(value);

    if (!range || !this.matchesPriceRange(value, filters)) {
      return 0;
    }

    const lowerFits = filters.priceMin === undefined || range.min >= filters.priceMin;
    const upperFits = filters.priceMax === undefined || range.max <= filters.priceMax;

    return lowerFits && upperFits ? 0.014 : 0.008;
  }

  private priceRange(value: unknown) {
    if (!value || typeof value !== 'object') {
      return undefined;
    }

    const range = value as { min?: unknown; max?: unknown };
    const min = Number(range.min);
    const max = Number(range.max);

    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return undefined;
    }

    return { min, max };
  }

  private resolveRankingWeights(ranking: SearchRankingContext): Required<SearchRankingWeights> {
    return {
      text: this.clampWeight(ranking.weights?.text ?? DEFAULT_RANKING_WEIGHTS.text),
      semantic: this.clampWeight(ranking.semantic?.weight ?? ranking.weights?.semantic ?? DEFAULT_RANKING_WEIGHTS.semantic),
      geo: this.clampWeight(ranking.geo?.weight ?? ranking.weights?.geo ?? DEFAULT_RANKING_WEIGHTS.geo),
      rating: this.clampWeight(ranking.weights?.rating ?? DEFAULT_RANKING_WEIGHTS.rating),
      verified: this.clampWeight(ranking.weights?.verified ?? DEFAULT_RANKING_WEIGHTS.verified),
    };
  }

  private textScore(document: SearchDocument, normalizedQuery: string) {
    if (!normalizedQuery) {
      return 0.45;
    }

    const title = document.title.toLowerCase();
    const tags = document.tags.map((tag) => tag.toLowerCase());

    if (title === normalizedQuery) {
      return 1;
    }

    if (title.includes(normalizedQuery)) {
      return 0.82;
    }

    if (tags.some((tag) => tag === normalizedQuery)) {
      return 0.74;
    }

    if (tags.some((tag) => tag.includes(normalizedQuery))) {
      return 0.62;
    }

    return 0.2;
  }

  private semanticScore(
    document: SearchDocument,
    semantic: SemanticRankingSignal | undefined,
    normalizedQuery: string,
  ) {
    if (!semantic) {
      return 0;
    }

    if (
      semantic.embedding &&
      document.semanticVector &&
      semantic.embedding.length > 0 &&
      semantic.embedding.length === document.semanticVector.length
    ) {
      return this.cosineSimilarity(semantic.embedding, document.semanticVector);
    }

    const keywords = semantic.keywords?.map((keyword) => keyword.toLowerCase()) ?? [];
    const queryTerms = normalizedQuery ? normalizedQuery.split(/\s+/) : [];
    const terms = [...keywords, ...queryTerms].filter(Boolean);

    if (terms.length === 0) {
      return 0;
    }

    const searchableText = [document.title, document.type, document.district, ...document.tags]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const matches = terms.filter((term) => searchableText.includes(term)).length;

    return matches / terms.length;
  }

  private geoScore(document: SearchDocument, geo: GeoRankingSignal | undefined) {
    if (!geo?.origin || !document.coordinates) {
      return { score: 0, distanceKm: undefined };
    }

    const distanceKm = this.distanceKm(geo.origin, document.coordinates);
    const radiusKm =
      geo.radiusKm && geo.radiusKm > 0
        ? Math.min(geo.radiusKm, MAX_GEO_RADIUS_KM)
        : 25;
    const score = Math.max(0, 1 - distanceKm / radiusKm);

    return { score, distanceKm: this.roundScore(distanceKm) };
  }

  private withinGeoRadius(result: SearchResult, geo: GeoRankingSignal | undefined) {
    if (!geo?.origin || !geo.radiusKm || result.distanceKm === undefined) {
      return true;
    }

    return result.distanceKm <= geo.radiusKm;
  }

  private rankReasons(
    document: SearchDocument,
    textScore: number,
    semanticScore: number,
    distanceKm: number | undefined,
  ) {
    const reasons = ['approved entity'];

    if (textScore >= 0.6) {
      reasons.push('text match');
    }

    if (semanticScore >= 0.6) {
      reasons.push('semantic match');
    }

    if (distanceKm !== undefined) {
      reasons.push(`${this.roundScore(distanceKm)}km away`);
    }

    if (document.verified) {
      reasons.push('verified');
    }

    if ((document.rating ?? 0) >= 4.5) {
      reasons.push('high rating');
    }

    return reasons;
  }

  private hasSemanticIntent(ranking: SearchRankingContext) {
    return Boolean(
      ranking.semantic?.embedding?.length ||
        ranking.semantic?.keywords?.some((keyword) => keyword.trim().length > 0),
    );
  }

  private describeRanking(ranking: SearchRankingContext) {
    return {
      semantic: ranking.semantic
        ? {
            embeddingDimensions: ranking.semantic.embedding?.length ?? 0,
            keywords: ranking.semantic.keywords ?? [],
            weight: ranking.semantic.weight ?? DEFAULT_RANKING_WEIGHTS.semantic,
          }
        : undefined,
      geo: ranking.geo,
      weights: this.resolveRankingWeights(ranking),
    };
  }

  private cosineSimilarity(left: number[], right: number[]) {
    const dot = left.reduce((sum, value, index) => sum + value * right[index], 0);
    const leftMagnitude = Math.sqrt(left.reduce((sum, value) => sum + value * value, 0));
    const rightMagnitude = Math.sqrt(right.reduce((sum, value) => sum + value * value, 0));

    if (leftMagnitude === 0 || rightMagnitude === 0) {
      return 0;
    }

    return Math.max(0, Math.min(1, dot / (leftMagnitude * rightMagnitude)));
  }

  private distanceKm(origin: GeoPoint, destination: GeoPoint) {
    const earthRadiusKm = 6371;
    const deltaLatitude = this.toRadians(destination.latitude - origin.latitude);
    const deltaLongitude = this.toRadians(destination.longitude - origin.longitude);
    const originLatitude = this.toRadians(origin.latitude);
    const destinationLatitude = this.toRadians(destination.latitude);
    const haversine =
      Math.sin(deltaLatitude / 2) * Math.sin(deltaLatitude / 2) +
      Math.cos(originLatitude) *
        Math.cos(destinationLatitude) *
        Math.sin(deltaLongitude / 2) *
        Math.sin(deltaLongitude / 2);

    return earthRadiusKm * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  }

  private toRadians(value: number) {
    return (value * Math.PI) / 180;
  }

  private validCoordinates(coordinates: GeoPoint) {
    return (
      Number.isFinite(coordinates.latitude) &&
      Number.isFinite(coordinates.longitude) &&
      coordinates.latitude >= -90 &&
      coordinates.latitude <= 90 &&
      coordinates.longitude >= -180 &&
      coordinates.longitude <= 180
    );
  }

  private cloneDocument<T extends SearchDocument>(document: T): T {
    return {
      ...document,
      coordinates: document.coordinates ? { ...document.coordinates } : undefined,
      languages: document.languages ? [...document.languages] : undefined,
      semanticVector: this.cloneNumberArray(document.semanticVector),
      facets: document.facets ? { ...document.facets } : undefined,
      tags: [...document.tags],
    };
  }

  private cloneNumberArray(values?: number[]) {
    return values ? [...values] : undefined;
  }

  private roundScore(value: number) {
    return Math.round(value * 1000) / 1000;
  }

  private enqueuePersist(task: () => Promise<void>) {
    if (!this.prisma?.searchDocument) {
      return;
    }

    this.persistQueue = this.persistQueue.catch(() => undefined).then(task);
  }

  private async upsertApprovedDocument(document: ApprovedSearchDocument) {
    const data = this.rowFromDocument(document);
    await this.prisma.searchDocument.upsert({
      where: {
        entityId_entityType: {
          entityId: data.entityId,
          entityType: data.entityType,
        },
      },
      create: data,
      update: data,
    });
  }

  private async deleteApprovedDocument(entityId: string) {
    await this.prisma.searchDocument.deleteMany({
      where: { entityId },
    });
  }

  private rowFromDocument(document: ApprovedSearchDocument) {
    return {
      entityId: document.id,
      entityType: document.type,
      district: this.persistedDistrict(document.district),
      title: document.title,
      body: document.tags.join(' '),
      verified: document.verified,
      rankingData: {
        rating: document.rating ?? null,
        moderationSafe: document.moderationSafe,
        approved: true,
        approvalStatus: 'approved',
        approvedBy: document.approvedBy ?? null,
        approvedAt: document.approvedAt ?? null,
        coordinates: document.coordinates ?? null,
        semanticVector: document.semanticVector ?? null,
        languages: document.languages ?? null,
        facets: document.facets ?? null,
        tags: document.tags,
        district: document.district ?? null,
      },
    };
  }

  private documentFromRow(row: {
    entityId?: unknown;
    entityType?: unknown;
    district?: unknown;
    title?: unknown;
    verified?: unknown;
    rankingData?: unknown;
  }): ApprovedSearchDocument | undefined {
    const entityId = typeof row.entityId === 'string' ? row.entityId : '';
    const entityType = typeof row.entityType === 'string' ? row.entityType : '';
    const title = typeof row.title === 'string' ? row.title : '';

    if (!entityId || !title || !this.searchableEntityTypes.has(entityType as SearchEntityType)) {
      return undefined;
    }

    const ranking = this.rankingRecord(row.rankingData);
    const tags = Array.isArray(ranking.tags) ? ranking.tags.filter((tag) => typeof tag === 'string') : [];
    const district = typeof ranking.district === 'string'
      ? ranking.district
      : typeof row.district === 'string'
        ? row.district
        : undefined;

    return {
      id: entityId,
      type: entityType as SearchEntityType,
      title,
      district,
      verified: row.verified === true,
      rating: typeof ranking.rating === 'number' ? ranking.rating : undefined,
      moderationSafe: ranking.moderationSafe !== false,
      approved: true,
      approvalStatus: 'approved',
      approvedBy: typeof ranking.approvedBy === 'string' ? ranking.approvedBy : undefined,
      approvedAt: typeof ranking.approvedAt === 'string' ? ranking.approvedAt : undefined,
      coordinates: this.coordinatesFromRanking(ranking.coordinates),
      semanticVector: Array.isArray(ranking.semanticVector)
        ? ranking.semanticVector.filter((value): value is number => typeof value === 'number')
        : undefined,
      languages: Array.isArray(ranking.languages)
        ? ranking.languages.filter((value): value is string => typeof value === 'string')
        : undefined,
      facets: this.recordFromRanking(ranking.facets),
      tags,
    };
  }

  private rankingRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : {};
  }

  private recordFromRanking(value: unknown) {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? { ...(value as Record<string, unknown>) }
      : undefined;
  }

  private coordinatesFromRanking(value: unknown): GeoPoint | undefined {
    if (!value || typeof value !== 'object') {
      return undefined;
    }

    const coordinates = value as { latitude?: unknown; longitude?: unknown };
    if (typeof coordinates.latitude !== 'number' || typeof coordinates.longitude !== 'number') {
      return undefined;
    }

    return { latitude: coordinates.latitude, longitude: coordinates.longitude };
  }

  private persistedDistrict(district?: string) {
    return district && PERSISTED_DISTRICTS.has(district) ? district : null;
  }

  private normalizeQuery(query: string) {
    return query.trim().toLowerCase().slice(0, MAX_SEARCH_QUERY_LENGTH);
  }

  private resolveResultLimit(limit?: number) {
    if (!Number.isFinite(limit) || !limit || limit < 1) {
      return MAX_SEARCH_RESULTS;
    }

    return Math.min(Math.floor(limit), MAX_SEARCH_RESULTS);
  }

  private clampWeight(weight: number) {
    if (!Number.isFinite(weight)) {
      return 0;
    }

    return Math.max(0, Math.min(weight, 1));
  }
}

import { Injectable } from '@nestjs/common';
import {
  HospitalDirectoryRecord,
  HospitalDirectoryService,
} from '../hospital-directory/hospital-directory.service';
import { LabDirectoryRecord, LabDirectoryService } from '../lab-directory/lab-directory.service';
import {
  PharmacyVerificationRecord,
  PharmacyVerificationService,
} from '../pharmacy-verification/pharmacy-verification.service';
import { ProfessionalRecord, ProfessionalService } from '../professionals/professional.service';
import {
  SearchDocument,
  SearchFilters,
  SearchIndexBatchResult,
  SearchRankingContext,
  SearchService,
} from '../search/search.service';

export interface MedicalSearchIndexSummary extends SearchIndexBatchResult {
  scope: 'medical-approved';
  documents: ReadonlyArray<SearchDocument>;
  removed: ReadonlyArray<{ id: string; removed: boolean }>;
}

export interface MedicalProviderDiscoveryContext {
  source?: string;
  reportId?: string;
  district?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
}

export interface MedicalProviderDiscoveryDisclosure {
  mode: 'professional_review';
  allowedTypes: readonly ['professional', 'hospital'];
  queryContext: MedicalProviderDiscoveryContext;
  safetyCopy: string;
}

const MEDICAL_SEARCH_TYPES = new Set(['professional', 'hospital', 'laboratory', 'storefront']);
const PROVIDER_DISCOVERY_TYPES = new Set(['professional', 'hospital']);
const PROVIDER_DISCOVERY_COPY =
  'Provider discovery shows approved doctors and hospitals for professional review only. It does not diagnose, prescribe, or decide urgency.';

@Injectable()
export class MedicalSearchService {
  private readonly indexedDocumentIds = new Set<string>();

  constructor(
    private readonly hospitals: HospitalDirectoryService,
    private readonly labs: LabDirectoryService,
    private readonly pharmacies: PharmacyVerificationService,
    private readonly professionals: ProfessionalService,
    private readonly search: SearchService,
  ) {}

  listApprovedSearchDocuments(): ReadonlyArray<SearchDocument> {
    const documents = [
      ...this.professionals
        .listDiscoveryEligibleProfessionals()
        .map((professional) => this.professionalSearchDocument(professional)),
      ...this.hospitals
        .listHospitals('approved')
        .map((hospital) => this.hospitalSearchDocument(hospital)),
      ...this.labs
        .listLabs('approved')
        .map((lab) => this.labSearchDocument(lab)),
      ...this.pharmacies
        .listDiscoveryEligiblePharmacyVerifications()
        .map((pharmacy) => this.pharmacySearchDocument(pharmacy)),
    ]
      .filter((document) => this.isApprovedIndexableDocument(document))
      .sort((left, right) => this.compareDocuments(left, right));

    return Object.freeze(documents.map((document) => this.cloneSearchDocument(document)));
  }

  indexApprovedSearchDocuments(): MedicalSearchIndexSummary {
    const documents = this.listApprovedSearchDocuments();
    const currentDocumentIds = new Set(documents.map((document) => document.id));
    const removed = Array.from(this.indexedDocumentIds)
      .filter((id) => !currentDocumentIds.has(id))
      .map((id) => this.search.removeDocument(id));
    const batch = this.search.indexDocuments(documents);

    this.indexedDocumentIds.clear();
    for (const id of currentDocumentIds) {
      this.indexedDocumentIds.add(id);
    }

    return Object.freeze({
      scope: 'medical-approved' as const,
      attempted: batch.attempted,
      indexed: batch.indexed,
      rejected: batch.rejected,
      removed: Object.freeze(removed),
      documents,
      results: Object.freeze(batch.results),
    });
  }

  flushSearchIndex() {
    return this.search.flushPersistence();
  }

  searchApprovedDocuments(
    query = '',
    filters: SearchFilters = {},
    ranking: SearchRankingContext = {},
  ) {
    const index = this.indexApprovedSearchDocuments();
    const currentDocumentIds = new Set(index.documents.map((document) => document.id));
    const searchFilters: SearchFilters = {
      ...filters,
      approvalStatus: 'approved',
    };
    const searchResults = this.search.search(query, searchFilters, ranking);

    return {
      index,
      search: {
        ...searchResults,
        results: searchResults.results.filter(
          (result) =>
            currentDocumentIds.has(result.id) &&
            MEDICAL_SEARCH_TYPES.has(result.type) &&
            (!filters.type || result.type === filters.type),
        ),
      },
    };
  }

  searchApprovedProviderDocuments(
    query = '',
    filters: SearchFilters = {},
    ranking: SearchRankingContext = {},
    context: MedicalProviderDiscoveryContext = {},
  ) {
    const providerFilters: SearchFilters = {
      ...filters,
      district: undefined,
      type:
        filters.type && PROVIDER_DISCOVERY_TYPES.has(filters.type)
          ? filters.type
          : undefined,
    };
    const result = this.searchApprovedDocuments(query, providerFilters, ranking);
    const providerResults = result.search.results
      .filter((result) => PROVIDER_DISCOVERY_TYPES.has(result.type))
      .filter(
        (result) => !filters.district || !result.district || result.district === filters.district,
      );

    return {
      ...result,
      providerDiscovery: this.providerDiscoveryDisclosure(context),
      search: {
        ...result.search,
        filters: {
          ...result.search.filters,
          district: filters.district,
        },
        results: providerResults,
      },
    };
  }

  private professionalSearchDocument(professional: ProfessionalRecord): SearchDocument {
    const facets = this.professionals.professionalSearchFacets(professional);
    return this.approvedDocument({
      id: `medical:professional:${professional.id}`,
      type: 'professional',
      title: professional.displayName || professional.role,
      district: professional.district,
      rating: professional.rating,
      approvedAt: professional.updatedAt,
      coordinates: this.providerServiceAreaCoordinates(professional, facets),
      languages: [...professional.languages],
      tags: [
        'professional',
        professional.role,
        ...professional.specialties,
        ...professional.languages,
        ...professional.tags,
        ...professional.marketplaceProfile.providerCategories,
        ...professional.marketplaceProfile.patientGroups,
        ...professional.marketplaceProfile.equipment.map((entry) => entry.tool),
        ...professional.marketplaceProfile.trustBadges.map((badge) => badge.type),
      ],
      facets,
      moderationSafe:
        professional.verificationStatus !== 'rejected' &&
        professional.marketplaceProfile.safetyReview.moderationSafe,
    });
  }

  private hospitalSearchDocument(hospital: HospitalDirectoryRecord): SearchDocument {
    return this.approvedDocument({
      id: `medical:hospital:${hospital.id}`,
      type: 'hospital',
      title: hospital.name,
      approvedAt: hospital.updatedAt,
      coordinates: this.providerServiceAreaCoordinates(hospital),
      moderationSafe: true,
      tags: ['hospital', ...hospital.services],
    });
  }

  private labSearchDocument(lab: LabDirectoryRecord): SearchDocument {
    return this.approvedDocument({
      id: `medical:laboratory:${lab.id}`,
      type: 'laboratory',
      title: lab.name,
      approvedAt: lab.updatedAt,
      moderationSafe: true,
      tags: ['laboratory', ...lab.tests],
    });
  }

  private pharmacySearchDocument(pharmacy: PharmacyVerificationRecord): SearchDocument {
    return this.approvedDocument({
      id: `medical:pharmacy:${pharmacy.pharmacyId}:${pharmacy.id}`,
      type: 'storefront',
      title: `Verified Pharmacy ${pharmacy.pharmacyId}`,
      approvedAt: pharmacy.updatedAt,
      approvedBy: pharmacy.verifiedBy || 'medical-verification:local',
      moderationSafe: true,
      tags: [
        'pharmacy',
        'storefront',
        'verified_pharmacy',
        'licensed_facility',
        'nafdac_registration_reviewed',
        ...(pharmacy.jurisdiction ? [`jurisdiction:${pharmacy.jurisdiction}`] : []),
        pharmacy.fulfillmentStatus,
      ],
    });
  }

  private approvedDocument(
    document: Omit<
      SearchDocument,
      'approved' | 'approvalStatus' | 'verified'
    > & { approvedBy?: string },
  ): SearchDocument {
    return {
      ...document,
      verified: true,
      moderationSafe: document.moderationSafe !== false,
      approved: true,
      approvalStatus: 'approved',
      approvedBy: document.approvedBy || 'medical-verification:local',
      tags: this.uniqueStrings(document.tags),
      languages: document.languages ? this.uniqueStrings(document.languages) : undefined,
    };
  }

  private isApprovedIndexableDocument(document: SearchDocument) {
    return (
      document.approved === true &&
      document.approvalStatus === 'approved' &&
      document.verified === true &&
      document.moderationSafe === true
    );
  }

  private compareDocuments(left: SearchDocument, right: SearchDocument) {
    return (
      left.type.localeCompare(right.type) ||
      left.title.localeCompare(right.title) ||
      left.id.localeCompare(right.id)
    );
  }

  private providerDiscoveryDisclosure(
    context: MedicalProviderDiscoveryContext,
  ): MedicalProviderDiscoveryDisclosure {
    return Object.freeze({
      mode: 'professional_review' as const,
      allowedTypes: Object.freeze(['professional', 'hospital'] as const),
      queryContext: Object.freeze({ ...context }),
      safetyCopy: PROVIDER_DISCOVERY_COPY,
    });
  }

  private cloneSearchDocument(document: SearchDocument): SearchDocument {
    return {
      ...document,
      coordinates: document.coordinates ? { ...document.coordinates } : undefined,
      facets: document.facets ? { ...document.facets } : undefined,
      languages: document.languages ? [...document.languages] : undefined,
      semanticVector: document.semanticVector ? [...document.semanticVector] : undefined,
      tags: [...document.tags],
    };
  }

  private providerServiceAreaCoordinates(
    record: unknown,
    facets?: unknown,
  ): SearchDocument['coordinates'] {
    for (const source of [facets, record]) {
      const coordinates = this.coordinatesFromServiceAreaSource(source);

      if (coordinates) {
        return coordinates;
      }
    }

    return undefined;
  }

  private coordinatesFromServiceAreaSource(source: unknown): SearchDocument['coordinates'] {
    if (!source || typeof source !== 'object') {
      return undefined;
    }

    const sourceRecord = source as Record<string, unknown>;
    const candidates = [
      sourceRecord.coordinates,
      sourceRecord.serviceAreaCoordinates,
      sourceRecord.serviceAreaCenter,
      sourceRecord.providerServiceAreaCoordinates,
      sourceRecord.providerServiceAreaCenter,
    ];

    for (const candidate of candidates) {
      const coordinates = this.coordinatesFromPoint(candidate);

      if (coordinates) {
        return coordinates;
      }
    }

    return (
      this.coordinatesFromServiceArea(sourceRecord.serviceArea) ||
      this.coordinatesFromServiceArea(sourceRecord.serviceAreas) ||
      this.coordinatesFromServiceArea(sourceRecord.providerServiceArea) ||
      this.coordinatesFromServiceArea(sourceRecord.providerServiceAreas)
    );
  }

  private coordinatesFromServiceArea(value: unknown): SearchDocument['coordinates'] {
    if (Array.isArray(value)) {
      for (const entry of value) {
        const coordinates = this.coordinatesFromServiceArea(entry);

        if (coordinates) {
          return coordinates;
        }
      }

      return undefined;
    }

    if (!value || typeof value !== 'object') {
      return undefined;
    }

    const area = value as Record<string, unknown>;

    return (
      this.coordinatesFromPoint(area) ||
      this.coordinatesFromPoint(area.coordinates) ||
      this.coordinatesFromPoint(area.center) ||
      this.coordinatesFromPoint(area.centroid)
    );
  }

  private coordinatesFromPoint(value: unknown): SearchDocument['coordinates'] {
    if (!value || typeof value !== 'object') {
      return undefined;
    }

    const point = value as Record<string, unknown>;

    if (point.type === 'Point' && Array.isArray(point.coordinates)) {
      const [longitude, latitude] = point.coordinates;
      return this.validGeoPoint(latitude, longitude);
    }

    return this.validGeoPoint(
      point.latitude ?? point.lat,
      point.longitude ?? point.lng ?? point.lon,
    );
  }

  private validGeoPoint(
    latitudeValue: unknown,
    longitudeValue: unknown,
  ): SearchDocument['coordinates'] {
    const latitude = this.coordinateNumber(latitudeValue);
    const longitude = this.coordinateNumber(longitudeValue);

    if (
      latitude === undefined ||
      longitude === undefined ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return undefined;
    }

    return { latitude, longitude };
  }

  private coordinateNumber(value: unknown): number | undefined {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : undefined;
    }

    if (typeof value !== 'string' || !value.trim()) {
      return undefined;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
  }

  private uniqueStrings(values: ReadonlyArray<string | undefined>): string[] {
    return Array.from(
      new Set(
        values
          .map((value) => value?.trim())
          .filter((value): value is string => Boolean(value)),
      ),
    );
  }
}

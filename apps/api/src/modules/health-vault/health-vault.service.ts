import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  CreateMilestoneInput,
  CreateReportMetadataInput,
  CreateSavedAiExplanationInput,
  CreateSavedReelInput,
  HealthVaultDistrict,
  HealthVaultListResponse,
  HealthVaultMilestone,
  HealthVaultMilestoneCategory,
  HealthVaultMilestoneStatus,
  HealthVaultPolicy,
  HealthVaultRecordPrivacy,
  HealthVaultReportKind,
  HealthVaultReportMetadataEntry,
  HealthVaultReportStatus,
  HealthVaultSafetyNotice,
  HealthVaultSavedAiExplanation,
  HealthVaultSavedReel,
  HealthVaultSnapshot,
} from './health-vault.types';

interface HealthVaultOwnerBucket {
  ownerUserId: string;
  savedReels: HealthVaultSavedReel[];
  savedAiExplanations: HealthVaultSavedAiExplanation[];
  reportMetadataEntries: HealthVaultReportMetadataEntry[];
  milestones: HealthVaultMilestone[];
}

const DISTRICTS: HealthVaultDistrict[] = [
  'vively',
  'thrivemen',
  'nextgen',
  'medsphere',
  'herbalnest',
  'fitcircle',
];

const REPORT_KINDS: HealthVaultReportKind[] = [
  'lab_result',
  'imaging',
  'vaccination',
  'discharge_summary',
  'prescription_metadata',
  'other',
];

const REPORT_STATUSES: HealthVaultReportStatus[] = [
  'metadata_only',
  'awaiting_review',
  'reviewed',
];

const MILESTONE_CATEGORIES: HealthVaultMilestoneCategory[] = [
  'appointment',
  'report_upload',
  'wellness',
  'medication_review',
  'care_plan',
  'other',
];

const MILESTONE_STATUSES: HealthVaultMilestoneStatus[] = [
  'planned',
  'completed',
  'paused',
];

const POLICY: HealthVaultPolicy = {
  classification: 'health_sensitive',
  persistence: 'in_memory_until_restart',
  defaultVisibility: 'private',
  fileBodiesStored: false,
  extractedReportValuesStored: false,
  diagnosticUseAllowed: false,
  sharingRequiresExplicitConsent: true,
};

const SAFETY: HealthVaultSafetyNotice = {
  diagnosticLanguageAllowed: false,
  emergencyUseAllowed: false,
  aiExplanationsRequireConfidenceLabel: true,
  professionalEscalationCopy:
    'For symptoms, urgent concerns, medication, diagnosis, or treatment decisions, contact a qualified professional or local emergency services.',
};

@Injectable()
export class HealthVaultService {
  private readonly buckets = new Map<string, HealthVaultOwnerBucket>();

  getPolicy() {
    return {
      policy: POLICY,
      safety: SAFETY,
    };
  }

  getSnapshot(ownerUserId: string): HealthVaultSnapshot {
    const bucket = this.bucketFor(ownerUserId);

    return {
      generatedAt: this.now(),
      policy: POLICY,
      safety: SAFETY,
      counts: {
        savedReels: bucket.savedReels.length,
        savedAiExplanations: bucket.savedAiExplanations.length,
        reportMetadataEntries: bucket.reportMetadataEntries.length,
        milestones: bucket.milestones.length,
      },
      savedReels: this.cloneList(bucket.savedReels),
      savedAiExplanations: this.cloneList(bucket.savedAiExplanations),
      reportMetadataEntries: this.cloneList(bucket.reportMetadataEntries),
      milestones: this.cloneList(bucket.milestones),
    };
  }

  listSavedReels(
    ownerUserId: string,
  ): HealthVaultListResponse<HealthVaultSavedReel> {
    return this.listResponse(this.bucketFor(ownerUserId).savedReels);
  }

  saveReel(
    ownerUserId: string,
    input: CreateSavedReelInput = {},
  ): HealthVaultSavedReel {
    const bucket = this.bucketFor(ownerUserId);
    const reelId = this.requiredText(input.reelId, 'reelId', 96);
    const existing = bucket.savedReels.find((item) => item.reelId === reelId);
    const savedAt = this.isoDate(input.savedAt) ?? this.now();
    const item: HealthVaultSavedReel = {
      id: existing?.id ?? this.id('reel'),
      reelId,
      title: this.safeText(input.title, 'Saved educational reel', 140),
      creatorName: this.safeText(input.creatorName, 'Verified creator', 96),
      district: this.enumValue(input.district, DISTRICTS, 'vively'),
      tags: this.tags(input.tags),
      savedAt,
      source: 'nestreel',
      safetyLabel: 'education_only',
      privacy: this.privacy(false),
    };

    bucket.savedReels = [
      item,
      ...bucket.savedReels.filter((record) => record.id !== item.id),
    ].slice(0, 100);

    return { ...item, tags: [...item.tags], privacy: { ...item.privacy } };
  }

  removeSavedReel(ownerUserId: string, id: string) {
    const bucket = this.bucketFor(ownerUserId);
    const before = bucket.savedReels.length;
    bucket.savedReels = bucket.savedReels.filter((item) => item.id !== id);

    if (bucket.savedReels.length === before) {
      throw new NotFoundException('Saved reel was not found.');
    }

    return { id, removed: true };
  }

  listSavedAiExplanations(
    ownerUserId: string,
  ): HealthVaultListResponse<HealthVaultSavedAiExplanation> {
    return this.listResponse(this.bucketFor(ownerUserId).savedAiExplanations);
  }

  saveAiExplanation(
    ownerUserId: string,
    input: CreateSavedAiExplanationInput = {},
  ): HealthVaultSavedAiExplanation {
    const bucket = this.bucketFor(ownerUserId);
    const promptSummary = this.nonDiagnosticSummary(
      input.promptSummary,
      'promptSummary',
      'Saved health question',
      160,
    );
    const explanationSummary = this.nonDiagnosticSummary(
      input.explanationSummary,
      'explanationSummary',
      'Educational explanation saved for later review.',
      420,
    );
    const item: HealthVaultSavedAiExplanation = {
      id: this.id('ai'),
      explanationId:
        this.optionalText(input.explanationId, 96) ?? this.id('explanation'),
      sourceType: this.enumValue(
        input.sourceType,
        ['reel', 'report_metadata', 'milestone', 'general'],
        'general',
      ),
      sourceId: this.optionalText(input.sourceId, 96),
      promptSummary,
      explanationSummary,
      confidenceLabel: this.enumValue(
        input.confidenceLabel,
        ['low', 'medium', 'high'],
        'low',
      ),
      clinicianReviewRecommended:
        input.clinicianReviewRecommended === undefined
          ? true
          : Boolean(input.clinicianReviewRecommended),
      savedAt: this.isoDate(input.savedAt) ?? this.now(),
      tags: this.tags(input.tags),
      safetyLabel: 'ai_explanation_not_medical_advice',
      privacy: this.privacy(true),
    };

    bucket.savedAiExplanations = [item, ...bucket.savedAiExplanations].slice(
      0,
      100,
    );

    return this.clone(item);
  }

  listReportMetadata(
    ownerUserId: string,
  ): HealthVaultListResponse<HealthVaultReportMetadataEntry> {
    return this.listResponse(
      this.bucketFor(ownerUserId).reportMetadataEntries,
    );
  }

  addReportMetadata(
    ownerUserId: string,
    input: CreateReportMetadataInput = {},
  ): HealthVaultReportMetadataEntry {
    this.assertMetadataOnly(input);

    const bucket = this.bucketFor(ownerUserId);
    const item: HealthVaultReportMetadataEntry = {
      id: this.id('report'),
      displayName: this.safeText(input.displayName, 'Uploaded report', 140),
      reportKind: this.enumValue(input.reportKind, REPORT_KINDS, 'other'),
      issuerName: this.optionalText(input.issuerName, 120),
      documentDate: this.isoDate(input.documentDate),
      uploadedAt: this.isoDate(input.uploadedAt) ?? this.now(),
      status: this.enumValue(input.status, REPORT_STATUSES, 'metadata_only'),
      file: {
        fileName: this.safeText(input.fileName, 'report-metadata.pdf', 160),
        mimeType: this.safeText(input.mimeType, 'application/octet-stream', 80),
        fileSizeBytes: this.fileSize(input.fileSizeBytes),
        checksum: this.optionalText(input.checksum, 128),
      },
      contentStored: false,
      extractedValuesStored: false,
      privacy: this.privacy(true),
    };

    bucket.reportMetadataEntries = [
      item,
      ...bucket.reportMetadataEntries,
    ].slice(0, 100);

    return this.clone(item);
  }

  listMilestones(
    ownerUserId: string,
  ): HealthVaultListResponse<HealthVaultMilestone> {
    return this.listResponse(this.bucketFor(ownerUserId).milestones);
  }

  addMilestone(
    ownerUserId: string,
    input: CreateMilestoneInput = {},
  ): HealthVaultMilestone {
    const bucket = this.bucketFor(ownerUserId);
    const item: HealthVaultMilestone = {
      id: this.id('milestone'),
      title: this.nonDiagnosticSummary(
        input.title,
        'title',
        'Health milestone',
        140,
      ),
      category: this.enumValue(
        input.category,
        MILESTONE_CATEGORIES,
        'other',
      ),
      status: this.enumValue(input.status, MILESTONE_STATUSES, 'planned'),
      occurredAt: this.isoDate(input.occurredAt),
      dueAt: this.isoDate(input.dueAt),
      noteSummary: this.optionalNonDiagnosticSummary(
        input.noteSummary,
        'noteSummary',
        240,
      ),
      createdAt: this.now(),
      privacy: this.privacy(true),
    };

    bucket.milestones = [item, ...bucket.milestones].slice(0, 100);

    return this.clone(item);
  }

  private listResponse<T>(items: T[]): HealthVaultListResponse<T> {
    return {
      generatedAt: this.now(),
      policy: POLICY,
      items: this.cloneList(items),
    };
  }

  private bucketFor(ownerUserId: string): HealthVaultOwnerBucket {
    const ownerKey = this.ownerKey(ownerUserId);
    const existing = this.buckets.get(ownerKey);

    if (existing) {
      return existing;
    }

    const seeded = this.seedBucket(ownerKey);
    this.buckets.set(ownerKey, seeded);
    return seeded;
  }

  private seedBucket(ownerUserId: string): HealthVaultOwnerBucket {
    return {
      ownerUserId,
      savedReels: [
        {
          id: 'seed-reel-blood-pressure-questions',
          reelId: 'reel-vively-blood-pressure',
          title: 'Blood pressure signs worth checking',
          creatorName: 'Dr. Amara Nwosu',
          district: 'vively',
          tags: ['education', 'questions', 'clinic-check'],
          savedAt: '2026-05-20T09:00:00.000Z',
          source: 'nestreel',
          safetyLabel: 'education_only',
          privacy: this.privacy(false),
        },
      ],
      savedAiExplanations: [
        {
          id: 'seed-ai-hydration-context',
          explanationId: 'ai-exp-hydration-context',
          sourceType: 'reel',
          sourceId: 'reel-vively-hydration',
          promptSummary: 'Hydration reminder context',
          explanationSummary:
            'General education about hydration reminders, rest, and when a professional check-in may be appropriate.',
          confidenceLabel: 'medium',
          clinicianReviewRecommended: true,
          savedAt: '2026-05-21T13:30:00.000Z',
          tags: ['education', 'ai-summary'],
          safetyLabel: 'ai_explanation_not_medical_advice',
          privacy: this.privacy(true),
        },
      ],
      reportMetadataEntries: [
        {
          id: 'seed-report-annual-labs',
          displayName: 'Annual lab report metadata',
          reportKind: 'lab_result',
          issuerName: 'Mainland Diagnostics',
          documentDate: '2026-05-08T00:00:00.000Z',
          uploadedAt: '2026-05-22T10:15:00.000Z',
          status: 'metadata_only',
          file: {
            fileName: 'annual-labs.pdf',
            mimeType: 'application/pdf',
            fileSizeBytes: 184320,
          },
          contentStored: false,
          extractedValuesStored: false,
          privacy: this.privacy(true),
        },
      ],
      milestones: [
        {
          id: 'seed-milestone-wellness-check',
          title: 'Wellness check booked',
          category: 'appointment',
          status: 'planned',
          dueAt: '2026-06-03T09:30:00.000Z',
          noteSummary: 'Bring saved questions and report metadata.',
          createdAt: '2026-05-22T10:20:00.000Z',
          privacy: this.privacy(true),
        },
      ],
    };
  }

  private ownerKey(ownerUserId: string) {
    const normalized = this.safeText(ownerUserId, '', 128);
    if (!normalized) {
      throw new UnauthorizedException('Health Vault requires a signed-in user.');
    }
    return normalized;
  }

  private privacy(containsPhi: boolean): HealthVaultRecordPrivacy {
    return {
      visibility: 'private',
      containsPhi,
      shareableByDefault: false,
      diagnosticUseAllowed: false,
    };
  }

  private assertMetadataOnly(input: CreateReportMetadataInput) {
    const blockedFields = ['values', 'results', 'findings', 'diagnosis', 'recommendation'];
    const present = blockedFields.filter(
      (field) => input[field as keyof CreateReportMetadataInput] !== undefined,
    );

    if (present.length > 0) {
      throw new BadRequestException(
        `Report uploads currently accept metadata only. Remove: ${present.join(
          ', ',
        )}.`,
      );
    }
  }

  private nonDiagnosticSummary(
    value: string | undefined,
    fieldName: string,
    fallback: string,
    maxLength: number,
  ) {
    const text = this.safeText(value, fallback, maxLength);
    if (this.looksDiagnostic(text)) {
      throw new BadRequestException(
        `${fieldName} must remain educational and non-diagnostic.`,
      );
    }
    return text;
  }

  private optionalNonDiagnosticSummary(
    value: string | undefined,
    fieldName: string,
    maxLength: number,
  ) {
    if (value === undefined || value === null || `${value}`.trim() === '') {
      return undefined;
    }
    return this.nonDiagnosticSummary(value, fieldName, '', maxLength);
  }

  private looksDiagnostic(text: string) {
    const normalized = text.toLowerCase();
    return [
      /\byou (have|are|need|should take)\b/,
      /\bdiagnosed? (with|as)\b/,
      /\bguaranteed\b/,
      /\bcures?\b/,
      /\bdosage\b/,
      /\bprescribe\b/,
    ].some((pattern) => pattern.test(normalized));
  }

  private requiredText(value: string | undefined, fieldName: string, maxLength: number) {
    const text = this.safeText(value, '', maxLength);
    if (!text) {
      throw new BadRequestException(`${fieldName} is required.`);
    }
    return text;
  }

  private safeText(value: unknown, fallback: string, maxLength: number) {
    const raw = value === undefined || value === null ? fallback : `${value}`;
    return raw.replace(/\s+/g, ' ').trim().slice(0, maxLength);
  }

  private optionalText(value: unknown, maxLength: number) {
    const text = this.safeText(value, '', maxLength);
    return text || undefined;
  }

  private tags(value: unknown) {
    if (!Array.isArray(value)) {
      return [];
    }

    return Array.from(
      new Set(
        value
          .map((item) => this.safeText(item, '', 36).toLowerCase())
          .filter(Boolean),
      ),
    ).slice(0, 8);
  }

  private enumValue<T extends string>(
    value: unknown,
    allowed: readonly T[],
    fallback: T,
  ): T {
    const normalized = this.safeText(value, '', 64).toLowerCase();
    return allowed.find((item) => item === normalized) ?? fallback;
  }

  private isoDate(value?: string) {
    if (!value) {
      return undefined;
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Invalid date value.');
    }
    return date.toISOString();
  }

  private fileSize(value: unknown) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return 0;
    }
    return Math.min(Math.round(parsed), 50_000_000);
  }

  private id(prefix: string) {
    return `${prefix}_${randomUUID()}`;
  }

  private now() {
    return new Date().toISOString();
  }

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  private cloneList<T>(value: T[]): T[] {
    return value.map((item) => this.clone(item));
  }
}

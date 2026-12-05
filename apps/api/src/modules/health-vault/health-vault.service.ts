import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { HealthVaultEncryptionService } from './health-vault-encryption.service';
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

const SAFETY: HealthVaultSafetyNotice = {
  diagnosticLanguageAllowed: false,
  emergencyUseAllowed: false,
  aiExplanationsRequireConfidenceLabel: true,
  professionalEscalationCopy:
    'For symptoms, urgent concerns, medication, diagnosis, or treatment decisions, contact a qualified professional or local emergency services.',
};

@Injectable()
export class HealthVaultService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: HealthVaultEncryptionService,
  ) {}

  getPolicy() {
    return {
      policy: this.policy(),
      safety: SAFETY,
    };
  }

  async getSnapshot(ownerUserId: string): Promise<HealthVaultSnapshot> {
    const ownerId = this.ownerKey(ownerUserId);
    this.assertEncryptionConfigured();
    const [savedReels, savedAiExplanations, reportMetadataEntries, milestones] =
      await Promise.all([
        this.readEntries<HealthVaultSavedReel>(ownerId, 'saved_reel'),
        this.readEntries<HealthVaultSavedAiExplanation>(ownerId, 'saved_ai_explanation'),
        this.readEntries<HealthVaultReportMetadataEntry>(ownerId, 'report_metadata'),
        this.readEntries<HealthVaultMilestone>(ownerId, 'milestone'),
      ]);
    await this.auditRead(ownerId, 'snapshot', savedReels.length + savedAiExplanations.length + reportMetadataEntries.length + milestones.length);

    return {
      generatedAt: this.now(),
      policy: this.policy(),
      safety: SAFETY,
      counts: {
        savedReels: savedReels.length,
        savedAiExplanations: savedAiExplanations.length,
        reportMetadataEntries: reportMetadataEntries.length,
        milestones: milestones.length,
      },
      savedReels: this.cloneList(savedReels),
      savedAiExplanations: this.cloneList(savedAiExplanations),
      reportMetadataEntries: this.cloneList(reportMetadataEntries),
      milestones: this.cloneList(milestones),
    };
  }

  async listSavedReels(
    ownerUserId: string,
  ): Promise<HealthVaultListResponse<HealthVaultSavedReel>> {
    return this.listResponse(ownerUserId, 'saved_reel');
  }

  async saveReel(
    ownerUserId: string,
    input: CreateSavedReelInput = {},
  ): Promise<HealthVaultSavedReel> {
    const ownerId = this.ownerKey(ownerUserId);
    this.assertEncryptionConfigured();
    const reelId = this.requiredText(input.reelId, 'reelId', 96);
    const existing = await (this.prisma as any).healthVaultEntry.findFirst({
      where: { ownerId, entryType: 'saved_reel', sourceId: reelId, deletedAt: null },
      select: { id: true },
    });
    const item: HealthVaultSavedReel = {
      id: existing?.id ?? this.id('reel'),
      reelId,
      title: this.safeText(input.title, 'Saved educational reel', 140),
      creatorName: this.safeText(input.creatorName, 'Verified creator', 96),
      district: this.enumValue(input.district, DISTRICTS, 'vively'),
      tags: this.tags(input.tags),
      savedAt: this.isoDate(input.savedAt) ?? this.now(),
      source: 'nestreel',
      safetyLabel: 'education_only',
      privacy: this.privacy(false),
    };

    await this.persistEntry(ownerId, 'saved_reel', item, reelId, existing?.id);
    return this.clone(item);
  }

  async removeSavedReel(ownerUserId: string, id: string) {
    return this.removeEntry(ownerUserId, id, 'saved_reel');
  }

  async removeSavedAiExplanation(ownerUserId: string, id: string) {
    return this.removeEntry(ownerUserId, id, 'saved_ai_explanation');
  }

  async removeReportMetadata(ownerUserId: string, id: string) {
    return this.removeEntry(ownerUserId, id, 'report_metadata');
  }

  async removeMilestone(ownerUserId: string, id: string) {
    return this.removeEntry(ownerUserId, id, 'milestone');
  }

  private async removeEntry(
    ownerUserId: string,
    id: string,
    entryType: 'saved_reel' | 'saved_ai_explanation' | 'report_metadata' | 'milestone',
  ) {
    const ownerId = this.ownerKey(ownerUserId);
    this.assertEncryptionConfigured();
    const db = this.prisma as any;
    await db.$transaction(async (tx: any) => {
      const removed = await tx.healthVaultEntry.updateMany({
        where: { id, ownerId, entryType, deletedAt: null },
        data: { deletedAt: new Date(), updatedAt: new Date() },
      });
      if (removed.count !== 1) {
        throw new NotFoundException('Health Vault entry was not found.');
      }
      await tx.auditLog.create({
        data: {
          actorId: ownerId,
          action: 'health_vault.entry_deleted',
          entityId: id,
          entityType: 'health_vault_entry',
          metadata: { entryType },
        },
      });
    });
    return { id, removed: true };
  }

  async listSavedAiExplanations(
    ownerUserId: string,
  ): Promise<HealthVaultListResponse<HealthVaultSavedAiExplanation>> {
    return this.listResponse(ownerUserId, 'saved_ai_explanation');
  }

  async saveAiExplanation(
    ownerUserId: string,
    input: CreateSavedAiExplanationInput = {},
  ): Promise<HealthVaultSavedAiExplanation> {
    const ownerId = this.ownerKey(ownerUserId);
    this.assertEncryptionConfigured();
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
      promptSummary: this.nonDiagnosticSummary(
        input.promptSummary,
        'promptSummary',
        'Saved health question',
        160,
      ),
      explanationSummary: this.nonDiagnosticSummary(
        input.explanationSummary,
        'explanationSummary',
        'Educational explanation saved for later review.',
        420,
      ),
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

    await this.persistEntry(ownerId, 'saved_ai_explanation', item);
    return this.clone(item);
  }

  async listReportMetadata(
    ownerUserId: string,
  ): Promise<HealthVaultListResponse<HealthVaultReportMetadataEntry>> {
    return this.listResponse(ownerUserId, 'report_metadata');
  }

  async addReportMetadata(
    ownerUserId: string,
    input: CreateReportMetadataInput = {},
  ): Promise<HealthVaultReportMetadataEntry> {
    const ownerId = this.ownerKey(ownerUserId);
    this.assertEncryptionConfigured();
    this.assertMetadataOnly(input);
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

    await this.persistEntry(ownerId, 'report_metadata', item);
    return this.clone(item);
  }

  async listMilestones(
    ownerUserId: string,
  ): Promise<HealthVaultListResponse<HealthVaultMilestone>> {
    return this.listResponse(ownerUserId, 'milestone');
  }

  async addMilestone(
    ownerUserId: string,
    input: CreateMilestoneInput = {},
  ): Promise<HealthVaultMilestone> {
    const ownerId = this.ownerKey(ownerUserId);
    this.assertEncryptionConfigured();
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

    await this.persistEntry(ownerId, 'milestone', item);
    return this.clone(item);
  }

  private async listResponse<T>(
    ownerUserId: string,
    entryType: string,
  ): Promise<HealthVaultListResponse<T>> {
    const ownerId = this.ownerKey(ownerUserId);
    this.assertEncryptionConfigured();
    const items = await this.readEntries<T>(ownerId, entryType);
    await this.auditRead(ownerId, entryType, items.length);
    return {
      generatedAt: this.now(),
      policy: this.policy(),
      items: this.cloneList(items),
    };
  }

  private async readEntries<T>(ownerId: string, entryType: string): Promise<T[]> {
    const rows = await (this.prisma as any).healthVaultEntry.findMany({
      where: {
        ownerId, entryType, deletedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map((row: any) =>
      this.encryption.decrypt<T>(row.encryptedData, row.dataKeyId, row.version),
    );
  }

  private async persistEntry(
    ownerId: string,
    entryType: string,
    item: { readonly id: string },
    sourceId?: string,
    existingId?: string,
  ): Promise<void> {
    const encrypted = this.encryption.encrypt(item);
    const db = this.prisma as any;
    await db.$transaction(async (tx: any) => {
      if (existingId) {
        const updated = await tx.healthVaultEntry.updateMany({
          where: { id: existingId, ownerId, entryType, deletedAt: null },
          data: {
            encryptedData: encrypted.encryptedData,
            dataKeyId: encrypted.dataKeyId,
            version: encrypted.version,
            sourceId,
            updatedAt: new Date(),
          },
        });
        if (updated.count !== 1) {
          throw new NotFoundException('Health Vault entry was not found.');
        }
      } else {
        await tx.healthVaultEntry.create({
          data: {
            id: item.id,
            ownerId,
            entryType,
            sourceId,
            encryptedData: encrypted.encryptedData,
            dataKeyId: encrypted.dataKeyId,
            version: encrypted.version,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: ownerId,
          action: 'health_vault.entry_saved',
          entityId: item.id,
          entityType: 'health_vault_entry',
          metadata: { entryType },
        },
      });
    });
  }

  private async auditRead(ownerId: string, entryType: string, count: number): Promise<void> {
    await (this.prisma as any).auditLog.create({
      data: {
        actorId: ownerId,
        action: 'health_vault.entries_read',
        entityId: ownerId,
        entityType: 'health_vault',
        metadata: { entryType, count },
      },
    });
  }

  private assertEncryptionConfigured(): void {
    if (!this.encryption.isConfigured) {
      throw new ServiceUnavailableException(
        'Health Vault is unavailable because its server-side encryption key is not configured.',
      );
    }
  }

  private policy(): HealthVaultPolicy {
    return {
      classification: 'health_sensitive',
      persistence: this.encryption.isConfigured
        ? 'database_encrypted'
        : 'disabled_missing_key',
      defaultVisibility: 'private',
      fileBodiesStored: false,
      extractedReportValuesStored: false,
      diagnosticUseAllowed: false,
      sharingRequiresExplicitConsent: true,
    };
  }

  private ownerKey(ownerUserId: string): string {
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

  private assertMetadataOnly(input: CreateReportMetadataInput): void {
    const blockedFields = ['values', 'results', 'findings', 'diagnosis', 'recommendation'];
    const present = blockedFields.filter(
      (field) => input[field as keyof CreateReportMetadataInput] !== undefined,
    );

    if (present.length > 0) {
      throw new BadRequestException(
        `Report uploads currently accept metadata only. Remove: ${present.join(', ')}.`,
      );
    }
  }

  private nonDiagnosticSummary(
    value: string | undefined,
    fieldName: string,
    fallback: string,
    maxLength: number,
  ): string {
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
  ): string | undefined {
    if (value === undefined || value === null || `${value}`.trim() === '') {
      return undefined;
    }
    return this.nonDiagnosticSummary(value, fieldName, '', maxLength);
  }

  private looksDiagnostic(text: string): boolean {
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

  private requiredText(
    value: string | undefined,
    fieldName: string,
    maxLength: number,
  ): string {
    const text = this.safeText(value, '', maxLength);
    if (!text) {
      throw new BadRequestException(`${fieldName} is required.`);
    }
    return text;
  }

  private safeText(value: unknown, fallback: string, maxLength: number): string {
    const raw = value === undefined || value === null ? fallback : `${value}`;
    return raw.replace(/\s+/g, ' ').trim().slice(0, maxLength);
  }

  private optionalText(value: unknown, maxLength: number): string | undefined {
    const text = this.safeText(value, '', maxLength);
    return text || undefined;
  }

  private tags(value: unknown): string[] {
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

  private isoDate(value?: string): string | undefined {
    if (!value) {
      return undefined;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Invalid date value.');
    }
    return date.toISOString();
  }

  private fileSize(value: unknown): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return 0;
    }
    return Math.min(Math.round(parsed), 50_000_000);
  }

  private id(prefix: string): string {
    return `${prefix}_${randomUUID()}`;
  }

  private now(): string {
    return new Date().toISOString();
  }

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  private cloneList<T>(value: T[]): T[] {
    return value.map((item) => this.clone(item));
  }
}

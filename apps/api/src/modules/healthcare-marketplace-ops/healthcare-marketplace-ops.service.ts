import { Injectable } from '@nestjs/common';
import {
  ConsultationService,
  ConsultationSlotHold,
} from '../consultations/consultation.service';
import { NotificationChannel, NotificationService } from '../notifications/notification.service';
import {
  ProfessionalAvailabilityWindow,
  ProfessionalService,
  ProfessionalVerificationState,
} from '../professionals/professional.service';
import {
  VerificationRecord,
  VerificationService,
  VerificationState,
} from '../verification/verification.service';

export const HEALTHCARE_MARKETPLACE_OPS_JOB_NAMES = Object.freeze({
  credentialExpiryReminders: 'healthcare-credential-expiry-reminders',
  badgeRevocationOnExpiry: 'healthcare-badge-revocation-on-expiry',
  staleSlotHoldRelease: 'healthcare-stale-slot-hold-release',
  availabilityCleanup: 'healthcare-availability-cleanup',
});

export interface HealthcareMarketplaceOpsJobInput {
  readonly now?: string | Date;
  readonly dryRun?: boolean;
  readonly limit?: number;
}

export interface CredentialExpiryReminderJobInput extends HealthcareMarketplaceOpsJobInput {
  readonly withinDays?: number;
  readonly channels?: ReadonlyArray<NotificationChannel>;
  readonly dedupe?: boolean;
}

export interface StaleSlotHoldReleaseJobInput extends HealthcareMarketplaceOpsJobInput {
  readonly patientId?: string;
  readonly graceMinutes?: number;
}

export interface AvailabilityCleanupJobInput extends HealthcareMarketplaceOpsJobInput {
  readonly status?: ProfessionalVerificationState;
  readonly graceDays?: number;
}

export interface HealthcareMarketplaceOpsJobResult<TItem> {
  readonly jobName: string;
  readonly checkedAt: string;
  readonly dryRun: boolean;
  readonly scanned: number;
  readonly affected: number;
  readonly skipped: number;
  readonly items: ReadonlyArray<TItem>;
}

export type CredentialExpiryReminderStatus =
  | 'planned'
  | 'enqueued'
  | 'skipped_duplicate'
  | 'skipped_no_notification_service'
  | 'skipped_no_recipient'
  | 'failed';

export interface CredentialExpiryReminderItem {
  readonly verificationId: string;
  readonly subjectId: string;
  readonly subjectType: string;
  readonly credentialType?: string;
  readonly expiresAt: string;
  readonly daysUntilExpiry: number;
  readonly status: CredentialExpiryReminderStatus;
  readonly recipientId?: string;
  readonly notificationId?: string;
  readonly error?: string;
}

export type BadgeRevocationStatus = 'planned' | 'expired' | 'skipped_not_expired' | 'failed';

export interface BadgeRevocationItem {
  readonly verificationId: string;
  readonly subjectId: string;
  readonly subjectType: string;
  readonly credentialType?: string;
  readonly trustBadgeType?: string;
  readonly expiresAt?: string;
  readonly previousStatus: VerificationState;
  readonly status: BadgeRevocationStatus;
  readonly updatedStatus?: VerificationState;
  readonly error?: string;
}

export type StaleSlotHoldReleaseStatus =
  | 'planned'
  | 'released'
  | 'already_expired'
  | 'already_released'
  | 'already_booked'
  | 'failed';

export interface StaleSlotHoldReleaseItem {
  readonly holdId: string;
  readonly patientId: string;
  readonly professionalId: string;
  readonly startsAt: string;
  readonly expiresAt: string;
  readonly previousStatus: ConsultationSlotHold['status'];
  readonly status: StaleSlotHoldReleaseStatus;
  readonly updatedStatus?: ConsultationSlotHold['status'];
  readonly error?: string;
}

export type AvailabilityCleanupStatus = 'planned' | 'removed' | 'failed';

export interface AvailabilityCleanupItem {
  readonly professionalId: string;
  readonly windowId: string;
  readonly effectiveUntil: string;
  readonly previousProfessionalStatus: ProfessionalVerificationState;
  readonly status: AvailabilityCleanupStatus;
  readonly error?: string;
}

export interface HealthcareMarketplaceOpsRunAllInput {
  readonly credentialExpiryReminders?: CredentialExpiryReminderJobInput;
  readonly badgeRevocationOnExpiry?: HealthcareMarketplaceOpsJobInput;
  readonly staleSlotHoldRelease?: StaleSlotHoldReleaseJobInput;
  readonly availabilityCleanup?: AvailabilityCleanupJobInput;
}

@Injectable()
export class HealthcareMarketplaceOpsService {
  private readonly reminderDedupeKeys = new Set<string>();

  constructor(
    private readonly verification: VerificationService,
    private readonly consultations: ConsultationService,
    private readonly professionals: ProfessionalService,
    private readonly notifications?: NotificationService,
  ) {}

  async runCredentialExpiryReminderJob(
    input: CredentialExpiryReminderJobInput = {},
  ): Promise<HealthcareMarketplaceOpsJobResult<CredentialExpiryReminderItem>> {
    const now = this.resolveNow(input.now);
    const withinDays = this.clampInteger(input.withinDays, 30, 1, 365);
    const horizon = this.addDays(now, withinDays);
    const dryRun = input.dryRun === true;
    const candidates = this.limit(
      this.verification
        .listVerifications('approved')
        .filter((record) => this.expiresWithin(record, now, horizon))
        .sort((left, right) => this.sortByIso(left.expiresAt, right.expiresAt)),
      input.limit,
    );
    const items = await Promise.all(candidates.map((record) =>
      this.sendCredentialExpiryReminder(record, now, withinDays, dryRun, input),
    ));

    return this.result(
      HEALTHCARE_MARKETPLACE_OPS_JOB_NAMES.credentialExpiryReminders,
      now,
      dryRun,
      candidates.length,
      items,
      (item) => item.status === 'planned' || item.status === 'enqueued',
    );
  }

  runBadgeRevocationOnExpiryJob(
    input: HealthcareMarketplaceOpsJobInput = {},
  ): HealthcareMarketplaceOpsJobResult<BadgeRevocationItem> {
    const now = this.resolveNow(input.now);
    const dryRun = input.dryRun === true;
    const candidates = this.limit(
      this.verification
        .listVerifications('approved')
        .filter((record) => this.isExpired(record.expiresAt, now))
        .sort((left, right) => this.sortByIso(left.expiresAt, right.expiresAt)),
      input.limit,
    );
    const items = candidates.map((record) => this.revokeExpiredBadge(record, dryRun));

    return this.result(
      HEALTHCARE_MARKETPLACE_OPS_JOB_NAMES.badgeRevocationOnExpiry,
      now,
      dryRun,
      candidates.length,
      items,
      (item) => item.status === 'planned' || item.status === 'expired',
    );
  }

  async runStaleSlotHoldReleaseJob(
    input: StaleSlotHoldReleaseJobInput = {},
  ): Promise<HealthcareMarketplaceOpsJobResult<StaleSlotHoldReleaseItem>> {
    const now = this.resolveNow(input.now);
    const threshold = this.addMinutes(
      now,
      -this.clampInteger(input.graceMinutes, 0, 0, 24 * 60),
    );
    const dryRun = input.dryRun === true;
    const holds = await this.consultations.listSlotHolds(input.patientId);
    const candidates = this.limit(
      holds
        .filter((hold) => this.isStaleHold(hold, threshold))
        .sort((left, right) => this.sortByIso(left.expiresAt, right.expiresAt)),
      input.limit,
    );
    const items = [];
    for (const hold of candidates) {
      items.push(await this.releaseStaleHold(hold, dryRun));
    }

    return this.result(
      HEALTHCARE_MARKETPLACE_OPS_JOB_NAMES.staleSlotHoldRelease,
      now,
      dryRun,
      holds.length,
      items,
      (item) => item.status === 'planned' || item.status === 'released',
    );
  }

  runAvailabilityCleanupJob(
    input: AvailabilityCleanupJobInput = {},
  ): HealthcareMarketplaceOpsJobResult<AvailabilityCleanupItem> {
    const now = this.resolveNow(input.now);
    const threshold = this.addDays(
      now,
      -this.clampInteger(input.graceDays, 0, 0, 365),
    );
    const dryRun = input.dryRun === true;
    const professionals = this.professionals.listProfessionals(input.status);
    const candidates = this.limit(
      professionals
        .flatMap((professional) =>
          professional.availabilitySchedule
            .filter((window) => this.isExpiredWindow(window, threshold))
            .map((window) => ({ professional, window })),
        )
        .sort((left, right) =>
          this.sortByIso(left.window.effectiveUntil, right.window.effectiveUntil),
        ),
      input.limit,
    );
    const items = candidates.map(({ professional, window }) =>
      this.cleanupAvailabilityWindow(
        professional.id,
        professional.verificationStatus,
        window,
        dryRun,
      ),
    );

    return this.result(
      HEALTHCARE_MARKETPLACE_OPS_JOB_NAMES.availabilityCleanup,
      now,
      dryRun,
      professionals.reduce(
        (count, professional) => count + professional.availabilitySchedule.length,
        0,
      ),
      items,
      (item) => item.status === 'planned' || item.status === 'removed',
    );
  }

  async runAllHealthcareMarketplaceOps(input: HealthcareMarketplaceOpsRunAllInput = {}) {
    return Object.freeze({
      credentialExpiryReminders: await this.runCredentialExpiryReminderJob(
        input.credentialExpiryReminders,
      ),
      badgeRevocationOnExpiry: this.runBadgeRevocationOnExpiryJob(
        input.badgeRevocationOnExpiry,
      ),
      staleSlotHoldRelease: await this.runStaleSlotHoldReleaseJob(
        input.staleSlotHoldRelease,
      ),
      availabilityCleanup: this.runAvailabilityCleanupJob(input.availabilityCleanup),
    });
  }

  private async sendCredentialExpiryReminder(
    record: VerificationRecord,
    now: Date,
    withinDays: number,
    dryRun: boolean,
    input: CredentialExpiryReminderJobInput,
  ): Promise<CredentialExpiryReminderItem> {
    const expiresAt = record.expiresAt || '';
    const recipientId = record.submittedBy;
    const base = {
      verificationId: record.id,
      subjectId: record.subjectId,
      subjectType: record.subjectType,
      credentialType: record.credentialType,
      expiresAt,
      daysUntilExpiry: this.daysUntil(expiresAt, now),
      recipientId,
    };
    const dedupeKey = `${record.id}:${expiresAt}:${withinDays}`;

    if (input.dedupe !== false && this.reminderDedupeKeys.has(dedupeKey)) {
      return Object.freeze({ ...base, status: 'skipped_duplicate' as const });
    }

    if (!recipientId) {
      return Object.freeze({ ...base, status: 'skipped_no_recipient' as const });
    }

    if (dryRun) {
      return Object.freeze({ ...base, status: 'planned' as const });
    }

    if (!this.notifications) {
      return Object.freeze({
        ...base,
        status: 'skipped_no_notification_service' as const,
      });
    }

    try {
      const notification = await this.notifications.enqueueDurable({
        userId: recipientId,
        type: 'support_thread_update',
        title: 'Verification renewal needed',
        body: 'A LifeNest verification on your account needs renewal soon.',
        channels: [...(input.channels || ['in_app'])],
        priority: base.daysUntilExpiry <= 7 ? 'high' : 'normal',
        tags: ['medical_safety'],
        deferPolicy: 'respect_quiet_hours',
        metadata: {
          source: 'healthcare_marketplace_ops',
          jobName: HEALTHCARE_MARKETPLACE_OPS_JOB_NAMES.credentialExpiryReminders,
          verificationId: record.id,
          subjectId: record.subjectId,
          subjectType: record.subjectType,
          credentialType: record.credentialType,
          expiresAt,
          daysUntilExpiry: base.daysUntilExpiry,
        },
      });
      this.reminderDedupeKeys.add(dedupeKey);

      return Object.freeze({
        ...base,
        status: 'enqueued' as const,
        notificationId: notification.id,
      });
    } catch (error) {
      return Object.freeze({
        ...base,
        status: 'failed' as const,
        error: this.errorMessage(error),
      });
    }
  }

  private revokeExpiredBadge(record: VerificationRecord, dryRun: boolean): BadgeRevocationItem {
    const base = {
      verificationId: record.id,
      subjectId: record.subjectId,
      subjectType: record.subjectType,
      credentialType: record.credentialType,
      trustBadgeType: record.trustBadge?.type,
      expiresAt: record.expiresAt,
      previousStatus: record.status,
    };

    if (dryRun) {
      return Object.freeze({ ...base, status: 'planned' as const });
    }

    try {
      const updated = this.verification.expire(
        record.id,
        'Credential expired; healthcare marketplace trust badge revoked.',
      );

      return Object.freeze({
        ...base,
        status: 'expired' as const,
        updatedStatus: updated.status,
      });
    } catch (error) {
      return Object.freeze({
        ...base,
        status: 'failed' as const,
        error: this.errorMessage(error),
      });
    }
  }

  private async releaseStaleHold(
    hold: ConsultationSlotHold,
    dryRun: boolean,
  ): Promise<StaleSlotHoldReleaseItem> {
    const base = {
      holdId: hold.id,
      patientId: hold.patientId,
      professionalId: hold.professionalId,
      startsAt: hold.startsAt,
      expiresAt: hold.expiresAt,
      previousStatus: hold.status,
    };

    if (hold.status !== 'held') {
      return Object.freeze({
        ...base,
        status: `already_${hold.status}` as StaleSlotHoldReleaseStatus,
        updatedStatus: hold.status,
      });
    }

    if (dryRun) {
      return Object.freeze({ ...base, status: 'planned' as const });
    }

    try {
      const updated = await this.consultations.releaseSlotHold(
        hold.id,
        'stale_slot_hold_release',
      );
      return Object.freeze({
        ...base,
        status: updated.status === 'released' ? ('released' as const) : (`already_${updated.status}` as StaleSlotHoldReleaseStatus),
        updatedStatus: updated.status,
      });
    } catch (error) {
      return Object.freeze({
        ...base,
        status: 'failed' as const,
        error: this.errorMessage(error),
      });
    }
  }

  private cleanupAvailabilityWindow(
    professionalId: string,
    previousProfessionalStatus: ProfessionalVerificationState,
    window: ProfessionalAvailabilityWindow,
    dryRun: boolean,
  ): AvailabilityCleanupItem {
    const base = {
      professionalId,
      windowId: window.id,
      effectiveUntil: window.effectiveUntil || '',
      previousProfessionalStatus,
    };

    if (dryRun) {
      return Object.freeze({ ...base, status: 'planned' as const });
    }

    try {
      this.professionals.removeAvailabilityWindow(professionalId, window.id);
      return Object.freeze({ ...base, status: 'removed' as const });
    } catch (error) {
      return Object.freeze({
        ...base,
        status: 'failed' as const,
        error: this.errorMessage(error),
      });
    }
  }

  private result<TItem>(
    jobName: string,
    now: Date,
    dryRun: boolean,
    scanned: number,
    items: ReadonlyArray<TItem>,
    affected: (item: TItem) => boolean,
  ): HealthcareMarketplaceOpsJobResult<TItem> {
    const affectedCount = items.filter(affected).length;

    return Object.freeze({
      jobName,
      checkedAt: now.toISOString(),
      dryRun,
      scanned,
      affected: affectedCount,
      skipped: items.length - affectedCount,
      items: Object.freeze([...items]),
    });
  }

  private expiresWithin(record: VerificationRecord, now: Date, horizon: Date): boolean {
    const expiresAt = this.parseDate(record.expiresAt);

    return Boolean(
      expiresAt &&
        expiresAt.getTime() > now.getTime() &&
        expiresAt.getTime() <= horizon.getTime(),
    );
  }

  private isExpired(expiresAt: string | undefined, now: Date): boolean {
    const parsed = this.parseDate(expiresAt);
    return Boolean(parsed && parsed.getTime() <= now.getTime());
  }

  private isStaleHold(hold: ConsultationSlotHold, threshold: Date): boolean {
    const expiresAt = this.parseDate(hold.expiresAt);
    return Boolean(
      expiresAt &&
        expiresAt.getTime() <= threshold.getTime() &&
        (hold.status === 'held' || hold.status === 'expired'),
    );
  }

  private isExpiredWindow(
    window: ProfessionalAvailabilityWindow,
    threshold: Date,
  ): boolean {
    const effectiveUntil = this.parseDate(window.effectiveUntil);
    return Boolean(effectiveUntil && effectiveUntil.getTime() < threshold.getTime());
  }

  private resolveNow(value?: string | Date): Date {
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? new Date() : new Date(value.getTime());
    }

    const parsed = this.parseDate(value);
    return parsed || new Date();
  }

  private parseDate(value?: string): Date | undefined {
    if (!value) {
      return undefined;
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  private addMinutes(date: Date, minutes: number): Date {
    return new Date(date.getTime() + minutes * 60 * 1000);
  }

  private addDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
  }

  private daysUntil(expiresAt: string, now: Date): number {
    const parsed = this.parseDate(expiresAt);

    if (!parsed) {
      return 0;
    }

    return Math.ceil((parsed.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
  }

  private sortByIso(left?: string, right?: string): number {
    return (left || '').localeCompare(right || '');
  }

  private clampInteger(
    value: number | undefined,
    fallback: number,
    min: number,
    max: number,
  ): number {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      return fallback;
    }

    return Math.min(max, Math.max(min, Math.round(number)));
  }

  private limit<TItem>(items: ReadonlyArray<TItem>, limit?: number): ReadonlyArray<TItem> {
    const capped = this.clampInteger(limit, items.length, 1, Math.max(items.length, 1));
    return Object.freeze([...items].slice(0, capped));
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : `${error}`;
  }
}

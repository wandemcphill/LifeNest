import { Injectable, Optional, type OnModuleInit } from "@nestjs/common";
import { randomUUID } from "crypto";
import { AuditService } from "../audit/audit.service";
import { HealthcareMarketplacePersistenceService } from "../healthcare-marketplace/healthcare-marketplace-persistence.service";
import { HealthcareOperationalGovernanceService } from "./healthcare-operational-governance.service";
import type {
  HealthcarePilotConfigurationRecord,
  HealthcarePilotFreezeControl,
  HealthcarePilotFreezeRecord,
  HealthcarePilotMonitoringSnapshot,
  HealthcarePilotOnboardingStatus,
  HealthcarePilotProviderOnboardingRecord,
  HealthcarePilotReviewQueueItem,
  HealthcarePilotReviewQueueType,
} from "./healthcare-pilot-operations.types";

export interface ConfigurePilotInput {
  readonly key?: string;
  readonly pilotEnabled: boolean;
  readonly allowedRegions?: ReadonlyArray<string>;
  readonly providerCap?: number;
  readonly consultationCap?: number;
  readonly escrowPaymentCapCents?: number;
  readonly pharmacyRestrictions?: Readonly<Record<string, unknown>>;
  readonly allowedSpecialties?: ReadonlyArray<string>;
  readonly freezeSwitches?: Readonly<Record<string, unknown>>;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason: string;
  readonly reviewDueAt?: string;
  readonly idempotencyKey?: string;
}

export interface ActivateFreezeInput {
  readonly controlType: HealthcarePilotFreezeControl;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason: string;
  readonly scope?: Readonly<Record<string, unknown>>;
  readonly expiresAt?: string;
  readonly reviewDueAt?: string;
  readonly idempotencyKey?: string;
}

export interface ProviderInviteInput {
  readonly providerId: string;
  readonly inviteCode?: string;
  readonly invitedBy: string;
  readonly allowedRegions?: ReadonlyArray<string>;
  readonly allowedSpecialties?: ReadonlyArray<string>;
  readonly operationalNotes?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
}

export interface ProviderOnboardingTransitionInput {
  readonly reviewerId: string;
  readonly reviewerRole?: string;
  readonly reason: string;
  readonly status?: HealthcarePilotOnboardingStatus;
  readonly activationStage?: string;
  readonly probationVisibility?: string;
  readonly discoveryRollout?: Readonly<Record<string, unknown>>;
  readonly operationalNotes?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
}

export interface PilotMonitoringInput {
  readonly checkedAt?: string;
  readonly unresolvedIncidents?: number;
  readonly staleReleasePendingEscrow?: number;
  readonly trustEscalations?: number;
  readonly suspendedProviders?: number;
  readonly webhookFailures?: number;
  readonly dlqBacklog?: number;
  readonly reconciliationMismatches?: number;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface PilotReviewQueueInput {
  readonly queueType: HealthcarePilotReviewQueueType;
  readonly subjectType: string;
  readonly subjectId: string;
  readonly priority?: HealthcarePilotReviewQueueItem["priority"];
  readonly reason: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly assignedTo?: string;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly dueAt?: string;
  readonly idempotencyKey?: string;
}

@Injectable()
export class HealthcarePilotOperationsService implements OnModuleInit {
  private readonly configurations = new Map<string, HealthcarePilotConfigurationRecord>();
  private readonly freezes = new Map<string, HealthcarePilotFreezeRecord>();
  private readonly onboardings = new Map<string, HealthcarePilotProviderOnboardingRecord>();
  private readonly monitoringSnapshots = new Map<string, HealthcarePilotMonitoringSnapshot>();
  private readonly reviewQueue = new Map<string, HealthcarePilotReviewQueueItem>();
  private readonly pendingPersistence = new Set<Promise<unknown>>();
  private readonly persistenceWarnings: string[] = [];
  private hydrationFailed = false;

  constructor(
    @Optional() private readonly persistence?: HealthcareMarketplacePersistenceService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly governance?: HealthcareOperationalGovernanceService,
  ) {}

  async onModuleInit() {
    await this.hydrateDurableState().catch((error) => {
      this.hydrationFailed = true;
      const message = error instanceof Error ? error.message : String(error);
      this.persistenceWarnings.push(`healthcare_pilot_hydration_failed:${message}`);
    });
  }

  async hydrateDurableState() {
    const [configs, freezes, onboardings, snapshots, reviewItems] = await Promise.all([
      this.persistence?.listHealthcarePilotConfigurations?.() || [],
      this.persistence?.listHealthcarePilotFreezeControls?.() || [],
      this.persistence?.listHealthcarePilotProviderOnboarding?.() || [],
      this.persistence?.listHealthcarePilotMonitoringSnapshots?.() || [],
      this.persistence?.listHealthcarePilotReviewQueueItems?.() || [],
    ]);

    this.configurations.clear();
    this.freezes.clear();
    this.onboardings.clear();
    this.monitoringSnapshots.clear();
    this.reviewQueue.clear();
    for (const config of configs) this.configurations.set(config.key, this.cloneConfiguration(config));
    for (const freeze of freezes) this.freezes.set(freeze.id, this.cloneFreeze(freeze));
    for (const onboarding of onboardings) this.onboardings.set(onboarding.id, this.cloneOnboarding(onboarding));
    for (const snapshot of snapshots) this.monitoringSnapshots.set(snapshot.id, this.cloneMonitoringSnapshot(snapshot));
    for (const item of reviewItems) this.reviewQueue.set(item.id, this.cloneReviewQueueItem(item));
    this.hydrationFailed = false;

    return Object.freeze({
      hydrated: true,
      configurationCount: this.configurations.size,
      freezeCount: this.freezes.size,
      onboardingCount: this.onboardings.size,
      monitoringSnapshotCount: this.monitoringSnapshots.size,
      reviewQueueCount: this.reviewQueue.size,
      warningCount: this.persistenceWarnings.length,
      warnings: Object.freeze([...this.persistenceWarnings]),
    });
  }

  async flushPilotPersistence() {
    const pending = Array.from(this.pendingPersistence);
    await Promise.allSettled(pending);
    return Object.freeze({
      pendingBeforeFlush: pending.length,
      warningCount: this.persistenceWarnings.length,
      warnings: Object.freeze([...this.persistenceWarnings]),
    });
  }

  configurePilot(input: ConfigurePilotInput): HealthcarePilotConfigurationRecord {
    const replay = this.findByIdempotency(this.configurations, input.idempotencyKey);
    if (replay) return this.cloneConfiguration(replay);
    this.requireActorReason(input.actorId, input.reason);
    const key = this.optionalText(input.key, 120) || "controlled_pilot";
    const existing = this.configurations.get(key);
    const now = new Date().toISOString();
    const config = Object.freeze({
      id: existing?.id || this.createId("pilot_config"),
      key,
      pilotEnabled: Boolean(input.pilotEnabled),
      allowedRegions: Object.freeze(this.uniqueText(input.allowedRegions || existing?.allowedRegions || [])),
      providerCap: this.optionalPositiveInteger(input.providerCap ?? existing?.providerCap),
      consultationCap: this.optionalPositiveInteger(input.consultationCap ?? existing?.consultationCap),
      escrowPaymentCapCents: this.optionalPositiveInteger(input.escrowPaymentCapCents ?? existing?.escrowPaymentCapCents),
      pharmacyRestrictions: this.cloneRecord(input.pharmacyRestrictions || existing?.pharmacyRestrictions),
      allowedSpecialties: Object.freeze(this.uniqueText(input.allowedSpecialties || existing?.allowedSpecialties || [])),
      freezeSwitches: this.cloneRecord(input.freezeSwitches || existing?.freezeSwitches),
      actorId: input.actorId,
      actorRole: this.optionalText(input.actorRole, 80),
      reason: input.reason,
      reviewDueAt: this.optionalIso(input.reviewDueAt),
      lineage: this.lineage(existing?.lineage, "pilot_configured", input.actorId, input.reason, now, {
        pilotEnabled: Boolean(input.pilotEnabled),
      }),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180) || existing?.idempotencyKey,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    this.configurations.set(key, config);
    this.trackPersistence(this.persistence?.persistHealthcarePilotConfiguration?.(config), "healthcare_pilot_configuration_persistence_failed");
    this.auditPilot("healthcare_pilot.configured", input.actorId, "healthcare_pilot_configuration", config.id, {
      pilotEnabled: config.pilotEnabled,
      allowedRegions: config.allowedRegions,
      providerCap: config.providerCap,
      consultationCap: config.consultationCap,
    });
    return this.cloneConfiguration(config);
  }

  currentPilotConfiguration(key = "controlled_pilot") {
    const config = this.configurations.get(key);
    return config ? this.cloneConfiguration(config) : undefined;
  }

  activateFreeze(input: ActivateFreezeInput): HealthcarePilotFreezeRecord {
    const replay = this.findByIdempotency(this.freezes, input.idempotencyKey);
    if (replay) return this.cloneFreeze(replay);
    this.requireActorReason(input.actorId, input.reason);
    const now = new Date().toISOString();
    const freeze = Object.freeze({
      id: this.createId("pilot_freeze"),
      controlType: input.controlType,
      active: true,
      actorId: input.actorId,
      actorRole: this.optionalText(input.actorRole, 80),
      reason: input.reason,
      scope: this.cloneRecord(input.scope),
      expiresAt: this.optionalIso(input.expiresAt),
      reviewDueAt: this.optionalIso(input.reviewDueAt),
      lineage: this.lineage(undefined, "freeze_activated", input.actorId, input.reason, now, {
        controlType: input.controlType,
      }),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180),
      createdAt: now,
      updatedAt: now,
    });
    this.freezes.set(freeze.id, freeze);
    this.trackPersistence(this.persistence?.persistHealthcarePilotFreezeControl?.(freeze), "healthcare_pilot_freeze_control_persistence_failed");
    this.auditPilot("healthcare_pilot.freeze.activated", input.actorId, "healthcare_pilot_freeze", freeze.id, {
      controlType: freeze.controlType,
      expiresAt: freeze.expiresAt,
      reviewDueAt: freeze.reviewDueAt,
    });
    return this.cloneFreeze(freeze);
  }

  deactivateFreeze(freezeId: string, input: { readonly actorId: string; readonly reason: string; readonly actorRole?: string; readonly idempotencyKey?: string }): HealthcarePilotFreezeRecord {
    const existing = this.requireFreeze(freezeId);
    const replay = this.findByIdempotency(this.freezes, input.idempotencyKey);
    if (replay) return this.cloneFreeze(replay);
    this.requireActorReason(input.actorId, input.reason);
    const now = new Date().toISOString();
    const updated = Object.freeze({
      ...existing,
      active: false,
      lineage: this.lineage(existing.lineage, "freeze_deactivated", input.actorId, input.reason, now),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180) || existing.idempotencyKey,
      updatedAt: now,
    });
    this.freezes.set(updated.id, updated);
    this.trackPersistence(this.persistence?.persistHealthcarePilotFreezeControl?.(updated), "healthcare_pilot_freeze_control_persistence_failed");
    this.auditPilot("healthcare_pilot.freeze.deactivated", input.actorId, "healthcare_pilot_freeze", updated.id, {
      controlType: updated.controlType,
    });
    return this.cloneFreeze(updated);
  }

  isFrozen(controlType: HealthcarePilotFreezeControl, now = new Date()): boolean {
    if (this.hydrationFailed) return true;
    const configured = this.configurations.get("controlled_pilot")?.freezeSwitches?.[controlType] === true;
    if (configured) return true;
    return Array.from(this.freezes.values()).some(
      (freeze) =>
        freeze.controlType === controlType &&
        freeze.active &&
        !this.isExpired(freeze.expiresAt, now),
    );
  }

  assertNotFrozen(controlType: HealthcarePilotFreezeControl): void {
    if (this.isFrozen(controlType)) {
      throw new Error(`Pilot freeze active: ${controlType}`);
    }
  }

  inviteProvider(input: ProviderInviteInput): HealthcarePilotProviderOnboardingRecord {
    const replay = this.findByIdempotency(this.onboardings, input.idempotencyKey);
    if (replay) return this.cloneOnboarding(replay);
    this.requireActorReason(input.invitedBy, "pilot_provider_invite");
    this.assertNotFrozen("disable_new_onboarding");
    const now = new Date().toISOString();
    const onboarding = Object.freeze({
      id: this.createId("pilot_onboarding"),
      providerId: this.requiredText(input.providerId, "providerId"),
      inviteCode: this.optionalText(input.inviteCode, 120) || this.createId("pilot_invite"),
      invitedBy: input.invitedBy,
      status: "invited" as const,
      activationStage: "invite_only",
      probationVisibility: "hidden",
      allowedRegions: Object.freeze(this.uniqueText(input.allowedRegions || [])),
      allowedSpecialties: Object.freeze(this.uniqueText(input.allowedSpecialties || [])),
      operationalNotes: this.cloneRecord(input.operationalNotes),
      discoveryRollout: Object.freeze({ mode: "manual_review_required" }),
      lineage: this.lineage(undefined, "provider_invited", input.invitedBy, "invite_only_onboarding", now),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180),
      createdAt: now,
      updatedAt: now,
    });
    this.onboardings.set(onboarding.id, onboarding);
    this.trackPersistence(this.persistence?.persistHealthcarePilotProviderOnboarding?.(onboarding), "healthcare_pilot_provider_onboarding_persistence_failed");
    return this.cloneOnboarding(onboarding);
  }

  transitionProviderOnboarding(onboardingId: string, input: ProviderOnboardingTransitionInput): HealthcarePilotProviderOnboardingRecord {
    const existing = this.requireOnboarding(onboardingId);
    const replay = this.findByIdempotency(this.onboardings, input.idempotencyKey);
    if (replay) return this.cloneOnboarding(replay);
    this.requireActorReason(input.reviewerId, input.reason);
    const now = new Date().toISOString();
    const status = input.status || "manual_review";
    const updated = Object.freeze({
      ...existing,
      reviewerId: input.reviewerId,
      status,
      activationStage: this.optionalText(input.activationStage, 120) || this.stageForStatus(status),
      probationVisibility: this.optionalText(input.probationVisibility, 120) || existing.probationVisibility,
      operationalNotes: this.mergeRecord(existing.operationalNotes, input.operationalNotes),
      discoveryRollout: this.mergeRecord(existing.discoveryRollout, input.discoveryRollout),
      lineage: this.lineage(existing.lineage, `provider_onboarding_${status}`, input.reviewerId, input.reason, now),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180) || existing.idempotencyKey,
      updatedAt: now,
    });
    this.onboardings.set(updated.id, updated);
    this.trackPersistence(this.persistence?.persistHealthcarePilotProviderOnboarding?.(updated), "healthcare_pilot_provider_onboarding_persistence_failed");
    this.auditPilot("healthcare_pilot.provider_onboarding.transitioned", input.reviewerId, "healthcare_pilot_provider_onboarding", updated.id, {
      providerId: updated.providerId,
      status: updated.status,
      activationStage: updated.activationStage,
      probationVisibility: updated.probationVisibility,
    });
    return this.cloneOnboarding(updated);
  }

  recordMonitoringSnapshot(input: PilotMonitoringInput = {}): HealthcarePilotMonitoringSnapshot {
    const checkedAt = this.optionalIso(input.checkedAt) || new Date().toISOString();
    const unresolvedIncidents =
      input.unresolvedIncidents ??
      this.governance?.listIncidents?.().filter((incident) => incident.status !== "closed").length ??
      0;
    const trustEscalations =
      input.trustEscalations ??
      this.governance?.listEscalations?.().filter((item) => item.status !== "closed" && item.status !== "resolved").length ??
      0;
    const suspendedProviders =
      input.suspendedProviders ??
      this.governance?.listSuspensions?.().filter((item) => item.subjectType === "provider" && item.status === "active").length ??
      0;
    const metrics = {
      unresolvedIncidents,
      staleReleasePendingEscrow: this.count(input.staleReleasePendingEscrow),
      trustEscalations,
      suspendedProviders,
      webhookFailures: this.count(input.webhookFailures),
      dlqBacklog: this.count(input.dlqBacklog),
      reconciliationMismatches: this.count(input.reconciliationMismatches),
    };
    const status =
      Object.values(metrics).some((value) => value > 0)
        ? Object.values(metrics).some((value) => value > 5)
          ? "red"
          : "amber"
        : "green";
    const snapshot = Object.freeze({
      id: this.createId("pilot_monitoring"),
      checkedAt,
      status,
      ...metrics,
      metadata: this.cloneRecord(input.metadata),
      createdAt: new Date().toISOString(),
    });
    this.monitoringSnapshots.set(snapshot.id, snapshot);
    this.trackPersistence(this.persistence?.persistHealthcarePilotMonitoringSnapshot?.(snapshot), "healthcare_pilot_monitoring_snapshot_persistence_failed");
    return this.cloneMonitoringSnapshot(snapshot);
  }

  enqueueReview(input: PilotReviewQueueInput): HealthcarePilotReviewQueueItem {
    const replay = this.findByIdempotency(this.reviewQueue, input.idempotencyKey);
    if (replay) return this.cloneReviewQueueItem(replay);
    this.requireActorReason(input.actorId, input.reason);
    const now = new Date().toISOString();
    const item = Object.freeze({
      id: this.createId("pilot_review_queue"),
      queueType: input.queueType,
      subjectType: this.requiredText(input.subjectType, "subjectType"),
      subjectId: this.requiredText(input.subjectId, "subjectId"),
      priority: input.priority || "normal",
      status: input.assignedTo ? ("assigned" as const) : ("open" as const),
      reason: input.reason,
      actorId: input.actorId,
      actorRole: this.optionalText(input.actorRole, 80),
      assignedTo: this.optionalText(input.assignedTo, 180),
      evidence: this.cloneRecord(input.evidence),
      dueAt: this.optionalIso(input.dueAt),
      lineage: this.lineage(undefined, "review_queued", input.actorId, input.reason, now, {
        queueType: input.queueType,
      }),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180),
      createdAt: now,
      updatedAt: now,
    });
    this.reviewQueue.set(item.id, item);
    this.trackPersistence(this.persistence?.persistHealthcarePilotReviewQueueItem?.(item), "healthcare_pilot_review_queue_item_persistence_failed");
    return this.cloneReviewQueueItem(item);
  }

  transitionReviewQueueItem(
    itemId: string,
    input: {
      readonly actorId: string;
      readonly reason: string;
      readonly status: HealthcarePilotReviewQueueItem["status"];
      readonly assignedTo?: string;
      readonly idempotencyKey?: string;
    },
  ): HealthcarePilotReviewQueueItem {
    const existing = this.requireReviewQueueItem(itemId);
    const replay = this.findByIdempotency(this.reviewQueue, input.idempotencyKey);
    if (replay) return this.cloneReviewQueueItem(replay);
    this.requireActorReason(input.actorId, input.reason);
    const now = new Date().toISOString();
    const updated = Object.freeze({
      ...existing,
      status: input.status,
      assignedTo: this.optionalText(input.assignedTo, 180) || existing.assignedTo,
      lineage: this.lineage(existing.lineage, `review_${input.status}`, input.actorId, input.reason, now),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180) || existing.idempotencyKey,
      updatedAt: now,
    });
    this.reviewQueue.set(updated.id, updated);
    this.trackPersistence(this.persistence?.persistHealthcarePilotReviewQueueItem?.(updated), "healthcare_pilot_review_queue_item_persistence_failed");
    return this.cloneReviewQueueItem(updated);
  }

  listFreezeControls() {
    return Object.freeze(Array.from(this.freezes.values()).map((item) => this.cloneFreeze(item)));
  }

  listProviderOnboarding() {
    return Object.freeze(Array.from(this.onboardings.values()).map((item) => this.cloneOnboarding(item)));
  }

  listMonitoringSnapshots() {
    return Object.freeze(Array.from(this.monitoringSnapshots.values()).map((item) => this.cloneMonitoringSnapshot(item)));
  }

  listReviewQueueItems() {
    return Object.freeze(Array.from(this.reviewQueue.values()).map((item) => this.cloneReviewQueueItem(item)));
  }

  private requireFreeze(id: string) {
    const freeze = this.freezes.get(id);
    if (!freeze) throw new Error("Pilot freeze control not found");
    return freeze;
  }

  private requireOnboarding(id: string) {
    const onboarding = this.onboardings.get(id);
    if (!onboarding) throw new Error("Pilot provider onboarding not found");
    return onboarding;
  }

  private requireReviewQueueItem(id: string) {
    const item = this.reviewQueue.get(id);
    if (!item) throw new Error("Pilot review queue item not found");
    return item;
  }

  private findByIdempotency<T extends { readonly idempotencyKey?: string }>(records: Map<string, T>, idempotencyKey?: string): T | undefined {
    const key = this.optionalText(idempotencyKey, 180);
    if (!key) return undefined;
    return Array.from(records.values()).find((record) => record.idempotencyKey === key);
  }

  private requireActorReason(actorId: string | undefined, reason: string | undefined) {
    if (!this.optionalText(actorId, 180) || !this.optionalText(reason, 1000)) {
      throw new Error("Pilot operations require actor attribution and operational reason");
    }
  }

  private stageForStatus(status: HealthcarePilotOnboardingStatus): string {
    if (status === "approved") return "manual_approval_complete";
    if (status === "staged_activation") return "probation";
    if (status === "active") return "controlled_active";
    return status;
  }

  private count(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) && value > 0
      ? Math.floor(value)
      : 0;
  }

  private isExpired(value: string | undefined, now: Date): boolean {
    if (!value) return false;
    const time = new Date(value).getTime();
    return Number.isFinite(time) && time <= now.getTime();
  }

  private auditPilot(action: string, actorId: string, entityType: string, entityId: string, metadata?: Record<string, unknown>) {
    this.audit?.log({ actorId, action, entityType, entityId, metadata });
  }

  private trackPersistence(persistence: Promise<unknown> | undefined, warning: string): void {
    if (!persistence) return;
    let tracked: Promise<unknown>;
    tracked = persistence
      .catch((error) => {
        const reason = error instanceof Error && error.message ? `${warning}:${error.message}` : warning;
        this.persistenceWarnings.push(reason);
      })
      .finally(() => this.pendingPersistence.delete(tracked));
    this.pendingPersistence.add(tracked);
  }

  private lineage(existing: Readonly<Record<string, unknown>> | undefined, action: string, actorId: string | undefined, reason: string | undefined, at: string, metadata?: Readonly<Record<string, unknown>>) {
    const prior = Array.isArray(existing?.events) ? (existing?.events as ReadonlyArray<unknown>) : [];
    return Object.freeze({
      ...(this.cloneRecord(existing) || {}),
      events: Object.freeze([
        ...prior,
        Object.freeze({ action, actorId, reason, at, metadata: this.cloneRecord(metadata) }),
      ]),
    });
  }

  private mergeRecord(existing?: Readonly<Record<string, unknown>>, incoming?: Readonly<Record<string, unknown>>) {
    if (!incoming) return this.cloneRecord(existing);
    return Object.freeze({ ...(existing || {}), ...incoming });
  }

  private optionalIso(value?: string): string | undefined {
    if (!value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }

  private optionalPositiveInteger(value: unknown): number | undefined {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : undefined;
  }

  private uniqueText(values: ReadonlyArray<string>) {
    return [...new Set(values.map((value) => this.optionalText(value, 120)).filter(Boolean) as string[])];
  }

  private requiredText(value: unknown, field: string): string {
    const text = this.optionalText(value, 1000);
    if (!text) throw new Error(`${field} is required`);
    return text;
  }

  private optionalText(value: unknown, max = 500): string | undefined {
    if (typeof value !== "string") return undefined;
    const text = value.trim();
    return text ? text.slice(0, max) : undefined;
  }

  private cloneRecord<T extends Readonly<Record<string, unknown>> | undefined>(value: T): T {
    if (!value) return undefined as T;
    return Object.freeze(JSON.parse(JSON.stringify(value))) as T;
  }

  private cloneConfiguration(config: HealthcarePilotConfigurationRecord): HealthcarePilotConfigurationRecord {
    return Object.freeze({
      ...config,
      allowedRegions: Object.freeze([...config.allowedRegions]),
      pharmacyRestrictions: this.cloneRecord(config.pharmacyRestrictions),
      allowedSpecialties: Object.freeze([...config.allowedSpecialties]),
      freezeSwitches: this.cloneRecord(config.freezeSwitches),
      lineage: this.cloneRecord(config.lineage),
    });
  }

  private cloneFreeze(freeze: HealthcarePilotFreezeRecord): HealthcarePilotFreezeRecord {
    return Object.freeze({ ...freeze, scope: this.cloneRecord(freeze.scope), lineage: this.cloneRecord(freeze.lineage) });
  }

  private cloneOnboarding(onboarding: HealthcarePilotProviderOnboardingRecord): HealthcarePilotProviderOnboardingRecord {
    return Object.freeze({
      ...onboarding,
      allowedRegions: Object.freeze([...onboarding.allowedRegions]),
      allowedSpecialties: Object.freeze([...onboarding.allowedSpecialties]),
      operationalNotes: this.cloneRecord(onboarding.operationalNotes),
      discoveryRollout: this.cloneRecord(onboarding.discoveryRollout),
      lineage: this.cloneRecord(onboarding.lineage),
    });
  }

  private cloneMonitoringSnapshot(snapshot: HealthcarePilotMonitoringSnapshot): HealthcarePilotMonitoringSnapshot {
    return Object.freeze({ ...snapshot, metadata: this.cloneRecord(snapshot.metadata) });
  }

  private cloneReviewQueueItem(item: HealthcarePilotReviewQueueItem): HealthcarePilotReviewQueueItem {
    return Object.freeze({ ...item, evidence: this.cloneRecord(item.evidence), lineage: this.cloneRecord(item.lineage) });
  }

  private createId(prefix: string): string {
    return `${prefix}_${randomUUID()}`;
  }
}

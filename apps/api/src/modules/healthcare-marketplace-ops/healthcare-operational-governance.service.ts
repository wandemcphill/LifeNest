import { Injectable, Optional } from "@nestjs/common";
import { randomUUID } from "crypto";
import { AuditService } from "../audit/audit.service";
import { HealthcareMarketplacePersistenceService } from "../healthcare-marketplace/healthcare-marketplace-persistence.service";
import type {
  HealthcareDiscoveryGovernancePolicy,
  HealthcareDiscoveryVisibilityState,
  HealthcareGovernanceSeverity,
  HealthcareOperationalEscalationRecord,
  HealthcareOperationalIncidentRecord,
  HealthcareOperationalReviewRecord,
  HealthcareOperationalSuspensionRecord,
  HealthcareReviewerAccessEvent,
} from "./healthcare-operational-governance.types";

export interface HealthcareReviewerAccessInput {
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly action: string;
  readonly reason?: string;
  readonly subjectType?: string;
  readonly subjectId?: string;
  readonly source?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
}

export interface HealthcareOperationalReviewInput {
  readonly subjectType: string;
  readonly subjectId: string;
  readonly reviewerId: string;
  readonly reviewerRole?: string;
  readonly reviewType: string;
  readonly decision: string;
  readonly reason: string;
  readonly evidenceReviewed?: Readonly<Record<string, unknown>>;
  readonly previousStatus?: string;
  readonly nextStatus?: string;
  readonly escalationId?: string;
  readonly overrideLineage?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
}

export interface HealthcareOperationalSuspensionInput {
  readonly subjectType: string;
  readonly subjectId: string;
  readonly suspensionType?: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason: string;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly discoveryState?: HealthcareDiscoveryVisibilityState;
  readonly activeUntil?: string;
  readonly idempotencyKey?: string;
}

export interface HealthcareOperationalEscalationInput {
  readonly escalationType: string;
  readonly severity?: HealthcareGovernanceSeverity;
  readonly subjectType?: string;
  readonly subjectId?: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason: string;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly linkedEntities?: Readonly<Record<string, unknown>>;
  readonly assignedTo?: string;
  readonly idempotencyKey?: string;
}

export interface HealthcareOperationalIncidentInput {
  readonly incidentType: string;
  readonly severity?: HealthcareGovernanceSeverity;
  readonly title: string;
  readonly description?: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly assignedTo?: string;
  readonly linkedEntities?: Readonly<Record<string, unknown>>;
  readonly escrowReference?: string;
  readonly paymentReference?: string;
  readonly moderationCaseId?: string;
  readonly consultationId?: string;
  readonly pharmacyId?: string;
  readonly providerId?: string;
  readonly idempotencyKey?: string;
}

export interface HealthcareDiscoveryGovernanceInput {
  readonly subjectType: string;
  readonly subjectId: string;
  readonly visibilityState: HealthcareDiscoveryVisibilityState;
  readonly reason: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly activeUntil?: string;
  readonly policy?: Readonly<Record<string, unknown>>;
  readonly source?: string;
  readonly idempotencyKey?: string;
}

@Injectable()
export class HealthcareOperationalGovernanceService {
  private readonly accessEvents = new Map<string, HealthcareReviewerAccessEvent>();
  private readonly reviews = new Map<string, HealthcareOperationalReviewRecord>();
  private readonly suspensions = new Map<string, HealthcareOperationalSuspensionRecord>();
  private readonly escalations = new Map<string, HealthcareOperationalEscalationRecord>();
  private readonly incidents = new Map<string, HealthcareOperationalIncidentRecord>();
  private readonly discoveryPolicies = new Map<string, HealthcareDiscoveryGovernancePolicy>();
  private readonly pendingPersistence = new Set<Promise<unknown>>();
  private readonly persistenceWarnings: string[] = [];

  constructor(
    @Optional()
    private readonly persistence?: HealthcareMarketplacePersistenceService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async hydrateDurableState() {
    const [
      accessEvents,
      reviews,
      suspensions,
      escalations,
      incidents,
      discoveryPolicies,
    ] = await Promise.all([
      this.persistence?.listHealthcareReviewerAccessEvents?.() || [],
      this.persistence?.listHealthcareOperationalReviews?.() || [],
      this.persistence?.listHealthcareOperationalSuspensions?.() || [],
      this.persistence?.listHealthcareOperationalEscalations?.() || [],
      this.persistence?.listHealthcareOperationalIncidents?.() || [],
      this.persistence?.listHealthcareDiscoveryGovernance?.() || [],
    ]);

    this.accessEvents.clear();
    this.reviews.clear();
    this.suspensions.clear();
    this.escalations.clear();
    this.incidents.clear();
    this.discoveryPolicies.clear();

    for (const event of accessEvents) this.accessEvents.set(event.id, this.cloneAccessEvent(event));
    for (const review of reviews) this.reviews.set(review.id, this.cloneReview(review));
    for (const suspension of suspensions) this.suspensions.set(suspension.id, this.cloneSuspension(suspension));
    for (const escalation of escalations) this.escalations.set(escalation.id, this.cloneEscalation(escalation));
    for (const incident of incidents) this.incidents.set(incident.id, this.cloneIncident(incident));
    for (const policy of discoveryPolicies) {
      this.discoveryPolicies.set(this.discoveryKey(policy.subjectType, policy.subjectId), this.cloneDiscoveryPolicy(policy));
    }

    return Object.freeze({
      hydrated: true,
      accessEventCount: this.accessEvents.size,
      reviewCount: this.reviews.size,
      suspensionCount: this.suspensions.size,
      escalationCount: this.escalations.size,
      incidentCount: this.incidents.size,
      discoveryPolicyCount: this.discoveryPolicies.size,
      warningCount: this.persistenceWarnings.length,
      warnings: Object.freeze([...this.persistenceWarnings]),
    });
  }

  async flushGovernancePersistence() {
    const pending = Array.from(this.pendingPersistence);
    await Promise.allSettled(pending);
    return Object.freeze({
      pendingBeforeFlush: pending.length,
      warningCount: this.persistenceWarnings.length,
      warnings: Object.freeze([...this.persistenceWarnings]),
    });
  }

  requireReviewerAccess(input: HealthcareReviewerAccessInput): HealthcareReviewerAccessEvent {
    if (!input.actorId || !this.optionalText(input.reason)) {
      const denied = this.recordReviewerAccess(input, "denied");
      this.auditGovernance("healthcare.reviewer_access.denied", denied.actorId, "reviewer_access", denied.id, {
        action: denied.action,
        subjectType: denied.subjectType,
        subjectId: denied.subjectId,
        reasonPresent: Boolean(denied.reason),
      });
      throw new Error("Operational reviewer access requires actor attribution and operational reason");
    }

    return this.recordReviewerAccess(input, "allowed");
  }

  recordReviewerAccess(
    input: HealthcareReviewerAccessInput,
    outcome: "allowed" | "denied" = "allowed",
  ): HealthcareReviewerAccessEvent {
    const existing = this.findByIdempotency(this.accessEvents, input.idempotencyKey);
    if (existing) {
      return this.cloneAccessEvent(existing);
    }

    const event = Object.freeze({
      id: this.createId("reviewer_access"),
      actorId: this.optionalText(input.actorId, 180),
      actorRole: this.optionalText(input.actorRole, 80),
      action: this.requiredText(input.action, "action"),
      outcome,
      reason: this.optionalText(input.reason, 1000),
      subjectType: this.optionalText(input.subjectType, 80),
      subjectId: this.optionalText(input.subjectId, 180),
      source: this.optionalText(input.source, 160) || "healthcare_operational_governance",
      metadata: this.cloneRecord(input.metadata),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180),
      createdAt: new Date().toISOString(),
    });

    this.accessEvents.set(event.id, event);
    this.trackPersistence(
      this.persistence?.persistHealthcareReviewerAccessEvent?.(event),
      "healthcare_reviewer_access_event_persistence_failed",
    );
    return this.cloneAccessEvent(event);
  }

  recordOperationalReview(input: HealthcareOperationalReviewInput): HealthcareOperationalReviewRecord {
    const existing = this.findByIdempotency(this.reviews, input.idempotencyKey);
    if (existing) {
      return this.cloneReview(existing);
    }

    this.requireReviewerAccess({
      actorId: input.reviewerId,
      actorRole: input.reviewerRole,
      action: `healthcare_review.${input.reviewType}`,
      reason: input.reason,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      source: "healthcare_operational_review",
      idempotencyKey: input.idempotencyKey ? `access:${input.idempotencyKey}` : undefined,
    });

    const now = new Date().toISOString();
    const review = Object.freeze({
      id: this.createId("healthcare_review"),
      subjectType: this.requiredText(input.subjectType, "subjectType"),
      subjectId: this.requiredText(input.subjectId, "subjectId"),
      reviewerId: this.requiredText(input.reviewerId, "reviewerId"),
      reviewerRole: this.optionalText(input.reviewerRole, 80),
      reviewType: this.requiredText(input.reviewType, "reviewType"),
      decision: this.requiredText(input.decision, "decision"),
      reason: this.requiredText(input.reason, "reason"),
      evidenceReviewed: this.cloneRecord(input.evidenceReviewed),
      previousStatus: this.optionalText(input.previousStatus, 80),
      nextStatus: this.optionalText(input.nextStatus, 80),
      escalationId: this.optionalText(input.escalationId, 180),
      overrideLineage: this.cloneRecord(input.overrideLineage),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180),
      createdAt: now,
      updatedAt: now,
    });

    this.reviews.set(review.id, review);
    this.trackPersistence(
      this.persistence?.persistHealthcareOperationalReview?.(review),
      "healthcare_operational_review_persistence_failed",
    );
    this.auditGovernance("healthcare.operational_review.recorded", review.reviewerId, "healthcare_operational_review", review.id, {
      subjectType: review.subjectType,
      subjectId: review.subjectId,
      reviewType: review.reviewType,
      decision: review.decision,
    });

    return this.cloneReview(review);
  }

  createSuspension(input: HealthcareOperationalSuspensionInput): HealthcareOperationalSuspensionRecord {
    const existing = this.findByIdempotency(this.suspensions, input.idempotencyKey);
    if (existing) {
      return this.cloneSuspension(existing);
    }

    this.requireReviewerAccess({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: `healthcare_suspension.${input.suspensionType || input.subjectType}`,
      reason: input.reason,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      source: "healthcare_operational_suspension",
      idempotencyKey: input.idempotencyKey ? `access:${input.idempotencyKey}` : undefined,
    });

    const now = new Date().toISOString();
    const discoveryState =
      input.discoveryState ||
      (input.suspensionType === "temporary_hold" ? "temporarily_suppressed" : "emergency_hidden");
    const suspension = Object.freeze({
      id: this.createId("healthcare_suspension"),
      subjectType: this.requiredText(input.subjectType, "subjectType"),
      subjectId: this.requiredText(input.subjectId, "subjectId"),
      suspensionType:
        this.optionalText(input.suspensionType, 100) ||
        `${input.subjectType}_suspension`,
      status: "active" as const,
      actorId: this.requiredText(input.actorId, "actorId"),
      actorRole: this.optionalText(input.actorRole, 80),
      reason: this.requiredText(input.reason, "reason"),
      evidence: this.cloneRecord(input.evidence),
      discoveryState,
      activeFrom: now,
      activeUntil: this.optionalIso(input.activeUntil),
      appealState: "none" as const,
      lineage: this.lineage(undefined, "suspension_created", input.actorId, input.reason, now),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180),
      createdAt: now,
      updatedAt: now,
    });

    this.suspensions.set(suspension.id, suspension);
    this.trackPersistence(
      this.persistence?.persistHealthcareOperationalSuspension?.(suspension),
      "healthcare_operational_suspension_persistence_failed",
    );
    this.setDiscoveryGovernance({
      subjectType: suspension.subjectType,
      subjectId: suspension.subjectId,
      visibilityState: suspension.discoveryState,
      reason: suspension.reason,
      actorId: suspension.actorId,
      actorRole: suspension.actorRole,
      activeUntil: suspension.activeUntil,
      policy: {
        suspensionId: suspension.id,
        suspensionType: suspension.suspensionType,
      },
      source: "healthcare_operational_suspension",
      idempotencyKey: `discovery:${suspension.id}`,
    });
    this.auditGovernance("healthcare.suspension.created", suspension.actorId, "healthcare_operational_suspension", suspension.id, {
      subjectType: suspension.subjectType,
      subjectId: suspension.subjectId,
      suspensionType: suspension.suspensionType,
      discoveryState: suspension.discoveryState,
    });

    return this.cloneSuspension(suspension);
  }

  reviewSuspensionAppeal(
    suspensionId: string,
    input: {
      readonly actorId: string;
      readonly actorRole?: string;
      readonly reason: string;
      readonly accepted: boolean;
      readonly evidence?: Readonly<Record<string, unknown>>;
      readonly idempotencyKey?: string;
    },
  ): HealthcareOperationalSuspensionRecord {
    const existing = this.requireSuspension(suspensionId);
    const existingReplay = this.findByIdempotency(this.suspensions, input.idempotencyKey);
    if (existingReplay) return this.cloneSuspension(existingReplay);
    this.requireReviewerAccess({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: "healthcare_suspension.appeal_review",
      reason: input.reason,
      subjectType: existing.subjectType,
      subjectId: existing.subjectId,
      source: "healthcare_operational_suspension",
      idempotencyKey: input.idempotencyKey ? `access:${input.idempotencyKey}` : undefined,
    });

    const now = new Date().toISOString();
    const updated = Object.freeze({
      ...existing,
      status: input.accepted ? ("reinstatement_review" as const) : ("appeal_rejected" as const),
      appealState: input.accepted ? ("accepted" as const) : ("rejected" as const),
      evidence: this.mergeRecord(existing.evidence, input.evidence),
      lineage: this.lineage(existing.lineage, "appeal_reviewed", input.actorId, input.reason, now, {
        accepted: input.accepted,
      }),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180) || existing.idempotencyKey,
      updatedAt: now,
    });
    this.suspensions.set(updated.id, updated);
    this.trackPersistence(this.persistence?.persistHealthcareOperationalSuspension?.(updated), "healthcare_operational_suspension_persistence_failed");
    return this.cloneSuspension(updated);
  }

  reinstateSuspension(
    suspensionId: string,
    input: {
      readonly actorId: string;
      readonly actorRole?: string;
      readonly reason: string;
      readonly evidence?: Readonly<Record<string, unknown>>;
      readonly idempotencyKey?: string;
    },
  ): HealthcareOperationalSuspensionRecord {
    const existing = this.requireSuspension(suspensionId);
    const existingReplay = this.findByIdempotency(this.suspensions, input.idempotencyKey);
    if (existingReplay) return this.cloneSuspension(existingReplay);
    this.requireReviewerAccess({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: "healthcare_suspension.reinstatement",
      reason: input.reason,
      subjectType: existing.subjectType,
      subjectId: existing.subjectId,
      source: "healthcare_operational_suspension",
      idempotencyKey: input.idempotencyKey ? `access:${input.idempotencyKey}` : undefined,
    });

    const now = new Date().toISOString();
    const updated = Object.freeze({
      ...existing,
      status: "reinstated" as const,
      discoveryState: "visible" as const,
      evidence: this.mergeRecord(existing.evidence, input.evidence),
      reinstatementReviewedAt: now,
      reinstatedBy: input.actorId,
      lineage: this.lineage(existing.lineage, "reinstated", input.actorId, input.reason, now),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180) || existing.idempotencyKey,
      updatedAt: now,
    });
    this.suspensions.set(updated.id, updated);
    this.trackPersistence(this.persistence?.persistHealthcareOperationalSuspension?.(updated), "healthcare_operational_suspension_persistence_failed");
    this.setDiscoveryGovernance({
      subjectType: updated.subjectType,
      subjectId: updated.subjectId,
      visibilityState: "visible",
      reason: input.reason,
      actorId: input.actorId,
      actorRole: input.actorRole,
      policy: { suspensionId },
      source: "healthcare_operational_reinstatement",
      idempotencyKey: `discovery:reinstated:${updated.id}:${now}`,
    });
    this.auditGovernance("healthcare.suspension.reinstated", input.actorId, "healthcare_operational_suspension", updated.id, {
      subjectType: updated.subjectType,
      subjectId: updated.subjectId,
    });
    return this.cloneSuspension(updated);
  }

  createEscalation(input: HealthcareOperationalEscalationInput): HealthcareOperationalEscalationRecord {
    const existing = this.findByIdempotency(this.escalations, input.idempotencyKey);
    if (existing) return this.cloneEscalation(existing);
    this.requireReviewerAccess({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: `healthcare_escalation.${input.escalationType}`,
      reason: input.reason,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      source: "healthcare_operational_escalation",
      idempotencyKey: input.idempotencyKey ? `access:${input.idempotencyKey}` : undefined,
    });
    const now = new Date().toISOString();
    const escalation = Object.freeze({
      id: this.createId("healthcare_escalation"),
      escalationType: this.requiredText(input.escalationType, "escalationType"),
      severity: input.severity || "medium",
      status: input.assignedTo ? ("assigned" as const) : ("open" as const),
      subjectType: this.optionalText(input.subjectType, 80),
      subjectId: this.optionalText(input.subjectId, 180),
      actorId: this.requiredText(input.actorId, "actorId"),
      actorRole: this.optionalText(input.actorRole, 80),
      reason: this.requiredText(input.reason, "reason"),
      evidence: this.cloneRecord(input.evidence),
      linkedEntities: this.cloneRecord(input.linkedEntities),
      assignedTo: this.optionalText(input.assignedTo, 180),
      lineage: this.lineage(undefined, "escalation_created", input.actorId, input.reason, now),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180),
      createdAt: now,
      updatedAt: now,
    });
    this.escalations.set(escalation.id, escalation);
    this.trackPersistence(this.persistence?.persistHealthcareOperationalEscalation?.(escalation), "healthcare_operational_escalation_persistence_failed");
    return this.cloneEscalation(escalation);
  }

  createIncident(input: HealthcareOperationalIncidentInput): HealthcareOperationalIncidentRecord {
    const existing = this.findByIdempotency(this.incidents, input.idempotencyKey);
    if (existing) return this.cloneIncident(existing);
    this.requireReviewerAccess({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: `healthcare_incident.${input.incidentType}`,
      reason: input.description || input.title,
      source: "healthcare_operational_incident",
      idempotencyKey: input.idempotencyKey ? `access:${input.idempotencyKey}` : undefined,
    });
    const now = new Date().toISOString();
    const incident = Object.freeze({
      id: this.createId("healthcare_incident"),
      incidentType: this.requiredText(input.incidentType, "incidentType"),
      severity: input.severity || "medium",
      status: input.assignedTo ? ("assigned" as const) : ("open" as const),
      title: this.requiredText(input.title, "title"),
      description: this.optionalText(input.description, 2000),
      actorId: this.requiredText(input.actorId, "actorId"),
      actorRole: this.optionalText(input.actorRole, 80),
      assignedTo: this.optionalText(input.assignedTo, 180),
      linkedEntities: this.cloneRecord(input.linkedEntities),
      escrowReference: this.optionalText(input.escrowReference, 180),
      paymentReference: this.optionalText(input.paymentReference, 180),
      moderationCaseId: this.optionalText(input.moderationCaseId, 180),
      consultationId: this.optionalText(input.consultationId, 180),
      pharmacyId: this.optionalText(input.pharmacyId, 180),
      providerId: this.optionalText(input.providerId, 180),
      lineage: this.lineage(undefined, "incident_created", input.actorId, input.title, now),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180),
      createdAt: now,
      updatedAt: now,
    });
    this.incidents.set(incident.id, incident);
    this.trackPersistence(this.persistence?.persistHealthcareOperationalIncident?.(incident), "healthcare_operational_incident_persistence_failed");
    return this.cloneIncident(incident);
  }

  closeIncident(
    incidentId: string,
    input: {
      readonly actorId: string;
      readonly actorRole?: string;
      readonly reason: string;
      readonly postmortem?: Readonly<Record<string, unknown>>;
      readonly idempotencyKey?: string;
    },
  ): HealthcareOperationalIncidentRecord {
    const existing = this.requireIncident(incidentId);
    const replay = this.findByIdempotency(this.incidents, input.idempotencyKey);
    if (replay) return this.cloneIncident(replay);
    this.requireReviewerAccess({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: "healthcare_incident.close",
      reason: input.reason,
      source: "healthcare_operational_incident",
      idempotencyKey: input.idempotencyKey ? `access:${input.idempotencyKey}` : undefined,
    });
    const now = new Date().toISOString();
    const updated = Object.freeze({
      ...existing,
      status: "closed" as const,
      postmortem: this.cloneRecord(input.postmortem),
      lineage: this.lineage(existing.lineage, "incident_closed", input.actorId, input.reason, now),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180) || existing.idempotencyKey,
      closedAt: now,
      updatedAt: now,
    });
    this.incidents.set(updated.id, updated);
    this.trackPersistence(this.persistence?.persistHealthcareOperationalIncident?.(updated), "healthcare_operational_incident_persistence_failed");
    return this.cloneIncident(updated);
  }

  setDiscoveryGovernance(input: HealthcareDiscoveryGovernanceInput): HealthcareDiscoveryGovernancePolicy {
    const replay = this.findByIdempotency(this.discoveryPolicies, input.idempotencyKey);
    if (replay) return this.cloneDiscoveryPolicy(replay);
    this.requireReviewerAccess({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: `healthcare_discovery.${input.visibilityState}`,
      reason: input.reason,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      source: input.source || "healthcare_discovery_governance",
      idempotencyKey: input.idempotencyKey ? `access:${input.idempotencyKey}` : undefined,
    });

    const key = this.discoveryKey(input.subjectType, input.subjectId);
    const existing = this.discoveryPolicies.get(key);
    const now = new Date().toISOString();
    const policy = Object.freeze({
      id: existing?.id || this.createId("discovery_governance"),
      subjectType: this.requiredText(input.subjectType, "subjectType"),
      subjectId: this.requiredText(input.subjectId, "subjectId"),
      visibilityState: input.visibilityState,
      reason: this.requiredText(input.reason, "reason"),
      actorId: this.requiredText(input.actorId, "actorId"),
      actorRole: this.optionalText(input.actorRole, 80),
      activeFrom: existing?.activeFrom || now,
      activeUntil: this.optionalIso(input.activeUntil),
      policy: this.cloneRecord(input.policy),
      source: this.optionalText(input.source, 160) || "healthcare_discovery_governance",
      lineage: this.lineage(existing?.lineage, "discovery_governance_updated", input.actorId, input.reason, now, {
        previousVisibilityState: existing?.visibilityState,
        visibilityState: input.visibilityState,
      }),
      idempotencyKey: this.optionalText(input.idempotencyKey, 180) || existing?.idempotencyKey,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    this.discoveryPolicies.set(key, policy);
    this.trackPersistence(this.persistence?.persistHealthcareDiscoveryGovernance?.(policy), "healthcare_discovery_governance_persistence_failed");
    return this.cloneDiscoveryPolicy(policy);
  }

  getDiscoverySafetyState(subjectType: string, subjectId: string) {
    const policy = this.discoveryPolicies.get(this.discoveryKey(subjectType, subjectId));
    if (!policy || this.isExpired(policy.activeUntil)) {
      return Object.freeze({
        subjectType,
        subjectId,
        visible: true,
        visibilityState: "visible" as const,
      });
    }

    return Object.freeze({
      subjectType,
      subjectId,
      visible: policy.visibilityState === "visible",
      visibilityState: policy.visibilityState,
      reason: policy.reason,
      activeUntil: policy.activeUntil,
      policy: this.cloneRecord(policy.policy),
    });
  }

  isDiscoveryVisible(subjectType: string, subjectId: string): boolean {
    return this.getDiscoverySafetyState(subjectType, subjectId).visible;
  }

  listReviewerAccessEvents() {
    return Object.freeze(Array.from(this.accessEvents.values()).map((event) => this.cloneAccessEvent(event)));
  }

  listOperationalReviews() {
    return Object.freeze(Array.from(this.reviews.values()).map((review) => this.cloneReview(review)));
  }

  listSuspensions() {
    return Object.freeze(Array.from(this.suspensions.values()).map((record) => this.cloneSuspension(record)));
  }

  listEscalations() {
    return Object.freeze(Array.from(this.escalations.values()).map((record) => this.cloneEscalation(record)));
  }

  listIncidents() {
    return Object.freeze(Array.from(this.incidents.values()).map((record) => this.cloneIncident(record)));
  }

  listDiscoveryGovernance() {
    return Object.freeze(Array.from(this.discoveryPolicies.values()).map((record) => this.cloneDiscoveryPolicy(record)));
  }

  private requireSuspension(suspensionId: string) {
    const suspension = this.suspensions.get(suspensionId);
    if (!suspension) {
      throw new Error("Healthcare operational suspension not found");
    }
    return suspension;
  }

  private requireIncident(incidentId: string) {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error("Healthcare operational incident not found");
    }
    return incident;
  }

  private findByIdempotency<T extends { readonly idempotencyKey?: string }>(
    records: Map<string, T>,
    idempotencyKey?: string,
  ): T | undefined {
    const key = this.optionalText(idempotencyKey, 180);
    if (!key) return undefined;
    return Array.from(records.values()).find((record) => record.idempotencyKey === key);
  }

  private lineage(
    existing: Readonly<Record<string, unknown>> | undefined,
    action: string,
    actorId: string | undefined,
    reason: string | undefined,
    at: string,
    metadata?: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>> {
    const prior = Array.isArray(existing?.events)
      ? (existing?.events as ReadonlyArray<unknown>)
      : [];
    return Object.freeze({
      ...(this.cloneRecord(existing) || {}),
      events: Object.freeze([
        ...prior,
        Object.freeze({
          action,
          actorId,
          reason,
          at,
          metadata: this.cloneRecord(metadata),
        }),
      ]),
    });
  }

  private mergeRecord(
    existing?: Readonly<Record<string, unknown>>,
    incoming?: Readonly<Record<string, unknown>>,
  ) {
    if (!incoming) return this.cloneRecord(existing);
    return Object.freeze({
      ...(existing || {}),
      ...incoming,
    });
  }

  private auditGovernance(
    action: string,
    actorId: string | undefined,
    entityType: string,
    entityId: string,
    metadata?: Record<string, unknown>,
  ) {
    this.audit?.log({
      actorId,
      action,
      entityType,
      entityId,
      metadata,
    });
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

  private isExpired(value?: string): boolean {
    if (!value) return false;
    const time = new Date(value).getTime();
    return Number.isFinite(time) && time <= Date.now();
  }

  private optionalIso(value?: string): string | undefined {
    if (!value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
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

  private cloneAccessEvent(event: HealthcareReviewerAccessEvent): HealthcareReviewerAccessEvent {
    return Object.freeze({ ...event, metadata: this.cloneRecord(event.metadata) });
  }

  private cloneReview(review: HealthcareOperationalReviewRecord): HealthcareOperationalReviewRecord {
    return Object.freeze({
      ...review,
      evidenceReviewed: this.cloneRecord(review.evidenceReviewed),
      overrideLineage: this.cloneRecord(review.overrideLineage),
    });
  }

  private cloneSuspension(record: HealthcareOperationalSuspensionRecord): HealthcareOperationalSuspensionRecord {
    return Object.freeze({
      ...record,
      evidence: this.cloneRecord(record.evidence),
      lineage: this.cloneRecord(record.lineage),
    });
  }

  private cloneEscalation(record: HealthcareOperationalEscalationRecord): HealthcareOperationalEscalationRecord {
    return Object.freeze({
      ...record,
      evidence: this.cloneRecord(record.evidence),
      linkedEntities: this.cloneRecord(record.linkedEntities),
      lineage: this.cloneRecord(record.lineage),
    });
  }

  private cloneIncident(record: HealthcareOperationalIncidentRecord): HealthcareOperationalIncidentRecord {
    return Object.freeze({
      ...record,
      linkedEntities: this.cloneRecord(record.linkedEntities),
      postmortem: this.cloneRecord(record.postmortem),
      lineage: this.cloneRecord(record.lineage),
    });
  }

  private cloneDiscoveryPolicy(policy: HealthcareDiscoveryGovernancePolicy): HealthcareDiscoveryGovernancePolicy {
    return Object.freeze({
      ...policy,
      policy: this.cloneRecord(policy.policy),
      lineage: this.cloneRecord(policy.lineage),
    });
  }

  private discoveryKey(subjectType: string, subjectId: string) {
    return `${subjectType}:${subjectId}`;
  }

  private createId(prefix: string): string {
    return `${prefix}_${randomUUID()}`;
  }
}


export type HealthcareGovernanceSeverity = "low" | "medium" | "high" | "critical";

export type HealthcareDiscoveryVisibilityState =
  | "visible"
  | "temporarily_suppressed"
  | "emergency_hidden"
  | "partial_restriction"
  | "trust_review_pending"
  | "manual_review_required";

export interface HealthcareReviewerAccessEvent {
  readonly id: string;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly action: string;
  readonly outcome: "allowed" | "denied";
  readonly reason?: string;
  readonly subjectType?: string;
  readonly subjectId?: string;
  readonly source: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
}

export interface HealthcareOperationalReviewRecord {
  readonly id: string;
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
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HealthcareOperationalSuspensionRecord {
  readonly id: string;
  readonly subjectType: string;
  readonly subjectId: string;
  readonly suspensionType: string;
  readonly status: "active" | "reinstatement_review" | "reinstated" | "appeal_review" | "appeal_rejected";
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason: string;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly discoveryState: HealthcareDiscoveryVisibilityState;
  readonly activeFrom: string;
  readonly activeUntil?: string;
  readonly reinstatementReviewedAt?: string;
  readonly reinstatedBy?: string;
  readonly appealState: "none" | "open" | "under_review" | "accepted" | "rejected";
  readonly lineage?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HealthcareOperationalEscalationRecord {
  readonly id: string;
  readonly escalationType: string;
  readonly severity: HealthcareGovernanceSeverity;
  readonly status: "open" | "assigned" | "escalated" | "resolved" | "closed";
  readonly subjectType?: string;
  readonly subjectId?: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason: string;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly linkedEntities?: Readonly<Record<string, unknown>>;
  readonly assignedTo?: string;
  readonly lineage?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HealthcareOperationalIncidentRecord {
  readonly id: string;
  readonly incidentType: string;
  readonly severity: HealthcareGovernanceSeverity;
  readonly status: "open" | "assigned" | "escalated" | "mitigated" | "closed";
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
  readonly postmortem?: Readonly<Record<string, unknown>>;
  readonly lineage?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly closedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HealthcareDiscoveryGovernancePolicy {
  readonly id: string;
  readonly subjectType: string;
  readonly subjectId: string;
  readonly visibilityState: HealthcareDiscoveryVisibilityState;
  readonly reason: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly activeFrom: string;
  readonly activeUntil?: string;
  readonly policy?: Readonly<Record<string, unknown>>;
  readonly source: string;
  readonly lineage?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}


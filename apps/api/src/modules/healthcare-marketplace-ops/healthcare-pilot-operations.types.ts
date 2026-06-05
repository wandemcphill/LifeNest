export type HealthcarePilotFreezeControl =
  | "disable_consultations"
  | "freeze_escrow_release"
  | "freeze_payouts"
  | "hide_providers"
  | "hide_pharmacies"
  | "disable_discovery"
  | "disable_new_onboarding"
  | "disable_prescriptions";

export type HealthcarePilotOnboardingStatus =
  | "invited"
  | "manual_review"
  | "approved"
  | "staged_activation"
  | "active"
  | "rejected"
  | "suspended";

export type HealthcarePilotReviewQueueType =
  | "pharmacy_review"
  | "provider_legitimacy_review"
  | "consultation_escalation"
  | "moderation_escalation"
  | "payout_review"
  | "trust_override_review";

export interface HealthcarePilotConfigurationRecord {
  readonly id: string;
  readonly key: string;
  readonly pilotEnabled: boolean;
  readonly allowedRegions: ReadonlyArray<string>;
  readonly providerCap?: number;
  readonly consultationCap?: number;
  readonly escrowPaymentCapCents?: number;
  readonly pharmacyRestrictions?: Readonly<Record<string, unknown>>;
  readonly allowedSpecialties: ReadonlyArray<string>;
  readonly freezeSwitches?: Readonly<Record<string, unknown>>;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason: string;
  readonly reviewDueAt?: string;
  readonly lineage?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HealthcarePilotFreezeRecord {
  readonly id: string;
  readonly controlType: HealthcarePilotFreezeControl;
  readonly active: boolean;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason: string;
  readonly scope?: Readonly<Record<string, unknown>>;
  readonly expiresAt?: string;
  readonly reviewDueAt?: string;
  readonly lineage?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HealthcarePilotProviderOnboardingRecord {
  readonly id: string;
  readonly providerId: string;
  readonly inviteCode: string;
  readonly invitedBy: string;
  readonly reviewerId?: string;
  readonly status: HealthcarePilotOnboardingStatus;
  readonly activationStage: string;
  readonly probationVisibility: string;
  readonly allowedRegions: ReadonlyArray<string>;
  readonly allowedSpecialties: ReadonlyArray<string>;
  readonly operationalNotes?: Readonly<Record<string, unknown>>;
  readonly discoveryRollout?: Readonly<Record<string, unknown>>;
  readonly lineage?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HealthcarePilotMonitoringSnapshot {
  readonly id: string;
  readonly checkedAt: string;
  readonly status: "green" | "amber" | "red";
  readonly unresolvedIncidents: number;
  readonly staleReleasePendingEscrow: number;
  readonly trustEscalations: number;
  readonly suspendedProviders: number;
  readonly webhookFailures: number;
  readonly dlqBacklog: number;
  readonly reconciliationMismatches: number;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface HealthcarePilotReviewQueueItem {
  readonly id: string;
  readonly queueType: HealthcarePilotReviewQueueType;
  readonly subjectType: string;
  readonly subjectId: string;
  readonly priority: "low" | "normal" | "high" | "critical";
  readonly status: "open" | "assigned" | "in_review" | "resolved" | "cancelled";
  readonly reason: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly assignedTo?: string;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly dueAt?: string;
  readonly lineage?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

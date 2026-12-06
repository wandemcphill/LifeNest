export const DISTRICTS = [
  'vively',
  'thrivemen',
  'nextgen',
  'medsphere',
  'herbalnest',
  'fitcircle',
] as const;

export type DistrictCode = (typeof DISTRICTS)[number];

export const USER_ROLES = [
  'user',
  'creator',
  'doctor',
  'pharmacist',
  'hospital',
  'laboratory',
  'moderator',
  'admin',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const VERIFICATION_STATUSES = [
  'draft',
  'pending',
  'submitted',
  'in_review',
  'approved',
  'rejected',
  'suspended',
  'revoked',
  'expired',
] as const;

export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_SUBJECT_TYPES = [
  'professional',
  'pharmacy',
  'hospital',
  'lab',
  'laboratory',
  'storefront',
  'creator',
] as const;

export type VerificationSubjectType =
  (typeof VERIFICATION_SUBJECT_TYPES)[number];

export const HEALTH_RECORD_TYPES = [
  'cycle_tracking',
  'fertility_tracking',
  'pregnancy_profile',
  'chronic_condition',
  'medication_record',
  'donor_profile',
] as const;

export type HealthRecordType = (typeof HEALTH_RECORD_TYPES)[number];

export const PAYMENT_PROVIDERS = ['korapay', 'paystack'] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const PAYMENT_PURPOSES = [
  'order',
  'consultation',
  'subscription',
  'room_rental',
  'tip',
  'wallet_topup',
  'other',
] as const;

export type PaymentPurpose = (typeof PAYMENT_PURPOSES)[number];

export const PAYMENT_RECIPIENT_TYPES = [
  'creator',
  'professional',
  'store',
  'storefront',
  'customer',
  'platform',
] as const;

export type PaymentRecipientType = (typeof PAYMENT_RECIPIENT_TYPES)[number];

export const PAYMENT_STATUSES = [
  'initialized',
  'paid',
  'failed',
  'abandoned',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const REFUND_STATUSES = ['pending', 'processing', 'succeeded', 'failed'] as const;

export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const REFUND_RECONCILIATION_CASE_STATUSES = ['open', 'resolved'] as const;

export type RefundReconciliationCaseStatus =
  (typeof REFUND_RECONCILIATION_CASE_STATUSES)[number];

export const SUBSCRIPTION_STATUSES = [
  'pending_payment',
  'active',
  'cancelled',
  'expired',
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const SUBSCRIPTION_PLAN_TYPES = [
  'creator_membership',
  'replay_course',
  'storefront',
] as const;

export type SubscriptionPlanType = (typeof SUBSCRIPTION_PLAN_TYPES)[number];

export const SUBSCRIPTION_TIERS = [
  'monthly',
  'quarterly',
  'annual',
  'course',
] as const;

export type SubscriptionTier = (typeof SUBSCRIPTION_TIERS)[number];

export const CREATOR_ECONOMY_EVENT_TYPES = [
  'room_rental',
  'subscription',
  'tip',
  'replay_purchase',
] as const;

export type CreatorEconomyEventType =
  (typeof CREATOR_ECONOMY_EVENT_TYPES)[number];

export const NOTIFICATION_TYPES = [
  'livestream_reminder',
  'replay_ready',
  'tip_received',
  'creator_action',
  'moderation_alert',
  'consultation_update',
  'order_update',
  'payout_update',
  'support_thread_update',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NEST_PULSE_CREATOR_ACTION_NOTIFICATION_TYPE =
  'creator_action' as const satisfies NotificationType;

export type NestPulseCreatorActionNotificationType =
  typeof NEST_PULSE_CREATOR_ACTION_NOTIFICATION_TYPE;

export const NOTIFICATION_CHANNELS = [
  'in_app',
  'push',
  'email',
  'sms',
] as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_STATUSES = [
  'queued',
  'delivered',
  'read',
  'failed',
] as const;

export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export const NOTIFICATION_PRIORITIES = [
  'low',
  'normal',
  'high',
  'urgent',
] as const;

export type NotificationPriority = (typeof NOTIFICATION_PRIORITIES)[number];

export const NOTIFICATION_DEFER_POLICIES = [
  'send_immediately',
  'respect_quiet_hours',
  'defer_unless_high_priority',
  'defer_unless_safety_critical',
] as const;

export type NotificationDeferPolicy =
  (typeof NOTIFICATION_DEFER_POLICIES)[number];

export const NOTIFICATION_SAFETY_OVERRIDE_REASONS = [
  'safety_critical',
  'high_priority',
] as const;

export type NotificationSafetyOverrideReason =
  (typeof NOTIFICATION_SAFETY_OVERRIDE_REASONS)[number];

export const CREATOR_ACTION_NOTIFICATION_TAGS = [
  'creator_action',
  'creator_like',
  'creator_save',
  'creator_completion',
  'creator_tip',
  'creator_boost',
  'creator_report',
  'creator_comment',
  'creator_follow',
  'creator_replay',
] as const;

export type CreatorActionNotificationTag =
  (typeof CREATOR_ACTION_NOTIFICATION_TAGS)[number];

export const NOTIFICATION_TAGS = [
  ...CREATOR_ACTION_NOTIFICATION_TAGS,
  'livestream',
  'replay',
  'payment',
  'moderation',
  'consultation',
  'commerce',
  'support',
  'medical_safety',
] as const;

export type NotificationTag = (typeof NOTIFICATION_TAGS)[number];

export const ROOM_TYPES = [
  'broadcast_room',
  'support_room',
  'thread_room',
  'consultation_room',
  'fitness_room',
] as const;

export type RoomType = (typeof ROOM_TYPES)[number];

export const ROOM_MODES = ['live', 'thread_only', 'replay'] as const;
export type RoomMode = (typeof ROOM_MODES)[number];

export const ROOM_VISIBILITIES = [
  'public',
  'subscriber_only',
  'creator_only',
] as const;

export type RoomVisibility = (typeof ROOM_VISIBILITIES)[number];

export const ROOM_PARTICIPANT_ROLES = [
  'creator',
  'speaker',
  'listener',
] as const;

export type RoomParticipantRole = (typeof ROOM_PARTICIPANT_ROLES)[number];

export const ROOM_REQUEST_TYPES = ['raise_hand', 'audio', 'stage'] as const;
export type RoomRequestType = (typeof ROOM_REQUEST_TYPES)[number];

export const ROOM_REQUEST_STATUSES = [
  'pending',
  'approved',
  'declined',
  'cancelled',
  'expired',
] as const;

export type RoomRequestStatus = (typeof ROOM_REQUEST_STATUSES)[number];

export const ROOM_RECORDING_STATUSES = ['recording', 'stopped'] as const;
export type RoomRecordingStatus = (typeof ROOM_RECORDING_STATUSES)[number];

export const HEALTHCARE_ROOM_TYPES = [
  'consultation',
  'support',
  'creator_live',
] as const;

export type HealthcareRoomType = (typeof HEALTHCARE_ROOM_TYPES)[number];

export const ENABLED_HEALTHCARE_ROOM_TYPES = [
  'consultation',
  'support',
] as const satisfies ReadonlyArray<HealthcareRoomType>;

export type EnabledHealthcareRoomType =
  (typeof ENABLED_HEALTHCARE_ROOM_TYPES)[number];

export const HEALTHCARE_ROOM_LIFECYCLES = [
  'scheduled',
  'waiting',
  'active',
  'degraded',
  'reconnecting',
  'ended',
  'failed',
] as const;

export type HealthcareRoomLifecycle =
  (typeof HEALTHCARE_ROOM_LIFECYCLES)[number];

export const HEALTHCARE_ROOM_PARTICIPANT_ROLES = [
  'patient',
  'provider',
  'clinical_moderator',
] as const;

export type HealthcareRoomParticipantRole =
  (typeof HEALTHCARE_ROOM_PARTICIPANT_ROLES)[number];

export const HEALTHCARE_ROOM_CONSENT_KINDS = [
  'consultation_entry',
  'recording',
] as const;

export type HealthcareRoomConsentKind =
  (typeof HEALTHCARE_ROOM_CONSENT_KINDS)[number];

export const HEALTHCARE_ROOM_CONSENT_DECISIONS = [
  'granted',
  'declined',
  'revoked',
] as const;

export type HealthcareRoomConsentDecision =
  (typeof HEALTHCARE_ROOM_CONSENT_DECISIONS)[number];

export const HEALTHCARE_ROOM_MODERATION_REPORT_STATUSES = [
  'submitted',
  'triaged',
  'in_review',
  'resolved',
  'dismissed',
  'escalated',
] as const;

export type HealthcareRoomModerationReportStatus =
  (typeof HEALTHCARE_ROOM_MODERATION_REPORT_STATUSES)[number];

export const SUPPORT_PARTICIPATION_MODES = [
  'anonymous',
  'thread_only',
] as const;

export type SupportParticipationMode =
  (typeof SUPPORT_PARTICIPATION_MODES)[number];

export const REPLAY_STATUSES = [
  'queued',
  'processing',
  'ready',
  'archived',
  'failed',
] as const;

export type ReplayStatus = (typeof REPLAY_STATUSES)[number];

export const REPLAY_JOB_STATUSES = [
  'queued',
  'processing',
  'ready',
  'failed',
] as const;

export type ReplayJobStatus = (typeof REPLAY_JOB_STATUSES)[number];

export const ANALYTICS_ENTITY_TYPES = [
  'room',
  'replay',
  'creator',
  'subscription',
  'recommendation',
  'user',
  'search',
] as const;

export type AnalyticsEntityType = (typeof ANALYTICS_ENTITY_TYPES)[number];

export const RECOMMENDATION_TYPES = ['room', 'replay'] as const;
export type RecommendationType = (typeof RECOMMENDATION_TYPES)[number];

export const NEST_REEL_CATEGORIES = DISTRICTS;
export type NestReelCategory = (typeof NEST_REEL_CATEGORIES)[number];

export const NEST_REEL_TRUST_TIERS = [
  'verified_educator',
  'recovery_guide',
  'wellness_mentor',
  'community_beacon',
  'awareness_catalyst',
] as const;
export type NestReelTrustTier = (typeof NEST_REEL_TRUST_TIERS)[number];

export const NEST_REEL_MODERATION_STATUSES = [
  'approved',
  'review_required',
  'rejected',
  'escalated',
] as const;
export type NestReelModerationStatus =
  (typeof NEST_REEL_MODERATION_STATUSES)[number];

export const NEST_REEL_VISIBILITY_ACTIONS = [
  'like',
  'save',
  'completion',
  'tip',
  'report',
] as const;
export type NestReelVisibilityAction =
  (typeof NEST_REEL_VISIBILITY_ACTIONS)[number];

export const NEST_REEL_LEGACY_REJECTED_ACTIONS = ['boost'] as const;
export type NestReelLegacyRejectedAction =
  (typeof NEST_REEL_LEGACY_REJECTED_ACTIONS)[number];

export const NEST_PULSE_ACTIONS = [
  ...NEST_REEL_VISIBILITY_ACTIONS,
  ...NEST_REEL_LEGACY_REJECTED_ACTIONS,
] as const;
export type NestPulseAction = (typeof NEST_PULSE_ACTIONS)[number];

export const NEST_PULSE_AMPLIFICATION_ACTIONS = [
  'like',
  'save',
  'completion',
  'tip',
  'boost',
] as const;
export type NestPulseAmplificationAction =
  (typeof NEST_PULSE_AMPLIFICATION_ACTIONS)[number];

export const NEST_PULSE_ACTION_STATUSES = ['accepted', 'blocked'] as const;
export type NestPulseActionStatus = (typeof NEST_PULSE_ACTION_STATUSES)[number];

export const NEST_PULSE_LEDGER_DIRECTIONS = [
  'credit',
  'debit',
  'neutral',
] as const;
export type NestPulseLedgerDirection =
  (typeof NEST_PULSE_LEDGER_DIRECTIONS)[number];

export const NEST_PULSE_LEDGER_REASONS = [
  'manual_credit',
  'visibility_action',
  'tip_split',
  'boost_spend',
  'unsafe_amplification_blocked',
  'insufficient_coins',
] as const;
export type NestPulseLedgerReason = (typeof NEST_PULSE_LEDGER_REASONS)[number];

export const PROFESSIONAL_CONSULTATION_MODES = [
  'video',
  'audio',
  'chat',
  'in_person',
] as const;

export type ProfessionalConsultationMode =
  (typeof PROFESSIONAL_CONSULTATION_MODES)[number];

export const HEALTHCARE_PROVIDER_CATEGORIES = [
  'home_carer',
  'elderly_caregiver',
  'disability_support_worker',
  'visiting_nurse',
  'doctor_on_call',
  'physiotherapist',
  'occupational_therapist',
  'speech_therapist',
  'autism_support_worker',
  'behavioral_support_worker',
  'palliative_care_worker',
  'hospice_caregiver',
  'rehabilitation_assistant',
  'medical_companion',
  'chronic_illness_support_provider',
  'maternity_support_worker',
  'telehealth_consultant',
  'wellness_practitioner',
  'traditional_wellness_practitioner',
] as const;
export type HealthcareProviderCategory =
  (typeof HEALTHCARE_PROVIDER_CATEGORIES)[number];

export const PATIENT_GROUP_SPECIALIZATIONS = [
  'elderly_care',
  'autism_support',
  'dementia_support',
  'end_of_life_care',
  'dangerous_behavior_support',
  'rehabilitation_support',
  'disability_support',
  'chronic_illness_support',
  'mobility_support',
  'maternity_support',
  'mental_health_support',
  'special_needs_support',
] as const;
export type PatientGroupSpecialization =
  (typeof PATIENT_GROUP_SPECIALIZATIONS)[number];

export const HEALTHCARE_TOOL_KINDS = [
  'hoists',
  'lifts',
  'wheelchairs',
  'oxygen_support',
  'monitoring_devices',
  'feeding_systems',
  'rehabilitation_equipment',
  'emergency_kits',
  'accessibility_systems',
  'behavioral_support_systems',
  'mobility_aids',
] as const;
export type HealthcareToolKind = (typeof HEALTHCARE_TOOL_KINDS)[number];

export const EQUIPMENT_FAMILIARITY_LEVELS = [
  'beginner',
  'experienced',
  'certified',
] as const;
export type EquipmentFamiliarityLevel =
  (typeof EQUIPMENT_FAMILIARITY_LEVELS)[number];

export const PROVIDER_WORK_PREFERENCES = [
  'full_time',
  'part_time',
  'contract',
  'temporary',
  'emergency_callouts',
  'live_in_care',
  'weekends',
  'nights',
  'flexible_shifts',
  'on_demand',
] as const;
export type ProviderWorkPreference =
  (typeof PROVIDER_WORK_PREFERENCES)[number];

export const PROVIDER_DELIVERY_TYPES = [
  'remote',
  'facility',
  'home_visit',
] as const;
export type ProviderDeliveryType = (typeof PROVIDER_DELIVERY_TYPES)[number];

export const PROVIDER_URGENCY_TYPES = [
  'routine',
  'same_day',
  'urgent',
  'emergency',
] as const;
export type ProviderUrgencyType = (typeof PROVIDER_URGENCY_TYPES)[number];

export const PROVIDER_PRICING_UNITS = [
  'hourly',
  'daily',
  'weekly',
  'monthly',
  'emergency',
  'overnight',
  'consultation',
] as const;
export type ProviderPricingUnit = (typeof PROVIDER_PRICING_UNITS)[number];

export const LEDGER_ENTRY_TYPES = [
  'wallet_topup',
  'tip',
  'subscription',
  'room_rental',
  'storefront_subscription',
  'consultation_payment',
  'order_payment',
  'platform_commission',
  'creator_settlement',
  'payout',
  'refund',
] as const;

export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

export const TIP_RECIPIENT_TYPES = ['creator', 'professional', 'user'] as const;
export type TipRecipientType = (typeof TIP_RECIPIENT_TYPES)[number];

export const STORE_RATING_TYPES = ['product', 'store', 'owner'] as const;
export type StoreRatingType = (typeof STORE_RATING_TYPES)[number];

export const MODERATION_SEVERITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type ModerationSeverity = (typeof MODERATION_SEVERITIES)[number];

export const AWARENESS_CAMPAIGN_STATUSES = [
  'active',
  'scheduled',
  'completed',
] as const;
export type AwarenessCampaignStatus =
  (typeof AWARENESS_CAMPAIGN_STATUSES)[number];

export const AWARENESS_IMPACT_TYPES = [
  'screening',
  'donation',
  'appointment',
  'education',
  'recovery',
  'awareness',
] as const;
export type AwarenessImpactType = (typeof AWARENESS_IMPACT_TYPES)[number];

export const BLOOD_TYPES = [
  'A+',
  'A-',
  'B+',
  'B-',
  'O+',
  'O-',
  'AB+',
  'AB-',
] as const;
export type BloodType = (typeof BLOOD_TYPES)[number];

export const BLOOD_URGENCIES = ['routine', 'urgent', 'critical'] as const;
export type BloodUrgency = (typeof BLOOD_URGENCIES)[number];

export const TRANSACTION_PROTECTION_MODES = [
  'direct',
  'escrow_optional',
  'escrow_required',
] as const;
export type TransactionProtectionMode =
  (typeof TRANSACTION_PROTECTION_MODES)[number];

export const TRANSACTION_PROTECTION_POLICY_SCOPES = [
  'platform',
  'category',
  'provider',
  'product',
] as const;
export type TransactionProtectionPolicyScope =
  (typeof TRANSACTION_PROTECTION_POLICY_SCOPES)[number];

export const PROTECTED_TRANSACTION_ENTITY_TYPES = [
  'storefront_order',
  'consultation',
  'healthcare_booking',
  'provider_service',
  'lab_test_order',
  'product',
  'category',
  'platform',
] as const;
export type ProtectedTransactionEntityType =
  (typeof PROTECTED_TRANSACTION_ENTITY_TYPES)[number];

export const ESCROW_TRANSACTION_STATUSES = [
  'quoted',
  'awaiting_payment',
  'funded_held',
  'accepted',
  'in_progress',
  'completion_submitted',
  'release_pending',
  'released',
  'disputed',
  'refunded',
  'cancelled',
  'expired',
  'auto_release_pending',
] as const;
export type EscrowTransactionStatus =
  (typeof ESCROW_TRANSACTION_STATUSES)[number];

export const ESCROW_RELEASE_METHODS = [
  'qr',
  'pin',
  'admin_override',
  'auto_release',
] as const;
export type EscrowReleaseMethod = (typeof ESCROW_RELEASE_METHODS)[number];

export const ESCROW_RELEASE_ATTEMPT_STATUSES = [
  'accepted',
  'rejected',
  'replayed',
  'expired',
  'blocked',
] as const;
export type EscrowReleaseAttemptStatus =
  (typeof ESCROW_RELEASE_ATTEMPT_STATUSES)[number];

export const ESCROW_DISPUTE_STATUSES = [
  'open',
  'evidence_requested',
  'under_review',
  'escalated',
  'resolved_released',
  'resolved_refunded',
  'resolved_split',
  'rejected',
  'cancelled',
] as const;
export type EscrowDisputeStatus = (typeof ESCROW_DISPUTE_STATUSES)[number];

export const ESCROW_DISPUTE_SEVERITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type EscrowDisputeSeverity =
  (typeof ESCROW_DISPUTE_SEVERITIES)[number];

export const TRUST_SIGNAL_CODES = [
  'escrow_available',
  'protected_checkout',
  'trusted_provider',
  'verified_transaction',
] as const;
export type TrustSignalCode = (typeof TRUST_SIGNAL_CODES)[number];

export const VISIT_SAFETY_SESSION_STATUSES = [
  'scheduled',
  'checked_in',
  'checked_out',
  'no_checkout',
  'suspicious',
  'escalated',
  'cancelled',
] as const;
export type VisitSafetySessionStatus =
  (typeof VISIT_SAFETY_SESSION_STATUSES)[number];

export const VISIT_SAFETY_EVENT_TYPES = [
  'scheduled',
  'arrival_check_in',
  'gps_ping',
  'departure_check_out',
  'suspicious_duration',
  'no_checkout_detected',
  'admin_note',
] as const;
export type VisitSafetyEventType = (typeof VISIT_SAFETY_EVENT_TYPES)[number];

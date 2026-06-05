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

export type HealthcareProviderCategory = (typeof HEALTHCARE_PROVIDER_CATEGORIES)[number];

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

export type PatientGroupSpecialization = (typeof PATIENT_GROUP_SPECIALIZATIONS)[number];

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

export const EQUIPMENT_FAMILIARITY_LEVELS = ['beginner', 'experienced', 'certified'] as const;

export type EquipmentFamiliarityLevel = (typeof EQUIPMENT_FAMILIARITY_LEVELS)[number];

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

export type ProviderWorkPreference = (typeof PROVIDER_WORK_PREFERENCES)[number];

export const PROVIDER_SHIFT_PREFERENCES = [
  'day_shift',
  'evening_shift',
  'night_shift',
  'overnight',
  'weekend',
  'live_in',
  'split_shift',
  'flexible',
] as const;

export type ProviderShiftPreference = (typeof PROVIDER_SHIFT_PREFERENCES)[number];

export const PROVIDER_DELIVERY_TYPES = ['remote', 'facility', 'home_visit'] as const;

export type ProviderDeliveryType = (typeof PROVIDER_DELIVERY_TYPES)[number];

export const PROVIDER_URGENCY_TYPES = ['routine', 'same_day', 'urgent', 'emergency'] as const;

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

export const PROVIDER_SOLO_TEAM_PREFERENCES = ['solo', 'team', 'either'] as const;

export type ProviderSoloTeamPreference = (typeof PROVIDER_SOLO_TEAM_PREFERENCES)[number];

export const PROVIDER_ESCROW_PREFERENCES = ['required', 'preferred', 'not_required', 'not_configured'] as const;

export type ProviderEscrowPreference = (typeof PROVIDER_ESCROW_PREFERENCES)[number];

export const HEALTHCARE_VERIFICATION_STATES = [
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

export type HealthcareVerificationState = (typeof HEALTHCARE_VERIFICATION_STATES)[number];

export const HEALTHCARE_CREDENTIAL_TYPES = [
  'professional_license',
  'facility_registration',
  'pharmacy_premises_license',
  'superintendent_pharmacist_license',
  'lab_accreditation',
  'nafdac_registration',
  'identity_document',
  'affiliation_letter',
  'qualification_certificate',
  'care_training_certificate',
] as const;

export type HealthcareCredentialType = (typeof HEALTHCARE_CREDENTIAL_TYPES)[number];

export const HEALTHCARE_TRUST_BADGE_TYPES = [
  'identity_verified',
  'license_verified',
  'credential_verified',
  'background_reviewed',
  'home_visit_ready',
  'remote_consult_ready',
  'emergency_response_ready',
  'traditional_wellness_reviewed',
] as const;

export type HealthcareTrustBadgeType = (typeof HEALTHCARE_TRUST_BADGE_TYPES)[number];

export interface ProfessionalPricingEntry {
  readonly unit: ProviderPricingUnit;
  readonly amount: number;
  readonly currency: string;
  readonly label?: string;
}

export interface ProfessionalQualification {
  readonly id: string;
  readonly title: string;
  readonly institution?: string;
  readonly yearAwarded?: number;
  readonly verifiedStatus: HealthcareVerificationState;
}

export interface ProfessionalCredential {
  readonly id: string;
  readonly credentialType: HealthcareCredentialType;
  readonly title: string;
  readonly issuingBody?: string;
  readonly jurisdiction?: string;
  readonly licenseNumberLast4?: string;
  readonly issuedAt?: string;
  readonly expiresAt?: string;
  readonly verificationStatus: HealthcareVerificationState;
  readonly documentIds: ReadonlyArray<string>;
}

export interface ProfessionalWorkHistory {
  readonly id: string;
  readonly organization: string;
  readonly role: string;
  readonly startedAt?: string;
  readonly endedAt?: string;
  readonly current: boolean;
  readonly location?: string;
  readonly description?: string;
  readonly verifiedStatus: HealthcareVerificationState;
}

export interface ProfessionalEquipmentFamiliarity {
  readonly tool: HealthcareToolKind;
  readonly familiarity: EquipmentFamiliarityLevel;
}

export interface ProfessionalTrustBadge {
  readonly type: HealthcareTrustBadgeType;
  readonly label: string;
  readonly status: HealthcareVerificationState;
  readonly sourceCredentialIds: ReadonlyArray<string>;
  readonly issuedAt?: string;
  readonly expiresAt?: string;
}

export interface ProfessionalServiceOffering {
  readonly id: string;
  readonly name: string;
  readonly category: HealthcareProviderCategory | string;
  readonly patientGroups: ReadonlyArray<PatientGroupSpecialization>;
  readonly modes: ReadonlyArray<string>;
  readonly deliveryTypes: ReadonlyArray<ProviderDeliveryType>;
  readonly urgencyTypes: ReadonlyArray<ProviderUrgencyType>;
  readonly durationMinutes: number;
  readonly pricing: ReadonlyArray<ProfessionalPricingEntry>;
  readonly active: boolean;
}

export interface HealthcareMarketplaceModerationSignal {
  readonly code: string;
  readonly severity: 'low' | 'medium' | 'high' | 'critical';
  readonly matchedTerms: ReadonlyArray<string>;
  readonly message: string;
}

export interface HealthcareMarketplaceSafetyReview {
  readonly moderationSafe: boolean;
  readonly reviewRequired: boolean;
  readonly reviewGate: 'none' | 'human_review' | 'medical_safety_review' | 'credential_review';
  readonly signalCodes: ReadonlyArray<string>;
  readonly signals: ReadonlyArray<HealthcareMarketplaceModerationSignal>;
  readonly publicGuidance: string;
}

export interface ProfessionalMarketplaceProfile {
  readonly providerCategories: ReadonlyArray<HealthcareProviderCategory | string>;
  readonly primaryCategory: HealthcareProviderCategory | string;
  readonly dynamicCategoryLabels: ReadonlyArray<string>;
  readonly qualifications: ReadonlyArray<ProfessionalQualification>;
  readonly credentials: ReadonlyArray<ProfessionalCredential>;
  readonly certifications: ReadonlyArray<ProfessionalCredential>;
  readonly workHistory: ReadonlyArray<ProfessionalWorkHistory>;
  readonly yearsOfExperience: number;
  readonly languages: ReadonlyArray<string>;
  readonly patientGroups: ReadonlyArray<PatientGroupSpecialization>;
  readonly equipment: ReadonlyArray<ProfessionalEquipmentFamiliarity>;
  readonly carePhilosophy?: string;
  readonly pricing: ReadonlyArray<ProfessionalPricingEntry>;
  readonly workPreferences: ReadonlyArray<ProviderWorkPreference>;
  readonly shiftPreferences: ReadonlyArray<ProviderShiftPreference | string>;
  readonly serviceRadiusKm?: number;
  readonly homeVisits: boolean;
  readonly remoteConsultations: boolean;
  readonly soloTeamPreference: ProviderSoloTeamPreference;
  readonly emergencyAvailability: boolean;
  readonly trustBadges: ReadonlyArray<ProfessionalTrustBadge>;
  readonly escrowPreference: ProviderEscrowPreference;
  readonly allowUnscheduledBookings: boolean;
  readonly serviceOfferings: ReadonlyArray<ProfessionalServiceOffering>;
  readonly safetyReview: HealthcareMarketplaceSafetyReview;
}

export interface ProfessionalMarketplaceProfileInput {
  readonly providerCategory?: string;
  readonly providerCategories?: ReadonlyArray<string>;
  readonly dynamicCategoryLabels?: ReadonlyArray<string>;
  readonly qualifications?: ReadonlyArray<Partial<ProfessionalQualification>>;
  readonly credentials?: ReadonlyArray<Partial<ProfessionalCredential>>;
  readonly certifications?: ReadonlyArray<Partial<ProfessionalCredential>>;
  readonly workHistory?: ReadonlyArray<Partial<ProfessionalWorkHistory>>;
  readonly yearsOfExperience?: number;
  readonly patientGroups?: ReadonlyArray<string>;
  readonly equipment?: ReadonlyArray<Partial<ProfessionalEquipmentFamiliarity>>;
  readonly tools?: ReadonlyArray<Partial<ProfessionalEquipmentFamiliarity>>;
  readonly carePhilosophy?: string;
  readonly pricing?: ReadonlyArray<Partial<ProfessionalPricingEntry>>;
  readonly emergencyPricing?: number;
  readonly workPreferences?: ReadonlyArray<string>;
  readonly shiftPreferences?: ReadonlyArray<string>;
  readonly serviceRadiusKm?: number;
  readonly homeVisits?: boolean;
  readonly remoteConsultations?: boolean;
  readonly soloTeamPreference?: string;
  readonly emergencyAvailability?: boolean;
  readonly trustBadges?: ReadonlyArray<Partial<ProfessionalTrustBadge>>;
  readonly escrowPreference?: string;
  readonly allowUnscheduledBookings?: boolean;
  readonly serviceOfferings?: ReadonlyArray<Partial<ProfessionalServiceOffering>>;
}

export interface HealthcareMarketplaceTaxonomy {
  readonly providerCategories: ReadonlyArray<string>;
  readonly patientGroups: ReadonlyArray<string>;
  readonly toolsAndEquipment: ReadonlyArray<string>;
  readonly equipmentFamiliarityLevels: ReadonlyArray<string>;
  readonly workPreferences: ReadonlyArray<string>;
  readonly shiftPreferences: ReadonlyArray<string>;
  readonly deliveryTypes: ReadonlyArray<string>;
  readonly urgencyTypes: ReadonlyArray<string>;
  readonly pricingUnits: ReadonlyArray<string>;
  readonly credentialTypes: ReadonlyArray<string>;
  readonly verificationStates: ReadonlyArray<string>;
  readonly trustBadgeTypes: ReadonlyArray<string>;
}

type SafetyRule = {
  readonly code: string;
  readonly severity: HealthcareMarketplaceModerationSignal['severity'];
  readonly terms: ReadonlyArray<string>;
  readonly message: string;
};

const HEALTHCARE_MARKETPLACE_SAFETY_RULES: ReadonlyArray<SafetyRule> = [
  {
    code: 'dangerous_claim',
    severity: 'high',
    terms: ['guaranteed cure', 'cures cancer', 'cure hiv', 'miracle cure', 'reverse diabetes'],
    message: 'Dangerous healthcare claims require medical safety review.',
  },
  {
    code: 'prohibited_dosage_claim',
    severity: 'high',
    terms: ['increase dose', 'reduce dose', 'stop taking', 'start taking', 'take two', 'take 2'],
    message: 'Dosage or treatment directions require medical safety review.',
  },
  {
    code: 'anti_treatment_advice',
    severity: 'high',
    terms: ['avoid hospital', 'do not see a doctor', 'ignore prescription'],
    message: 'Advice discouraging professional care requires escalation.',
  },
  {
    code: 'unsafe_traditional_wellness_claim',
    severity: 'medium',
    terms: ['secret herb', 'works for every disease', 'nafdac not needed'],
    message: 'Traditional wellness claims must stay evidence-aware and compliant.',
  },
  {
    code: 'fake_credential_signal',
    severity: 'high',
    terms: ['fake license', 'borrowed license', 'unregistered doctor', 'unlicensed nurse'],
    message: 'Credential authenticity concerns require credential review.',
  },
];

export function healthcareMarketplaceTaxonomy(): HealthcareMarketplaceTaxonomy {
  return Object.freeze({
    providerCategories: Object.freeze([...HEALTHCARE_PROVIDER_CATEGORIES]),
    patientGroups: Object.freeze([...PATIENT_GROUP_SPECIALIZATIONS]),
    toolsAndEquipment: Object.freeze([...HEALTHCARE_TOOL_KINDS]),
    equipmentFamiliarityLevels: Object.freeze([...EQUIPMENT_FAMILIARITY_LEVELS]),
    workPreferences: Object.freeze([...PROVIDER_WORK_PREFERENCES]),
    shiftPreferences: Object.freeze([...PROVIDER_SHIFT_PREFERENCES]),
    deliveryTypes: Object.freeze([...PROVIDER_DELIVERY_TYPES]),
    urgencyTypes: Object.freeze([...PROVIDER_URGENCY_TYPES]),
    pricingUnits: Object.freeze([...PROVIDER_PRICING_UNITS]),
    credentialTypes: Object.freeze([...HEALTHCARE_CREDENTIAL_TYPES]),
    verificationStates: Object.freeze([...HEALTHCARE_VERIFICATION_STATES]),
    trustBadgeTypes: Object.freeze([...HEALTHCARE_TRUST_BADGE_TYPES]),
  });
}

export function buildMarketplaceProfile(
  input: ProfessionalMarketplaceProfileInput = {},
  existing?: ProfessionalMarketplaceProfile,
): ProfessionalMarketplaceProfile {
  const providerCategories = normalizeProviderCategories([
    ...(input.providerCategories || []),
    ...(input.providerCategory ? [input.providerCategory] : []),
    ...(existing?.providerCategories || []),
  ]);
  const pricing = normalizePricing(input.pricing, existing?.pricing, input.emergencyPricing);
  const qualifications = normalizeQualifications(input.qualifications, existing?.qualifications);
  const credentials = normalizeCredentials(input.credentials, existing?.credentials);
  const certifications = normalizeCredentials(input.certifications, existing?.certifications);
  const workHistory = normalizeWorkHistory(input.workHistory, existing?.workHistory);
  const serviceOfferings = normalizeServiceOfferings(
    input.serviceOfferings,
    existing?.serviceOfferings,
    providerCategories[0],
    pricing,
  );
  const dynamicCategoryLabels = uniqueStrings([
    ...(existing?.dynamicCategoryLabels || []),
    ...(input.dynamicCategoryLabels || []),
  ]);
  const safetyReview = assessHealthcareMarketplaceSafety([
    input.carePhilosophy,
    existing?.carePhilosophy,
    ...dynamicCategoryLabels,
    ...qualifications.flatMap((qualification) => [
      qualification.title,
      qualification.institution,
    ]),
    ...credentials.flatMap((credential) => [
      credential.title,
      credential.issuingBody,
      credential.jurisdiction,
    ]),
    ...certifications.flatMap((credential) => [
      credential.title,
      credential.issuingBody,
      credential.jurisdiction,
    ]),
    ...workHistory.flatMap((item) => [
      item.organization,
      item.role,
      item.description,
      item.location,
    ]),
    ...serviceOfferings.map((offering) => offering.name),
    ...pricing.map((entry) => entry.label),
  ]);

  return deepFreezeProfile({
    providerCategories,
    primaryCategory: providerCategories[0],
    dynamicCategoryLabels,
    qualifications,
    credentials,
    certifications,
    workHistory,
    yearsOfExperience: normalizeNonNegativeInteger(
      input.yearsOfExperience,
      existing?.yearsOfExperience ?? 0,
    ),
    languages: uniqueStrings([...(existing?.languages || []), ...((input as any).languages || [])]),
    patientGroups: normalizeKnownList(
      [...(existing?.patientGroups || []), ...(input.patientGroups || [])],
      PATIENT_GROUP_SPECIALIZATIONS,
    ) as PatientGroupSpecialization[],
    equipment: normalizeEquipment(input.equipment || input.tools, existing?.equipment),
    carePhilosophy: optionalText(input.carePhilosophy, 1200) ?? existing?.carePhilosophy,
    pricing,
    workPreferences: normalizeKnownList(
      [...(existing?.workPreferences || []), ...(input.workPreferences || [])],
      PROVIDER_WORK_PREFERENCES,
    ) as ProviderWorkPreference[],
    shiftPreferences: normalizeKnownList(
      [...(existing?.shiftPreferences || []), ...(input.shiftPreferences || [])],
      PROVIDER_SHIFT_PREFERENCES,
      true,
    ) as Array<ProviderShiftPreference | string>,
    serviceRadiusKm: normalizePositiveNumber(input.serviceRadiusKm, existing?.serviceRadiusKm),
    homeVisits: input.homeVisits ?? existing?.homeVisits ?? false,
    remoteConsultations: input.remoteConsultations ?? existing?.remoteConsultations ?? true,
    soloTeamPreference: normalizeKnownValue(
      input.soloTeamPreference,
      PROVIDER_SOLO_TEAM_PREFERENCES,
      existing?.soloTeamPreference ?? 'either',
    ) as ProviderSoloTeamPreference,
    emergencyAvailability: input.emergencyAvailability ?? existing?.emergencyAvailability ?? false,
    trustBadges: normalizeTrustBadges(input.trustBadges, existing?.trustBadges, credentials),
    escrowPreference: normalizeKnownValue(
      input.escrowPreference,
      PROVIDER_ESCROW_PREFERENCES,
      existing?.escrowPreference ?? 'not_configured',
    ) as ProviderEscrowPreference,
    allowUnscheduledBookings: input.allowUnscheduledBookings ?? existing?.allowUnscheduledBookings ?? false,
    serviceOfferings,
    safetyReview,
  });
}

export function cloneMarketplaceProfile(profile: ProfessionalMarketplaceProfile): ProfessionalMarketplaceProfile {
  return deepFreezeProfile({
    ...profile,
    providerCategories: [...profile.providerCategories],
    dynamicCategoryLabels: [...profile.dynamicCategoryLabels],
    qualifications: profile.qualifications.map((item) => ({ ...item })),
    credentials: profile.credentials.map((item) => ({
      ...item,
      documentIds: [...item.documentIds],
    })),
    certifications: profile.certifications.map((item) => ({
      ...item,
      documentIds: [...item.documentIds],
    })),
    workHistory: profile.workHistory.map((item) => ({ ...item })),
    languages: [...profile.languages],
    patientGroups: [...profile.patientGroups],
    equipment: profile.equipment.map((item) => ({ ...item })),
    pricing: profile.pricing.map((item) => ({ ...item })),
    workPreferences: [...profile.workPreferences],
    shiftPreferences: [...profile.shiftPreferences],
    trustBadges: profile.trustBadges.map((item) => ({
      ...item,
      sourceCredentialIds: [...item.sourceCredentialIds],
    })),
    serviceOfferings: profile.serviceOfferings.map((item) => ({
      ...item,
      patientGroups: [...item.patientGroups],
      modes: [...item.modes],
      deliveryTypes: [...item.deliveryTypes],
      urgencyTypes: [...item.urgencyTypes],
      pricing: item.pricing.map((price) => ({ ...price })),
    })),
    safetyReview: {
      ...profile.safetyReview,
      signalCodes: [...profile.safetyReview.signalCodes],
      signals: profile.safetyReview.signals.map((signal) => ({
        ...signal,
        matchedTerms: [...signal.matchedTerms],
      })),
    },
  });
}

export function marketplaceSearchFacets(profile: ProfessionalMarketplaceProfile) {
  const prices = profile.pricing.map((entry) => entry.amount).filter((amount) => Number.isFinite(amount));
  return Object.freeze({
    providerCategories: [...profile.providerCategories],
    patientGroups: [...profile.patientGroups],
    tools: profile.equipment.map((entry) => entry.tool),
    equipment: profile.equipment.map((entry) => `${entry.tool}:${entry.familiarity}`),
    workPreferences: [...profile.workPreferences],
    shiftPreferences: [...profile.shiftPreferences],
    deliveryTypes: uniqueStrings(profile.serviceOfferings.flatMap((offering) => offering.deliveryTypes)),
    urgencyTypes: uniqueStrings(profile.serviceOfferings.flatMap((offering) => offering.urgencyTypes)),
    modes: uniqueStrings(profile.serviceOfferings.flatMap((offering) => offering.modes)),
    trustBadges: profile.trustBadges
      .filter((badge) => badge.status === 'approved' && !isExpiredIso(badge.expiresAt))
      .map((badge) => badge.type),
    homeVisits: profile.homeVisits,
    remoteConsultations: profile.remoteConsultations,
    emergencyAvailability: profile.emergencyAvailability,
    serviceRadiusKm: profile.serviceRadiusKm,
    escrowPreference: profile.escrowPreference,
    yearsOfExperience: profile.yearsOfExperience,
    priceRange:
      prices.length > 0
        ? {
            min: Math.min(...prices),
            max: Math.max(...prices),
            currency: profile.pricing[0]?.currency ?? 'NGN',
          }
        : undefined,
  });
}

export function assessHealthcareMarketplaceSafety(
  values: ReadonlyArray<string | undefined>,
): HealthcareMarketplaceSafetyReview {
  const content = values.filter(Boolean).join(' ').toLowerCase();
  const signals = HEALTHCARE_MARKETPLACE_SAFETY_RULES.map((rule) => ({
    rule,
    matchedTerms: rule.terms.filter((term) => content.includes(term)),
  }))
    .filter(({ matchedTerms }) => matchedTerms.length > 0)
    .map<HealthcareMarketplaceModerationSignal>(({ rule, matchedTerms }) => ({
      code: rule.code,
      severity: rule.severity,
      matchedTerms: Object.freeze([...matchedTerms]),
      message: rule.message,
    }));
  const reviewRequired = signals.length > 0;
  const credentialConcern = signals.some((signal) => signal.code === 'fake_credential_signal');
  const medicalConcern = signals.some((signal) => signal.severity === 'high' || signal.code.includes('claim'));

  return Object.freeze({
    moderationSafe: !reviewRequired,
    reviewRequired,
    reviewGate: credentialConcern ? 'credential_review' : medicalConcern ? 'medical_safety_review' : reviewRequired ? 'human_review' : 'none',
    signalCodes: Object.freeze(signals.map((signal) => signal.code)),
    signals: Object.freeze(signals),
    publicGuidance: reviewRequired
      ? 'Hold profile publication and search amplification until healthcare safety review is complete.'
      : 'No healthcare marketplace safety block required.',
  });
}

function normalizeProviderCategories(values: ReadonlyArray<string | undefined>) {
  const known = normalizeKnownList(values, HEALTHCARE_PROVIDER_CATEGORIES, true);
  return known.length > 0 ? known : ['home_carer'];
}

function normalizeQualifications(
  incoming?: ReadonlyArray<Partial<ProfessionalQualification>>,
  existing: ReadonlyArray<ProfessionalQualification> = [],
): ProfessionalQualification[] {
  return [
    ...existing,
    ...(incoming || []).map((item) => ({
      id: optionalText(item.id, 120) ?? createId('qualification'),
      title: optionalText(item.title, 160) ?? 'Healthcare qualification',
      institution: optionalText(item.institution, 160),
      yearAwarded: normalizeYear(item.yearAwarded),
      verifiedStatus: normalizeVerificationState(item.verifiedStatus, 'submitted'),
    })),
  ];
}

function normalizeCredentials(
  incoming?: ReadonlyArray<Partial<ProfessionalCredential>>,
  existing: ReadonlyArray<ProfessionalCredential> = [],
): ProfessionalCredential[] {
  return [
    ...existing,
    ...(incoming || []).map((item) => ({
      id: optionalText(item.id, 120) ?? createId('credential'),
      credentialType: normalizeKnownValue(
        item.credentialType,
        HEALTHCARE_CREDENTIAL_TYPES,
        'professional_license',
      ) as HealthcareCredentialType,
      title: optionalText(item.title, 180) ?? 'Healthcare credential',
      issuingBody: optionalText(item.issuingBody, 160),
      jurisdiction: optionalText(item.jurisdiction, 120),
      licenseNumberLast4: last4(item.licenseNumberLast4),
      issuedAt: optionalIso(item.issuedAt),
      expiresAt: optionalIso(item.expiresAt),
      verificationStatus: normalizeVerificationState(item.verificationStatus, 'submitted'),
      documentIds: uniqueStrings(item.documentIds || []),
    })),
  ];
}

function normalizeWorkHistory(
  incoming?: ReadonlyArray<Partial<ProfessionalWorkHistory>>,
  existing: ReadonlyArray<ProfessionalWorkHistory> = [],
): ProfessionalWorkHistory[] {
  return [
    ...existing,
    ...(incoming || []).map((item) => ({
      id: optionalText(item.id, 120) ?? createId('work_history'),
      organization: optionalText(item.organization, 180) ?? 'Healthcare organization',
      role: optionalText(item.role, 160) ?? 'Care provider',
      startedAt: optionalIso(item.startedAt),
      endedAt: optionalIso(item.endedAt),
      current: item.current ?? !item.endedAt,
      location: optionalText(item.location, 160),
      description: optionalText(item.description, 600),
      verifiedStatus: normalizeVerificationState(item.verifiedStatus, 'submitted'),
    })),
  ];
}

function normalizeEquipment(
  incoming?: ReadonlyArray<Partial<ProfessionalEquipmentFamiliarity>>,
  existing: ReadonlyArray<ProfessionalEquipmentFamiliarity> = [],
): ProfessionalEquipmentFamiliarity[] {
  const combined = [
    ...existing,
    ...(incoming || [])
      .map((item) => ({
        tool: normalizeKnownValue(item.tool, HEALTHCARE_TOOL_KINDS, undefined),
        familiarity: normalizeKnownValue(item.familiarity, EQUIPMENT_FAMILIARITY_LEVELS, 'beginner'),
      }))
      .filter((item): item is ProfessionalEquipmentFamiliarity => Boolean(item.tool)),
  ];
  const byTool = new Map<string, ProfessionalEquipmentFamiliarity>();
  for (const item of combined) {
    byTool.set(item.tool, item);
  }
  return [...byTool.values()];
}

function normalizePricing(
  incoming?: ReadonlyArray<Partial<ProfessionalPricingEntry>>,
  existing: ReadonlyArray<ProfessionalPricingEntry> = [],
  emergencyPricing?: number,
): ProfessionalPricingEntry[] {
  const normalized = [
    ...existing,
    ...(incoming || []).map((item) => ({
      unit: normalizeKnownValue(item.unit, PROVIDER_PRICING_UNITS, 'hourly') as ProviderPricingUnit,
      amount: normalizeMoney(item.amount),
      currency: optionalText(item.currency, 8) ?? 'NGN',
      label: optionalText(item.label, 120),
    })),
    ...(emergencyPricing === undefined
      ? []
      : [
          {
            unit: 'emergency' as const,
            amount: normalizeMoney(emergencyPricing),
            currency: 'NGN',
            label: 'Emergency callout',
          },
        ]),
  ].filter((item) => item.amount >= 0);
  return normalized.length > 0
    ? normalized
    : [{ unit: 'consultation', amount: 0, currency: 'NGN', label: 'Consultation' }];
}

function normalizeServiceOfferings(
  incoming: ReadonlyArray<Partial<ProfessionalServiceOffering>> | undefined,
  existing: ReadonlyArray<ProfessionalServiceOffering> = [],
  fallbackCategory: string,
  fallbackPricing: ReadonlyArray<ProfessionalPricingEntry>,
): ProfessionalServiceOffering[] {
  const normalized = [
    ...existing,
    ...(incoming || []).map((item) => ({
      id: optionalText(item.id, 120) ?? createId('service'),
      name: optionalText(item.name, 160) ?? 'Healthcare service',
      category: optionalText(item.category, 120) ?? fallbackCategory,
      patientGroups: normalizeKnownList(item.patientGroups || [], PATIENT_GROUP_SPECIALIZATIONS) as PatientGroupSpecialization[],
      modes: uniqueStrings(item.modes || ['video']),
      deliveryTypes: normalizeKnownList(
        item.deliveryTypes || ['remote'],
        PROVIDER_DELIVERY_TYPES,
      ) as ProviderDeliveryType[],
      urgencyTypes: normalizeKnownList(
        item.urgencyTypes || ['routine'],
        PROVIDER_URGENCY_TYPES,
      ) as ProviderUrgencyType[],
      durationMinutes: normalizeNonNegativeInteger(item.durationMinutes, 30) || 30,
      pricing: normalizePricing(item.pricing, fallbackPricing),
      active: item.active ?? true,
    })),
  ];

  return normalized.length > 0
    ? normalized
    : [
        {
          id: createId('service'),
          name: 'Healthcare support',
          category: fallbackCategory,
          patientGroups: [],
          modes: ['video'],
          deliveryTypes: ['remote'],
          urgencyTypes: ['routine'],
          durationMinutes: 30,
          pricing: fallbackPricing,
          active: true,
        },
      ];
}

function normalizeTrustBadges(
  incoming: ReadonlyArray<Partial<ProfessionalTrustBadge>> | undefined,
  existing: ReadonlyArray<ProfessionalTrustBadge> = [],
  credentials: ReadonlyArray<ProfessionalCredential>,
): ProfessionalTrustBadge[] {
  const approvedCredentials = credentials.filter(
    (credential) =>
      credential.verificationStatus === 'approved' &&
      !isExpiredIso(credential.expiresAt),
  );
  const approvedCredentialIds = approvedCredentials.map((credential) => credential.id);
  const earliestCredentialExpiry = approvedCredentials
    .map((credential) => credential.expiresAt)
    .filter((value): value is string => Boolean(value))
    .sort()[0];
  const derivedBadges =
    approvedCredentialIds.length > 0
      ? [
          {
            type: 'credential_verified' as const,
            label: 'Credential verified',
            status: 'approved' as const,
            sourceCredentialIds: approvedCredentialIds,
            issuedAt: new Date().toISOString(),
            expiresAt: earliestCredentialExpiry,
          },
        ]
      : [];
  return [
    ...existing,
    ...derivedBadges,
    ...(incoming || []).map((item) => ({
      type: normalizeKnownValue(
        item.type,
        HEALTHCARE_TRUST_BADGE_TYPES,
        'credential_verified',
      ) as HealthcareTrustBadgeType,
      label: optionalText(item.label, 120) ?? 'Healthcare trust badge',
      status: normalizeVerificationState(item.status, 'submitted'),
      sourceCredentialIds: uniqueStrings(item.sourceCredentialIds || []),
      issuedAt: optionalIso(item.issuedAt),
      expiresAt: optionalIso(item.expiresAt),
    })),
  ].filter((badge) => !isExpiredIso(badge.expiresAt));
}

function isExpiredIso(value?: string) {
  if (!value) {
    return false;
  }

  const expiresAt = new Date(value).getTime();
  return Number.isFinite(expiresAt) && expiresAt < Date.now();
}

function normalizeKnownList(
  values: ReadonlyArray<string | undefined>,
  allowed: ReadonlyArray<string>,
  allowDynamic = false,
) {
  return uniqueStrings(values).filter((value) => allowDynamic || allowed.includes(value));
}

function normalizeKnownValue(
  value: unknown,
  allowed: ReadonlyArray<string>,
  fallback: string | undefined,
) {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return normalized && allowed.includes(normalized) ? normalized : fallback;
}

function normalizeVerificationState(
  value: unknown,
  fallback: HealthcareVerificationState,
): HealthcareVerificationState {
  return normalizeKnownValue(value, HEALTHCARE_VERIFICATION_STATES, fallback) as HealthcareVerificationState;
}

function normalizeYear(value: unknown) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : undefined;
}

function normalizeNonNegativeInteger(value: unknown, fallback: number) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : fallback;
}

function normalizePositiveNumber(value: unknown, fallback?: number) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function normalizeMoney(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 100) / 100 : 0;
}

function optionalText(value: unknown, maxLength: number) {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : undefined;
}

function optionalIso(value: unknown) {
  if (typeof value !== 'string') {
    return undefined;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function uniqueStrings(values: ReadonlyArray<string | undefined>) {
  return Array.from(
    new Set(
      values
        .map((value) => (typeof value === 'string' ? value.trim().toLowerCase() : ''))
        .filter(Boolean),
    ),
  );
}

function last4(value: unknown) {
  const text = optionalText(value, 80);
  return text ? text.slice(-4) : undefined;
}

function createId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function deepFreezeProfile(profile: ProfessionalMarketplaceProfile): ProfessionalMarketplaceProfile {
  return Object.freeze({
    ...profile,
    providerCategories: Object.freeze([...profile.providerCategories]),
    dynamicCategoryLabels: Object.freeze([...profile.dynamicCategoryLabels]),
    qualifications: Object.freeze(profile.qualifications.map((item) => Object.freeze({ ...item }))),
    credentials: Object.freeze(
      profile.credentials.map((item) =>
        Object.freeze({ ...item, documentIds: Object.freeze([...item.documentIds]) }),
      ),
    ),
    certifications: Object.freeze(
      profile.certifications.map((item) =>
        Object.freeze({ ...item, documentIds: Object.freeze([...item.documentIds]) }),
      ),
    ),
    workHistory: Object.freeze(profile.workHistory.map((item) => Object.freeze({ ...item }))),
    languages: Object.freeze([...profile.languages]),
    patientGroups: Object.freeze([...profile.patientGroups]),
    equipment: Object.freeze(profile.equipment.map((item) => Object.freeze({ ...item }))),
    pricing: Object.freeze(profile.pricing.map((item) => Object.freeze({ ...item }))),
    workPreferences: Object.freeze([...profile.workPreferences]),
    shiftPreferences: Object.freeze([...profile.shiftPreferences]),
    trustBadges: Object.freeze(
      profile.trustBadges.map((item) =>
        Object.freeze({ ...item, sourceCredentialIds: Object.freeze([...item.sourceCredentialIds]) }),
      ),
    ),
    serviceOfferings: Object.freeze(
      profile.serviceOfferings.map((item) =>
        Object.freeze({
          ...item,
          patientGroups: Object.freeze([...item.patientGroups]),
          modes: Object.freeze([...item.modes]),
          deliveryTypes: Object.freeze([...item.deliveryTypes]),
          urgencyTypes: Object.freeze([...item.urgencyTypes]),
          pricing: Object.freeze(item.pricing.map((price) => Object.freeze({ ...price }))),
        }),
      ),
    ),
    safetyReview: Object.freeze({
      ...profile.safetyReview,
      signalCodes: Object.freeze([...profile.safetyReview.signalCodes]),
      signals: Object.freeze(
        profile.safetyReview.signals.map((signal) =>
          Object.freeze({ ...signal, matchedTerms: Object.freeze([...signal.matchedTerms]) }),
        ),
      ),
    }),
  });
}

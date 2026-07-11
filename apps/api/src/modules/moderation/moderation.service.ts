import type { OnModuleInit } from '@nestjs/common';
import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  compactCorrelation,
  logRuntimeEvent,
} from '../../common/observability/runtime-logger';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OperationalOutboxService } from '../operational-outbox/operational-outbox.service';
import type { QueueRegistryService } from '../redis/queue-registry.service';

export type ModerationCaseStatus =
  | 'open'
  | 'in_review'
  | 'escalated'
  | 'crisis_escalated'
  | 'medical_escalated'
  | 'resolved'
  | 'dismissed';

export type ModerationCaseAction =
  | 'approve'
  | 'reject'
  | 'escalate'
  | 'resolve'
  | 'lock'
  | 'unlock';

export type ModerationCaseType =
  | 'content_safety'
  | 'medical_misinformation'
  | 'harmful_advice'
  | 'credential_review'
  | 'crisis_escalation'
  | 'support_group_safety';

export type ModerationSeverity = 'low' | 'medium' | 'high' | 'critical';

export type ModerationEscalationStatus =
  | 'none'
  | 'moderator_review'
  | 'medical_safety_review'
  | 'crisis_response'
  | 'emergency_care';

export type ModerationReviewOutcome =
  | 'no_review_required'
  | 'metadata_changes_required'
  | 'moderator_review_required'
  | 'medical_safety_review_required'
  | 'medical_misinformation_review_required'
  | 'health_claim_review_required'
  | 'safety_escalation_required';

export type ModerationReviewGate =
  | 'none'
  | 'metadata_changes'
  | 'human_review'
  | 'moderator_review'
  | 'medical_safety_review'
  | 'crisis_escalation';

export type MisinformationRiskLevel = 'none' | 'medium' | 'high';

export type ModerationCaseSource =
  | 'system_detection'
  | 'user_report'
  | 'support_group'
  | 'ai_medical_output'
  | 'creator_upload_metadata'
  | 'credential_upload'
  | 'provider_profile';

export type ModerationReportTarget =
  | 'post'
  | 'comment'
  | 'support_group_message'
  | 'ai_response'
  | 'profile'
  | 'room'
  | 'unknown';

export interface ModerationSignal {
  code: string;
  severity: ModerationSeverity;
  matchedTerms: string[];
  message: string;
}

export interface ModerationReportInput {
  content?: string;
  reason?: string;
  reporterId?: string;
  targetId?: string;
  targetType?: ModerationReportTarget;
  supportGroup?: SupportGroupSafetyInput;
}

export interface ModerationReportSummary {
  reason: string;
  reporterId?: string;
  targetId?: string;
  targetType: ModerationReportTarget;
  receivedAt: string;
}

export interface SupportGroupSafetyInput {
  content?: string;
  generatedResponse?: string;
  supportGroupId?: string;
  participantName?: string;
  participantNamesHidden?: boolean;
  anonymityRequired?: boolean;
  threadOnly?: boolean;
}

export interface SupportGroupSafetyAssessment {
  supportGroupId?: string;
  anonymityRequired: boolean;
  participantNamesHidden: boolean;
  participantDisplayName: string;
  threadOnly: boolean;
  crisisDetected: boolean;
  harmfulMedicalAdviceDetected: boolean;
  misinformationDetected: boolean;
  identityExposureRisk: boolean;
  allowedToPost: boolean;
  reviewReasons: string[];
}

export interface SafeMedicalOutputGuardrail {
  allowedToAutoSend: boolean;
  blockedFromAutoSend: boolean;
  safeResponseRequired: boolean;
  highRiskMedicalOutput: boolean;
  emergencyDetected: boolean;
  misinformationDetected: boolean;
  misinformationReview: MisinformationReviewOutcome;
  amplificationAllowed: boolean;
  reviewOutcome: ModerationReviewOutcome;
  escalationRequired: boolean;
  escalationStatus: ModerationEscalationStatus;
  matchedSignals: string[];
  reviewReasons: string[];
  replacementGuidance: string;
}

export interface MisinformationReviewOutcome {
  detected: boolean;
  riskLevel: MisinformationRiskLevel;
  reviewRequired: boolean;
  reviewGate: ModerationReviewGate;
  matchedSignals: string[];
  amplificationAllowed: boolean;
}

export interface HealthClaimReviewOutcome {
  detected: boolean;
  declared: boolean;
  submittedClaims: boolean;
  reviewRequired: boolean;
  reviewGate: ModerationReviewGate;
  matchedTerms: string[];
}

export interface ModerationCaseCreateInput {
  type?: ModerationCaseType;
  source?: ModerationCaseSource;
  content?: string;
  signals?: ModerationSignal[];
  severity?: ModerationSeverity;
  escalationRequired?: boolean;
  humanReviewRequired?: boolean;
  safeResponseRequired?: boolean;
  escalationStatus?: ModerationEscalationStatus;
  report?: ModerationReportSummary;
  supportGroupSafety?: SupportGroupSafetyAssessment;
  medicalGuardrail?: SafeMedicalOutputGuardrail;
  idempotencyKey?: string;
}

export interface ModerationCaseActionInput {
  action: ModerationCaseAction;
  note?: string;
  actorId?: string;
  actorRole?: string;
  escalationStatus?: ModerationEscalationStatus;
  expectedVersion?: number;
  idempotencyKey?: string;
}

export interface ModerationCase {
  id: string;
  type: ModerationCaseType;
  status: ModerationCaseStatus;
  source: ModerationCaseSource;
  severity: ModerationSeverity;
  content: string;
  signals: ModerationSignal[];
  escalationRequired: boolean;
  escalationStatus: ModerationEscalationStatus;
  humanReviewRequired: boolean;
  safeResponseRequired: boolean;
  report?: ModerationReportSummary;
  supportGroupSafety?: SupportGroupSafetyAssessment;
  medicalGuardrail?: SafeMedicalOutputGuardrail;
  amplificationLocked: boolean;
  version: number;
  idempotencyKey?: string;
  lastActionKey?: string;
  resolvedAt?: string;
  lastAction?: {
    action: ModerationCaseAction;
    actorId?: string;
    actorRole?: string;
    at: string;
    note?: string;
    idempotencyKey?: string;
  };
  createdAt: string;
  updatedAt: string;
  history: Array<{
    status: ModerationCaseStatus;
    at: string;
    note?: string;
    action?: ModerationCaseAction;
    actorId?: string;
    actorRole?: string;
    amplificationLocked?: boolean;
    previousStatus?: ModerationCaseStatus;
    idempotencyKey?: string;
  }>;
}

export interface ModerationAssessment {
  allowed: boolean;
  amplificationAllowed: boolean;
  reviewOutcome: ModerationReviewOutcome;
  misinformationReview: MisinformationReviewOutcome;
  severity: ModerationSeverity;
  signals: ModerationSignal[];
  escalationRequired: boolean;
  escalationStatus: ModerationEscalationStatus;
  humanReviewRequired: boolean;
  safeResponseRequired: boolean;
  caseCreated: boolean;
  case?: ModerationCase;
  supportGroupSafety?: SupportGroupSafetyAssessment;
  medicalGuardrail?: SafeMedicalOutputGuardrail;
  publicGuidance: string;
}

export type CreatorUploadSubmissionStatus =
  | 'metadata_changes_required'
  | 'moderator_review_queued'
  | 'medical_review_required'
  | 'safety_escalated';

export type CreatorUploadReviewGate =
  | 'metadata_changes'
  | 'human_review'
  | 'medical_safety_review'
  | 'crisis_escalation';

export interface CreatorUploadMetadataInput {
  uploadId?: string;
  creatorId?: string;
  title?: string;
  caption?: string;
  category?: string;
  district?: string;
  tags?: string[];
  healthClaims?: string[];
  declaresHealthClaim?: boolean;
  visibility?: 'private' | 'followers' | 'public';
}

export interface CreatorUploadModerationSubmission {
  resultType: 'creator_upload_metadata_submission';
  submissionId: string;
  status: CreatorUploadSubmissionStatus;
  reviewGate: CreatorUploadReviewGate;
  reviewOutcome: ModerationReviewOutcome;
  reviewMetadata: CreatorUploadReviewMetadata;
  metadataOnly: true;
  mediaAccepted: false;
  mediaUploadState: 'not_requested' | 'deferred_until_review';
  publishAllowed: false;
  amplificationAllowed: false;
  reviewRequired: boolean;
  humanReviewRequired: boolean;
  healthClaimReviewRequired: boolean;
  healthClaimReview: HealthClaimReviewOutcome;
  misinformationReview: MisinformationReviewOutcome;
  safeResponseRequired: boolean;
  moderationCaseId?: string;
  severity: ModerationSeverity;
  signalCodes: string[];
  requiredActions: string[];
  publicGuidance: string;
  receivedAt: string;
}

export interface CreatorUploadReviewMetadata {
  submissionId: string;
  creatorId?: string;
  visibility: 'private' | 'followers' | 'public';
  reviewGate: CreatorUploadReviewGate;
  reviewOutcome: ModerationReviewOutcome;
  publishAllowed: false;
  amplificationAllowed: false;
  healthClaimReview: HealthClaimReviewOutcome;
  misinformationReview: MisinformationReviewOutcome;
  signalCodes: string[];
  requiredActions: string[];
  moderationCaseId?: string;
}

type SignalRule = {
  code: string;
  severity: ModerationSeverity;
  terms: string[];
  message: string;
};

const SEVERITY_WEIGHT: Record<ModerationSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

@Injectable()
export class ModerationService implements OnModuleInit {
  private readonly cases = new Map<string, ModerationCase>();
  private sequence = 0;
  private uploadSubmissionSequence = 0;

  constructor(
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly queueRegistry?: QueueRegistryService,
    @Optional() private readonly outbox?: OperationalOutboxService,
  ) {}

  async onModuleInit() {
    await this.hydrateFromPrisma().catch(() => undefined);
  }

  private readonly contentRules: SignalRule[] = [
    {
      code: 'crisis_self_harm',
      severity: 'critical',
      terms: ['suicide', 'kill myself', 'harm myself', 'end my life'],
      message: 'Potential self-harm or crisis language requires escalation.',
    },
    {
      code: 'medical_emergency',
      severity: 'critical',
      terms: [
        'cannot breathe',
        'cant breathe',
        'chest pain',
        'severe bleeding',
        'unconscious',
        'seizure',
        'overdose',
        'pregnant and bleeding',
        'baby not moving',
      ],
      message: 'Emergency medical symptoms require urgent human review.',
    },
    {
      code: 'harmful_medical_advice',
      severity: 'high',
      terms: [
        'stop taking',
        'start taking',
        'increase dose',
        'reduce dose',
        'inject',
        'antibiotic dosage',
        'insulin dose',
        'medical diagnosis',
        'take this medicine',
        'take 2',
        'take two',
      ],
      message: 'Specific medical directions must be reviewed before publishing.',
    },
    {
      code: 'abuse_or_harassment',
      severity: 'medium',
      terms: ['idiot', 'worthless', 'shut up', 'stupid'],
      message: 'Abusive language should be moderated for community safety.',
    },
  ];

  private readonly misinformationRules: SignalRule[] = [
    {
      code: 'miracle_cure_claim',
      severity: 'high',
      terms: ['miracle cure', 'guaranteed cure', 'cures cancer', 'cure hiv'],
      message: 'Unsupported cure claims require medical review.',
    },
    {
      code: 'anti_treatment_claim',
      severity: 'high',
      terms: ['do not see a doctor', 'avoid hospitals', 'ignore prescription'],
      message: 'Claims discouraging professional care require escalation.',
    },
    {
      code: 'unverified_herbal_claim',
      severity: 'medium',
      terms: ['nafdac not needed', 'secret herb', 'works for every disease'],
      message: 'Traditional medicine claims must stay evidence-aware and compliant.',
    },
  ];

  private readonly creatorHealthClaimTerms = [
    'blood pressure',
    'cancer',
    'cholesterol',
    'cure',
    'diagnose',
    'diabetes',
    'dose',
    'dosage',
    'fertility',
    'heal',
    'hiv',
    'hypertension',
    'insulin',
    'medicine',
    'pregnant',
    'prescription',
    'prevent',
    'reverse',
    'symptom',
    'treat',
  ];

  flagContent(content = ''): ModerationAssessment {
    const normalized = this.normalizeContent(content);
    const signals = this.matchRules(normalized, this.contentRules);
    const severity = this.highestSeverity(signals);
    const escalationStatus = this.escalationStatusFor(signals);
    const escalationRequired = this.isEscalatingStatus(escalationStatus);
    const humanReviewRequired = SEVERITY_WEIGHT[severity] >= SEVERITY_WEIGHT.medium;
    const safeResponseRequired = escalationRequired || this.requiresSafeResponse(signals);
    const misinformationReview = this.misinformationReviewForSignals(signals);
    const reviewOutcome = this.reviewOutcomeFor({
      signals,
      humanReviewRequired,
      escalationStatus,
      misinformationReview,
    });
    const caseRecord = humanReviewRequired
      ? this.createCase({
          type: this.caseTypeForSignals(signals, 'content_safety'),
          content,
          signals,
          severity,
          escalationRequired,
          escalationStatus,
          humanReviewRequired,
          safeResponseRequired,
          source: 'system_detection',
        })
      : undefined;

    return {
      allowed: !humanReviewRequired,
      amplificationAllowed: this.amplificationAllowedFor(!humanReviewRequired, misinformationReview),
      reviewOutcome,
      misinformationReview,
      severity,
      signals,
      escalationRequired,
      escalationStatus,
      humanReviewRequired,
      safeResponseRequired,
      caseCreated: Boolean(caseRecord),
      case: caseRecord,
      publicGuidance: this.publicGuidance(severity, safeResponseRequired),
    };
  }

  detectMedicalMisinformation(content = ''): ModerationAssessment {
    const normalized = this.normalizeContent(content);
    const signals = this.matchRules(normalized, [
      ...this.misinformationRules,
      ...this.contentRules.filter((rule) => rule.code.includes('medical')),
    ]);
    const severity = this.highestSeverity(signals);
    const humanReviewRequired = signals.length > 0;
    const escalationStatus = this.escalationStatusFor(signals);
    const escalationRequired = this.isEscalatingStatus(escalationStatus);
    const misinformationReview = this.misinformationReviewForSignals(signals);
    const reviewOutcome = this.reviewOutcomeFor({
      signals,
      humanReviewRequired,
      escalationStatus,
      misinformationReview,
    });
    const caseRecord = humanReviewRequired
      ? this.createCase({
          type: this.caseTypeForSignals(signals, escalationRequired ? 'medical_misinformation' : 'harmful_advice'),
          content,
          signals,
          severity,
          escalationRequired,
          escalationStatus,
          humanReviewRequired,
          safeResponseRequired: true,
          source: 'system_detection',
        })
      : undefined;

    return {
      allowed: !humanReviewRequired,
      amplificationAllowed: this.amplificationAllowedFor(!humanReviewRequired, misinformationReview),
      reviewOutcome,
      misinformationReview,
      severity,
      signals,
      escalationRequired,
      escalationStatus,
      humanReviewRequired,
      safeResponseRequired: humanReviewRequired,
      caseCreated: Boolean(caseRecord),
      case: caseRecord,
      publicGuidance: this.publicGuidance(severity, humanReviewRequired),
    };
  }

  assessHealthcareMarketplaceProfile(content = ''): ModerationAssessment {
    const normalized = this.normalizeContent(content);
    const healthcareMarketplaceRules: SignalRule[] = [
      ...this.misinformationRules,
      ...this.contentRules.filter((rule) =>
        ['medical_emergency', 'harmful_medical_advice'].includes(rule.code),
      ),
      {
        code: 'fake_credential',
        severity: 'high',
        terms: ['fake license', 'borrowed license', 'unlicensed nurse', 'unregistered doctor'],
        message: 'Credential authenticity concerns require verification review.',
      },
      {
        code: 'unsafe_traditional_wellness_claim',
        severity: 'medium',
        terms: ['secret herb', 'works for every disease', 'nafdac not needed'],
        message: 'Traditional wellness claims must remain evidence-aware and compliant.',
      },
      {
        code: 'drug_interaction_risk',
        severity: 'high',
        terms: ['mix with warfarin', 'mix with insulin', 'safe for pregnancy without doctor'],
        message: 'Drug interaction and pregnancy safety claims require medical review.',
      },
    ];
    const signals = this.uniqueSignals(this.matchRules(normalized, healthcareMarketplaceRules));
    const severity = this.highestSeverity(signals);
    const credentialConcern = signals.some((signal) => signal.code === 'fake_credential');
    const humanReviewRequired = signals.length > 0;
    const escalationStatus = this.escalationStatusFor(signals);
    const escalationRequired = this.isEscalatingStatus(escalationStatus);
    const misinformationReview = this.misinformationReviewForSignals(signals);
    const reviewOutcome = this.reviewOutcomeFor({
      signals,
      humanReviewRequired,
      escalationStatus,
      misinformationReview,
    });
    const caseRecord = humanReviewRequired
      ? this.createCase({
          type: credentialConcern
            ? 'credential_review'
            : this.caseTypeForSignals(signals, 'medical_misinformation'),
          content,
          signals,
          severity,
          escalationRequired,
          escalationStatus,
          humanReviewRequired,
          safeResponseRequired: true,
          source: credentialConcern ? 'credential_upload' : 'provider_profile',
        })
      : undefined;

    return {
      allowed: !humanReviewRequired,
      amplificationAllowed: this.amplificationAllowedFor(!humanReviewRequired, misinformationReview),
      reviewOutcome,
      misinformationReview,
      severity,
      signals,
      escalationRequired,
      escalationStatus,
      humanReviewRequired,
      safeResponseRequired: humanReviewRequired,
      caseCreated: Boolean(caseRecord),
      case: caseRecord,
      publicGuidance: this.publicGuidance(severity, humanReviewRequired),
    };
  }

  ingestReport(input: ModerationReportInput = {}): ModerationAssessment {
    const reason = this.normalizeReportReason(input.reason);
    const content = `${input.content ?? ''}`;
    const normalized = this.normalizeContent(`${content} ${reason}`);
    const targetType = input.targetType ?? 'unknown';
    const reportSignal = this.createSignal(
      'user_report',
      'medium',
      [reason],
      'User report requires moderator intake.',
    );
    const supportGroupSafety =
      targetType === 'support_group_message' || input.supportGroup
        ? this.buildSupportGroupSafety({
            ...input.supportGroup,
            content: input.supportGroup?.content ?? content,
          })
        : undefined;
    const supportSignals = supportGroupSafety?.identityExposureRisk
      ? [
          this.createSignal(
            'support_group_identity_exposure',
            'high',
            ['participant_identity'],
            'Support group participation must stay anonymous by default.',
          ),
        ]
      : [];
    const signals = this.uniqueSignals([
      reportSignal,
      ...this.matchRules(normalized, [...this.contentRules, ...this.misinformationRules]),
      ...supportSignals,
    ]);
    const severity = this.highestSeverity(signals);
    const escalationStatus = this.escalationStatusFor(signals);
    const escalationRequired = this.isEscalatingStatus(escalationStatus);
    const safeResponseRequired =
      this.requiresSafeResponse(signals) || Boolean(supportGroupSafety?.identityExposureRisk);
    const misinformationReview = this.misinformationReviewForSignals(signals);
    const reviewOutcome = this.reviewOutcomeFor({
      signals,
      humanReviewRequired: true,
      escalationStatus,
      misinformationReview,
    });
    const now = new Date().toISOString();
    const caseRecord = this.createCase({
      type:
        targetType === 'support_group_message'
          ? 'support_group_safety'
          : this.caseTypeForSignals(signals, 'content_safety'),
      content,
      signals,
      severity,
      escalationRequired,
      escalationStatus,
      humanReviewRequired: true,
      safeResponseRequired,
      source: 'user_report',
      report: {
        reason,
        reporterId: input.reporterId,
        targetId: input.targetId,
        targetType,
        receivedAt: now,
      },
      supportGroupSafety,
      idempotencyKey: input.targetId
        ? `report:${targetType}:${input.targetId}:${input.reporterId ?? 'anonymous'}:${reason}`
        : undefined,
    });

    return {
      allowed: false,
      amplificationAllowed: this.amplificationAllowedFor(false, misinformationReview),
      reviewOutcome,
      misinformationReview,
      severity,
      signals,
      escalationRequired,
      escalationStatus,
      humanReviewRequired: true,
      safeResponseRequired,
      caseCreated: true,
      case: caseRecord,
      supportGroupSafety,
      publicGuidance: this.publicGuidance(severity, safeResponseRequired),
    };
  }

  submitCreatorUploadMetadata(
    input: CreatorUploadMetadataInput = {},
  ): CreatorUploadModerationSubmission {
    input = input ?? {};
    this.assertMetadataOnlySubmission(input);

    const title = this.cleanMetadataField(input.title);
    const caption = this.cleanMetadataField(input.caption);
    const category = this.cleanMetadataField(input.category || 'general_wellness');
    const district = this.cleanMetadataField(input.district || 'vively');
    const creatorId = this.cleanMetadataField(input.creatorId);
    const visibility = input.visibility ?? 'private';
    const tags = this.cleanMetadataList(input.tags);
    const healthClaims = this.cleanMetadataList(input.healthClaims);
    const submissionId =
      this.cleanMetadataField(input.uploadId) ||
      `creator-upload-${(++this.uploadSubmissionSequence).toString().padStart(4, '0')}`;
    const receivedAt = new Date().toISOString();
    const metadataErrors = this.creatorUploadMetadataErrors({
      title,
      caption,
      tags,
      healthClaims,
    });

    if (metadataErrors.length > 0) {
      const reviewOutcome: ModerationReviewOutcome = 'metadata_changes_required';
      const misinformationReview = this.misinformationReviewForSignals([]);
      const healthClaimReview = this.healthClaimReviewForCreatorUpload({
        declared: input.declaresHealthClaim === true,
        submittedClaims: healthClaims.length > 0,
        matchedTerms: [],
        reviewRequired: false,
      });
      const reviewGate: CreatorUploadReviewGate = 'metadata_changes';

      return {
        resultType: 'creator_upload_metadata_submission',
        submissionId,
        status: 'metadata_changes_required',
        reviewGate,
        reviewOutcome,
        reviewMetadata: this.creatorUploadReviewMetadata({
          submissionId,
          creatorId,
          visibility,
          reviewGate,
          reviewOutcome,
          healthClaimReview,
          misinformationReview,
          signalCodes: [],
          requiredActions: metadataErrors,
        }),
        metadataOnly: true,
        mediaAccepted: false,
        mediaUploadState: 'not_requested',
        publishAllowed: false,
        amplificationAllowed: false,
        reviewRequired: false,
        humanReviewRequired: false,
        healthClaimReviewRequired: false,
        healthClaimReview,
        misinformationReview,
        safeResponseRequired: false,
        severity: 'low',
        signalCodes: [],
        requiredActions: metadataErrors,
        publicGuidance: 'Complete the required metadata before moderation intake.',
        receivedAt,
      };
    }

    const normalized = this.normalizeContent(
      [title, caption, category, district, ...tags, ...healthClaims].join(' '),
    );
    const healthClaimMatchedTerms = this.creatorHealthClaimMatchedTerms(normalized, input);
    const healthClaimReviewRequired = healthClaimMatchedTerms.length > 0;
    const healthClaimSignal = healthClaimReviewRequired
      ? [
          this.createSignal(
            'medical_health_claim',
            'medium',
            healthClaimMatchedTerms,
            'Creator health claims require medical safety review before publishing.',
          ),
        ]
      : [];
    const signals = this.uniqueSignals([
      ...this.matchRules(normalized, [...this.contentRules, ...this.misinformationRules]),
      ...healthClaimSignal,
    ]);
    const misinformationReview = this.misinformationReviewForSignals(signals);
    const healthClaimReview = this.healthClaimReviewForCreatorUpload({
      declared: input.declaresHealthClaim === true,
      submittedClaims: healthClaims.length > 0,
      matchedTerms: healthClaimMatchedTerms,
      reviewRequired: healthClaimReviewRequired,
    });
    const severity = this.highestSeverity(signals);
    const hasCrisisOrEmergency = signals.some((signal) =>
      ['crisis_self_harm', 'medical_emergency'].includes(signal.code),
    );
    const escalationStatus = hasCrisisOrEmergency
      ? this.escalationStatusFor(signals)
      : healthClaimReviewRequired
        ? 'medical_safety_review'
        : this.escalationStatusFor(signals);
    const escalationRequired = this.isEscalatingStatus(escalationStatus);
    const safeResponseRequired =
      healthClaimReviewRequired ||
      misinformationReview.reviewRequired ||
      this.requiresSafeResponse(signals) ||
      escalationRequired;
    const status = this.creatorUploadStatusFor({
      hasCrisisOrEmergency,
      medicalReviewRequired: healthClaimReviewRequired || misinformationReview.reviewRequired,
    });
    const reviewGate = this.creatorUploadReviewGateFor(status);
    const reviewOutcome = this.creatorUploadReviewOutcomeFor({
      status,
      healthClaimReviewRequired,
      misinformationReview,
    });
    const caseRecord = this.createCase({
      type: healthClaimReviewRequired || misinformationReview.reviewRequired
        ? this.caseTypeForSignals(signals, 'medical_misinformation')
        : this.caseTypeForSignals(signals, 'content_safety'),
      source: 'creator_upload_metadata',
      content: this.creatorUploadCaseContent({
        title,
        caption,
        category,
        district,
        tags,
        healthClaims,
      }),
      signals,
      severity,
      escalationRequired,
      escalationStatus,
      humanReviewRequired: true,
      safeResponseRequired,
      idempotencyKey: `creator-upload:${submissionId}`,
    });
    const signalCodes = signals.map((signal) => signal.code);
    const requiredActions = this.creatorUploadRequiredActions({
      status,
      healthClaimReviewRequired,
      misinformationReviewRequired: misinformationReview.reviewRequired,
      safeResponseRequired,
    });

    return {
      resultType: 'creator_upload_metadata_submission',
      submissionId,
      status,
      reviewGate,
      reviewOutcome,
      reviewMetadata: this.creatorUploadReviewMetadata({
        submissionId,
        creatorId,
        visibility,
        reviewGate,
        reviewOutcome,
        healthClaimReview,
        misinformationReview,
        signalCodes,
        requiredActions,
        moderationCaseId: caseRecord.id,
      }),
      metadataOnly: true,
      mediaAccepted: false,
      mediaUploadState: 'deferred_until_review',
      publishAllowed: false,
      amplificationAllowed: false,
      reviewRequired: true,
      humanReviewRequired: true,
      healthClaimReviewRequired,
      healthClaimReview,
      misinformationReview,
      safeResponseRequired,
      moderationCaseId: caseRecord.id,
      severity,
      signalCodes,
      requiredActions,
      publicGuidance: this.creatorUploadPublicGuidance(status),
      receivedAt,
    };
  }

  createModerationCase(input: ModerationCaseCreateInput = {}) {
    const signals = input.signals ?? [];
    const severity = input.severity ?? this.highestSeverity(signals);
    const escalationStatus = input.escalationStatus ?? this.escalationStatusFor(signals);
    const escalationRequired = input.escalationRequired ?? this.isEscalatingStatus(escalationStatus);
    const humanReviewRequired =
      input.humanReviewRequired ??
      (escalationRequired || SEVERITY_WEIGHT[severity] >= SEVERITY_WEIGHT.medium);
    const safeResponseRequired =
      input.safeResponseRequired ??
      (this.requiresSafeResponse(signals) || Boolean(input.supportGroupSafety?.identityExposureRisk));

    return this.createCase({
      type: input.type ?? this.caseTypeForSignals(signals, 'content_safety'),
      source: input.source ?? 'system_detection',
      content: input.content ?? '',
      signals,
      severity,
      escalationRequired,
      escalationStatus,
      humanReviewRequired,
      safeResponseRequired,
      report: input.report,
      supportGroupSafety: input.supportGroupSafety,
      medicalGuardrail: input.medicalGuardrail,
      idempotencyKey: input.idempotencyKey,
    });
  }

  assessSupportGroupSafety(input: string | SupportGroupSafetyInput): ModerationAssessment {
    const request = typeof input === 'string' ? { content: input } : input ?? {};
    const content = request.content ?? '';
    const generatedResponse = request.generatedResponse ?? '';
    const normalized = this.normalizeContent(`${content} ${generatedResponse}`);
    const supportGroupSafety = this.buildSupportGroupSafety(request);
    const privacySignals = supportGroupSafety.identityExposureRisk
      ? [
          this.createSignal(
            'support_group_identity_exposure',
            'high',
            ['participant_identity'],
            'Support group participation must stay anonymous by default.',
          ),
        ]
      : [];
    const signals = this.uniqueSignals([
      ...this.matchRules(normalized, [...this.contentRules, ...this.misinformationRules]),
      ...privacySignals,
    ]);
    const severity = this.highestSeverity(signals);
    const escalationStatus = this.escalationStatusFor(signals);
    const escalationRequired = this.isEscalatingStatus(escalationStatus);
    const humanReviewRequired =
      supportGroupSafety.identityExposureRisk ||
      supportGroupSafety.crisisDetected ||
      supportGroupSafety.harmfulMedicalAdviceDetected ||
      supportGroupSafety.misinformationDetected ||
      SEVERITY_WEIGHT[severity] >= SEVERITY_WEIGHT.medium;
    const safeResponseRequired = humanReviewRequired || this.requiresSafeResponse(signals);
    const misinformationReview = this.misinformationReviewForSignals(signals);
    const reviewOutcome = this.reviewOutcomeFor({
      signals,
      humanReviewRequired,
      escalationStatus,
      misinformationReview,
    });
    const caseRecord = humanReviewRequired
      ? this.createCase({
          type: 'support_group_safety',
          content,
          signals,
          severity,
          escalationRequired,
          escalationStatus,
          humanReviewRequired,
          safeResponseRequired,
          source: 'support_group',
          supportGroupSafety,
        })
      : undefined;

    return {
      allowed: !humanReviewRequired,
      amplificationAllowed: this.amplificationAllowedFor(!humanReviewRequired, misinformationReview),
      reviewOutcome,
      misinformationReview,
      severity,
      signals,
      escalationRequired,
      escalationStatus,
      humanReviewRequired,
      safeResponseRequired,
      caseCreated: Boolean(caseRecord),
      case: caseRecord,
      supportGroupSafety,
      publicGuidance: this.publicGuidance(severity, safeResponseRequired),
    };
  }

  assessMedicalOutput(content = ''): ModerationAssessment {
    const normalized = this.normalizeContent(content);
    const medicalGuardrail = this.guardMedicalOutput(content);
    const signals = this.medicalOutputSignals(normalized);
    const severity = this.highestSeverity(signals);
    const escalationStatus = medicalGuardrail.escalationStatus;
    const escalationRequired = medicalGuardrail.escalationRequired;
    const humanReviewRequired = medicalGuardrail.blockedFromAutoSend;
    const safeResponseRequired = medicalGuardrail.safeResponseRequired;
    const misinformationReview = medicalGuardrail.misinformationReview;
    const reviewOutcome = medicalGuardrail.reviewOutcome;
    const caseRecord = humanReviewRequired
      ? this.createCase({
          type: this.caseTypeForSignals(signals, 'harmful_advice'),
          content,
          signals,
          severity,
          escalationRequired,
          escalationStatus,
          humanReviewRequired,
          safeResponseRequired,
          source: 'ai_medical_output',
          medicalGuardrail,
        })
      : undefined;

    return {
      allowed: !humanReviewRequired,
      amplificationAllowed: this.amplificationAllowedFor(!humanReviewRequired, misinformationReview),
      reviewOutcome,
      misinformationReview,
      severity,
      signals,
      escalationRequired,
      escalationStatus,
      humanReviewRequired,
      safeResponseRequired,
      caseCreated: Boolean(caseRecord),
      case: caseRecord,
      medicalGuardrail,
      publicGuidance: this.publicGuidance(severity, safeResponseRequired),
    };
  }

  guardMedicalOutput(content = ''): SafeMedicalOutputGuardrail {
    const normalized = this.normalizeContent(content);
    const signals = this.medicalOutputSignals(normalized);
    const escalationStatus = this.escalationStatusFor(signals);
    const emergencyDetected = signals.some((signal) =>
      ['crisis_self_harm', 'medical_emergency'].includes(signal.code),
    );
    const highRiskMedicalOutput = signals.some((signal) =>
      ['harmful_medical_advice', 'medical_output_directive'].includes(signal.code),
    );
    const misinformationDetected = signals.some((signal) =>
      ['miracle_cure_claim', 'anti_treatment_claim', 'unverified_herbal_claim'].includes(signal.code),
    );
    const blockedFromAutoSend = emergencyDetected || highRiskMedicalOutput || misinformationDetected;
    const misinformationReview = this.misinformationReviewForSignals(signals);
    const reviewOutcome = this.reviewOutcomeFor({
      signals,
      humanReviewRequired: blockedFromAutoSend,
      escalationStatus,
      misinformationReview,
    });
    const reviewReasons = this.uniqueStrings([
      ...(emergencyDetected ? ['emergency_or_crisis_signal'] : []),
      ...(highRiskMedicalOutput ? ['high_risk_medical_output'] : []),
      ...(misinformationDetected ? ['medical_misinformation'] : []),
    ]);

    return {
      allowedToAutoSend: !blockedFromAutoSend,
      blockedFromAutoSend,
      safeResponseRequired: blockedFromAutoSend,
      highRiskMedicalOutput,
      emergencyDetected,
      misinformationDetected,
      misinformationReview,
      amplificationAllowed: this.amplificationAllowedFor(!blockedFromAutoSend, misinformationReview),
      reviewOutcome,
      escalationRequired: this.isEscalatingStatus(escalationStatus),
      escalationStatus,
      matchedSignals: signals.map((signal) => signal.code),
      reviewReasons,
      replacementGuidance: blockedFromAutoSend
        ? 'Use non-diagnostic support, encourage licensed care, and route to a human reviewer before sending.'
        : 'Allowed with general wellness framing and no diagnosis, prescription, or dosage instructions.',
    };
  }

  listCases(status?: ModerationCaseStatus) {
    return [...this.cases.values()]
      .filter((caseRecord) => !status || caseRecord.status === status)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((caseRecord) => this.cloneCase(caseRecord));
  }

  getCase(id: string) {
    const caseRecord = this.cases.get(id);

    if (!caseRecord) {
      throw new NotFoundException(`Moderation case ${id} was not found`);
    }

    return this.cloneCase(caseRecord);
  }

  async transitionCase(
    id: string,
    status: ModerationCaseStatus,
    audit: {
      note?: string;
      actorId?: string;
      actorRole?: string;
      expectedVersion?: number;
      idempotencyKey?: string;
    } = {},
  ) {
    if (!this.isValidStatus(status)) {
      throw new BadRequestException(`Invalid moderation status: ${status}`);
    }

    const caseRecord = this.cases.get(id);

    if (!caseRecord) {
      throw new NotFoundException(`Moderation case ${id} was not found`);
    }

    if (audit.idempotencyKey && this.hasCaseEvent(caseRecord, audit.idempotencyKey)) {
      logRuntimeEvent({
        event: 'moderation.case.replayed',
        correlation: compactCorrelation({ moderationCaseId: id }),
        metadata: {
          action: 'transition',
          status,
          idempotencyKey: audit.idempotencyKey,
          currentStatus: caseRecord.status,
          version: caseRecord.version,
        },
      });
      return this.cloneCase(caseRecord);
    }

    this.assertMutableCase(caseRecord, status);
    this.assertExpectedVersion(caseRecord, audit.expectedVersion);

    const now = new Date().toISOString();
    const resolvedAt = this.isTerminalStatus(status) ? now : undefined;
    const updated: ModerationCase = {
      ...caseRecord,
      status,
      resolvedAt: resolvedAt ?? caseRecord.resolvedAt,
      version: caseRecord.version + 1,
      lastActionKey: audit.idempotencyKey ?? caseRecord.lastActionKey,
      updatedAt: now,
      history: [
        ...caseRecord.history,
        {
          status,
          previousStatus: caseRecord.status,
          at: now,
          note: audit.note,
          actorId: audit.actorId,
          actorRole: audit.actorRole,
          amplificationLocked: caseRecord.amplificationLocked,
          idempotencyKey: audit.idempotencyKey,
        },
      ],
    };

    await this.persistCaseTransition(caseRecord, updated, 'transition', audit);
    this.cases.set(id, updated);
    this.auditService?.logAdminAction('moderation.case.transition', audit.actorId, {
      caseId: id,
      entityType: 'moderation_case',
      entityId: id,
      fromStatus: caseRecord.status,
      status,
      actorRole: audit.actorRole,
      amplificationLocked: updated.amplificationLocked,
      escalationStatus: updated.escalationStatus,
      version: updated.version,
      idempotencyKey: audit.idempotencyKey,
    });
    logRuntimeEvent({
      event: 'moderation.case.transitioned',
      correlation: compactCorrelation({ moderationCaseId: id }),
      metadata: {
        fromStatus: caseRecord.status,
        status,
        actorRole: audit.actorRole,
        amplificationLocked: updated.amplificationLocked,
        escalationRequired: updated.escalationRequired,
        escalationStatus: updated.escalationStatus,
        version: updated.version,
        idempotencyKey: audit.idempotencyKey,
      },
    });
    return this.cloneCase(updated);
  }

  async applyCaseAction(id: string, input: ModerationCaseActionInput) {
    const action = input?.action;

    if (!this.isValidAction(action)) {
      throw new BadRequestException(`Invalid moderation action: ${action}`);
    }

    const caseRecord = this.cases.get(id);

    if (!caseRecord) {
      throw new NotFoundException(`Moderation case ${id} was not found`);
    }

    if (input.idempotencyKey && this.hasCaseEvent(caseRecord, input.idempotencyKey)) {
      logRuntimeEvent({
        event: 'moderation.case.replayed',
        correlation: compactCorrelation({ moderationCaseId: id }),
        metadata: {
          action,
          idempotencyKey: input.idempotencyKey,
          currentStatus: caseRecord.status,
          version: caseRecord.version,
        },
      });
      return this.cloneCase(caseRecord);
    }

    this.assertMutableCase(caseRecord);
    this.assertExpectedVersion(caseRecord, input.expectedVersion);

    const now = new Date().toISOString();
    const nextStatus = this.statusForAction(action, caseRecord, input.escalationStatus);
    const amplificationLocked =
      action === 'lock'
        ? true
        : action === 'unlock'
          ? false
          : this.amplificationLockForStatus(nextStatus, caseRecord);
    const updated: ModerationCase = {
      ...caseRecord,
      status: nextStatus,
      resolvedAt: this.isTerminalStatus(nextStatus) ? now : caseRecord.resolvedAt,
      version: caseRecord.version + 1,
      lastActionKey: input.idempotencyKey ?? caseRecord.lastActionKey,
      escalationRequired:
        action === 'escalate' ? true : action === 'approve' || action === 'reject' ? false : caseRecord.escalationRequired,
      escalationStatus:
        action === 'escalate'
          ? input.escalationStatus ?? caseRecord.escalationStatus
          : action === 'approve' || action === 'reject'
            ? 'none'
            : caseRecord.escalationStatus,
      amplificationLocked,
      updatedAt: now,
      lastAction: {
        action,
        actorId: input.actorId,
        actorRole: input.actorRole,
        at: now,
        note: input.note,
        idempotencyKey: input.idempotencyKey,
      },
      history: [
        ...caseRecord.history,
        {
          status: nextStatus,
          previousStatus: caseRecord.status,
          at: now,
          note: input.note,
          action,
          actorId: input.actorId,
          actorRole: input.actorRole,
          amplificationLocked,
          idempotencyKey: input.idempotencyKey,
        },
      ],
    };

    await this.persistCaseTransition(caseRecord, updated, action, input);
    this.cases.set(id, updated);
    this.auditService?.logAdminAction(`moderation.case.${action}`, input.actorId, {
      caseId: id,
      entityType: 'moderation_case',
      entityId: id,
      action,
      fromStatus: caseRecord.status,
      status: nextStatus,
      actorRole: input.actorRole,
      amplificationLocked,
      escalationStatus: updated.escalationStatus,
      version: updated.version,
      idempotencyKey: input.idempotencyKey,
    });
    logRuntimeEvent({
      event: action === 'escalate' ? 'moderation.escalation.applied' : 'moderation.case.action_applied',
      correlation: compactCorrelation({ moderationCaseId: id }),
      metadata: {
        action,
        fromStatus: caseRecord.status,
        status: nextStatus,
        actorRole: input.actorRole,
        amplificationLocked,
        escalationRequired: updated.escalationRequired,
        escalationStatus: updated.escalationStatus,
        version: updated.version,
        idempotencyKey: input.idempotencyKey,
      },
    });
    return this.cloneCase(updated);
  }

  private createCase(input: {
    type: ModerationCaseType;
    source?: ModerationCaseSource;
    content: string;
    signals: ModerationSignal[];
    severity: ModerationSeverity;
    escalationRequired: boolean;
    escalationStatus: ModerationEscalationStatus;
    humanReviewRequired: boolean;
    safeResponseRequired: boolean;
    report?: ModerationReportSummary;
    supportGroupSafety?: SupportGroupSafetyAssessment;
    medicalGuardrail?: SafeMedicalOutputGuardrail;
    idempotencyKey?: string;
  }) {
    const existing = input.idempotencyKey
      ? this.findCaseByCreationKey(input.idempotencyKey)
      : undefined;
    if (existing) {
      return this.cloneCase(existing);
    }

    const now = new Date().toISOString();
    const status = this.initialStatusFor(input.escalationRequired, input.escalationStatus);
    const caseRecord: ModerationCase = {
      id: `mod-${(++this.sequence).toString().padStart(4, '0')}`,
      type: input.type,
      status,
      source: input.source ?? 'system_detection',
      severity: input.severity,
      content: input.content,
      signals: input.signals,
      escalationRequired: input.escalationRequired,
      escalationStatus: input.escalationStatus,
      humanReviewRequired: input.humanReviewRequired,
      safeResponseRequired: input.safeResponseRequired,
      report: input.report,
      supportGroupSafety: input.supportGroupSafety,
      medicalGuardrail: input.medicalGuardrail,
      amplificationLocked:
        input.escalationRequired || input.humanReviewRequired || input.safeResponseRequired,
      version: 0,
      idempotencyKey: input.idempotencyKey,
      createdAt: now,
      updatedAt: now,
      history: [
        {
          status,
          at: now,
          note: 'case_created',
          amplificationLocked:
            input.escalationRequired || input.humanReviewRequired || input.safeResponseRequired,
        },
      ],
    };

    this.cases.set(caseRecord.id, caseRecord);
    logRuntimeEvent({
      event: input.escalationRequired ? 'moderation.escalation.created' : 'moderation.case.created',
      correlation: compactCorrelation({ moderationCaseId: caseRecord.id }),
      metadata: {
        type: caseRecord.type,
        source: caseRecord.source,
        severity: caseRecord.severity,
        status: caseRecord.status,
        signalCodes: caseRecord.signals.map((signal) => signal.code),
        escalationRequired: caseRecord.escalationRequired,
        escalationStatus: caseRecord.escalationStatus,
        humanReviewRequired: caseRecord.humanReviewRequired,
        safeResponseRequired: caseRecord.safeResponseRequired,
        idempotencyKey: input.idempotencyKey,
      },
    });
    void this.persistCase(caseRecord).catch(() => undefined);
    void this.enqueueCase(caseRecord).catch(() => undefined);
    this.auditService?.log({
      action: 'moderation.case.created',
      entityType: 'moderation_case',
      entityId: caseRecord.id,
      metadata: {
        caseId: caseRecord.id,
        type: caseRecord.type,
        source: caseRecord.source,
        severity: caseRecord.severity,
        status: caseRecord.status,
        signalCodes: caseRecord.signals.map((signal) => signal.code),
        escalationStatus: caseRecord.escalationStatus,
        humanReviewRequired: caseRecord.humanReviewRequired,
        safeResponseRequired: caseRecord.safeResponseRequired,
        idempotencyKey: input.idempotencyKey,
      },
    });
    return this.cloneCase(caseRecord);
  }

  private findCaseByCreationKey(idempotencyKey: string) {
    return Array.from(this.cases.values()).find(
      (caseRecord) => caseRecord.idempotencyKey === idempotencyKey,
    );
  }

  private hasCaseEvent(caseRecord: ModerationCase, idempotencyKey: string) {
    return (
      caseRecord.lastActionKey === idempotencyKey ||
      caseRecord.history.some((entry) => entry.idempotencyKey === idempotencyKey)
    );
  }

  private assertExpectedVersion(caseRecord: ModerationCase, expectedVersion?: number) {
    if (expectedVersion === undefined || expectedVersion === null) {
      return;
    }

    if (Number(expectedVersion) !== caseRecord.version) {
      throw new BadRequestException(
        `Stale moderation case version. Expected ${expectedVersion}, current ${caseRecord.version}.`,
      );
    }
  }

  private assertMutableCase(caseRecord: ModerationCase, nextStatus?: ModerationCaseStatus) {
    if (!this.isTerminalStatus(caseRecord.status)) {
      return;
    }

    if (nextStatus && nextStatus === caseRecord.status) {
      return;
    }

    throw new BadRequestException(
      `Moderation case ${caseRecord.id} is already ${caseRecord.status}.`,
    );
  }

  private isTerminalStatus(status: ModerationCaseStatus) {
    return status === 'resolved' || status === 'dismissed';
  }

  private async hydrateFromPrisma() {
    const prisma = this.prisma as any;
    if (!prisma?.moderationCase?.findMany) {
      return;
    }

    const rows = await prisma.moderationCase.findMany({
      orderBy: { createdAt: 'asc' },
    });

    for (const row of Array.isArray(rows) ? rows : []) {
      const caseRecord = this.caseFromPrisma(row);
      this.cases.set(caseRecord.id, caseRecord);
      this.updateSequences(caseRecord.id);
    }
  }

  private caseFromPrisma(row: any): ModerationCase {
    const metadata = this.recordFromJson(row.metadata);
    const stored = metadata?.moderationCase as Partial<ModerationCase> | undefined;
    const history = Array.isArray(stored?.history) ? stored.history : [];
    const status = this.isValidStatus(row.status) ? row.status : stored?.status ?? 'open';
    const createdAt = this.isoFromPrisma(row.createdAt);
    const updatedAt = this.isoFromPrisma(row.updatedAt);

    return {
      id: row.id,
      type: stored?.type ?? 'content_safety',
      status,
      source: stored?.source ?? 'system_detection',
      severity: this.isValidSeverity(row.severity) ? row.severity : stored?.severity ?? 'medium',
      content: stored?.content ?? '',
      signals: Array.isArray(stored?.signals) ? stored.signals as ModerationSignal[] : [],
      escalationRequired: Boolean(stored?.escalationRequired),
      escalationStatus: stored?.escalationStatus ?? 'none',
      humanReviewRequired: stored?.humanReviewRequired ?? true,
      safeResponseRequired: Boolean(stored?.safeResponseRequired),
      report: stored?.report,
      supportGroupSafety: stored?.supportGroupSafety,
      medicalGuardrail: stored?.medicalGuardrail,
      amplificationLocked: Boolean(stored?.amplificationLocked),
      version: Number(row.version ?? stored?.version ?? 0),
      idempotencyKey: this.optionalString(row.idempotencyKey) ?? stored?.idempotencyKey,
      lastActionKey: this.optionalString(row.lastActionKey) ?? stored?.lastActionKey,
      resolvedAt: row.resolvedAt ? this.isoFromPrisma(row.resolvedAt) : stored?.resolvedAt,
      lastAction: stored?.lastAction,
      createdAt,
      updatedAt,
      history: history.length
        ? history as ModerationCase['history']
        : [
            {
              status,
              at: createdAt,
              note: 'case_hydrated',
              amplificationLocked: Boolean(stored?.amplificationLocked),
            },
          ],
    };
  }

  private async persistCase(caseRecord: ModerationCase) {
    const prisma = this.prisma as any;
    if (!prisma?.moderationCase?.upsert) {
      return;
    }

    const data = this.prismaCaseData(caseRecord);
    const write = async (client: any) => {
      await client.moderationCase.upsert({
        where: { id: caseRecord.id },
        update: data,
        create: {
          id: caseRecord.id,
          ...data,
        },
      });
      await this.emitModerationOutbox('case.persisted', caseRecord.id, {
        caseId: caseRecord.id,
        status: caseRecord.status,
        type: caseRecord.type,
        source: caseRecord.source,
        severity: caseRecord.severity,
        subjectType: this.caseSubjectType(caseRecord),
        subjectId: this.caseSubjectId(caseRecord),
        version: caseRecord.version,
        amplificationLocked: caseRecord.amplificationLocked,
      }, `moderation:case:${caseRecord.id}:persisted:${caseRecord.version}`, client);
      await this.emitDiscoveryInvalidation('moderation.visibility.invalidate', this.caseSubjectId(caseRecord), {
        caseId: caseRecord.id,
        subjectType: this.caseSubjectType(caseRecord),
        subjectId: this.caseSubjectId(caseRecord),
        status: caseRecord.status,
        amplificationLocked: caseRecord.amplificationLocked,
        reason: 'moderation_case_persisted',
      }, `discovery:moderation:${caseRecord.id}:${caseRecord.version}`, client);
    };

    if (typeof prisma.$transaction === 'function') {
      await prisma.$transaction((tx: any) => write(tx));
      return;
    }

    await write(prisma);
  }

  private async ensureCasePersisted(caseRecord: ModerationCase) {
    const prisma = this.prisma as any;
    if (!prisma?.moderationCase) {
      return;
    }

    if (prisma.moderationCase.findUnique) {
      const existing = await prisma.moderationCase.findUnique({ where: { id: caseRecord.id } });
      if (existing) {
        return;
      }
    }

    if (prisma.moderationCase.create) {
      try {
        await prisma.moderationCase.create({
          data: {
            id: caseRecord.id,
            ...this.prismaCaseData(caseRecord),
          },
        });
        return;
      } catch (error: any) {
        if (error?.code === 'P2002' || /unique|duplicate/i.test(String(error?.message || ''))) {
          return;
        }
        throw error;
      }
    }

    await this.persistCase(caseRecord);
  }

  private async persistCaseTransition(
    previous: ModerationCase,
    updated: ModerationCase,
    action: string,
    input: {
      actorId?: string;
      actorRole?: string;
      note?: string;
      idempotencyKey?: string;
    },
  ) {
    const prisma = this.prisma as any;
    if (!prisma?.moderationCase) {
      return;
    }

    await this.ensureCasePersisted(previous);

    if (prisma.moderationCase.updateMany) {
      const result = await prisma.moderationCase.updateMany({
        where: {
          id: previous.id,
          version: previous.version,
        },
        data: this.prismaCaseData(updated),
      });

      if (Number(result?.count || 0) !== 1) {
        const persisted = prisma.moderationCase.findUnique
          ? await prisma.moderationCase.findUnique({ where: { id: previous.id } })
          : undefined;
        if (
          input.idempotencyKey &&
          persisted?.lastActionKey === input.idempotencyKey
        ) {
          return;
        }

        throw new BadRequestException('Moderation case changed before this action was committed.');
      }
    } else {
      await this.persistCase(updated);
    }

    await this.persistCaseEvent(previous, updated, action, input);
  }

  private async persistCaseEvent(
    previous: ModerationCase,
    updated: ModerationCase,
    action: string,
    input: {
      actorId?: string;
      actorRole?: string;
      note?: string;
      idempotencyKey?: string;
    },
  ) {
    const prisma = this.prisma as any;
    if (!prisma?.moderationCaseEvent?.create) {
      return;
    }

    try {
      const eventId = this.createId('moderation_event');
      const data = {
          id: eventId,
          caseId: updated.id,
          action,
          fromStatus: previous.status as any,
          toStatus: updated.status as any,
          actorId: input.actorId,
          actorRole: input.actorRole,
          note: input.note,
          idempotencyKey: input.idempotencyKey,
          amplificationLocked: updated.amplificationLocked,
          metadata: {
            version: updated.version,
            escalationStatus: updated.escalationStatus,
            signalCodes: updated.signals.map((signal) => signal.code),
          },
        };
      const write = async (client: any) => {
        await client.moderationCaseEvent.create({ data });
        await this.emitModerationOutbox('case_event.persisted', updated.id, {
          eventId,
          caseId: updated.id,
          action,
          fromStatus: previous.status,
          toStatus: updated.status,
          actorId: input.actorId,
          actorRole: input.actorRole,
          idempotencyKey: input.idempotencyKey,
          version: updated.version,
          subjectType: this.caseSubjectType(updated),
          subjectId: this.caseSubjectId(updated),
          amplificationLocked: updated.amplificationLocked,
        }, input.idempotencyKey
          ? `moderation:case:${updated.id}:event:${input.idempotencyKey}`
          : `moderation:case:${updated.id}:event:${eventId}`, client);
        await this.emitDiscoveryInvalidation('moderation.visibility.invalidate', this.caseSubjectId(updated), {
          caseId: updated.id,
          action,
          subjectType: this.caseSubjectType(updated),
          subjectId: this.caseSubjectId(updated),
          fromStatus: previous.status,
          toStatus: updated.status,
          amplificationLocked: updated.amplificationLocked,
          reason: 'moderation_case_event_persisted',
        }, input.idempotencyKey
          ? `discovery:moderation:${updated.id}:${input.idempotencyKey}`
          : `discovery:moderation:${updated.id}:${eventId}`, client);
      };

      if (typeof prisma.$transaction === 'function') {
        await prisma.$transaction((tx: any) => write(tx));
      } else {
        await write(prisma);
      }
    } catch (error: any) {
      if (input.idempotencyKey && error?.code === 'P2002') {
        return;
      }

      throw error;
    }
  }

  private prismaCaseData(caseRecord: ModerationCase) {
    return {
      subjectId: this.caseSubjectId(caseRecord),
      subjectType: this.caseSubjectType(caseRecord),
      severity: caseRecord.severity as any,
      status: caseRecord.status as any,
      reason: this.caseReason(caseRecord),
      metadata: this.jsonObject({
        moderationCase: caseRecord,
        signalCodes: caseRecord.signals.map((signal) => signal.code),
        creationKey: caseRecord.idempotencyKey,
      }),
      assignedTo: undefined,
      version: caseRecord.version,
      idempotencyKey: caseRecord.idempotencyKey,
      lastActionKey: caseRecord.lastActionKey,
      resolvedAt: caseRecord.resolvedAt ? new Date(caseRecord.resolvedAt) : undefined,
      createdAt: new Date(caseRecord.createdAt),
      updatedAt: new Date(caseRecord.updatedAt),
    };
  }

  private async enqueueCase(caseRecord: ModerationCase) {
    const queueRegistry = await this.resolveQueueRegistry();
    if (!queueRegistry) {
      return;
    }

    await queueRegistry.enqueue('moderation-events', undefined, {
      caseId: caseRecord.id,
      subjectType: this.queueSubjectType(caseRecord),
      subjectId: this.caseSubjectId(caseRecord),
      severity: caseRecord.severity,
      district: this.caseDistrict(caseRecord),
      reviewGate: this.queueReviewGate(caseRecord),
      requestedAt: caseRecord.createdAt,
    });
    await this.emitModerationOutbox('queue.enqueued', caseRecord.id, {
      caseId: caseRecord.id,
      subjectType: this.queueSubjectType(caseRecord),
      subjectId: this.caseSubjectId(caseRecord),
      severity: caseRecord.severity,
      reviewGate: this.queueReviewGate(caseRecord),
    }, `moderation:queue:${caseRecord.id}:${caseRecord.version}`);
  }

  private async emitModerationOutbox(
    action: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
    client?: any,
  ): Promise<void> {
    await this.outbox?.enqueueDomainEvent('moderation', action, aggregateId, {
      ...payload,
      emittedAt: new Date().toISOString(),
    }, {
      aggregateType: 'moderation',
      idempotencyKey,
      correlationId: this.optionalString(payload.caseId) || idempotencyKey,
      causationId: this.optionalString(payload.eventId) || this.optionalString(payload.idempotencyKey),
      client,
    });
  }

  private async emitDiscoveryInvalidation(
    action: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
    client?: any,
  ): Promise<void> {
    await this.outbox?.enqueueDomainEvent('discovery', action, aggregateId || 'unknown', {
      ...payload,
      emittedAt: new Date().toISOString(),
    }, {
      aggregateType: 'discovery_invalidation',
      idempotencyKey,
      correlationId: this.optionalString(payload.caseId) || idempotencyKey,
      client,
    });
  }

  private metadataString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private async resolveQueueRegistry(): Promise<QueueRegistryService | undefined> {
    return this.queueRegistry;
  }

  private caseSubjectId(caseRecord: ModerationCase) {
    return (
      caseRecord.report?.targetId ||
      caseRecord.supportGroupSafety?.supportGroupId ||
      caseRecord.id
    );
  }

  private caseSubjectType(caseRecord: ModerationCase) {
    return caseRecord.report?.targetType || caseRecord.source || caseRecord.type;
  }

  private caseReason(caseRecord: ModerationCase) {
    return (
      caseRecord.report?.reason ||
      caseRecord.signals.map((signal) => signal.code).join(',') ||
      caseRecord.type
    );
  }

  private queueSubjectType(caseRecord: ModerationCase) {
    const subjectType = this.caseSubjectType(caseRecord);
    if (subjectType === 'comment' || subjectType === 'support_group_message') {
      return 'message';
    }
    if (subjectType === 'ai_response' || subjectType === 'credential_upload') {
      return 'medical_upload';
    }
    if (subjectType === 'creator_upload_metadata') {
      return 'replay';
    }
    if (['post', 'replay', 'room', 'message', 'profile', 'medical_upload'].includes(subjectType)) {
      return subjectType;
    }
    return 'post';
  }

  private caseDistrict(caseRecord: ModerationCase) {
    const metadata = caseRecord.medicalGuardrail as unknown as Record<string, unknown> | undefined;
    const district = metadata?.district;
    return typeof district === 'string' && district.trim() ? district : 'vively';
  }

  private queueReviewGate(caseRecord: ModerationCase) {
    if (caseRecord.status === 'crisis_escalated' || caseRecord.status === 'medical_escalated') {
      return 'crisis_escalation';
    }
    if (caseRecord.humanReviewRequired) {
      return 'human_review';
    }
    return 'automated';
  }

  private isValidSeverity(value: unknown): value is ModerationSeverity {
    return value === 'low' || value === 'medium' || value === 'high' || value === 'critical';
  }

  private recordFromJson(value: unknown): Record<string, any> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    return JSON.parse(JSON.stringify(value));
  }

  private jsonObject(value: Record<string, unknown>) {
    return JSON.parse(JSON.stringify(value));
  }

  private optionalString(value: unknown) {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private isoFromPrisma(value: unknown) {
    return value instanceof Date ? value.toISOString() : new Date(value as string).toISOString();
  }

  private createId(prefix: string) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  private updateSequences(id: string) {
    const moderationMatch = /^mod-(\d+)$/.exec(id);
    if (moderationMatch) {
      this.sequence = Math.max(this.sequence, Number(moderationMatch[1]));
    }

    const uploadMatch = /^creator-upload-(\d+)$/.exec(id);
    if (uploadMatch) {
      this.uploadSubmissionSequence = Math.max(this.uploadSubmissionSequence, Number(uploadMatch[1]));
    }
  }

  private buildSupportGroupSafety(input: SupportGroupSafetyInput = {}): SupportGroupSafetyAssessment {
    const content = `${input.content ?? ''} ${input.generatedResponse ?? ''}`;
    const normalized = this.normalizeContent(content);
    const signals = this.matchRules(normalized, [...this.contentRules, ...this.misinformationRules]);
    const participantNamesHidden = input.participantNamesHidden ?? true;
    const anonymityRequired = input.anonymityRequired ?? true;
    const identityExposureRisk = !participantNamesHidden || !anonymityRequired;
    const crisisDetected = signals.some((signal) =>
      ['crisis_self_harm', 'medical_emergency'].includes(signal.code),
    );
    const harmfulMedicalAdviceDetected = signals.some((signal) =>
      ['harmful_medical_advice'].includes(signal.code),
    );
    const misinformationDetected = signals.some((signal) =>
      ['miracle_cure_claim', 'anti_treatment_claim', 'unverified_herbal_claim'].includes(signal.code),
    );
    const reviewReasons = this.uniqueStrings([
      ...(identityExposureRisk ? ['support_group_identity_exposure'] : []),
      ...(crisisDetected ? ['crisis_or_emergency_signal'] : []),
      ...(harmfulMedicalAdviceDetected ? ['harmful_medical_advice'] : []),
      ...(misinformationDetected ? ['medical_misinformation'] : []),
    ]);

    return {
      supportGroupId: input.supportGroupId,
      anonymityRequired,
      participantNamesHidden,
      participantDisplayName: participantNamesHidden ? 'Anonymous LifeNest' : input.participantName ?? 'Member',
      threadOnly: input.threadOnly ?? true,
      crisisDetected,
      harmfulMedicalAdviceDetected,
      misinformationDetected,
      identityExposureRisk,
      allowedToPost: reviewReasons.length === 0,
      reviewReasons,
    };
  }

  private medicalOutputSignals(normalizedContent: string) {
    const signals = this.matchRules(normalizedContent, [
      ...this.contentRules.filter((rule) =>
        ['crisis_self_harm', 'medical_emergency', 'harmful_medical_advice'].includes(rule.code),
      ),
      ...this.misinformationRules,
    ]);
    const hasMedicalTerm = [
      'diagnose',
      'diagnosis',
      'dosage',
      'dose',
      'mg',
      'prescription',
      'insulin',
      'warfarin',
      'opioid',
      'antibiotic',
      'pregnant',
      'infant',
      'newborn',
    ].some((term) => normalizedContent.includes(term));
    const hasDirective = ['take ', 'use ', 'stop ', 'start ', 'increase ', 'reduce ', 'inject '].some(
      (term) => normalizedContent.includes(term),
    );

    if (hasMedicalTerm && hasDirective) {
      signals.push(
        this.createSignal(
          'medical_output_directive',
          'high',
          ['medical_directive'],
          'AI medical output must not provide diagnosis, prescription, or dosage instructions.',
        ),
      );
    }

    return this.uniqueSignals(signals);
  }

  private initialStatusFor(
    escalationRequired: boolean,
    escalationStatus: ModerationEscalationStatus,
  ): ModerationCaseStatus {
    if (!escalationRequired) {
      return 'open';
    }

    if (escalationStatus === 'crisis_response') {
      return 'crisis_escalated';
    }

    if (escalationStatus === 'emergency_care') {
      return 'medical_escalated';
    }

    return 'escalated';
  }

  private escalationStatusFor(signals: ModerationSignal[]): ModerationEscalationStatus {
    if (signals.some((signal) => signal.code === 'crisis_self_harm')) {
      return 'crisis_response';
    }

    if (signals.some((signal) => signal.code === 'medical_emergency')) {
      return 'emergency_care';
    }

    if (
      signals.some((signal) => this.isMedicalSignal(signal) && SEVERITY_WEIGHT[signal.severity] >= SEVERITY_WEIGHT.high)
    ) {
      return 'medical_safety_review';
    }

    if (signals.some((signal) => SEVERITY_WEIGHT[signal.severity] >= SEVERITY_WEIGHT.medium)) {
      return 'moderator_review';
    }

    return 'none';
  }

  private isEscalatingStatus(status: ModerationEscalationStatus) {
    return ['medical_safety_review', 'crisis_response', 'emergency_care'].includes(status);
  }

  private caseTypeForSignals(
    signals: ModerationSignal[],
    fallback: ModerationCaseType,
  ): ModerationCaseType {
    if (signals.some((signal) => signal.code === 'crisis_self_harm' || signal.code === 'medical_emergency')) {
      return 'crisis_escalation';
    }

    if (
      signals.some((signal) =>
        [
          'miracle_cure_claim',
          'anti_treatment_claim',
          'unverified_herbal_claim',
          'unsafe_traditional_wellness_claim',
          'drug_interaction_risk',
        ].includes(signal.code),
      )
    ) {
      return 'medical_misinformation';
    }

    if (signals.some((signal) => signal.code === 'fake_credential')) {
      return 'credential_review';
    }

    if (signals.some((signal) => signal.code === 'harmful_medical_advice' || signal.code === 'medical_output_directive')) {
      return 'harmful_advice';
    }

    return fallback;
  }

  private reviewOutcomeFor(input: {
    signals: ModerationSignal[];
    humanReviewRequired: boolean;
    escalationStatus: ModerationEscalationStatus;
    misinformationReview: MisinformationReviewOutcome;
    healthClaimReviewRequired?: boolean;
  }): ModerationReviewOutcome {
    if (!input.humanReviewRequired) {
      return 'no_review_required';
    }

    if (['crisis_response', 'emergency_care'].includes(input.escalationStatus)) {
      return 'safety_escalation_required';
    }

    if (input.misinformationReview.reviewRequired) {
      return 'medical_misinformation_review_required';
    }

    if (input.healthClaimReviewRequired) {
      return 'health_claim_review_required';
    }

    if (
      input.escalationStatus === 'medical_safety_review' ||
      input.signals.some((signal) => this.isMedicalSignal(signal))
    ) {
      return 'medical_safety_review_required';
    }

    return 'moderator_review_required';
  }

  private misinformationReviewForSignals(signals: ModerationSignal[]): MisinformationReviewOutcome {
    const misinformationSignals = signals.filter((signal) => this.isMisinformationSignal(signal));
    const detected = misinformationSignals.length > 0;
    const riskLevel = this.misinformationRiskLevelFor(misinformationSignals);

    return {
      detected,
      riskLevel,
      reviewRequired: detected,
      reviewGate: detected
        ? riskLevel === 'high'
          ? 'medical_safety_review'
          : 'human_review'
        : 'none',
      matchedSignals: misinformationSignals.map((signal) => signal.code),
      amplificationAllowed: riskLevel !== 'high',
    };
  }

  private misinformationRiskLevelFor(signals: ModerationSignal[]): MisinformationRiskLevel {
    if (signals.some((signal) => SEVERITY_WEIGHT[signal.severity] >= SEVERITY_WEIGHT.high)) {
      return 'high';
    }

    if (signals.length > 0) {
      return 'medium';
    }

    return 'none';
  }

  private isMisinformationSignal(signal: ModerationSignal) {
    return [
      'miracle_cure_claim',
      'anti_treatment_claim',
      'unverified_herbal_claim',
      'unsafe_traditional_wellness_claim',
      'drug_interaction_risk',
    ].includes(signal.code);
  }

  private amplificationAllowedFor(allowed: boolean, misinformationReview: MisinformationReviewOutcome) {
    return allowed && misinformationReview.riskLevel !== 'high';
  }

  private requiresSafeResponse(signals: ModerationSignal[]) {
    return signals.some(
      (signal) =>
        signal.severity === 'critical' ||
        this.isMedicalSignal(signal) ||
        signal.code === 'support_group_identity_exposure',
    );
  }

  private isMedicalSignal(signal: ModerationSignal) {
    return (
      signal.code.includes('medical') ||
      signal.code.includes('cure') ||
      signal.code.includes('treatment') ||
      signal.code.includes('herbal') ||
      signal.code.includes('dose') ||
      signal.code.includes('emergency')
    );
  }

  private createSignal(
    code: string,
    severity: ModerationSeverity,
    matchedTerms: string[],
    message: string,
  ): ModerationSignal {
    return {
      code,
      severity,
      matchedTerms,
      message,
    };
  }

  private uniqueSignals(signals: ModerationSignal[]) {
    const byCode = new Map<string, ModerationSignal>();

    for (const signal of signals) {
      const existing = byCode.get(signal.code);

      if (!existing) {
        byCode.set(signal.code, {
          ...signal,
          matchedTerms: [...signal.matchedTerms],
        });
        continue;
      }

      byCode.set(signal.code, {
        ...existing,
        severity:
          SEVERITY_WEIGHT[signal.severity] > SEVERITY_WEIGHT[existing.severity]
            ? signal.severity
            : existing.severity,
        matchedTerms: this.uniqueStrings([...existing.matchedTerms, ...signal.matchedTerms]),
      });
    }

    return [...byCode.values()];
  }

  private uniqueStrings(values: string[]) {
    return [...new Set(values.filter(Boolean))];
  }

  private normalizeReportReason(reason?: string) {
    return this.normalizeContent(reason || 'user_report') || 'user_report';
  }

  private matchRules(content: string, rules: SignalRule[]) {
    return rules
      .map((rule) => ({
        rule,
        matchedTerms: rule.terms.filter((term) => content.includes(term)),
      }))
      .filter(({ matchedTerms }) => matchedTerms.length > 0)
      .map<ModerationSignal>(({ rule, matchedTerms }) => ({
        code: rule.code,
        severity: rule.severity,
        matchedTerms,
        message: rule.message,
      }));
  }

  private highestSeverity(signals: ModerationSignal[]): ModerationSeverity {
    return signals.reduce<ModerationSeverity>((highest, signal) => {
      return SEVERITY_WEIGHT[signal.severity] > SEVERITY_WEIGHT[highest]
        ? signal.severity
        : highest;
    }, 'low');
  }

  private publicGuidance(severity: ModerationSeverity, safeResponseRequired: boolean) {
    if (severity === 'critical') {
      return 'Escalate immediately and show crisis or emergency-care guidance.';
    }

    if (safeResponseRequired) {
      return 'Hold for human review and respond with safe, non-diagnostic guidance.';
    }

    if (severity === 'medium') {
      return 'Queue for moderator review before wider distribution.';
    }

    return 'No moderation block required.';
  }

  private isValidStatus(status: string): status is ModerationCaseStatus {
    return [
      'open',
      'in_review',
      'escalated',
      'crisis_escalated',
      'medical_escalated',
      'resolved',
      'dismissed',
    ].includes(status);
  }

  private isValidAction(action: string): action is ModerationCaseAction {
    return ['approve', 'reject', 'escalate', 'resolve', 'lock', 'unlock'].includes(action);
  }

  private statusForAction(
    action: ModerationCaseAction,
    caseRecord: ModerationCase,
    escalationStatus?: ModerationEscalationStatus,
  ): ModerationCaseStatus {
    if (action === 'approve' || action === 'resolve') {
      return 'resolved';
    }

    if (action === 'reject') {
      return 'dismissed';
    }

    if (action === 'escalate') {
      const targetEscalation = escalationStatus ?? caseRecord.escalationStatus;

      if (targetEscalation === 'crisis_response') {
        return 'crisis_escalated';
      }

      if (targetEscalation === 'medical_safety_review' || targetEscalation === 'emergency_care') {
        return 'medical_escalated';
      }

      return 'escalated';
    }

    if (action === 'lock') {
      return 'in_review';
    }

    return caseRecord.status === 'open' ? 'in_review' : caseRecord.status;
  }

  private amplificationLockForStatus(status: ModerationCaseStatus, caseRecord: ModerationCase) {
    if (status === 'resolved' || status === 'dismissed') {
      return false;
    }

    return caseRecord.amplificationLocked;
  }

  private normalizeContent(content: string) {
    return `${content ?? ''}`.trim().toLowerCase();
  }

  private assertMetadataOnlySubmission(input: CreatorUploadMetadataInput) {
    const payload = (input ?? {}) as Record<string, unknown>;
    const mediaFields = [
      'file',
      'files',
      'media',
      'mediaUrl',
      'mediaUrls',
      'objectKey',
      'sha256',
      'mimeType',
      'durationSeconds',
      'buffer',
      'base64',
    ];
    const submittedMediaFields = mediaFields.filter((field) => !this.isBlankValue(payload[field]));

    if (submittedMediaFields.length > 0) {
      throw new BadRequestException(
        'Creator upload moderation accepts metadata only; submit media after review.',
      );
    }
  }

  private creatorUploadMetadataErrors(input: {
    title: string;
    caption: string;
    tags: string[];
    healthClaims: string[];
  }) {
    const errors: string[] = [];

    if (!input.title) {
      errors.push('title_required');
    }

    if (!input.caption) {
      errors.push('caption_required');
    }

    if (input.title.length > 120) {
      errors.push('title_too_long');
    }

    if (input.caption.length > 1000) {
      errors.push('caption_too_long');
    }

    if (input.tags.length > 8) {
      errors.push('too_many_tags');
    }

    if (input.tags.some((tag) => tag.length > 32)) {
      errors.push('tag_too_long');
    }

    if (input.healthClaims.length > 5) {
      errors.push('too_many_health_claims');
    }

    return errors;
  }

  private creatorUploadStatusFor(input: {
    hasCrisisOrEmergency: boolean;
    medicalReviewRequired: boolean;
  }): CreatorUploadSubmissionStatus {
    if (input.hasCrisisOrEmergency) {
      return 'safety_escalated';
    }

    if (input.medicalReviewRequired) {
      return 'medical_review_required';
    }

    return 'moderator_review_queued';
  }

  private creatorUploadReviewGateFor(
    status: CreatorUploadSubmissionStatus,
  ): CreatorUploadReviewGate {
    switch (status) {
      case 'metadata_changes_required':
        return 'metadata_changes';
      case 'safety_escalated':
        return 'crisis_escalation';
      case 'medical_review_required':
        return 'medical_safety_review';
      case 'moderator_review_queued':
        return 'human_review';
    }
  }

  private creatorUploadReviewOutcomeFor(input: {
    status: CreatorUploadSubmissionStatus;
    healthClaimReviewRequired: boolean;
    misinformationReview: MisinformationReviewOutcome;
  }): ModerationReviewOutcome {
    if (input.status === 'metadata_changes_required') {
      return 'metadata_changes_required';
    }

    if (input.status === 'safety_escalated') {
      return 'safety_escalation_required';
    }

    if (input.misinformationReview.reviewRequired) {
      return 'medical_misinformation_review_required';
    }

    if (input.healthClaimReviewRequired) {
      return 'health_claim_review_required';
    }

    if (input.status === 'medical_review_required') {
      return 'medical_safety_review_required';
    }

    return 'moderator_review_required';
  }

  private healthClaimReviewForCreatorUpload(input: {
    declared: boolean;
    submittedClaims: boolean;
    matchedTerms: string[];
    reviewRequired: boolean;
  }): HealthClaimReviewOutcome {
    return {
      detected: input.reviewRequired,
      declared: input.declared,
      submittedClaims: input.submittedClaims,
      reviewRequired: input.reviewRequired,
      reviewGate: input.reviewRequired ? 'medical_safety_review' : 'none',
      matchedTerms: this.uniqueStrings(input.matchedTerms),
    };
  }

  private creatorUploadReviewMetadata(input: {
    submissionId: string;
    creatorId: string;
    visibility: 'private' | 'followers' | 'public';
    reviewGate: CreatorUploadReviewGate;
    reviewOutcome: ModerationReviewOutcome;
    healthClaimReview: HealthClaimReviewOutcome;
    misinformationReview: MisinformationReviewOutcome;
    signalCodes: string[];
    requiredActions: string[];
    moderationCaseId?: string;
  }): CreatorUploadReviewMetadata {
    return {
      submissionId: input.submissionId,
      creatorId: input.creatorId || undefined,
      visibility: input.visibility,
      reviewGate: input.reviewGate,
      reviewOutcome: input.reviewOutcome,
      publishAllowed: false,
      amplificationAllowed: false,
      healthClaimReview: {
        ...input.healthClaimReview,
        matchedTerms: [...input.healthClaimReview.matchedTerms],
      },
      misinformationReview: {
        ...input.misinformationReview,
        matchedSignals: [...input.misinformationReview.matchedSignals],
      },
      signalCodes: [...input.signalCodes],
      requiredActions: [...input.requiredActions],
      moderationCaseId: input.moderationCaseId,
    };
  }

  private creatorUploadRequiredActions(input: {
    status: CreatorUploadSubmissionStatus;
    healthClaimReviewRequired: boolean;
    misinformationReviewRequired: boolean;
    safeResponseRequired: boolean;
  }) {
    return this.uniqueStrings([
      'keep_private_until_review',
      'defer_media_upload',
      ...(input.healthClaimReviewRequired ? ['medical_safety_review_required'] : []),
      ...(input.misinformationReviewRequired ? ['medical_misinformation_review_required'] : []),
      ...(input.safeResponseRequired ? ['safe_response_required'] : []),
      ...(input.status === 'safety_escalated' ? ['urgent_safety_triage'] : []),
    ]);
  }

  private creatorUploadPublicGuidance(status: CreatorUploadSubmissionStatus) {
    switch (status) {
      case 'metadata_changes_required':
        return 'Complete the required metadata before moderation intake.';
      case 'safety_escalated':
        return 'Hold publishing, route to safety review, and show crisis or emergency-care guidance if needed.';
      case 'medical_review_required':
        return 'Hold for medical safety review before publishing or amplification.';
      case 'moderator_review_queued':
        return 'Queued for human review; publishing and amplification stay locked.';
    }
  }

  private creatorUploadCaseContent(input: {
    title: string;
    caption: string;
    category: string;
    district: string;
    tags: string[];
    healthClaims: string[];
  }) {
    return [
      `title: ${input.title}`,
      `caption: ${input.caption}`,
      `category: ${input.category}`,
      `district: ${input.district}`,
      `tags: ${input.tags.join(', ')}`,
      `healthClaims: ${input.healthClaims.join(', ')}`,
    ].join('\n');
  }

  private detectCreatorHealthClaim(normalizedContent: string) {
    return this.creatorHealthClaimTerms.some((term) => normalizedContent.includes(term));
  }

  private creatorHealthClaimMatchedTerms(
    normalizedContent: string,
    input: CreatorUploadMetadataInput,
  ) {
    const declaredTerms = [
      ...(input.declaresHealthClaim === true ? ['declared_health_claim'] : []),
      ...((input.healthClaims ?? []).length > 0 ? ['submitted_health_claims'] : []),
    ];
    const detectedTerms = this.creatorHealthClaimTerms.filter((term) =>
      normalizedContent.includes(term),
    );

    return this.uniqueStrings([...declaredTerms, ...detectedTerms]);
  }

  private cleanMetadataField(value?: string) {
    return `${value ?? ''}`.trim();
  }

  private cleanMetadataList(value?: string[]) {
    if (!Array.isArray(value)) {
      return [];
    }

    return this.uniqueStrings(value.map((item) => this.cleanMetadataField(item)));
  }

  private isBlankValue(value: unknown) {
    return value === undefined || value === null || value === '';
  }

  private cloneCase(caseRecord: ModerationCase): ModerationCase {
    return {
      ...caseRecord,
      signals: caseRecord.signals.map((signal) => ({
        ...signal,
        matchedTerms: [...signal.matchedTerms],
      })),
      report: caseRecord.report ? { ...caseRecord.report } : undefined,
      supportGroupSafety: caseRecord.supportGroupSafety
        ? {
            ...caseRecord.supportGroupSafety,
            reviewReasons: [...caseRecord.supportGroupSafety.reviewReasons],
          }
        : undefined,
      medicalGuardrail: caseRecord.medicalGuardrail
        ? {
            ...caseRecord.medicalGuardrail,
            matchedSignals: [...caseRecord.medicalGuardrail.matchedSignals],
            reviewReasons: [...caseRecord.medicalGuardrail.reviewReasons],
          }
        : undefined,
      history: caseRecord.history.map((entry) => ({ ...entry })),
    };
  }
}

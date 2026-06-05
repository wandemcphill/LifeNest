import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';

export type ReportInterpretationSourceType =
  | 'cycle_tracking'
  | 'fertility_tracking'
  | 'pregnancy_profile'
  | 'chronic_condition'
  | 'medication_record'
  | 'donor_profile'
  | 'lab_result'
  | 'imaging'
  | 'other';

export type ReportInterpretationConfidenceLevel = 'low' | 'moderate' | 'high';

export interface CreateReportInterpretationRequest {
  userId?: string;
  reportId?: string;
  healthRecordId?: string;
  sourceLabel?: string;
  sourceType?: ReportInterpretationSourceType;
  locale?: string;
  consentScope?: 'report_interpretation';
  professionalReviewRequested?: boolean;
  observations?: unknown;
  questions?: unknown;
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ReportInterpretationConfidenceDisclosure {
  context: 'report_interpretation';
  confidence: number;
  level: ReportInterpretationConfidenceLevel;
  label: string;
  nonDiagnosticCopy: string;
  professionalEscalationAvailable: boolean;
  escalationLabel?: string;
  escalationRoute?: string;
  providerDiscoveryHint?: string;
  providerDiscoveryRoute?: string;
  generatedAt?: string;
  reasons?: string[];
}

export interface ReportInterpretationResult {
  id: string;
  reportId: string;
  healthRecordId?: string;
  generatedAt: string;
  sourceLabel?: string;
  sourceType?: ReportInterpretationSourceType;
  summary: string;
  observations: string[];
  suggestedQuestions: string[];
  safetyNotes?: string[];
  professionalReviewRequested?: boolean;
  confidenceDisclosure: ReportInterpretationConfidenceDisclosure;
}

interface ConfidenceInput {
  reportId?: string;
  sourceLabel?: string;
  sourceType?: string;
  observations: string[];
  questions: string[];
  consentScope?: string;
  professionalReviewRequested: boolean;
  escalationSignals: string[];
}

const SOURCE_TYPES: ReportInterpretationSourceType[] = [
  'cycle_tracking',
  'fertility_tracking',
  'pregnancy_profile',
  'chronic_condition',
  'medication_record',
  'donor_profile',
  'lab_result',
  'imaging',
  'other',
];

const RAW_REPORT_FIELDS = [
  'extractedText',
  'values',
  'results',
  'findings',
  'diagnosis',
  'recommendation',
  'treatmentPlan',
  'prescription',
  'medications',
];

const NON_DIAGNOSTIC_COPY =
  'Use this to prepare questions for a professional. It is not a diagnosis, treatment plan, or urgent-care decision.';

const PROVIDER_DISCOVERY_HINT =
  'Use provider discovery with your district or location to find approved nearby doctors or hospitals for professional review. This does not diagnose, prescribe, or decide urgency.';

@Injectable()
export class ReportInterpretationService {
  private readonly interpretations = new Map<string, ReportInterpretationResult>();

  createInterpretation(
    input: string | CreateReportInterpretationRequest = {},
  ): ReportInterpretationResult {
    const request = this.normalizeRequest(input);
    const metadata = this.metadataObject(request.metadata);

    this.assertMetadataOnly(request, metadata);

    const reportId =
      this.optionalText(request.reportId, 96) ??
      this.optionalText(metadata.reportId, 96) ??
      this.id('report');
    const healthRecordId =
      this.optionalText(request.healthRecordId, 96) ??
      this.optionalText(metadata.healthRecordId, 96);
    const sourceLabel =
      this.optionalText(request.sourceLabel, 140) ??
      this.optionalText(metadata.sourceLabel, 140) ??
      'Report metadata';
    const sourceType = this.sourceType(request.sourceType ?? metadata.sourceType);
    const rawObservations = this.textList(
      request.observations ?? metadata.observations ?? metadata.observation,
      8,
      180,
    );
    const rawQuestions = this.textList(
      request.questions ?? metadata.questions ?? metadata.question,
      8,
      180,
    );
    const escalationSignals = this.escalationSignals([
      sourceLabel,
      ...rawObservations,
      ...rawQuestions,
    ]);
    const professionalReviewRequested =
      this.booleanValue(
        request.professionalReviewRequested ??
          metadata.professionalReviewRequested,
      ) || escalationSignals.length > 0;
    const confidenceInput: ConfidenceInput = {
      reportId,
      sourceLabel,
      sourceType,
      observations: rawObservations,
      questions: rawQuestions,
      consentScope: this.optionalText(
        request.consentScope ?? metadata.consentScope,
        64,
      ),
      professionalReviewRequested,
      escalationSignals,
    };
    const confidence = this.confidenceFor(confidenceInput);
    const level = this.confidenceLevel(confidence);
    const generatedAt = this.now();
    const providerDiscoveryRoute = this.providerDiscoveryRoute(
      reportId,
      metadata,
    );
    const interpretation: ReportInterpretationResult = {
      id: this.id('interpretation'),
      reportId,
      healthRecordId,
      generatedAt,
      sourceLabel,
      sourceType,
      summary: this.summaryFor(sourceLabel, rawObservations),
      observations: this.observationsFor(sourceType, rawObservations),
      suggestedQuestions: this.questionsFor(rawQuestions),
      safetyNotes: this.safetyNotes(escalationSignals),
      professionalReviewRequested:
        professionalReviewRequested || confidence < 0.5,
      confidenceDisclosure: {
        context: 'report_interpretation',
        confidence,
        level,
        label: `${this.titleCase(level)} educational confidence`,
        nonDiagnosticCopy: NON_DIAGNOSTIC_COPY,
        professionalEscalationAvailable: true,
        escalationLabel: 'Review with professional',
        escalationRoute: this.escalationRoute(reportId),
        providerDiscoveryHint: PROVIDER_DISCOVERY_HINT,
        providerDiscoveryRoute,
        generatedAt,
        reasons: this.confidenceReasons(confidenceInput),
      },
    };

    this.interpretations.set(interpretation.id, this.clone(interpretation));
    return this.clone(interpretation);
  }

  getInterpretation(interpretationId: string): ReportInterpretationResult {
    const id = this.requiredText(interpretationId, 'interpretationId', 128);
    const interpretation = this.interpretations.get(id);

    if (!interpretation) {
      throw new NotFoundException('Report interpretation was not found.');
    }

    return this.clone(interpretation);
  }

  private normalizeRequest(
    input: string | CreateReportInterpretationRequest,
  ): CreateReportInterpretationRequest {
    if (typeof input === 'string') {
      return { sourceLabel: input };
    }

    return input ?? {};
  }

  private assertMetadataOnly(
    request: CreateReportInterpretationRequest,
    metadata: Record<string, unknown>,
  ) {
    const blockedFields = [
      ...RAW_REPORT_FIELDS.filter((field) =>
        this.hasMeaningfulValue(request[field]),
      ),
      ...RAW_REPORT_FIELDS.filter((field) =>
        this.hasMeaningfulValue(metadata[field]),
      ).map((field) => `metadata.${field}`),
    ];

    if (blockedFields.length > 0) {
      throw new BadRequestException(
        `Report interpretations currently accept metadata only. Remove: ${blockedFields.join(
          ', ',
        )}.`,
      );
    }
  }

  private metadataObject(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }

    return value as Record<string, unknown>;
  }

  private sourceType(value: unknown): ReportInterpretationSourceType {
    const normalized = this.safeText(value, 'other', 64).toLowerCase();
    return (
      SOURCE_TYPES.find((sourceType) => sourceType === normalized) ?? 'other'
    );
  }

  private summaryFor(sourceLabel: string, observations: string[]) {
    if (observations.length === 0) {
      return `Educational interpretation for ${sourceLabel}. No report values were read or diagnosed; this is a metadata-only summary to help prepare professional questions.`;
    }

    return `Educational interpretation for ${sourceLabel} based on user-supplied metadata notes. It summarizes discussion points only and does not diagnose, prescribe, or decide treatment.`;
  }

  private observationsFor(
    sourceType: ReportInterpretationSourceType,
    observations: string[],
  ) {
    const interpreted = observations.map(
      (observation) =>
        `For professional discussion: ${this.neutralizeMedicalCertainty(
          observation,
        )}`,
    );

    if (interpreted.length === 0) {
      interpreted.push(
        'No uploaded report content or measured values were interpreted by this endpoint.',
      );
    }

    if (sourceType === 'lab_result') {
      interpreted.push(
        'Lab report labels and values need context such as reference ranges, timing, symptoms, and medical history.',
      );
    }

    if (sourceType === 'imaging') {
      interpreted.push(
        'Imaging reports should be reviewed with the ordering professional or a qualified imaging specialist.',
      );
    }

    return interpreted.slice(0, 8);
  }

  private questionsFor(questions: string[]) {
    const supplied = questions.map((question) =>
      this.toProfessionalQuestion(question),
    );
    const defaults = [
      'What does this report mean alongside my history and symptoms?',
      'Are there any values or notes here that should be rechecked or monitored?',
      'What follow-up questions should I bring to my next professional visit?',
      'What warning signs would mean I should seek urgent care instead of waiting?',
    ];

    return this.unique([...supplied, ...defaults]).slice(0, 6);
  }

  private safetyNotes(escalationSignals: string[]) {
    const notes = [
      'Educational support only; not a diagnosis, treatment plan, prescription, or urgent-care decision.',
      'Uploaded files and raw report text are not read, stored, or independently verified by this endpoint.',
      'AI confidence reflects metadata completeness and wording clarity, not medical certainty.',
      'For non-emergency follow-up, provider discovery can help find approved nearby doctors or hospitals for professional review.',
    ];

    if (escalationSignals.length > 0) {
      notes.push(
        'Some wording may involve urgent concern. For severe or rapidly worsening symptoms, use local emergency services or contact a qualified professional now.',
      );
    }

    return notes;
  }

  private confidenceFor(input: ConfidenceInput) {
    let confidence = 0.25;

    if (input.reportId) {
      confidence += 0.12;
    }

    if (input.sourceLabel) {
      confidence += 0.12;
    }

    if (input.sourceType && input.sourceType !== 'other') {
      confidence += 0.08;
    }

    if (input.observations.length > 0) {
      confidence += Math.min(0.18, 0.08 + input.observations.length * 0.025);
    }

    if (input.questions.length > 0) {
      confidence += Math.min(0.16, 0.07 + input.questions.length * 0.025);
    }

    if (input.consentScope === 'report_interpretation') {
      confidence += 0.06;
    }

    if (input.professionalReviewRequested) {
      confidence -= 0.03;
    }

    if (input.escalationSignals.length > 0) {
      confidence -= 0.08;
    }

    return this.roundConfidence(Math.max(0.2, Math.min(0.74, confidence)));
  }

  private confidenceReasons(input: ConfidenceInput) {
    const reasons = ['metadata_only_limit'];

    if (input.reportId) {
      reasons.push('report_id_provided');
    }

    if (input.sourceLabel) {
      reasons.push('source_label_provided');
    }

    if (input.sourceType && input.sourceType !== 'other') {
      reasons.push('source_type_provided');
    }

    if (input.observations.length > 0) {
      reasons.push('user_observations_provided');
    }

    if (input.questions.length > 0) {
      reasons.push('user_questions_provided');
    }

    if (input.consentScope === 'report_interpretation') {
      reasons.push('report_interpretation_consent_scope');
    }

    if (input.escalationSignals.length > 0) {
      reasons.push('urgent_language_detected_escalate');
    }

    if (input.professionalReviewRequested) {
      reasons.push('professional_review_requested');
    }

    if (input.observations.length === 0 && input.questions.length === 0) {
      reasons.push('limited_context');
    }

    return reasons;
  }

  private confidenceLevel(
    confidence: number,
  ): ReportInterpretationConfidenceLevel {
    if (confidence < 0.5) {
      return 'low';
    }

    if (confidence < 0.75) {
      return 'moderate';
    }

    return 'high';
  }

  private escalationRoute(reportId: string) {
    return `/consultations/triage/specialist?source=report_interpretation&reportId=${encodeURIComponent(
      reportId,
    )}`;
  }

  private providerDiscoveryRoute(
    reportId: string,
    metadata: Record<string, unknown>,
  ) {
    const query = [
      'source=report_interpretation',
      `reportId=${encodeURIComponent(reportId)}`,
    ];
    const district = this.optionalText(
      metadata.district ?? metadata.providerDistrict,
      96,
    );
    const latitude = this.optionalNumber(
      metadata.latitude ?? metadata.lat,
      -90,
      90,
    );
    const longitude = this.optionalNumber(
      metadata.longitude ?? metadata.lng,
      -180,
      180,
    );
    const radiusKm = this.optionalNumber(metadata.radiusKm, 1, 100);

    if (district) {
      query.push(`district=${encodeURIComponent(district)}`);
    }

    if (latitude !== undefined && longitude !== undefined) {
      query.push(`lat=${encodeURIComponent(String(latitude))}`);
      query.push(`lng=${encodeURIComponent(String(longitude))}`);

      if (radiusKm !== undefined) {
        query.push(`radiusKm=${encodeURIComponent(String(radiusKm))}`);
      }
    }

    return `/medical/search-documents/search?${query.join('&')}`;
  }

  private escalationSignals(values: string[]) {
    const normalized = values.join(' ').toLowerCase();
    const signals: string[] = [];
    const patterns: Array<[string, RegExp]> = [
      [
        'emergency_symptoms',
        /\b(chest pain|trouble breathing|severe bleeding|fainting|stroke|seizure)\b/,
      ],
      ['self_harm_language', /\b(suicidal|self-harm|kill myself|harm myself)\b/],
      [
        'pregnancy_urgent_language',
        /\b(pregnan\w*).*(severe headache|heavy bleeding|vision changes)\b/,
      ],
    ];

    for (const [signal, pattern] of patterns) {
      if (pattern.test(normalized)) {
        signals.push(signal);
      }
    }

    return signals;
  }

  private toProfessionalQuestion(value: string) {
    const question = this.neutralizeMedicalCertainty(value).replace(/\?+$/, '');

    if (this.looksLikeQuestion(question)) {
      return `${question}?`;
    }

    return `What should I ask a professional about ${question}?`;
  }

  private looksLikeQuestion(value: string) {
    return /^(what|when|where|why|how|can|could|should|is|are|do|does|did|will|would)\b/i.test(
      value.trim(),
    );
  }

  private neutralizeMedicalCertainty(value: string) {
    return value
      .replace(/\byou have\b/gi, 'there may be a concern about')
      .replace(/\bi have\b/gi, 'there is a reported concern about')
      .replace(/\bdiagnosed? with\b/gi, 'reported by a professional as')
      .replace(/\bneed treatment\b/gi, 'want to discuss next steps')
      .replace(/\bshould take\b/gi, 'want to ask a professional about')
      .replace(/\bcure\b/gi, 'resolve')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private textList(value: unknown, maxItems: number, maxLength: number) {
    const values = Array.isArray(value)
      ? value
      : typeof value === 'string'
        ? value.split(/\n|;/)
        : [];

    return this.unique(
      values
        .map((item) => this.safeText(item, '', maxLength))
        .filter(Boolean),
    ).slice(0, maxItems);
  }

  private hasMeaningfulValue(value: unknown) {
    if (value === undefined || value === null) {
      return false;
    }

    if (typeof value === 'string') {
      return value.trim().length > 0;
    }

    if (Array.isArray(value)) {
      return value.length > 0;
    }

    if (typeof value === 'object') {
      return Object.keys(value).length > 0;
    }

    return true;
  }

  private booleanValue(value: unknown) {
    return value === true || value === 'true';
  }

  private requiredText(value: unknown, fieldName: string, maxLength: number) {
    const text = this.safeText(value, '', maxLength);
    if (!text) {
      throw new BadRequestException(`${fieldName} is required.`);
    }

    return text;
  }

  private optionalText(value: unknown, maxLength: number) {
    const text = this.safeText(value, '', maxLength);
    return text || undefined;
  }

  private optionalNumber(value: unknown, min: number, max: number) {
    const numberValue =
      typeof value === 'number'
        ? value
        : typeof value === 'string'
          ? Number(value.trim())
          : Number.NaN;

    if (
      !Number.isFinite(numberValue) ||
      numberValue < min ||
      numberValue > max
    ) {
      return undefined;
    }

    return Math.round(numberValue * 10000) / 10000;
  }

  private safeText(value: unknown, fallback: string, maxLength: number) {
    const raw = value === undefined || value === null ? fallback : `${value}`;
    return raw.replace(/\s+/g, ' ').trim().slice(0, maxLength);
  }

  private unique(values: string[]) {
    return Array.from(new Set(values));
  }

  private titleCase(value: string) {
    return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
  }

  private id(prefix: string) {
    return `${prefix}_${randomUUID()}`;
  }

  private now() {
    return new Date().toISOString();
  }

  private roundConfidence(confidence: number) {
    return Math.round(confidence * 1000) / 1000;
  }

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }
}

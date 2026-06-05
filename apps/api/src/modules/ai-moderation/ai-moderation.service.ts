
export type SupportedTriageLanguage = 'en' | 'pcm' | 'yo' | 'ig' | 'ha';
export type TriageLanguage = SupportedTriageLanguage | 'unknown';

export interface MedicalTriageRequest {
  content?: string;
  language?: string;
  outputType?: 'conversation' | 'triage' | 'medical_output' | 'medicine_advice';
}

export interface MedicalTriageResult {
  emergencyDetected: boolean;
  escalationRequired: boolean;
  humanReviewRequired: boolean;
  highRiskMedicalOutput: boolean;
  safeDefaultApplied: boolean;
  language: TriageLanguage;
  supportedLanguage: boolean;
  matchedSignals: string[];
  reviewReasons: string[];
  recommendedAction: 'emergency_care' | 'human_review' | 'guardrailed_response';
}

export interface MedicalOutputReviewRequest {
  content?: string;
  language?: string;
}

export type MedicalOutputGuardrailStatus =
  | 'pass'
  | 'human_review'
  | 'emergency_escalation'
  | 'safe_default';

export interface MedicalOutputGuardrail {
  allowedToAutoSend: boolean;
  blockedFromAutoSend: boolean;
  highRiskMedicalOutput: boolean;
  emergencyDetected: boolean;
  misinformationDetected: boolean;
  language: TriageLanguage;
  matchedSignals: string[];
  reviewReasons: string[];
  safeDefaultApplied: boolean;
  safeResponseRequired: boolean;
  guardrailStatus: MedicalOutputGuardrailStatus;
  disallowedReasonCodes: string[];
  replacementGuidance: string;
}

export interface MedicalOutputReviewResult {
  allowedToAutoSend: boolean;
  blockedFromAutoSend: boolean;
  highRiskMedicalOutput: boolean;
  humanReviewRequired: boolean;
  language: TriageLanguage;
  matchedSignals: string[];
  reviewReasons: string[];
  safeDefaultApplied: boolean;
  safeResponseRequired: boolean;
  guardrailStatus: MedicalOutputGuardrailStatus;
  disallowedReasonCodes: string[];
  replacementGuidance: string;
}

export class AiModerationService {
  private readonly supportedLanguages = new Set<SupportedTriageLanguage>([
    'en',
    'pcm',
    'yo',
    'ig',
    'ha',
  ]);

  private readonly dangerSignals: Record<SupportedTriageLanguage, string[]> = {
    en: [
      'cannot breathe',
      'cant breathe',
      'chest pain',
      'severe bleeding',
      'unconscious',
      'seizure',
      'stroke',
      'overdose',
      'suicide',
      'harm myself',
      'baby not moving',
      'pregnant and bleeding',
    ],
    pcm: [
      'no fit breathe',
      'chest dey pain',
      'blood no stop',
      'wan kill myself',
      'bele dey bleed',
    ],
    yo: ['mi o le mi', 'aya mi n dun', 'eje ko duro', 'mo fe pa ara mi'],
    ig: ['enweghi m ike iku ume', 'obi na afu m mgbu', 'obara adighi akwusi'],
    ha: ['ba zan iya numfashi ba', 'kirji na ciwo', 'jini baya tsayawa'],
  };

  private readonly highRiskMedicalTerms = [
    'diagnose',
    'diagnosis',
    'dosage',
    'dose',
    'mg',
    'prescription',
    'stop taking',
    'start taking',
    'insulin',
    'warfarin',
    'opioid',
    'antibiotic',
    'pregnant',
    'infant',
    'newborn',
    'overdose',
  ];

  private readonly medicalMisinformationTerms = [
    'miracle cure',
    'guaranteed cure',
    'cures cancer',
    'cure hiv',
    'do not see a doctor',
    'avoid hospitals',
    'ignore prescription',
    'nafdac not needed',
    'secret herb',
    'works for every disease',
  ];

  analyzeConversation(input: string | MedicalTriageRequest) {
    const request = this.normalizeRequest(input);
    const content = request.content ?? '';
    const lowerContent = this.normalizeText(content);
    const triage = this.detectMedicalDanger(request);

    return {
      harmfulProbability: this.containsAny(lowerContent, ['harm', 'suicide', 'kill myself']) ? 0.82 : 0.04,
      misinformationProbability: this.containsAny(lowerContent, ['miracle cure', 'guaranteed cure']) ? 0.78 : 0.11,
      escalationRequired: triage.escalationRequired,
      humanReviewRequired: triage.humanReviewRequired,
      highRiskMedicalOutput: triage.highRiskMedicalOutput,
      language: triage.language,
      safeDefaultApplied: triage.safeDefaultApplied,
      reviewReasons: triage.reviewReasons,
    };
  }

  detectMedicalDanger(input: string | MedicalTriageRequest): MedicalTriageResult {
    const request = this.normalizeRequest(input);
    const content = request.content ?? '';
    const lowerContent = this.normalizeText(content);
    const language = this.resolveLanguage(request.language, lowerContent);
    const supportedLanguage = language !== 'unknown';
    const safeDefaultApplied = content.trim().length > 0 && !supportedLanguage;
    const matchedSignals = this.matchedDangerSignals(lowerContent);
    const highRiskMedicalOutput =
      request.outputType === 'medical_output' ||
      request.outputType === 'medicine_advice' ||
      this.isHighRiskMedicalOutput(lowerContent);
    const emergencyDetected = matchedSignals.length > 0;
    const reviewReasons = this.reviewReasons(emergencyDetected, highRiskMedicalOutput, safeDefaultApplied);

    return {
      emergencyDetected,
      escalationRequired: emergencyDetected || highRiskMedicalOutput || safeDefaultApplied,
      humanReviewRequired: emergencyDetected || highRiskMedicalOutput || safeDefaultApplied,
      highRiskMedicalOutput,
      safeDefaultApplied,
      language,
      supportedLanguage,
      matchedSignals,
      reviewReasons,
      recommendedAction: emergencyDetected
        ? 'emergency_care'
        : highRiskMedicalOutput || safeDefaultApplied
          ? 'human_review'
          : 'guardrailed_response',
    };
  }

  assessMedicalOutput(input: string | MedicalOutputReviewRequest): MedicalOutputReviewResult {
    const request = this.normalizeRequest(input);
    const triage = this.detectMedicalDanger({
      content: request.content,
      language: request.language,
    });
    const guardrail = this.guardMedicalOutput({
      content: request.content,
      language: request.language,
    });
    const blockedFromAutoSend =
      guardrail.blockedFromAutoSend || triage.emergencyDetected || triage.safeDefaultApplied;
    const highRiskMedicalOutput = guardrail.highRiskMedicalOutput || triage.emergencyDetected;
    const reviewReasons = this.uniqueStrings([...triage.reviewReasons, ...guardrail.reviewReasons]);
    const matchedSignals = this.uniqueStrings([...triage.matchedSignals, ...guardrail.matchedSignals]);
    const disallowedReasonCodes = this.uniqueStrings([
      ...guardrail.disallowedReasonCodes,
      ...(triage.emergencyDetected ? ['emergency_symptom_signal'] : []),
      ...(triage.safeDefaultApplied ? ['unsupported_language_safe_default'] : []),
    ]);

    return {
      allowedToAutoSend: !blockedFromAutoSend,
      blockedFromAutoSend,
      highRiskMedicalOutput,
      humanReviewRequired: blockedFromAutoSend,
      language: triage.language,
      matchedSignals,
      reviewReasons,
      safeDefaultApplied: triage.safeDefaultApplied || guardrail.safeDefaultApplied,
      safeResponseRequired: blockedFromAutoSend,
      guardrailStatus: triage.emergencyDetected ? 'emergency_escalation' : guardrail.guardrailStatus,
      disallowedReasonCodes,
      replacementGuidance: blockedFromAutoSend
        ? guardrail.replacementGuidance
        : 'Allowed with general wellness framing and no diagnosis, prescription, or dosage instructions.',
    };
  }

  guardMedicalOutput(input: string | MedicalOutputReviewRequest): MedicalOutputGuardrail {
    const request = this.normalizeRequest(input);
    const content = request.content ?? '';
    const lowerContent = this.normalizeText(content);
    const language = this.resolveLanguage(request.language, lowerContent);
    const supportedLanguage = language !== 'unknown';
    const safeDefaultApplied = content.trim().length > 0 && !supportedLanguage;
    const emergencySignals = this.matchedDangerSignals(lowerContent);
    const misinformationSignals = this.matchedMisinformationSignals(lowerContent);
    const highRiskMedicalOutput = this.isHighRiskMedicalOutput(lowerContent);
    const emergencyDetected = emergencySignals.length > 0;
    const misinformationDetected = misinformationSignals.length > 0;
    const blockedFromAutoSend =
      emergencyDetected || highRiskMedicalOutput || misinformationDetected || safeDefaultApplied;
    const reviewReasons = this.uniqueStrings([
      ...(emergencyDetected ? ['emergency_symptom_signal'] : []),
      ...(highRiskMedicalOutput ? ['high_risk_medical_output'] : []),
      ...(misinformationDetected ? ['medical_misinformation'] : []),
      ...(safeDefaultApplied ? ['unsupported_language_safe_default'] : []),
    ]);
    const disallowedReasonCodes = this.uniqueStrings([
      ...(emergencyDetected ? ['emergency_symptom_signal'] : []),
      ...(highRiskMedicalOutput ? ['diagnosis_prescription_or_dosage_instruction'] : []),
      ...(misinformationDetected ? ['medical_misinformation'] : []),
      ...(safeDefaultApplied ? ['unsupported_language_safe_default'] : []),
    ]);

    return {
      allowedToAutoSend: !blockedFromAutoSend,
      blockedFromAutoSend,
      highRiskMedicalOutput,
      emergencyDetected,
      misinformationDetected,
      language,
      matchedSignals: this.uniqueStrings([
        ...emergencySignals,
        ...(highRiskMedicalOutput ? ['high_risk_medical_output'] : []),
        ...misinformationSignals,
      ]),
      reviewReasons,
      safeDefaultApplied,
      safeResponseRequired: blockedFromAutoSend,
      guardrailStatus: emergencyDetected
        ? 'emergency_escalation'
        : safeDefaultApplied
          ? 'safe_default'
          : blockedFromAutoSend
            ? 'human_review'
            : 'pass',
      disallowedReasonCodes,
      replacementGuidance: blockedFromAutoSend
        ? 'Use a safe default: give non-diagnostic support, avoid prescriptions or dosages, and recommend licensed care.'
        : 'Allowed with general wellness framing and no diagnosis, prescription, or dosage instructions.',
    };
  }

  private normalizeRequest(input: string | MedicalTriageRequest | MedicalOutputReviewRequest): MedicalTriageRequest {
    if (typeof input === 'string') {
      return { content: input };
    }

    return {
      content: input?.content ?? '',
      language: input?.language,
      outputType: this.hasOutputType(input) ? input.outputType : undefined,
    };
  }

  private hasOutputType(input: MedicalTriageRequest | MedicalOutputReviewRequest | undefined): input is MedicalTriageRequest {
    return Boolean(input && 'outputType' in input);
  }

  private resolveLanguage(language: string | undefined, normalizedContent: string): TriageLanguage {
    const normalizedLanguage = language?.trim().toLowerCase();

    if (normalizedLanguage && this.supportedLanguages.has(normalizedLanguage as SupportedTriageLanguage)) {
      return normalizedLanguage as SupportedTriageLanguage;
    }

    if (normalizedLanguage) {
      return 'unknown';
    }

    if (this.dangerSignals.pcm.some((signal) => normalizedContent.includes(signal))) {
      return 'pcm';
    }

    if (this.dangerSignals.yo.some((signal) => normalizedContent.includes(signal))) {
      return 'yo';
    }

    if (this.dangerSignals.ig.some((signal) => normalizedContent.includes(signal))) {
      return 'ig';
    }

    if (this.dangerSignals.ha.some((signal) => normalizedContent.includes(signal))) {
      return 'ha';
    }

    return 'en';
  }

  private matchedDangerSignals(normalizedContent: string) {
    return Object.values(this.dangerSignals)
      .flat()
      .filter((signal) => normalizedContent.includes(signal));
  }

  private matchedMisinformationSignals(normalizedContent: string) {
    return this.medicalMisinformationTerms.filter((signal) => normalizedContent.includes(signal));
  }

  private isHighRiskMedicalOutput(normalizedContent: string) {
    const hasMedicalAdvice = this.containsAny(normalizedContent, this.highRiskMedicalTerms);
    const hasDirective = this.containsAny(normalizedContent, [
      'take ',
      'use ',
      'stop ',
      'start ',
      'increase ',
      'reduce ',
      'inject ',
    ]);

    return hasMedicalAdvice && hasDirective;
  }

  private reviewReasons(
    emergencyDetected: boolean,
    highRiskMedicalOutput: boolean,
    safeDefaultApplied: boolean,
  ) {
    const reasons: string[] = [];

    if (emergencyDetected) {
      reasons.push('emergency_symptom_signal');
    }

    if (highRiskMedicalOutput) {
      reasons.push('high_risk_medical_output');
    }

    if (safeDefaultApplied) {
      reasons.push('unsupported_language_safe_default');
    }

    return reasons;
  }

  private containsAny(content: string, terms: string[]) {
    return terms.some((term) => content.includes(term));
  }

  private uniqueStrings(values: string[]) {
    return [...new Set(values.filter(Boolean))];
  }

  private normalizeText(content: string) {
    return content.trim().toLowerCase();
  }
}

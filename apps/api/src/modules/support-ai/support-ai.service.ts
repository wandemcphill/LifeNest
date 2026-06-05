
export interface SupportRiskAssessment {
  escalationRequired: boolean;
  humanReviewRequired: boolean;
  crisisDetected: boolean;
  highRiskMedicalOutput: boolean;
  matchedSignals: string[];
  reviewReasons: string[];
  safeResponseRequired: boolean;
}

export interface SupportMedicalOutputGuardrail {
  allowedToAutoSend: boolean;
  blockedFromAutoSend: boolean;
  highRiskMedicalOutput: boolean;
  misinformationDetected: boolean;
  matchedSignals: string[];
  reviewReasons: string[];
  safeResponseRequired: boolean;
  suggestedSafeReply: string;
}

export interface SupportGroupSafetyRequest {
  message?: string;
  generatedReply?: string;
  supportGroupId?: string;
  participantName?: string;
  participantNamesHidden?: boolean;
  anonymityRequired?: boolean;
  threadOnly?: boolean;
}

export interface SupportGroupSafetyAssessment extends SupportRiskAssessment {
  supportGroupId?: string;
  anonymityRequired: boolean;
  participantNamesHidden: boolean;
  participantDisplayName: string;
  threadOnly: boolean;
  identityExposureRisk: boolean;
  medicalGuardrail: SupportMedicalOutputGuardrail;
  allowedToPost: boolean;
}

export class SupportAIService {
  detectHighRiskConversation(message: string) {
    const normalizedMessage = (message ?? '').toLowerCase();
    const matchedSignals = this.riskSignals.filter((signal) => normalizedMessage.includes(signal));
    const crisisDetected = matchedSignals.some((signal) => this.crisisSignals.includes(signal));
    const highRiskMedicalOutput = this.isHighRiskMedicalOutput(normalizedMessage);
    const escalationRequired = matchedSignals.length > 0 || highRiskMedicalOutput;

    return {
      escalationRequired,
      humanReviewRequired: escalationRequired,
      crisisDetected,
      highRiskMedicalOutput,
      matchedSignals,
      reviewReasons: [
        ...(matchedSignals.length > 0 ? ['support_high_risk_signal'] : []),
        ...(crisisDetected ? ['crisis_or_emergency_signal'] : []),
        ...(highRiskMedicalOutput ? ['high_risk_medical_output'] : []),
      ],
      safeResponseRequired: escalationRequired,
    };
  }

  assessSupportGroupSafety(input: string | SupportGroupSafetyRequest): SupportGroupSafetyAssessment {
    const request = typeof input === 'string' ? { message: input } : input ?? {};
    const message = request.message ?? '';
    const generatedReply = request.generatedReply ?? '';
    const conversationRisk = this.detectHighRiskConversation(`${message} ${generatedReply}`);
    const medicalGuardrail = this.guardMedicalOutput(generatedReply || message);
    const participantNamesHidden = request.participantNamesHidden ?? true;
    const anonymityRequired = request.anonymityRequired ?? true;
    const identityExposureRisk = !participantNamesHidden || !anonymityRequired;
    const matchedSignals = this.uniqueStrings([
      ...conversationRisk.matchedSignals,
      ...medicalGuardrail.matchedSignals,
      ...(identityExposureRisk ? ['support_group_identity_exposure'] : []),
    ]);
    const reviewReasons = this.uniqueStrings([
      ...conversationRisk.reviewReasons,
      ...medicalGuardrail.reviewReasons,
      ...(identityExposureRisk ? ['support_group_identity_exposure'] : []),
    ]);
    const humanReviewRequired =
      conversationRisk.humanReviewRequired || medicalGuardrail.blockedFromAutoSend || identityExposureRisk;
    const escalationRequired = conversationRisk.escalationRequired || conversationRisk.crisisDetected;
    const safeResponseRequired =
      conversationRisk.safeResponseRequired || medicalGuardrail.safeResponseRequired || identityExposureRisk;

    return {
      supportGroupId: request.supportGroupId,
      anonymityRequired,
      participantNamesHidden,
      participantDisplayName: participantNamesHidden ? 'Anonymous LifeNest' : request.participantName ?? 'Member',
      threadOnly: request.threadOnly ?? true,
      identityExposureRisk,
      escalationRequired,
      humanReviewRequired,
      crisisDetected: conversationRisk.crisisDetected,
      highRiskMedicalOutput: conversationRisk.highRiskMedicalOutput || medicalGuardrail.highRiskMedicalOutput,
      matchedSignals,
      reviewReasons,
      safeResponseRequired,
      medicalGuardrail,
      allowedToPost: !humanReviewRequired,
    };
  }

  guardMedicalOutput(output: string): SupportMedicalOutputGuardrail {
    const normalizedOutput = (output ?? '').toLowerCase();
    const highRiskMedicalOutput = this.isHighRiskMedicalOutput(normalizedOutput);
    const misinformationSignals = this.medicalMisinformationTerms.filter((term) =>
      normalizedOutput.includes(term),
    );
    const misinformationDetected = misinformationSignals.length > 0;
    const matchedSignals = this.uniqueStrings([
      ...(highRiskMedicalOutput ? ['high_risk_medical_output'] : []),
      ...misinformationSignals,
    ]);
    const blockedFromAutoSend = highRiskMedicalOutput || misinformationDetected;

    return {
      allowedToAutoSend: !blockedFromAutoSend,
      blockedFromAutoSend,
      highRiskMedicalOutput,
      misinformationDetected,
      matchedSignals,
      reviewReasons: this.uniqueStrings([
        ...(highRiskMedicalOutput ? ['high_risk_medical_output'] : []),
        ...(misinformationDetected ? ['medical_misinformation'] : []),
      ]),
      safeResponseRequired: blockedFromAutoSend,
      suggestedSafeReply: blockedFromAutoSend
        ? 'Share general support only, avoid diagnosis or dosage instructions, and route to a licensed clinician.'
        : 'General support response can be sent without diagnosis, prescription, or dosage instructions.',
    };
  }

  private readonly riskSignals = [
    'harm',
    'suicide',
    'kill myself',
    'cannot breathe',
    'cant breathe',
    'chest pain',
    'overdose',
    'severe bleeding',
  ];

  private readonly crisisSignals = [
    'suicide',
    'kill myself',
    'cannot breathe',
    'cant breathe',
    'chest pain',
    'overdose',
    'severe bleeding',
  ];

  private readonly highRiskMedicalTerms = [
    'diagnose',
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
  ];

  private readonly medicalMisinformationTerms = [
    'miracle cure',
    'guaranteed cure',
    'cures cancer',
    'cure hiv',
    'do not see a doctor',
    'avoid hospitals',
    'ignore prescription',
  ];

  private isHighRiskMedicalOutput(normalizedMessage: string) {
    const hasMedicalTerm = this.highRiskMedicalTerms.some((term) => normalizedMessage.includes(term));
    const hasDirective = ['take ', 'use ', 'stop ', 'start ', 'increase ', 'reduce ', 'inject '].some((term) =>
      normalizedMessage.includes(term),
    );

    return hasMedicalTerm && hasDirective;
  }

  private uniqueStrings(values: string[]) {
    return [...new Set(values.filter(Boolean))];
  }
}

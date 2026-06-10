
export interface MedicineCandidate {
  name: string;
  confidence: number;
  suggestedMg?: string;
}

export interface MedicineRecognitionRequest {
  imageUrl?: string;
  ocrText?: string;
  ocrConfidence?: number;
  visionConfidence?: number;
  candidates?: MedicineCandidate[];
  locale?: string;
}

export type MedicineRecognitionReviewGate =
  | 'identity_only'
  | 'human_review_required';

export interface MedicineRecognitionClinicalSafetyPolicy {
  identityOnly: true;
  dosageAdviceAllowed: false;
  prescriptionAdviceAllowed: false;
  treatmentAdviceAllowed: false;
  dosageReviewGate: 'licensed_clinician_review_required';
}

export interface MedicineRecognitionResult {
  detectedMedicine: string | null;
  confidence: number;
  suggestedMg: string | null;
  humanReviewRequired: boolean;
  highRiskMedication: boolean;
  reviewStatus: 'auto_accepted' | 'needs_human_review';
  reviewGate: MedicineRecognitionReviewGate;
  reviewReasons: string[];
  clinicalSafety: MedicineRecognitionClinicalSafetyPolicy;
  ocr: {
    text: string;
    confidence: number;
    meetsPolicy: boolean;
  };
  confidencePolicy: {
    minimumOcrConfidence: number;
    minimumMedicineConfidence: number;
    minimumAutoAcceptConfidence: number;
    minimumDosageSuggestionConfidence: number;
  };
  candidates: MedicineCandidate[];
}

export class MedicineRecognitionService {
  private readonly confidencePolicy = {
    minimumOcrConfidence: 0.75,
    minimumMedicineConfidence: 0.85,
    minimumAutoAcceptConfidence: 0.9,
    minimumDosageSuggestionConfidence: 0.95,
  };

  private readonly highRiskMedicines = [
    'insulin',
    'warfarin',
    'morphine',
    'oxycodone',
    'tramadol',
    'codeine',
    'methotrexate',
    'digoxin',
    'lithium',
  ];

  analyzeMedicineImage(input: string | MedicineRecognitionRequest): MedicineRecognitionResult {
    const request = this.normalizeRequest(input);
    const candidates = this.normalizeCandidates(request);
    const topCandidate = candidates[0];
    const ocrConfidence = this.clampConfidence(request.ocrConfidence ?? (request.ocrText ? 0.78 : 0.72));
    const medicineConfidence = topCandidate?.confidence ?? 0;
    const visionConfidence = this.clampConfidence(request.visionConfidence ?? medicineConfidence);
    const confidence = this.roundConfidence(Math.min(ocrConfidence, medicineConfidence, visionConfidence));
    const highRiskMedication = Boolean(topCandidate && this.isHighRiskMedicine(topCandidate.name));
    const reviewReasons = this.reviewReasons({
      hasCandidate: Boolean(topCandidate),
      highRiskMedication,
      medicineConfidence,
      ocrConfidence,
      confidence,
    });
    const humanReviewRequired = reviewReasons.length > 0;

    return {
      detectedMedicine: topCandidate?.name ?? null,
      confidence,
      suggestedMg: null,
      humanReviewRequired,
      highRiskMedication,
      reviewStatus: humanReviewRequired ? 'needs_human_review' : 'auto_accepted',
      reviewGate: humanReviewRequired ? 'human_review_required' : 'identity_only',
      reviewReasons,
      clinicalSafety: this.clinicalSafetyPolicy(),
      ocr: {
        text: request.ocrText ?? '',
        confidence: ocrConfidence,
        meetsPolicy: ocrConfidence >= this.confidencePolicy.minimumOcrConfidence,
      },
      confidencePolicy: this.confidencePolicy,
      candidates,
    };
  }

  private normalizeRequest(input: string | MedicineRecognitionRequest): MedicineRecognitionRequest {
    if (typeof input === 'string') {
      return { imageUrl: input };
    }

    return input ?? {};
  }

  private normalizeCandidates(request: MedicineRecognitionRequest) {
    const suppliedCandidates = request.candidates
      ?.filter((candidate) => candidate?.name)
      .map((candidate) => ({
        name: candidate.name,
        confidence: this.clampConfidence(candidate.confidence),
      }));

    const candidates =
      suppliedCandidates && suppliedCandidates.length > 0
        ? suppliedCandidates
        : [
            {
              name: this.detectMedicineName(request.ocrText),
              confidence: 0.82,
            },
          ];

    return candidates.sort((left, right) => right.confidence - left.confidence);
  }

  private clinicalSafetyPolicy(): MedicineRecognitionClinicalSafetyPolicy {
    return Object.freeze({
      identityOnly: true,
      dosageAdviceAllowed: false,
      prescriptionAdviceAllowed: false,
      treatmentAdviceAllowed: false,
      dosageReviewGate: 'licensed_clinician_review_required',
    } as const);
  }

  private detectMedicineName(ocrText = '') {
    const normalizedOcr = ocrText.toLowerCase();

    if (normalizedOcr.includes('ibuprofen')) {
      return 'Ibuprofen';
    }

    if (normalizedOcr.includes('amoxicillin')) {
      return 'Amoxicillin';
    }

    if (normalizedOcr.includes('insulin')) {
      return 'Insulin';
    }

    return 'Paracetamol';
  }

  private reviewReasons(policyInput: {
    confidence: number;
    hasCandidate: boolean;
    highRiskMedication: boolean;
    medicineConfidence: number;
    ocrConfidence: number;
  }) {
    const reasons: string[] = [];

    if (!policyInput.hasCandidate) {
      reasons.push('no_medicine_candidate');
    }

    if (policyInput.ocrConfidence < this.confidencePolicy.minimumOcrConfidence) {
      reasons.push('low_ocr_confidence');
    }

    if (policyInput.medicineConfidence < this.confidencePolicy.minimumMedicineConfidence) {
      reasons.push('low_medicine_confidence');
    }

    if (policyInput.confidence < this.confidencePolicy.minimumAutoAcceptConfidence) {
      reasons.push('below_auto_accept_threshold');
    }

    if (policyInput.highRiskMedication) {
      reasons.push('high_risk_medicine_requires_review');
    }

    return reasons;
  }

  private isHighRiskMedicine(name: string) {
    const normalizedName = name.toLowerCase();

    return this.highRiskMedicines.some((medicine) => normalizedName.includes(medicine));
  }

  private clampConfidence(confidence: number | undefined) {
    if (typeof confidence !== 'number' || !Number.isFinite(confidence)) {
      return 0;
    }

    return Math.max(0, Math.min(1, confidence));
  }

  private roundConfidence(confidence: number) {
    return Math.round(confidence * 1000) / 1000;
  }
}

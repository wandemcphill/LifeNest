export type MedicalSearchDocumentType =
  | 'professional'
  | 'hospital'
  | 'laboratory'
  | 'storefront';

export interface MedicalSearchDocument {
  readonly id: string;
  readonly type: MedicalSearchDocumentType;
  readonly title: string;
  readonly district?: string;
  readonly verified: boolean;
  readonly rating?: number;
  readonly moderationSafe: boolean;
  readonly tags: string[];
  readonly facets?: Readonly<Record<string, unknown>>;
}

export type VerificationEvidence = Readonly<Record<string, unknown>>;

export interface VerificationReviewInput {
  readonly note?: string;
  readonly reviewerId?: string;
  readonly evidence?: Record<string, unknown>;
  readonly reason?: string;
  readonly reasonCode?: string;
  readonly jurisdiction?: string;
  readonly expiresAt?: string;
  readonly escalation?: string | Readonly<Record<string, unknown>>;
}

export interface VerificationReviewNote {
  readonly note: string;
  readonly reviewerId?: string;
  readonly status: string;
  readonly evidence?: VerificationEvidence;
  readonly createdAt: string;
}

export type ProviderDisbursementStatus = 'pending' | 'success' | 'failed';

export interface ProviderDisbursementInput {
  readonly amount: number;
  readonly currency?: string;
  readonly reference: string;
  readonly narration?: string;
  readonly email?: string;
  // Either a pre-created recipient code (Paystack) or raw bank details.
  readonly recipientCode?: string;
  readonly accountNumber?: string;
  readonly bankCode?: string;
  readonly accountName?: string;
}

export interface ProviderDisbursementResult {
  readonly provider: 'paystack' | 'korapay';
  readonly status: ProviderDisbursementStatus;
  readonly providerReference?: string;
  readonly raw: Record<string, unknown>;
}

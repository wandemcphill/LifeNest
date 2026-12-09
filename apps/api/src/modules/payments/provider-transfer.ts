import { ServiceUnavailableException } from '@nestjs/common';
import { KorapayProvider } from './providers/korapay.provider';
import { PaystackProvider } from './providers/paystack.provider';

export interface ProviderTransferInput {
  readonly provider: 'paystack' | 'korapay';
  readonly amount: number;
  readonly currency?: string;
  readonly reference: string;
  readonly accountNumber: string;
  readonly bankCode: string;
  readonly accountName: string;
  readonly reason?: string;
}

export interface ProviderTransferResult {
  readonly sent: boolean;
  readonly provider: 'paystack' | 'korapay';
  readonly reference: string;
  readonly providerReference?: string;
  readonly reason: string;
}

export function assertTransferConfigured(provider: 'paystack' | 'korapay'): void {
  const key = provider === 'paystack'
    ? `${process.env.PAYSTACK_SECRET_KEY || ''}`.trim()
    : `${process.env.KORAPAY_SECRET_KEY || process.env.KORA_SECRET_KEY || ''}`.trim();
  if (!key) {
    throw new ServiceUnavailableException(
      `${provider} transfers are not configured, so no transfer was sent.`,
    );
  }
}

export async function executeProviderTransfer(input: ProviderTransferInput): Promise<ProviderTransferResult> {
  assertTransferConfigured(input.provider);
  if (input.provider === 'paystack') {
    return new PaystackProvider().createTransferLive(input);
  }
  return new KorapayProvider().createTransferLive(input);
}

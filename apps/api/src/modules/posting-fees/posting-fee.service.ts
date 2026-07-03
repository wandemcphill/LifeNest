import { Injectable, Optional } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { WalletService } from '../wallet/wallet.service';
import { PostingFeeConfig, type PostType } from './posting-fee.config';

export const PLATFORM_FEES_ACCOUNT = 'platform:fees';

export interface ChargePostingFeeInput {
  readonly creatorId: string;
  readonly postType: PostType;
  readonly reference: string;
  readonly currency?: string;
  readonly actorId?: string;
}

export interface PostingFeeReceipt {
  readonly charged: boolean;
  readonly postType: PostType;
  readonly fee: number;
  readonly currency: string;
  readonly reference: string;
  readonly balanceAfter?: number;
}

/**
 * Phase 7 — creator posting fees. Charges the creator's wallet (and credits
 * platform:fees) before content is published. Insufficient balance throws, so
 * the caller must NOT publish ("no payment → no publish"). Idempotent per
 * reference via the wallet ledger business key, so a retried publish of the same
 * post never double-charges.
 */
@Injectable()
export class PostingFeeService {
  constructor(
    private readonly wallet: WalletService,
    private readonly config: PostingFeeConfig,
    @Optional() private readonly audit?: AuditService,
  ) {}

  getFees() {
    return this.config.getAll();
  }

  updateFees(patch: Parameters<PostingFeeConfig['set']>[0]) {
    const updated = this.config.set(patch);
    this.audit?.log({
      action: 'posting_fees.updated',
      entityType: 'posting_fee_config',
      entityId: 'global',
      metadata: { ...updated },
    });
    return updated;
  }

  async chargeForPost(input: ChargePostingFeeInput): Promise<PostingFeeReceipt> {
    const creatorId = (input.creatorId || '').trim();
    if (!creatorId) {
      throw new Error('Posting fee requires a creator account');
    }
    const currency = (input.currency || 'NGN').trim().toUpperCase();
    const fee = this.config.get(input.postType);
    const baseReference = `post_fee:${input.reference}`;

    if (fee <= 0) {
      return Object.freeze({ charged: false, postType: input.postType, fee: 0, currency, reference: baseReference });
    }

    // Throws "cannot create a negative available balance" on insufficient funds →
    // caller aborts the publish. Idempotent on (reference, reason).
    // Charge the creator's spendable `customer` wallet, not their `creator`
    // earnings wallet — creator earnings (tips, appreciations) are held for a payout
    // window, so debiting them would block posting until the hold clears.
    // Posting fees are an out-of-pocket cost paid from spendable funds.
    const debit = await this.wallet.recordDebit({
      accountId: creatorId,
      accountType: 'customer',
      amount: fee,
      currency,
      reference: baseReference,
      reason: 'adjustment',
      actorId: input.actorId,
      metadata: { kind: 'posting_fee', postType: input.postType },
    });

    await this.wallet.recordCredit({
      accountId: PLATFORM_FEES_ACCOUNT,
      accountType: 'platform',
      amount: fee,
      currency,
      reference: `${baseReference}:platform`,
      reason: 'payment_split',
      metadata: { kind: 'posting_fee', postType: input.postType, creatorId },
    });

    this.audit?.log({
      actorId: input.actorId || creatorId,
      action: 'posting_fees.charged',
      entityType: 'posting_fee',
      entityId: baseReference,
      metadata: { creatorId, postType: input.postType, fee, currency },
    });

    return Object.freeze({
      charged: true,
      postType: input.postType,
      fee,
      currency,
      reference: baseReference,
      balanceAfter: debit.balanceAfter,
    });
  }
}

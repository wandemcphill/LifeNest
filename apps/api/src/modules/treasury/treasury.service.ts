import { Injectable } from '@nestjs/common';
import { WalletService } from '../wallet/wallet.service';

export const PLATFORM_FEES_ACCOUNT = 'platform:fees';

export interface TreasurySnapshot {
  /** Lifetime gross that entered the platform treasury (available + pending + withdrawn). */
  readonly totalTreasury: number;
  /** NGN currently owed out to creators/professionals (their withdrawable balances). */
  readonly creatorLiabilities: number;
  /** Platform payouts that have been reserved but not yet finalised. */
  readonly pendingPayouts: number;
  /** Spendable platform:fees balance right now. */
  readonly availableBalance: number;
  /** Platform payouts already settled to a bank account. */
  readonly withdrawnBalance: number;
  readonly currency: string;
  readonly generatedAt: string;
}

const PENDING_STATUSES = new Set(['requested', 'approved', 'processing']);
const CREATOR_ACCOUNT_TYPES = new Set(['creator', 'professional']);

/**
 * Platform treasury accounting. All revenue lands in the `platform:fees` wallet;
 * this service derives the admin treasury dashboard purely from the authoritative
 * WalletService balances + payout ledger (no separate, drift-prone store).
 */
@Injectable()
export class TreasuryService {
  constructor(private readonly wallet: WalletService) {}

  getSnapshot(currency = 'NGN'): TreasurySnapshot {
    const cur = currency.trim().toUpperCase();
    const balances = this.wallet.listBalances().filter((b) => b.currency === cur);

    const availableBalance = round2(
      balances
        .filter((b) => b.accountId === PLATFORM_FEES_ACCOUNT && b.accountType === 'platform')
        .reduce((sum, b) => sum + b.availableBalance, 0),
    );

    const creatorLiabilities = round2(
      balances
        .filter((b) => CREATOR_ACCOUNT_TYPES.has(b.accountType))
        .reduce((sum, b) => sum + b.availableBalance, 0),
    );

    const platformPayouts = this.wallet
      .listPayouts(PLATFORM_FEES_ACCOUNT)
      .filter((p) => (p.currency || 'NGN').toUpperCase() === cur);

    const pendingPayouts = round2(
      platformPayouts
        .filter((p) => PENDING_STATUSES.has(p.status))
        .reduce((sum, p) => sum + p.amount, 0),
    );

    const withdrawnBalance = round2(
      platformPayouts
        .filter((p) => p.status === 'paid')
        .reduce((sum, p) => sum + p.amount, 0),
    );

    return Object.freeze({
      totalTreasury: round2(availableBalance + pendingPayouts + withdrawnBalance),
      creatorLiabilities,
      pendingPayouts,
      availableBalance,
      withdrawnBalance,
      currency: cur,
      generatedAt: new Date().toISOString(),
    });
  }
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

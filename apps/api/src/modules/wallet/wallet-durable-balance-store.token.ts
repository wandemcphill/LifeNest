export type {
  WalletDurableBalanceStore,
  WalletBalanceMutationInput,
  WalletBalanceMutationResult,
  WalletDurableBalanceSnapshot,
} from './wallet-durable-balance-store';

/**
 * DI token for the wallet durable balance store. Optional: when unbound the
 * WalletService falls back to single-instance in-memory balance authority
 * (safe only for a single writer).
 */
export const WALLET_DURABLE_BALANCE_STORE = Symbol('WALLET_DURABLE_BALANCE_STORE');

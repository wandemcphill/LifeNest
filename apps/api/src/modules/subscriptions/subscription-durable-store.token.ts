export type {
  SubscriptionDurableStore,
  SubscriptionPersistenceFilter,
} from './subscription-durable-store';

/**
 * DI token for the subscription durable store. Optional: when unbound the
 * SubscriptionService falls back to a single-instance in-memory store (safe only
 * for a single process and lost on restart).
 */
export const SUBSCRIPTION_DURABLE_STORE = Symbol('SUBSCRIPTION_DURABLE_STORE');

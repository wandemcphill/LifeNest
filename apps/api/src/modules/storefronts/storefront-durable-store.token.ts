/**
 * DI token for the storefront durable store. Provided by `StorefrontsModule`:
 * a Prisma-backed store in production, undefined when Prisma is unavailable
 * (the service then falls back to a single-instance in-memory store).
 */
export const STOREFRONT_DURABLE_STORE = Symbol('STOREFRONT_DURABLE_STORE');

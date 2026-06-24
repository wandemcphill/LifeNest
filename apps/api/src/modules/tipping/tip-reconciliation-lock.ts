/**
 * M-1 closure — mutual exclusion between the R4 reversal decision and the
 * appreciation (Tip) completion decision, keyed on a tip's idempotencyKey.
 *
 * THE INVARIANT
 * -------------
 * A tip must NEVER end up both REVERSED (R4 orphaned-debit sweep) and ACCEPTED
 * (a Tip row created by sendAppreciation). The two decisions are made by different
 * code paths, in different processes, against money that has already moved, so a
 * naive "check then act" on each side leaves a TOCTOU window where both could win.
 *
 * THE GUARD (two layers, both required)
 * -------------------------------------
 *   1. A process-local serialization chain per idempotencyKey. Models the database
 *      lock for the in-memory test harness (no real $transaction / advisory lock)
 *      AND removes any same-process await interleaving before the DB lock is taken.
 *   2. A Postgres transaction-scoped advisory lock (`pg_advisory_xact_lock`) on the
 *      same key, taken INSIDE whatever transaction the caller runs. Two different
 *      OS processes (or two pooled connections) are serialized on it: whichever
 *      critical section runs SECOND observes the FIRST's committed effect and
 *      stands down. The lock auto-releases at transaction end (commit or rollback),
 *      so a crash can never strand it.
 *
 * With both layers, the reversal claim re-checks for a Tip and the completion
 * re-checks for a reconciliation marker UNDER the same lock, so exactly one of
 * {reverse, complete} can ever take effect for a given idempotencyKey.
 */

export const TIP_RECONCILIATION_LOCK_NAMESPACE = 'tip-recon';

/** Stable lock id derived from the appreciation idempotencyKey. */
export function tipReconciliationLockId(idempotencyKey: string): string {
  return `${TIP_RECONCILIATION_LOCK_NAMESPACE}:${idempotencyKey}`;
}

// One promise chain per lock id. A new critical section appends itself to the tail
// and waits for the previous one to settle, so at most one runs at a time per key
// in this process. Mirrors InMemoryWalletDurableBalanceStore.runExclusive.
const processChains = new Map<string, Promise<unknown>>();

/**
 * Serialize `fn` against every other call with the same lock id IN THIS PROCESS.
 * Used on both sides so the in-memory harness (and any same-process interleaving)
 * is serialized even before the database advisory lock is acquired.
 */
export async function runTipKeyProcessExclusive<T>(
  lockId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const previous = processChains.get(lockId) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => gate);
  processChains.set(lockId, tail);

  await previous.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
    // Best-effort cleanup so the map does not grow unbounded across many keys: only
    // drop the entry if no newer waiter has chained onto it.
    if (processChains.get(lockId) === tail) {
      processChains.delete(lockId);
    }
  }
}

/**
 * Take the transaction-scoped advisory lock for `idempotencyKey` on `client`.
 * No-op when the client cannot run raw SQL (the in-memory test harness), where the
 * process chain is the sole serializer.
 */
export async function acquireTipAdvisoryLock(
  client: any,
  idempotencyKey: string,
): Promise<void> {
  if (client && typeof client.$queryRawUnsafe === 'function') {
    // Wrap pg_advisory_xact_lock (returns void) so Prisma gets a concrete column.
    await client.$queryRawUnsafe(
      'SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext($1))) AS _lock',
      tipReconciliationLockId(idempotencyKey),
    );
  }
}

/**
 * Run `fn` for `idempotencyKey` under BOTH guards: the process chain and, when the
 * client supports transactions, a fresh `$transaction` holding the advisory lock.
 * The reversal claim uses this; the completion path acquires the same guards inline
 * because it already owns a durable transaction.
 */
export async function runWithTipIdempotencyLock<T>(
  prisma: any,
  idempotencyKey: string,
  fn: (client: any) => Promise<T>,
): Promise<T> {
  const lockId = tipReconciliationLockId(idempotencyKey);
  return runTipKeyProcessExclusive(lockId, async () => {
    if (!prisma || typeof prisma.$transaction !== 'function') {
      // In-memory / fake client: the process chain is the only serializer.
      return fn(prisma);
    }
    return prisma.$transaction(async (tx: any) => {
      await acquireTipAdvisoryLock(tx, idempotencyKey);
      return fn(tx);
    });
  });
}

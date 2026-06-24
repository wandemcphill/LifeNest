/**
 * R3.M worker process. Performs MP_COUNT debits of 1 on a SHARED wallet starting
 * at index MP_START, through the production PrismaWalletDurableBalanceStore
 * against the real Postgres at FIN_IT_DATABASE_URL. Two of these run as separate
 * OS processes to prove the per-wallet advisory lock serializes ACROSS processes
 * (not just in one event loop). Emits one JSON line of its applied count.
 */
import {
  PrismaWalletDurableBalanceStore,
  type WalletDurableLedgerRow,
} from '../src/modules/wallet/wallet-durable-balance-store';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');

function walletLedgerRow(
  businessKey: string,
  direction: 'credit' | 'debit',
  amount: number,
  currency: string,
  balanceAfter: number,
): WalletDurableLedgerRow {
  return {
    businessKey,
    reference: `${businessKey}:ref`,
    idempotencyKey: `${businessKey}:idem`,
    entryType: direction === 'credit' ? 'wallet_topup' : 'payout',
    direction,
    amount,
    currency,
    runningBalance: balanceAfter,
    metadata: {},
    previousHash: `${businessKey}:prev`,
    entryHash: `${businessKey}:hash`,
    walletLastEntryHash: `${businessKey}:hash`,
  };
}

async function main(): Promise<void> {
  const url = process.env.FIN_IT_DATABASE_URL as string;
  const prisma = new PrismaClient({
    datasources: { db: { url } },
    transactionOptions: { maxWait: 120000, timeout: 120000 },
  });
  const store = new PrismaWalletDurableBalanceStore(prisma);

  const userId = process.env.MP_USER as string;
  const accountType = 'customer';
  const currency = 'NGN';
  const walletKey = `${userId}::${accountType}::${currency}`;
  const start = Number(process.env.MP_START);
  const count = Number(process.env.MP_COUNT);

  const ops: Array<Promise<unknown>> = [];
  for (let i = start; i < start + count; i += 1) {
    const k = `${userId}|mp-debit-${i}`;
    ops.push(
      store.applyMutation({
        walletKey,
        accountId: userId,
        accountType,
        currency,
        direction: 'debit',
        amount: 1,
        businessKey: k,
        buildLedgerRow: ({ balanceAfter }) => walletLedgerRow(k, 'debit', 1, currency, balanceAfter),
      }),
    );
  }
  const results = await Promise.allSettled(ops);
  const applied = results.filter(
    (r) => r.status === 'fulfilled' && (r.value as any).applied && !(r.value as any).replayed,
  ).length;
  process.stdout.write(`${JSON.stringify({ worker: process.env.MP_LABEL, applied })}\n`);
  await prisma.$disconnect();
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);

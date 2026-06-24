/**
 * R6.C worker process. Releases ONE creator earnings entry (MP_EARNING_ID)
 * through the production CreatorEarningsReleaseService on top of the real durable
 * wallet authority, against the real Postgres at MP_DSN. Two of these run as
 * separate OS processes against the SAME earning to prove the creator is credited
 * exactly once across processes (status CAS + wallet businessKey idempotency).
 * Emits one JSON line with its release outcome.
 */
import { PrismaWalletDurableBalanceStore } from '../src/modules/wallet/wallet-durable-balance-store';
import { WalletService } from '../src/modules/wallet/wallet.service';
import { CreatorEarningsReleaseService } from '../src/modules/tipping/creator-earnings-release.service';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');

async function main(): Promise<void> {
  const url = process.env.MP_DSN as string;
  const earningId = process.env.MP_EARNING_ID as string;
  const label = process.env.MP_LABEL as string;

  const prisma = new PrismaClient({
    datasources: { db: { url } },
    transactionOptions: { maxWait: 120000, timeout: 120000 },
  });
  const store = new PrismaWalletDurableBalanceStore(prisma);
  const wallet = new WalletService(prisma as any, undefined, undefined, undefined, undefined, store as any);
  const release = new CreatorEarningsReleaseService(prisma as any, wallet);

  const outcome = await release.releaseOne(prisma, wallet, earningId, {
    leaseMs: 60000,
    owner: `mp-${label}-${process.pid}`,
    now: () => Date.now(),
  });

  process.stdout.write(`${JSON.stringify({ worker: label, outcome })}\n`);
  await prisma.$disconnect();
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);

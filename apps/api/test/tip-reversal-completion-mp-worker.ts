/**
 * M-1 multi-process worker. Two of these run as SEPARATE OS PROCESSES against the
 * SAME idempotencyKey on real Postgres, contending on the reconciliation advisory
 * lock:
 *   MP_ROLE=reverse  → TipReconciliationService.sweep() reverses the orphaned debit
 *   MP_ROLE=complete → TippingService.sendAppreciation() completes the late Tip
 *
 * The invariant under test: exactly ONE of {reverse, complete} can take effect — a
 * tip can never end both reversed and accepted. Each worker emits one JSON line
 * with its outcome; the parent reads authoritative DB state to assert mutual
 * exclusion.
 */
import { PrismaWalletDurableBalanceStore } from '../src/modules/wallet/wallet-durable-balance-store';
import { WalletService } from '../src/modules/wallet/wallet.service';
import { TipReconciliationService } from '../src/modules/tipping/tip-reconciliation.service';
import { TippingService } from '../src/modules/tipping/tipping.service';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');

async function main(): Promise<void> {
  const url = process.env.MP_DSN as string;
  const role = process.env.MP_ROLE as string;
  const key = process.env.MP_KEY as string;
  const senderId = process.env.MP_SENDER as string;
  const recipientId = process.env.MP_RECIPIENT as string;

  const prisma = new PrismaClient({
    datasources: { db: { url } },
    transactionOptions: { maxWait: 120000, timeout: 120000 },
  });
  const store = new PrismaWalletDurableBalanceStore(prisma);
  const wallet = new WalletService(prisma as any, undefined, undefined, undefined, undefined, store as any);

  let outcome: string;
  try {
    if (role === 'reverse') {
      const svc = new TipReconciliationService(prisma as any, wallet);
      const report = await svc.sweep({ graceMs: 0, owner: `mp-reverse-${process.pid}` });
      outcome = report.reversed > 0 ? 'reversed' : report.resolved > 0 ? 'resolved' : 'noop';
    } else {
      const tipping = new TippingService(prisma as any, undefined, wallet);
      await tipping.sendAppreciation({
        idempotencyKey: key,
        senderId,
        recipientId,
        recipientType: 'creator',
        amount: 10,
        currency: 'NGN',
        contextType: 'profile',
        contentSafety: { moderationState: 'approved', misinformationRisk: 0 },
      });
      outcome = 'completed';
    }
  } catch (error: any) {
    const failure = error?.response?.failure ?? error?.failure;
    outcome = failure === 'appreciation_reversed' ? 'refused' : `error:${failure ?? error?.message ?? 'unknown'}`;
  }

  process.stdout.write(`${JSON.stringify({ role, outcome })}\n`);
  await prisma.$disconnect();
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);

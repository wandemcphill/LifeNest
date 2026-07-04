import {
  BadRequestException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../common/prisma/prisma.service';

// Credits are earned on HEALTH BEHAVIOURS — never per unit of blood (protects
// WHO voluntary non-remunerated donation). Blood donation earns recognition/
// impact only, not credits.
export type LifeCreditReason =
  | 'health_screening'
  | 'education_completed'
  | 'campaign_volunteer'
  | 'referral'
  | 'appointment_kept';

export type LifeCreditRedemption =
  | 'lab_discount'
  | 'pharmacy_discount'
  | 'consultation_discount'
  | 'fitness_discount';

export type LifeCreditDirection = 'earn' | 'redeem';

export const LIFE_CREDIT_EARN_AMOUNTS: Record<LifeCreditReason, number> = {
  health_screening: 50,
  education_completed: 20,
  campaign_volunteer: 100,
  referral: 30,
  appointment_kept: 15,
};

export interface LifeCreditEntry {
  id: string;
  userId: string;
  direction: LifeCreditDirection;
  amount: number;
  reason?: LifeCreditReason;
  redemption?: LifeCreditRedemption;
  reference: string;
  balanceAfter: number;
  createdAt: string;
}

/**
 * Life Credits: a deliberately NON-CASHABLE ledger. There is intentionally no
 * convert-to-cash / convert-to-NGN method — credits only ever redeem for
 * discounts on health services. Isolated from the coin/NGN wallet so the
 * "never pay for blood" rule cannot be re-enabled by configuration.
 *
 * In-memory authoritative store + best-effort Prisma persistence. Idempotent per
 * (userId, reference).
 */
@Injectable()
export class LifeCreditsService {
  private readonly ledger = new Map<string, LifeCreditEntry[]>();

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  getBalance(userId: string): number {
    const entries = this.ledger.get(userId) ?? [];
    return entries.length ? entries[entries.length - 1].balanceAfter : 0;
  }

  listEntries(userId: string): LifeCreditEntry[] {
    return [...(this.ledger.get(userId) ?? [])];
  }

  async earn(input: {
    userId: string;
    reason: LifeCreditReason;
    reference: string;
  }): Promise<LifeCreditEntry> {
    if (!input.userId) {
      throw new BadRequestException('A user is required to earn credits.');
    }
    const amount = LIFE_CREDIT_EARN_AMOUNTS[input.reason];
    if (amount === undefined) {
      throw new BadRequestException('Unknown earn reason.');
    }
    return this.append({
      userId: input.userId,
      direction: 'earn',
      amount,
      reason: input.reason,
      reference: input.reference,
    });
  }

  async redeem(input: {
    userId: string;
    redemption: LifeCreditRedemption;
    amount: number;
    reference: string;
  }): Promise<LifeCreditEntry> {
    if (!Number.isInteger(input.amount) || input.amount <= 0) {
      throw new BadRequestException('Redeem amount must be a positive integer.');
    }
    const balance = this.getBalance(input.userId);
    // Idempotent replay must not re-check balance for an already-applied entry.
    const existing = this.findByReference(input.userId, input.reference);
    if (existing) {
      return existing;
    }
    if (input.amount > balance) {
      throw new BadRequestException(
        `Not enough Life Credits (have ${balance}, need ${input.amount}).`,
      );
    }
    return this.append({
      userId: input.userId,
      direction: 'redeem',
      amount: input.amount,
      redemption: input.redemption,
      reference: input.reference,
    });
  }

  private append(input: {
    userId: string;
    direction: LifeCreditDirection;
    amount: number;
    reason?: LifeCreditReason;
    redemption?: LifeCreditRedemption;
    reference: string;
  }): LifeCreditEntry {
    const existing = this.findByReference(input.userId, input.reference);
    if (existing) {
      return existing; // idempotent
    }
    const balance = this.getBalance(input.userId);
    const balanceAfter =
      input.direction === 'earn' ? balance + input.amount : balance - input.amount;
    const entry: LifeCreditEntry = {
      id: randomUUID(),
      userId: input.userId,
      direction: input.direction,
      amount: input.amount,
      reason: input.reason,
      redemption: input.redemption,
      reference: input.reference,
      balanceAfter,
      createdAt: new Date().toISOString(),
    };
    const list = this.ledger.get(input.userId) ?? [];
    this.ledger.set(input.userId, [...list, entry]);
    void this.persist(entry);
    return entry;
  }

  private findByReference(
    userId: string,
    reference: string,
  ): LifeCreditEntry | undefined {
    return (this.ledger.get(userId) ?? []).find((e) => e.reference === reference);
  }

  private async persist(entry: LifeCreditEntry): Promise<void> {
    const db = this.prisma as any;
    if (!db?.lifeCreditEntry?.create) {
      return;
    }
    try {
      await db.lifeCreditEntry.create({
        data: {
          id: entry.id,
          userId: entry.userId,
          direction: entry.direction,
          amount: entry.amount,
          reason: entry.reason,
          redemption: entry.redemption,
          reference: entry.reference,
          balanceAfter: entry.balanceAfter,
        },
      });
    } catch {
      // best-effort; in-memory ledger stays authoritative
    }
  }
}

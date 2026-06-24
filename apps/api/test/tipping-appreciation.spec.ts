import test from 'node:test';
import assert from 'node:assert/strict';
import Module = require('node:module');
import { createNestCommonStub } from './helpers/nest-common-stub';

// ─── Exception stubs (must mirror NestJS HTTP exception interface) ────────────
class TestHttpException extends Error {
  constructor(
    private readonly _response: unknown,
    private readonly _status: number,
  ) {
    super(typeof _response === 'string' ? _response : JSON.stringify(_response));
  }
  getStatus() { return this._status; }
  getResponse() { return this._response; }
}
class TestBadRequestException extends TestHttpException { constructor(r?: unknown) { super(r ?? 'Bad Request', 400); } }
class TestConflictException extends TestHttpException { constructor(r?: unknown) { super(r ?? 'Conflict', 409); } }
class TestForbiddenException extends TestHttpException { constructor(r?: unknown) { super(r ?? 'Forbidden', 403); } }
class TestNotFoundException extends TestHttpException { constructor(r?: unknown) { super(r ?? 'Not Found', 404); } }
class TestUnauthorizedException extends TestHttpException { constructor(r?: unknown) { super(r ?? 'Unauthorized', 401); } }
class TestUnprocessableEntityException extends TestHttpException { constructor(r?: unknown) { super(r ?? 'Unprocessable Entity', 422); } }
class TestServiceUnavailableException extends TestHttpException { constructor(r?: unknown) { super(r ?? 'Service Unavailable', 503); } }

// ─── @nestjs/common stub ─────────────────────────────────────────────────────
const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} }

const nestCommonStub = {
  Logger: TestLogger,
  mixin: <T>(cls: T): T => cls,
  BadRequestException: TestBadRequestException,
  ConflictException: TestConflictException,
  ForbiddenException: TestForbiddenException,
  HttpException: TestHttpException,
  HttpStatus: {
    OK: 200, CREATED: 201, BAD_REQUEST: 400, UNAUTHORIZED: 401, PAYMENT_REQUIRED: 402,
    FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, UNPROCESSABLE_ENTITY: 422, SERVICE_UNAVAILABLE: 503,
  },
  NotFoundException: TestNotFoundException,
  ServiceUnavailableException: TestServiceUnavailableException,
  UnauthorizedException: TestUnauthorizedException,
  UnprocessableEntityException: TestUnprocessableEntityException,
  Body: decoratorFactory,
  Controller: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
  Delete: decoratorFactory,
  Get: decoratorFactory,
  Global: decoratorFactory,
  Headers: decoratorFactory,
  HttpCode: decoratorFactory,
  Inject: () => () => undefined,
  Injectable: decoratorFactory,
  Module: () => () => undefined,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Patch: decoratorFactory,
  Post: decoratorFactory,
  Put: decoratorFactory,
  Query: decoratorFactory,
  SetMetadata: () => () => undefined,
  UseGuards: decoratorFactory,
  UseInterceptors: decoratorFactory,
  UsePipes: decoratorFactory,
};

// ─── Module._load intercept ───────────────────────────────────────────────────
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  // auth.module throws synchronously if JWT_SECRET is absent — stub it out
  if (request.endsWith('/auth/auth.module') || request.endsWith('\\auth\\auth.module')) {
    return {};
  }
  return originalLoad(request, parent, isMain);
};

// ─── Module imports (must come AFTER hook is installed) ───────────────────────
const { TippingService } = require('../src/modules/tipping/tipping.service') as typeof import('../src/modules/tipping/tipping.service');
const { TippingController } = require('../src/modules/tipping/tipping.controller') as typeof import('../src/modules/tipping/tipping.controller');
const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');

// The wallet is now the SINGLE balance authority for appreciation. Tests inject
// an in-memory WalletService (no Prisma → no projection writes) and assert wallet
// state through its API; the FakePrisma only backs the tipping domain records.
async function createFundedTipping(db: any, senderBalance = 100) {
  const wallet = new WalletService();
  if (senderBalance > 0) {
    await wallet.recordCredit({
      accountId: SENDER_ID,
      accountType: 'customer',
      amount: senderBalance,
      currency: 'NGN',
      reference: `seed:${SENDER_ID}`,
    });
  }
  const service = new TippingService(db, undefined, wallet);
  return { service, wallet };
}
const { rankNestReelCandidates } = require('../src/modules/nestreel/nestreel-healthcare-ranker') as typeof import('../src/modules/nestreel/nestreel-healthcare-ranker');
type NestReelRankCandidate = import('../src/modules/nestreel/nestreel-healthcare-ranker').NestReelRankCandidate;

const SENDER_ID = 'sender-user';
const CREATOR_ID = 'creator-user';
const REEL_ID = 'reel-safe';

test('durable appreciation succeeds and persists receipt, wallet ledger, earnings, audit, and idempotency', async () => {
  const db = new FakePrisma();
  const { service, wallet } = await createFundedTipping(db);

  const result = await service.sendAppreciation(validCommand('10000000-0000-4000-8000-000000000001'));

  assert.equal(result.status, 'accepted');
  assert.equal(result.accepted, true);
  assert.equal(result.paymentStatus, 'charged');
  assert.equal(result.deduped, false);
  assert.equal(result.amount, 10);
  assert.equal(result.platformFee, 4);
  assert.equal(result.creatorAmount, 6);
  assert.equal(result.rankingIsolation.affectsRanking, false);
  assert.equal(db.tips.length, 1);
  assert.equal(db.creatorEarningsEntries.length, 1);
  assert.equal(db.appreciationIdempotencyRecords.length, 1);
  assert.equal(db.auditLogs.length, 1);
  // The wallet authority recorded the sender debit + platform-fee credit.
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 90);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 4);
  const senderDebits = wallet.getLedger(SENDER_ID).filter((e) => e.direction === 'debit');
  assert.equal(senderDebits.length, 1);
  assert.equal(senderDebits[0].amount, 10);
  assert.deepEqual(db.tips[0].walletLedgerEntryIds.length, 2);
  assert.equal(db.creatorEarningsEntries[0].status, 'pending');
  assert.equal(db.creatorEarningsEntries[0].creatorAmount, 6);
  assert.equal(result.creatorReceipt.senderLabel, 'a LifeNest member');
  assert.equal('senderId' in result.creatorReceipt, false);
});

test('same idempotency key and same request returns original appreciation result', async () => {
  const db = new FakePrisma();
  const { service, wallet } = await createFundedTipping(db);
  const command = validCommand('10000000-0000-4000-8000-000000000002');

  const first = await service.sendAppreciation(command);
  const second = await service.sendAppreciation(command);

  assert.equal(first.reference, second.reference);
  assert.equal(second.status, 'accepted');
  assert.equal(second.paymentStatus, 'charged');
  assert.equal(second.deduped, true);
  assert.equal(db.tips.length, 1);
  // Replay must not double-debit the sender.
  assert.equal(wallet.getLedger(SENDER_ID).filter((e) => e.direction === 'debit').length, 1);
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 90);
});

test('same idempotency key with a different request fails closed', async () => {
  const db = new FakePrisma();
  const { service, wallet } = await createFundedTipping(db);
  const idempotencyKey = '10000000-0000-4000-8000-000000000003';

  await service.sendAppreciation(validCommand(idempotencyKey));

  await assertAppreciationFailure(
    () =>
      service.sendAppreciation({
        ...validCommand(idempotencyKey),
        amount: 15,
      }),
    409,
    'idempotency_conflict',
    /Idempotency-Key was already used/,
  );
  assert.equal(db.tips.length, 1);
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 90);
});

test('insufficient wallet balance rejects without durable financial writes', async () => {
  const db = new FakePrisma();
  const { service, wallet } = await createFundedTipping(db, 2);

  await assertAppreciationFailure(
    () => service.sendAppreciation(validCommand('10000000-0000-4000-8000-000000000004')),
    402,
    'insufficient_funds',
    /Insufficient wallet balance/,
  );
  assert.equal(db.tips.length, 0);
  assert.equal(db.creatorEarningsEntries.length, 0);
  // Fail closed: no debit, balance untouched, no platform wallet created.
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 2);
  assert.equal(wallet.getLedger(SENDER_ID).filter((e) => e.direction === 'debit').length, 0);
});

test('unsafe or high-misinformation content rejects before wallet mutation', async () => {
  const db = new FakePrisma();
  db.nestReels[0].misinformationRisk = 0.36;
  const { service, wallet } = await createFundedTipping(db);

  await assertAppreciationFailure(
    () => service.sendAppreciation(validCommand('10000000-0000-4000-8000-000000000005')),
    422,
    'safety_blocked',
    /Appreciation isn't available for this content/,
  );
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 100);
  assert.equal(db.tips.length, 0);
});

test('invalid store, storefront, merchant, or user recipients are rejected', async () => {
  const db = new FakePrisma();
  const { service } = await createFundedTipping(db);

  await assertAppreciationFailure(
    () =>
      service.sendAppreciation({
        ...validCommand('10000000-0000-4000-8000-000000000006'),
        recipientType: 'storefront',
      }),
    422,
    'safety_blocked',
    /verified providers or creators/,
  );
  assert.equal(db.tips.length, 0);
});

test('room appreciation is accepted when the moderation snapshot is safe', async () => {
  const db = new FakePrisma();
  const { service } = await createFundedTipping(db);

  const result = await service.sendAppreciation({
    ...validCommand('10000000-0000-4000-8000-000000000007'),
    contextType: 'room',
    contentType: undefined,
    contentId: undefined,
    roomId: 'room-1',
    contentSafety: { moderationState: 'approved', misinformationRisk: 0 },
  });

  assert.equal(result.status, 'accepted');
  assert.equal(result.accepted, true);
  assert.equal(db.tips.length, 1);
  assert.equal(db.tips[0].metadata?.targetType, 'ROOM');
});

test('room appreciation is blocked when the content snapshot is unsafe', async () => {
  const db = new FakePrisma();
  const { service } = await createFundedTipping(db);

  await assertAppreciationFailure(
    () =>
      service.sendAppreciation({
        ...validCommand('10000000-0000-4000-8000-000000000017'),
        contextType: 'room',
        contentType: undefined,
        contentId: undefined,
        roomId: 'room-1',
        contentSafety: { moderationState: 'flagged', unsafe: true },
      }),
    422,
    'safety_blocked',
    /isn't available/,
  );
  assert.equal(db.tips.length, 0);
});

test('controller gives Idempotency-Key header precedence over body fallback', async () => {
  const calls: any[] = [];
  const controller = new TippingController({
    sendAppreciation(input: any) {
      calls.push(input);
      return Promise.resolve({
        status: 'accepted',
        accepted: true,
        paymentStatus: 'charged',
        deduped: false,
      });
    },
  } as any);

  await controller.sendAppreciation(
    {
      ...validCommand('10000000-0000-4000-8000-000000000009'),
      idempotencyKey: 'body-key',
      senderId: 'body-sender',
      senderRole: 'body-role',
    },
    ' 10000000-0000-4000-8000-000000000010 ',
    { id: SENDER_ID, role: 'user' } as any,
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].idempotencyKey, '10000000-0000-4000-8000-000000000010');
  assert.equal(calls[0].senderId, SENDER_ID);
  assert.equal(calls[0].senderRole, 'user');
});

test('controller supports body idempotencyKey fallback for clients without custom headers', async () => {
  const calls: any[] = [];
  const controller = new TippingController({
    sendAppreciation(input: any) {
      calls.push(input);
      return Promise.resolve({
        status: 'accepted',
        accepted: true,
        paymentStatus: 'charged',
        deduped: false,
      });
    },
  } as any);

  await controller.sendAppreciation(
    validCommand('10000000-0000-4000-8000-000000000011'),
    '   ',
    { id: SENDER_ID, role: 'user' } as any,
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].idempotencyKey, '10000000-0000-4000-8000-000000000011');
});

test('wallet-backed appreciation does not alter NestReel ranking order or ranking signals', async () => {
  const db = new FakePrisma();
  const { service } = await createFundedTipping(db);
  const before = rankingSnapshot(db);

  await service.sendAppreciation(validCommand('10000000-0000-4000-8000-000000000008'));

  const after = rankingSnapshot(db);
  assert.deepEqual(after, before);
  assert.equal(db.nestReels[0].tipSupport, 0.1);
  assert.equal(db.nestReels[0].boostCoins, 0);
  assert.equal(db.nestReels[0].communitySupport, 0.4);
});

async function assertAppreciationFailure(
  operation: () => Promise<unknown>,
  statusCode: number,
  failure: string,
  message: RegExp,
) {
  await assert.rejects(operation, (error: any) => {
    assert.equal(error?.getStatus?.(), statusCode);
    const response = error?.getResponse?.();
    assert.equal(response?.status, 'failed');
    assert.equal(response?.accepted, false);
    assert.equal(response?.paymentStatus, 'not_charged');
    assert.equal(response?.failure, failure);
    assert.match(String(response?.message || ''), message);
    return true;
  });
}

function validCommand(idempotencyKey: string) {
  return {
    idempotencyKey,
    senderId: SENDER_ID,
    senderRole: 'user',
    recipientId: CREATOR_ID,
    recipientType: 'creator',
    amount: 10,
    currency: 'NGN',
    contextType: 'nestreel',
    contentType: 'nestreel',
    contentId: REEL_ID,
    note: 'Helpful',
  };
}

function rankingSnapshot(db: FakePrisma) {
  const candidates: NestReelRankCandidate[] = db.nestReels.map((reel) => ({
      id: reel.id,
      moderationStatus: reel.moderationStatus as NestReelRankCandidate['moderationStatus'],
      misinformationRisk: reel.misinformationRisk,
      healthClaimReviewRequired: reel.healthClaimReviewRequired,
      professionalEscalationAvailable: reel.professionalEscalationAvailable,
      creatorVerified: reel.creatorVerified,
      creatorTrustTier: reel.creatorTrustTier,
      trustScore: reel.trustScore,
      educationalValue: reel.educationalValue,
      aiConfidence: reel.aiConfidence,
      saveRate: reel.saveRate,
      completionRate: reel.completionRate,
      communitySupport: reel.communitySupport,
      tipSupport: reel.tipSupport,
      boostCoins: reel.boostCoins,
      durationSeconds: reel.durationSeconds,
      createdAt: reel.createdAt,
    }));

  return rankNestReelCandidates(candidates).map((ranked) => ({
    id: ranked.id,
    score: ranked.score,
    eligible: ranked.eligible,
    signals: ranked.normalizedSignals,
  }));
}

class FakePrisma {
  users = [
    {
      id: SENDER_ID,
      email: 'sender@example.test',
      fullName: 'Sender User',
      displayName: 'Sender',
      role: 'user',
      isVerified: true,
      verificationStatus: 'approved',
      trustState: 'continuity_active',
    },
    {
      id: CREATOR_ID,
      email: 'creator@example.test',
      fullName: 'Creator User',
      displayName: 'Creator',
      role: 'creator',
      isVerified: true,
      verificationStatus: 'approved',
      trustState: 'continuity_active',
      creatorProfile: {
        id: 'creator-profile',
        handle: 'creator',
        displayName: 'Creator',
        verifiedStatus: 'approved',
        tippingEnabled: true,
      },
    },
  ];
  wallets = [
    {
      id: 'sender-wallet',
      userId: SENDER_ID,
      accountType: 'customer',
      currency: 'NGN',
      availableBalance: 100,
      lastEntryHash: undefined,
    },
  ];
  moderationCases: any[] = [];
  nestReels = [
    {
      id: REEL_ID,
      creatorId: CREATOR_ID,
      moderationStatus: 'approved',
      misinformationRisk: 0.1,
      healthClaimReviewRequired: false,
      professionalEscalationAvailable: true,
      creatorVerified: true,
      creatorTrustTier: 'verified_educator',
      trustScore: 0.9,
      educationalValue: 0.8,
      aiConfidence: 0.7,
      saveRate: 0.5,
      completionRate: 0.6,
      communitySupport: 0.4,
      tipSupport: 0.1,
      boostCoins: 0,
      durationSeconds: 60,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'reel-safe-second',
      creatorId: CREATOR_ID,
      moderationStatus: 'approved',
      misinformationRisk: 0.05,
      healthClaimReviewRequired: false,
      professionalEscalationAvailable: true,
      creatorVerified: true,
      creatorTrustTier: 'verified_educator',
      trustScore: 0.85,
      educationalValue: 0.85,
      aiConfidence: 0.8,
      saveRate: 0.5,
      completionRate: 0.5,
      communitySupport: 0.3,
      tipSupport: 0.05,
      boostCoins: 0,
      durationSeconds: 70,
      createdAt: '2026-01-02T00:00:00.000Z',
    },
  ];
  ledgerEntries: any[] = [];
  tips: any[] = [];
  creatorEarningsEntries: any[] = [];
  appreciationIdempotencyRecords: any[] = [];
  auditLogs: any[] = [];

  user = {
    findUnique: async ({ where }: any) => this.users.find((user) => user.id === where.id),
    upsert: async ({ where, create, update }: any) => {
      const existing = this.users.find((user) => user.id === where.id);
      if (existing) {
        Object.assign(existing, update || {});
        return existing;
      }
      this.users.push({ ...create });
      return create;
    },
  };

  wallet = {
    findUnique: async ({ where }: any) => {
      if (where.id) {
        return this.wallets.find((wallet) => wallet.id === where.id);
      }
      const key = where.userId_accountType_currency;
      return this.wallets.find(
        (wallet) =>
          wallet.userId === key.userId &&
          wallet.accountType === key.accountType &&
          wallet.currency === key.currency,
      );
    },
    updateMany: async ({ where, data }: any) => {
      const wallet = this.wallets.find((item) => item.id === where.id);
      if (!wallet || wallet.currency !== where.currency) {
        return { count: 0 };
      }
      if (
        where.availableBalance?.gte !== undefined &&
        wallet.availableBalance < where.availableBalance.gte
      ) {
        return { count: 0 };
      }
      wallet.availableBalance -= data.availableBalance.decrement;
      return { count: 1 };
    },
    upsert: async ({ where, create, update }: any) => {
      const key = where.userId_accountType_currency;
      let wallet = this.wallets.find(
        (item) =>
          item.userId === key.userId &&
          item.accountType === key.accountType &&
          item.currency === key.currency,
      );
      if (!wallet) {
        wallet = {
          id: `${key.userId}-${key.accountType}-wallet`,
          ...create,
          lastEntryHash: undefined,
        };
        this.wallets.push(wallet);
        return wallet;
      }
      if (update.availableBalance?.increment) {
        wallet.availableBalance += update.availableBalance.increment;
      }
      return wallet;
    },
    update: async ({ where, data }: any) => {
      const wallet = this.wallets.find((item) => item.id === where.id);
      Object.assign(wallet, data);
      return wallet;
    },
  };

  ledgerEntry = {
    findFirst: async () => this.ledgerEntries[this.ledgerEntries.length - 1],
    count: async () => this.ledgerEntries.length,
    create: async ({ data }: any) => {
      if (this.ledgerEntries.some((entry) => entry.businessKey === data.businessKey)) {
        throw Object.assign(new Error('unique businessKey'), { code: 'P2002' });
      }
      this.ledgerEntries.push({ id: data.idempotencyKey, ...data });
      return data;
    },
  };

  tip = {
    create: async ({ data }: any) => {
      const row = {
        id: `tip-${this.tips.length + 1}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      this.tips.push(row);
      return row;
    },
  };

  creatorEarningsEntry = {
    create: async ({ data }: any) => {
      const row = {
        id: `earning-${this.creatorEarningsEntries.length + 1}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      this.creatorEarningsEntries.push(row);
      return row;
    },
  };

  appreciationIdempotencyRecord = {
    findUnique: async ({ where }: any) =>
      this.appreciationIdempotencyRecords.find((record) => record.key === where.key),
    create: async ({ data }: any) => {
      if (this.appreciationIdempotencyRecords.some((record) => record.key === data.key)) {
        throw Object.assign(new Error('unique key'), { code: 'P2002' });
      }
      const row = {
        id: `idem-${this.appreciationIdempotencyRecords.length + 1}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      this.appreciationIdempotencyRecords.push(row);
      return row;
    },
  };

  auditLog = {
    create: async ({ data }: any) => {
      this.auditLogs.push(data);
      return data;
    },
  };

  moderationCase = {
    findFirst: async ({ where }: any) =>
      this.moderationCases.find(
        (item) =>
          where.subjectId.in.includes(item.subjectId) &&
          where.status.in.includes(item.status),
      ),
  };

  nestReel = {
    findUnique: async ({ where }: any) =>
      this.nestReels.find((reel) => reel.id === where.id),
  };

  async $transaction(operation: (tx: FakePrisma) => Promise<unknown>) {
    return operation(this);
  }

  walletByUser(userId: string, accountType: string) {
    const wallet = this.wallets.find(
      (item) => item.userId === userId && item.accountType === accountType,
    );
    assert.ok(wallet, `expected ${userId}/${accountType} wallet`);
    return wallet;
  }
}

// --- Single-authority regression suite -------------------------------------
// Appreciation now routes its sender debit + platform credit through the same
// WalletService that owns every other balance mutation. These prove the dual
// authority is gone: a tip and a concurrent wallet operation contend on ONE
// authority (balance conserved), replays do not double-charge, and an
// insufficient balance fails closed without touching the platform wallet.

test('concurrent appreciation and a wallet debit on the same wallet conserve balance', async () => {
  const db = new FakePrisma();
  const { service, wallet } = await createFundedTipping(db, 100);

  const [, debit] = await Promise.all([
    service.sendAppreciation(validCommand('10000000-0000-4000-8000-0000000000a1')),
    wallet.recordDebit({
      accountId: SENDER_ID,
      accountType: 'customer',
      amount: 30,
      currency: 'NGN',
      reference: 'concurrent-withdrawal',
      reason: 'adjustment',
    }),
  ]);

  // 100 − 10 (tip gross) − 30 (withdrawal) = 60, with no lost update.
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 60);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 4);
  assert.equal(debit.balanceAfter >= 0, true);
  assert.equal(db.tips.length, 1);
});

test('a replayed appreciation idempotency key never double-debits the wallet', async () => {
  const db = new FakePrisma();
  const { service, wallet } = await createFundedTipping(db, 100);
  const command = validCommand('10000000-0000-4000-8000-0000000000a2');

  await service.sendAppreciation(command);
  await service.sendAppreciation(command);
  await service.sendAppreciation(command);

  assert.equal(db.tips.length, 1);
  assert.equal(wallet.getLedger(SENDER_ID).filter((e) => e.direction === 'debit').length, 1);
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 90);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 4);
});

test('insufficient sender balance fails closed with no platform credit', async () => {
  const db = new FakePrisma();
  const { service, wallet } = await createFundedTipping(db, 5);

  await assertAppreciationFailure(
    () => service.sendAppreciation(validCommand('10000000-0000-4000-8000-0000000000a3')),
    402,
    'insufficient_funds',
    /Insufficient wallet balance/,
  );

  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 5);
  assert.equal(db.tips.length, 0);
  assert.equal(db.creatorEarningsEntries.length, 0);
  assert.equal(db.appreciationIdempotencyRecords.length, 0);
  // The platform-fee wallet is never credited when the debit fails closed.
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 0);
});

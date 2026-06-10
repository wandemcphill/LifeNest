import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestHttpException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
  }
}

class TestBadRequestException extends TestHttpException {
  constructor(message?: unknown) {
    super(message);
    this.name = 'BadRequestException';
  }
}

class TestConflictException extends TestHttpException {
  constructor(message?: unknown) {
    super(message);
    this.name = 'ConflictException';
  }
}

class TestNotFoundException extends TestHttpException {
  constructor(message?: unknown) {
    super(message);
    this.name = 'NotFoundException';
  }
}

class TestUnauthorizedException extends TestHttpException {
  constructor(message?: unknown) {
    super(message);
    this.name = 'UnauthorizedException';
  }
}

class TestJwtService {
  async signAsync(payload: Record<string, unknown>) {
    return `test-jwt:${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
  }
}

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  BadRequestException: TestBadRequestException,
  ConflictException: TestConflictException,
  Injectable: () => () => undefined,
  NotFoundException: TestNotFoundException,
  Optional: () => () => undefined,
  UnauthorizedException: TestUnauthorizedException,
};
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

  if (request === '@nestjs/jwt') {
    return {
      JwtModule: { register: () => ({}) },
      JwtService: TestJwtService,
    };
  }

  if (request.endsWith('common/security/secret-hashing')) {
    return {
      hashAuthSecret: async (secret: string) => `test-hash:${secret}`,
      verifyAuthSecret: async (secret: string, hash?: string | null) =>
        hash === `test-hash:${secret}`,
      normalizeRecoveryAnswer: (answer: string) =>
        `${answer ?? ''}`.trim().toLowerCase().replace(/\s+/g, ' '),
    };
  }

  return originalLoad(request, parent, isMain);
};

const { AuthService } = require('../src/modules/auth/auth.service') as typeof import(
  '../src/modules/auth/auth.service'
);

class TestAuditService {
  readonly authEvents: Array<Record<string, unknown>> = [];
  readonly securityEvents: Array<Record<string, unknown>> = [];

  logAuthEvent(action: string, actorId?: string, metadata?: Record<string, unknown>) {
    this.authEvents.push({ action, actorId, metadata });
  }

  logSecurityEvent(action: string, actorId?: string, metadata?: Record<string, unknown>) {
    this.securityEvents.push({ action, actorId, metadata });
  }
}

class TestSecurityService {
  readonly signals: Array<{ subjectId: string; signal: string }> = [];

  checkRateLimit() {
    return { allowed: true, remaining: 99, resetAt: new Date(Date.now() + 60_000).toISOString() };
  }

  async checkRateLimitAsync() {
    return this.checkRateLimit();
  }

  addSignal(subjectId: string, signal: string) {
    this.signals.push({ subjectId, signal });
    return { subjectId, signals: [signal] };
  }
}

type Row = Record<string, any>;

class TestAuthPrisma {
  readonly users = new Map<string, Row>();
  readonly usersByEmail = new Map<string, string>();
  readonly usersByPhone = new Map<string, string>();
  readonly recoveryQuestions = new Map<string, Row>();
  readonly refreshTokens = new Map<string, Row>();
  readonly refreshTokensByHash = new Map<string, string>();
  readonly deviceSessions = new Map<string, Row>();
  readonly trustedDevices = new Map<string, Row>();
  readonly loginAttempts: Row[] = [];
  readonly securityEvents: Row[] = [];
  readonly otpChallenges: Row[] = [];
  private sequence = 0;

  readonly user = {
    findFirst: async (args: any) => {
      const ors = args?.where?.OR ?? [];
      return this.findUserByOrs(ors);
    },
    findUnique: async (args: any) => {
      const where = args?.where ?? {};
      const row = where.id
        ? this.users.get(where.id)
        : where.email
          ? this.users.get(this.usersByEmail.get(where.email) ?? '')
          : null;
      return this.withIncludes(row, args?.include);
    },
    create: async (args: any) => {
      const id = this.nextId('user');
      const now = new Date();
      const row = {
        id,
        role: 'user',
        isVerified: false,
        verificationStatus: 'submitted',
        continuityScore: 0,
        trustState: 'continuity_active',
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      delete row.recoveryQuestions;
      delete row.wallets;
      delete row.coinWallet;
      this.users.set(id, row);
      this.usersByEmail.set(row.email, id);
      if (row.phone) {
        this.usersByPhone.set(row.phone, id);
      }

      for (const question of args.data?.recoveryQuestions?.create ?? []) {
        await this.recoveryQuestion.create({ data: { ...question, userId: id } });
      }

      return this.clone(row);
    },
    update: async (args: any) => {
      const id = args.where.id;
      const existing = this.users.get(id);
      if (!existing) {
        throw new Error(`Missing user ${id}`);
      }

      const row = {
        ...existing,
        ...this.applyDataPatch(existing, args.data),
        updatedAt: args.data?.updatedAt ?? new Date(),
      };
      this.users.set(id, row);
      return this.clone(row);
    },
  };

  readonly recoveryQuestion = {
    create: async (args: any) => {
      const row = {
        id: this.nextId('recovery_question'),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...args.data,
      };
      this.recoveryQuestions.set(row.id, row);
      return this.clone(row);
    },
    createMany: async (args: any) => {
      for (const data of args.data ?? []) {
        await this.recoveryQuestion.create({ data });
      }
      return { count: args.data?.length ?? 0 };
    },
    deleteMany: async (args: any) => {
      let count = 0;
      for (const [id, row] of this.recoveryQuestions.entries()) {
        if (!args.where?.userId || row.userId === args.where.userId) {
          this.recoveryQuestions.delete(id);
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly refreshToken = {
    create: async (args: any) => {
      const row = {
        id: this.nextId('refresh_token'),
        revokedAt: null,
        rotatedTo: null,
        pinVerifiedAt: null,
        createdAt: new Date(),
        ...args.data,
      };
      this.refreshTokens.set(row.id, row);
      this.refreshTokensByHash.set(row.tokenHash, row.id);
      return this.clone(row);
    },
    findUnique: async (args: any) => {
      const id = args.where.id ?? this.refreshTokensByHash.get(args.where.tokenHash);
      return this.clone(this.refreshTokens.get(id));
    },
    findMany: async (args: any = {}) => {
      const rows = Array.from(this.refreshTokens.values()).filter((row) =>
        this.matchesRefreshTokenWhere(row, args.where || {}),
      );
      return rows.map((row) => this.clone(row));
    },
    update: async (args: any) => {
      const row = this.refreshTokens.get(args.where.id);
      if (!row) {
        throw new Error(`Missing refresh token ${args.where.id}`);
      }
      const updated = { ...row, ...args.data };
      this.refreshTokens.set(updated.id, updated);
      return this.clone(updated);
    },
    updateMany: async (args: any) => {
      let count = 0;
      for (const [id, row] of this.refreshTokens.entries()) {
        if (!this.matchesRefreshTokenWhere(row, args.where || {})) {
          continue;
        }
        this.refreshTokens.set(id, { ...row, ...args.data });
        count += 1;
      }
      return { count };
    },
  };

  private matchesRefreshTokenWhere(row: Row, where: any): boolean {
    if (!where) {
      return true;
    }
    if (where.id) {
      if (typeof where.id === 'string' && row.id !== where.id) {
        return false;
      }
      if (where.id?.in && !where.id.in.includes(row.id)) {
        return false;
      }
    }
    if (where.userId && row.userId !== where.userId) {
      return false;
    }
    if (where.revokedAt === null && row.revokedAt !== null) {
      return false;
    }
    if (where.rotatedTo === null && row.rotatedTo !== null) {
      return false;
    }
    if (where.deviceId && row.deviceId !== where.deviceId) {
      return false;
    }
    if (where.expiresAt?.gte && row.expiresAt < where.expiresAt.gte) {
      return false;
    }
    if (Array.isArray(where.OR) && where.OR.length > 0) {
      return where.OR.some((condition: any) =>
        this.matchesRefreshTokenWhere(row, condition),
      );
    }
    return true;
  }

  readonly deviceSession = {
    upsert: async (args: any) => {
      const key = this.deviceSessionKey(args.where.userId_deviceId);
      const existing = this.deviceSessions.get(key);
      const row = {
        ...(existing || {
          id: this.nextId('device_session'),
          userId: args.where.userId_deviceId.userId,
          deviceId: args.where.userId_deviceId.deviceId,
          createdAt: new Date(),
        }),
        ...(existing ? args.update : args.create),
      };
      this.deviceSessions.set(key, row);
      return this.clone(row);
    },
    updateMany: async (args: any) => {
      let count = 0;
      for (const [key, row] of this.deviceSessions.entries()) {
        if (args.where?.userId && row.userId !== args.where.userId) {
          continue;
        }
        if (args.where?.deviceId && row.deviceId !== args.where.deviceId) {
          continue;
        }
        this.deviceSessions.set(key, { ...row, ...args.data });
        count += 1;
      }
      return { count };
    },
    findUnique: async (args: any) => {
      return this.clone(this.deviceSessions.get(this.deviceSessionKey(args.where.userId_deviceId)));
    },
  };

  readonly trustedDevice = {
    upsert: async (args: any) => {
      const key = this.trustedDeviceKey(args.where.userId_installId);
      const existing = this.trustedDevices.get(key);
      const row = {
        ...(existing || {
          id: this.nextId('trusted_device'),
          userId: args.where.userId_installId.userId,
          installId: args.where.userId_installId.installId,
          createdAt: new Date(),
          revokedAt: null,
        }),
        ...(existing ? args.update : args.create),
        lastSeenAt: args.update?.lastSeenAt ?? new Date(),
      };
      this.trustedDevices.set(key, row);
      return this.clone(row);
    },
    findFirst: async (args: any) => {
      for (const row of this.trustedDevices.values()) {
        if (row.userId !== args.where.userId || row.trusted !== args.where.trusted || row.revokedAt !== null) {
          continue;
        }
        const ors = args.where.OR ?? [];
        if (
          ors.some((where: any) =>
            (where.installId && where.installId === row.installId) ||
            (where.deviceFingerprint && where.deviceFingerprint === row.deviceFingerprint) ||
            (where.deviceId && where.deviceId === row.deviceId),
          )
        ) {
          return this.clone(row);
        }
      }
      return null;
    },
    findMany: async (args: any) => {
      return Array.from(this.trustedDevices.values())
        .filter((row) => row.userId === args.where.userId)
        .map((row) => this.clone(row));
    },
    findUnique: async (args: any) => {
      return this.clone(
        Array.from(this.trustedDevices.values()).find((row) => row.id === args.where.id),
      );
    },
    update: async (args: any) => {
      for (const [key, row] of this.trustedDevices.entries()) {
        if (row.id === args.where.id) {
          const updated = { ...row, ...args.data };
          this.trustedDevices.set(key, updated);
          return this.clone(updated);
        }
      }
      throw new Error(`Missing trusted device ${args.where.id}`);
    },
  };

  readonly loginAttempt = {
    create: async (args: any) => {
      const row = { id: this.nextId('login_attempt'), createdAt: new Date(), ...args.data };
      this.loginAttempts.push(row);
      return this.clone(row);
    },
    findFirst: async (args: any) => {
      const rows = this.loginAttempts
        .filter((row) => {
          if (args.where?.userId && row.userId !== args.where.userId) {
            return false;
          }
          if (args.where?.success !== undefined && row.success !== args.where.success) {
            return false;
          }
          if (args.where?.ipRegion?.not === null && row.ipRegion === null) {
            return false;
          }
          return true;
        })
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return this.clone(rows[0]);
    },
    count: async (args: any) => {
      const gte = args.where?.createdAt?.gte;
      const ors = args.where?.OR ?? [];
      return this.loginAttempts.filter((row) => {
        if (args.where?.success !== undefined && row.success !== args.where.success) {
          return false;
        }
        if (gte && row.createdAt < gte) {
          return false;
        }
        return ors.some((where: any) => where.userId === row.userId || where.email === row.email);
      }).length;
    },
  };

  readonly securityEvent = {
    create: async (args: any) => {
      const row = { id: this.nextId('security_event'), createdAt: new Date(), ...args.data };
      this.securityEvents.push(row);
      return this.clone(row);
    },
  };

  readonly otpChallenge = {
    updateMany: async () => ({ count: 0 }),
    create: async (args: any) => {
      const row = { id: this.nextId('otp'), createdAt: new Date(), ...args.data };
      this.otpChallenges.push(row);
      return this.clone(row);
    },
    findFirst: async () => null,
  };

  async $transaction<T>(callback: (tx: this) => Promise<T>) {
    return callback(this);
  }

  private findUserByOrs(ors: any[]) {
    for (const where of ors) {
      if (where.email && this.usersByEmail.has(where.email)) {
        return this.clone(this.users.get(this.usersByEmail.get(where.email)!));
      }
      if (where.phone && this.usersByPhone.has(where.phone)) {
        return this.clone(this.users.get(this.usersByPhone.get(where.phone)!));
      }
    }
    return null;
  }

  private withIncludes(row: Row | undefined | null, include?: Record<string, unknown>) {
    if (!row) {
      return null;
    }

    const clone = this.clone(row);
    if (include?.recoveryQuestions) {
      clone.recoveryQuestions = Array.from(this.recoveryQuestions.values())
        .filter((question) => question.userId === row.id)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((question) => this.clone(question));
    }
    return clone;
  }

  private applyDataPatch(existing: Row, data: Row) {
    const patch: Row = {};
    for (const [key, value] of Object.entries(data ?? {})) {
      if (value && typeof value === 'object' && 'increment' in value) {
        patch[key] = (existing[key] ?? 0) + value.increment;
      } else {
        patch[key] = value;
      }
    }
    return patch;
  }

  private deviceSessionKey(where: { userId: string; deviceId: string }) {
    return `${where.userId}:${where.deviceId}`;
  }

  private trustedDeviceKey(where: { userId: string; installId: string }) {
    return `${where.userId}:${where.installId}`;
  }

  private nextId(prefix: string) {
    this.sequence += 1;
    return `${prefix}-${this.sequence}`;
  }

  private clone<T>(value: T): T {
    if (!value) {
      return value;
    }

    return { ...(value as any) };
  }
}

function createAuthHarness() {
  const prisma = new TestAuthPrisma();
  const audit = new TestAuditService();
  const security = new TestSecurityService();
  const auth = new AuthService(new TestJwtService() as any, prisma as any, audit as any, security as any);
  return { audit, auth, prisma, security };
}

const baselineRegisterInput = {
  email: 'Ada.Patient@LifeNest.test',
  password: 'correct horse battery staple',
  phoneNumber: '+234 800 000 0000',
  pin: '4829',
  fullName: 'Ada Patient',
  recoveryQuestions: [
    {
      question: 'What phrase does my father always say?',
      answer: 'Walk gently',
    },
    {
      question: 'What nickname did my grandmother call me?',
      answer: 'Little star',
    },
  ],
  device: {
    deviceId: 'iphone-15-ada',
    installId: 'install-ada-1',
    deviceFingerprint: 'fingerprint-ada-1',
    os: 'iOS',
    appVersion: '1.0.0',
    ipRegion: 'Lagos',
    biometricEnabled: true,
  },
};

test('trust-centric signup creates immediate session without mandatory OTP', async () => {
  const { auth, prisma } = createAuthHarness();

  const response = await auth.register(baselineRegisterInput);

  assert.equal(response.user.email, 'ada.patient@lifenest.test');
  assert.equal(response.user.trustState, 'continuity_active');
  assert.equal(response.session.trusted, true);
  assert.equal(response.session.biometricEnabled, true);
  assert.equal(response.trustedDevice.trustState, 'trusted');
  assert.equal(prisma.otpChallenges.length, 0);
  assert.equal(prisma.recoveryQuestions.size, 2);

  const storedUser = Array.from(prisma.users.values())[0];
  assert.ok(storedUser.passwordHash);
  assert.ok(storedUser.pinHash);
  assert.notEqual(storedUser.passwordHash, baselineRegisterInput.password);
  assert.notEqual(storedUser.pinHash, baselineRegisterInput.pin);
});

test('returning trusted devices keep healthcare continuity low-friction', async () => {
  const { auth, prisma } = createAuthHarness();
  await auth.register(baselineRegisterInput);

  const response = await auth.login({
    email: 'ada.patient@lifenest.test',
    password: baselineRegisterInput.password,
    device: baselineRegisterInput.device,
  });

  assert.equal(response.session.trusted, true);
  assert.equal(response.session.suspiciousScore, 0);
  assert.equal(response.trustedDevice.trustState, 'trusted');
  assert.equal(prisma.loginAttempts.at(-1)?.success, true);
});

test('refresh rotation rejects replay and revokes the replacement session family', async () => {
  const { auth, prisma } = createAuthHarness();
  const initial = await auth.register(baselineRegisterInput);

  const rotated = await auth.refresh(initial.refreshToken, baselineRegisterInput.device);

  assert.notEqual(rotated.refreshToken, initial.refreshToken);
  assert.equal(prisma.refreshTokens.get(initial.session.id)?.rotatedTo, rotated.session.id);
  assert.equal(prisma.refreshTokens.get(initial.session.id)?.revokedAt instanceof Date, true);
  assert.equal(prisma.refreshTokens.get(rotated.session.id)?.revokedAt, null);

  await assert.rejects(
    auth.refresh(initial.refreshToken, baselineRegisterInput.device),
    /already been used/,
  );

  assert.equal(prisma.refreshTokens.get(rotated.session.id)?.revokedAt instanceof Date, true);
  assert.equal(
    prisma.deviceSessions.get(`${initial.user.id}:${baselineRegisterInput.device.deviceId}`)?.revokedAt instanceof Date,
    true,
  );
});

test('refresh rotation is atomic with a single active winner under concurrent attempts', async () => {
  const { auth, prisma } = createAuthHarness();
  const initial = await auth.register(baselineRegisterInput);

  const attempts = await Promise.allSettled([
    auth.refresh(initial.refreshToken, baselineRegisterInput.device),
    auth.refresh(initial.refreshToken, baselineRegisterInput.device),
  ]);

  const fulfilled = attempts.filter(
    (attempt): attempt is PromiseFulfilledResult<Awaited<ReturnType<typeof auth.refresh>>> =>
      attempt.status === 'fulfilled',
  );
  const rejected = attempts.filter(
    (attempt): attempt is PromiseRejectedResult => attempt.status === 'rejected',
  );

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.match(String(rejected[0].reason?.message ?? rejected[0].reason), /already been claimed/);

  const winningSessionId = fulfilled[0].value.session.id;
  assert.equal(prisma.refreshTokens.get(initial.session.id)?.rotatedTo, winningSessionId);
  assert.equal(prisma.refreshTokens.get(initial.session.id)?.revokedAt instanceof Date, true);
  assert.equal(prisma.refreshTokens.get(winningSessionId)?.revokedAt, null);
});

test('active session validation rejects revoked device sessions for realtime reuse', async () => {
  const { auth, prisma } = createAuthHarness();
  const initial = await auth.register(baselineRegisterInput);
  const deviceId = baselineRegisterInput.device.deviceId;
  const deviceKey = `${initial.user.id}:${deviceId}`;
  const existingDevice = prisma.deviceSessions.get(deviceKey);
  prisma.deviceSessions.set(deviceKey, {
    ...existingDevice,
    revokedAt: new Date(),
  });

  const validation = await auth.validateActiveSession({
    userId: initial.user.id,
    sessionId: initial.session.id,
    deviceId,
  });

  assert.equal(validation.active, false);
  assert.equal(validation.reason, 'device_session_revoked');
  assert.equal(await auth.validateUser(initial.user.id, initial.session.id, deviceId), null);
});

test('password recovery requires two custom answers plus PIN and revokes old sessions', async () => {
  const { auth, prisma } = createAuthHarness();
  const firstSession = await auth.register(baselineRegisterInput);

  const challenge = await auth.startPasswordRecovery('ada.patient@lifenest.test');
  assert.equal(challenge.questions.length, 2);
  assert.equal(challenge.questions[0].question, baselineRegisterInput.recoveryQuestions[0].question);

  const recovered = await auth.completePasswordRecovery({
    email: 'ada.patient@lifenest.test',
    pin: baselineRegisterInput.pin,
    newPassword: 'new correct horse battery staple',
    answers: [
      {
        questionId: challenge.questions[0].id,
        answer: ' walk   gently ',
      },
      {
        questionId: challenge.questions[1].id,
        answer: 'LITTLE STAR',
      },
    ],
    device: {
      deviceId: 'ipad-ada',
      installId: 'install-ada-2',
      ipRegion: 'Lagos',
    },
  });

  assert.notEqual(recovered.refreshToken, firstSession.refreshToken);
  assert.equal(recovered.session.trusted, false);
  assert.equal(
    prisma.refreshTokens.get(firstSession.session.id)?.revokedAt instanceof Date,
    true,
  );

  await assert.rejects(
    auth.login({
      email: 'ada.patient@lifenest.test',
      password: baselineRegisterInput.password,
      device: baselineRegisterInput.device,
    }),
    /Invalid email or password/,
  );

  const loginWithNewPassword = await auth.login({
    email: 'ada.patient@lifenest.test',
    password: 'new correct horse battery staple',
    device: baselineRegisterInput.device,
  });
  assert.equal(loginWithNewPassword.user.id, recovered.user.id);
});

test('recovery rejects partial custom answers even when PIN is correct', async () => {
  const { auth, security } = createAuthHarness();
  await auth.register(baselineRegisterInput);
  const challenge = await auth.startPasswordRecovery('ada.patient@lifenest.test');

  await assert.rejects(
    auth.completePasswordRecovery({
      email: 'ada.patient@lifenest.test',
      pin: baselineRegisterInput.pin,
      newPassword: 'new correct horse battery staple',
      answers: [
        {
          questionId: challenge.questions[0].id,
          answer: 'Walk gently',
        },
        {
          questionId: challenge.questions[1].id,
          answer: 'Wrong answer',
        },
      ],
    }),
    /Recovery details are invalid/,
  );

  assert.equal(
    security.signals.some((signal) => signal.signal === 'auth_recovery_failed'),
    true,
  );
});

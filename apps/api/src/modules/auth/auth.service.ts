import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'crypto';
import type { AuthRole } from '../../common/auth/roles';
import { normalizeAuthRole } from '../../common/auth/roles';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  hashAuthSecret,
  normalizeRecoveryAnswer,
  verifyAuthSecret,
} from '../../common/security/secret-hashing';
import { AuditService } from '../audit/audit.service';
import { SecurityService } from '../security/security.service';
import { EmailService } from '../email/email.service';
import { SmsService } from '../sms/sms.service';
import {
  deviceSessionRevocationReason,
  isRefreshSessionActive,
  refreshSessionRevocationReason,
  type SessionRevocationReason,
} from './session-revocation';

export type { AuthRole };

export interface RecoveryQuestionInput {
  question: string;
  answer: string;
}

export interface AuthDeviceInput {
  deviceId?: string;
  installId?: string;
  deviceFingerprint?: string;
  deviceName?: string;
  ipAddress?: string;
  ipRegion?: string;
  userAgent?: string;
  platform?: string;
  os?: string;
  appVersion?: string;
  biometricEnabled?: boolean;
}

export interface RegisterInput {
  email: string;
  password: string;
  fullName?: string;
  phoneNumber?: string;
  phone?: string;
  pin: string;
  recoveryQuestions: RecoveryQuestionInput[];
  device?: AuthDeviceInput;
}

export interface LoginInput {
  email: string;
  password: string;
  deviceId?: string;
  device?: AuthDeviceInput;
}

export interface PasswordRecoveryStartResponse {
  email: string;
  questions: Array<{ id: string; question: string }>;
  expiresAt: string;
}

export interface PasswordRecoveryCompleteInput {
  email: string;
  pin: string;
  newPassword: string;
  answers: Array<{ questionId?: string; question?: string; answer: string }>;
  device?: AuthDeviceInput;
}

export interface RecoveryCredentialUpdateInput {
  recoveryQuestions: RecoveryQuestionInput[];
}

export interface PublicRefreshSession {
  id: string;
  userId: string;
  deviceId?: string;
  expiresAt: string;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  active: boolean;
  rotatedTo?: string;
  trusted?: boolean;
  biometricEnabled?: boolean;
  suspiciousScore?: number;
  pinVerifiedAt?: string;
}

export interface ActiveSessionValidationInput {
  userId: string;
  sessionId: string;
  deviceId?: string;
}

export interface ActiveSessionValidationResult {
  active: boolean;
  reason?: SessionRevocationReason;
  session?: PublicRefreshSession;
  deviceId?: string;
}

type StoredAuthUser = {
  id: string;
  email: string;
  phone?: string | null;
  fullName: string;
  role: string;
  isVerified?: boolean;
  verificationStatus?: string;
  continuityScore?: number;
  trustState?: string;
  createdAt: Date;
};

type StoredRefreshToken = {
  id: string;
  userId: string;
  tokenHash: string;
  deviceId?: string | null;
  expiresAt: Date;
  revokedAt?: Date | null;
  rotatedTo?: string | null;
  trusted?: boolean;
  biometricEnabled?: boolean;
  suspiciousScore?: number;
  pinVerifiedAt?: Date | null;
  lastUsedAt?: Date | null;
  createdAt: Date;
};

type LoginRisk = {
  score: number;
  flags: string[];
  trusted: boolean;
  trustState: 'trusted' | 'new_device' | 'suspicious';
};

@Injectable()
export class AuthService {
  private readonly refreshTokenDays = Number(process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS ?? 90);
  private readonly pinFreshnessMs = Number(process.env.PIN_FRESHNESS_MS ?? 5 * 60 * 1000);
  private readonly recoveryWindowMs = Number(process.env.AUTH_RECOVERY_WINDOW_MS ?? 10 * 60 * 1000);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly securityService?: SecurityService,
    @Optional() private readonly emailService?: EmailService,
    @Optional() private readonly smsService?: SmsService,
  ) {}

  private readonly emailVerificationTtlMs = Number(
    process.env.EMAIL_VERIFICATION_TTL_MS ?? 24 * 60 * 60 * 1000,
  );
  private readonly passwordResetTtlMs = Number(
    process.env.PASSWORD_RESET_TTL_MS ?? 60 * 60 * 1000,
  );

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /** Issues a verification token, persists its hash, and sends the email. */
  async sendEmailVerification(user: {
    id: string;
    email: string;
    fullName?: string | null;
  }): Promise<void> {
    if (!this.emailService) return;
    const token = randomBytes(32).toString('hex');
    await this.prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        email: user.email,
        tokenHash: this.hashToken(token),
        expiresAt: new Date(Date.now() + this.emailVerificationTtlMs),
      },
    });
    await this.emailService.sendVerificationEmail(
      { id: user.id, email: user.email, name: user.fullName ?? undefined },
      token,
    );
  }

  /** Consumes a verification token and marks the user verified. */
  async verifyEmail(token: string): Promise<{ verified: boolean }> {
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: this.hashToken(token) },
    });
    if (!record || record.consumedAt || record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Verification link is invalid or has expired.');
    }
    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { isVerified: true },
      }),
    ]);
    await this.recordSecurityEvent(record.userId, 'auth.email_verified', 'low', {
      email: record.email,
    });
    return { verified: true };
  }

  /**
   * Starts a password reset. Always resolves the same way regardless of whether
   * the email exists (no account enumeration).
   */
  async requestPasswordReset(rawEmail: string): Promise<{ requested: true }> {
    const email = this.normalizeEmail(rawEmail);
    await this.assertRateLimit(`auth:reset:${email}`, 5, 15 * 60 * 1000);
    const user = email
      ? await this.prisma.user.findUnique({ where: { email } })
      : null;

    if (user && this.emailService) {
      const token = randomBytes(32).toString('hex');
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: this.hashToken(token),
          expiresAt: new Date(Date.now() + this.passwordResetTtlMs),
        },
      });
      await this.emailService.sendPasswordResetEmail(
        { id: user.id, email: user.email, name: user.fullName },
        token,
      );
      await this.recordSecurityEvent(user.id, 'auth.password_reset_requested', 'medium', {
        email: user.email,
      });
    }

    return { requested: true };
  }

  /** Completes a password reset using a single-use token. */
  async resetPassword(token: string, newPassword: string): Promise<{ reset: boolean }> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: this.hashToken(token) },
    });
    if (!record || record.consumedAt || record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Reset link is invalid or has expired.');
    }
    const passwordHash = await hashAuthSecret(newPassword);
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      // Invalidate any other outstanding reset tokens for this user.
      this.prisma.passwordResetToken.updateMany({
        where: { userId: record.userId, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
    ]);
    await this.recordSecurityEvent(record.userId, 'auth.password_reset_completed', 'medium', {});
    return { reset: true };
  }

  async register(input: RegisterInput) {
    const email = this.normalizeEmail(input.email);
    const phone = this.normalizePhone(input.phoneNumber ?? input.phone);
    const fullName = this.normalizeFullName(input.fullName, email);
    const recoveryQuestions = this.normalizeRecoveryQuestions(input.recoveryQuestions);

    if (!email) {
      throw new UnauthorizedException('Email is required');
    }
    if (!phone) {
      throw new BadRequestException('Phone number is required for continuity and recovery.');
    }
    this.assertPinFormat(input.pin);

    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, { phone }],
      },
    });
    if (existingUser) {
      throw new ConflictException('Email or phone is already registered');
    }

    const passwordHash = await hashAuthSecret(input.password);
    const pinHash = await hashAuthSecret(input.pin);
    const questionRows = await Promise.all(
      recoveryQuestions.map(async (recoveryQuestion) => ({
        question: recoveryQuestion.question,
        answerHash: await hashAuthSecret(normalizeRecoveryAnswer(recoveryQuestion.answer)),
      })),
    );

    const user = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email,
          phone,
          fullName,
          passwordHash,
          pinHash,
          role: 'user',
          isVerified: false,
          verificationStatus: 'submitted',
          trustState: 'continuity_active',
          continuityScore: 1,
          recoveryQuestions: {
            create: questionRows,
          },
          wallets: {
            create: {
              accountType: 'customer',
              currency: 'NGN',
            },
          },
          coinWallet: {
            create: {},
          },
        },
      });

      return createdUser;
    });

    await this.recordSecurityEvent(user.id, 'auth.registered', 'low', {
      email: user.email,
      phonePresent: Boolean(user.phone),
      recoveryQuestionCount: questionRows.length,
    });
    this.auditService?.logAuthEvent('auth.registered', user.id, {
      email: user.email,
      role: user.role,
      lowFrictionOnboarding: true,
    });

    // Transactional onboarding email. Never let an email failure fail signup.
    try {
      await this.sendEmailVerification(user);
      await this.emailService?.sendWelcomeEmail({
        id: user.id,
        email: user.email,
        name: user.fullName,
      });
    } catch (error) {
      this.auditService?.logAuthEvent('auth.onboarding_email_failed', user.id, {
        email: user.email,
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }

    return this.issueAuthResponse(user, input.device, { trusted: true, suspiciousScore: 0 });
  }

  async login(input: LoginInput) {
    const email = this.normalizeEmail(input.email);
    const device = this.normalizeDeviceInput({ ...input.device, deviceId: input.device?.deviceId ?? input.deviceId });
    await this.assertRateLimit(`auth:login:${email}`, 10, 5 * 60 * 1000);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !(await verifyAuthSecret(input.password, user.passwordHash))) {
      await this.recordLoginAttempt({
        email,
        userId: user?.id,
        device,
        success: false,
        failureReason: 'invalid_credentials',
      });
      this.securityService?.addSignal(email, 'auth_login_failed');
      this.auditService?.logAuthEvent('auth.login.failed', user?.id, {
        email,
        deviceId: device.deviceId,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const risk = await this.scoreLoginRisk(user.id, email, device);
    await this.recordLoginAttempt({
      email,
      userId: user.id,
      device,
      success: true,
      suspiciousScore: risk.score,
    });
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        continuityScore: { increment: 1 },
        trustState: risk.score >= 60 ? 'suspicious_restricted' : 'continuity_active',
      },
    });

    if (risk.flags.length) {
      await this.recordSecurityEvent(user.id, 'auth.login.suspicious', 'medium', {
        email,
        deviceId: device.deviceId,
        flags: risk.flags,
        suspiciousScore: risk.score,
      });
    }

    this.auditService?.logAuthEvent('auth.login.succeeded', user.id, {
      deviceId: device.deviceId,
      suspiciousScore: risk.score,
      trustState: risk.trustState,
    });

    return this.issueAuthResponse(user, device, {
      trusted: risk.trusted,
      suspiciousScore: risk.score,
      trustState: risk.trustState,
    });
  }

  async refresh(refreshToken: string, deviceInput?: string | AuthDeviceInput) {
    const tokenHash = this.hashOpaqueToken(refreshToken);
    const rotation = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const session = await tx.refreshToken.findUnique({ where: { tokenHash } });
      if (!session) {
        return {
          error: 'Refresh token is invalid or expired',
        };
      }

      if (session.revokedAt || session.rotatedTo) {
        await this.revokeRefreshReplayFamily(tx, session, now);
        return {
          error: 'Refresh token has already been used',
        };
      }

      if (session.expiresAt.getTime() < now.getTime()) {
        await tx.refreshToken.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: now, lastUsedAt: now },
        });
        return {
          error: 'Refresh token is invalid or expired',
        };
      }

      const claimed = await tx.refreshToken.updateMany({
        where: {
          id: session.id,
          revokedAt: null,
          rotatedTo: null,
          expiresAt: { gte: now },
        },
        data: {
          revokedAt: now,
          lastUsedAt: now,
        },
      });

      if (claimed.count !== 1) {
        return {
          error: 'Refresh token has already been claimed',
        };
      }

      const user = await tx.user.findUnique({ where: { id: session.userId } });
      if (!user) {
        throw new UnauthorizedException('Refresh token user no longer exists');
      }

      const device =
        typeof deviceInput === 'string'
          ? this.normalizeDeviceInput({ deviceId: deviceInput })
          : this.normalizeDeviceInput({
              ...deviceInput,
              deviceId: deviceInput?.deviceId ?? session.deviceId ?? undefined,
            });
      const response = await this.issueAuthResponse(
        user,
        device,
        {
          trusted: Boolean(session.trusted),
          suspiciousScore: session.suspiciousScore ?? 0,
          biometricEnabled: Boolean(session.biometricEnabled),
        },
        tx,
      );

      await tx.refreshToken.update({
        where: { id: session.id },
        data: {
          rotatedTo: response.session.id,
        },
      });

      return {
        response,
        userId: user.id,
        sessionId: session.id,
        rotatedTo: response.session.id,
        deviceId: device.deviceId,
      };
    });

    if ('error' in rotation) {
      throw new UnauthorizedException(rotation.error);
    }

    this.auditService?.logAuthEvent('auth.refresh.rotated', rotation.userId, {
      sessionId: rotation.sessionId,
      rotatedTo: rotation.rotatedTo,
      deviceId: rotation.deviceId,
    });

    return rotation.response;
  }

  async requestOtp(emailInput: string, purpose = 'login') {
    const email = this.normalizeEmail(emailInput);
    await this.assertRateLimit(`auth:otp:${purpose}:${email}`, 3, 10 * 60 * 1000);

    const code = randomBytes(3).toString('hex').toUpperCase();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await this.prisma.otpChallenge.updateMany({
      where: {
        email,
        purpose,
        consumedAt: null,
      },
      data: {
        consumedAt: new Date(),
      },
    });
    await this.prisma.otpChallenge.create({
      data: {
        email,
        purpose,
        codeHash: await hashAuthSecret(code),
        expiresAt,
      },
    });
    this.auditService?.logAuthEvent('auth.otp.requested', undefined, { email, purpose });

    // Deliver the code to the user. Without this the challenge row is created
    // but the code never reaches the user in production (devCode is only
    // returned outside production). Email is the primary OTP transport
    // (challenges are keyed by email); SMS is a redundant second channel when
    // the account has a phone on file. Failures on either channel are
    // non-fatal so the flow still returns.
    let emailDelivered = false;
    try {
      await this.emailService?.sendTransactionalEmail({
        to: { email },
        subject: `Your LifeNest ${purpose} code`,
        heading: 'Your verification code',
        bodyText: `Your LifeNest ${purpose} code is ${code}. It expires in 10 minutes. If you did not request this, you can safely ignore this email.`,
        dedupeKey: `otp:${purpose}:${email}:${expiresAt.getTime()}`,
      });
      emailDelivered = Boolean(this.emailService);
    } catch (error) {
      this.auditService?.logAuthEvent('auth.otp.delivery_failed', undefined, {
        email,
        purpose,
        channel: 'email',
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }

    let smsDelivered = false;
    if (this.smsService) {
      try {
        const user = await this.prisma.user.findUnique({
          where: { email },
          select: { phone: true },
        });
        if (user?.phone) {
          const result = await this.smsService.sendOtp(user.phone, code);
          smsDelivered = result.accepted;
          if (!result.accepted) {
            this.auditService?.logAuthEvent('auth.otp.delivery_failed', undefined, {
              email,
              purpose,
              channel: 'sms',
              reason: result.failureState ?? 'unknown',
            });
          }
        }
      } catch (error) {
        this.auditService?.logAuthEvent('auth.otp.delivery_failed', undefined, {
          email,
          purpose,
          channel: 'sms',
          reason: error instanceof Error ? error.message : 'unknown',
        });
      }
    }

    return {
      email,
      purpose,
      expiresAt: expiresAt.toISOString(),
      delivered: emailDelivered || smsDelivered,
      devCode: process.env.NODE_ENV === 'production' ? undefined : code,
      optional: true,
    };
  }

  async verifyOtp(emailInput: string, code: string, purpose = 'login') {
    const email = this.normalizeEmail(emailInput);
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        email,
        purpose,
        consumedAt: null,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    if (!challenge || challenge.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('OTP is invalid or expired');
    }

    const attempts = challenge.attempts + 1;
    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts },
    });

    if (attempts > 5 || !(await verifyAuthSecret(code, challenge.codeHash))) {
      this.securityService?.addSignal(email, 'auth_otp_failed');
      this.auditService?.logAuthEvent('auth.otp.failed', undefined, {
        email,
        purpose,
        attempts,
      });
      throw new UnauthorizedException('OTP is invalid or expired');
    }

    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });
    this.auditService?.logAuthEvent('auth.otp.verified', undefined, { email, purpose });
    return { verified: true, email, purpose };
  }

  async logout(refreshToken: string) {
    const tokenHash = this.hashOpaqueToken(refreshToken);
    const session = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (!session || session.revokedAt) {
      return { loggedOut: true, alreadyRevoked: true };
    }

    const revoked = await this.prisma.refreshToken.update({
      where: { id: session.id },
      data: { revokedAt: new Date(), lastUsedAt: new Date() },
    });
    this.auditService?.logAuthEvent('auth.logout', session.userId, {
      sessionId: session.id,
      deviceId: session.deviceId,
    });

    return { loggedOut: true, session: this.toPublicSession(revoked) };
  }

  async listDeviceSessions(userId: string): Promise<PublicRefreshSession[]> {
    const sessions = await this.prisma.refreshToken.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return sessions.map((session) => this.toPublicSession(session));
  }

  async revokeDeviceSessions(userId: string, deviceId?: string) {
    const sessions = await this.prisma.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        ...(deviceId ? { deviceId } : {}),
      },
    });
    const now = new Date();
    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(deviceId ? { deviceId } : {}),
      },
      data: {
        revokedAt: now,
      },
    });

    if (deviceId) {
      await this.prisma.deviceSession.updateMany({
        where: { userId, deviceId },
        data: { revokedAt: now, trustState: 'revoked', trusted: false },
      });
    }

    const revoked = sessions.map((session) =>
      this.toPublicSession({
        ...session,
        revokedAt: now,
      }),
    );
    this.auditService?.logAuthEvent('auth.sessions.revoked', userId, {
      deviceId,
      revokedCount: revoked.length,
    });

    return {
      userId,
      deviceId,
      revokedCount: revoked.length,
      sessions: revoked,
    };
  }

  async validateUser(userId: string, sessionId?: string, deviceId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return null;
    }

    if (sessionId) {
      const session = await this.validateActiveSession({
        userId: user.id,
        sessionId,
        deviceId,
      });
      if (!session.active) {
        return null;
      }
    }

    return this.toPublicUser(user);
  }

  async validateActiveSession(
    input: ActiveSessionValidationInput,
  ): Promise<ActiveSessionValidationResult> {
    const session = await this.prisma.refreshToken.findUnique({ where: { id: input.sessionId } });
    const refreshReason = refreshSessionRevocationReason(session, input.userId);
    if (refreshReason) {
      return {
        active: false,
        reason: refreshReason,
      };
    }

    if (input.deviceId) {
      const deviceSession = await this.prisma.deviceSession.findUnique({
        where: {
          userId_deviceId: {
            userId: input.userId,
            deviceId: input.deviceId,
          },
        },
      });
      const deviceReason = deviceSessionRevocationReason(deviceSession);
      if (deviceReason) {
        return {
          active: false,
          reason: deviceReason,
        };
      }
    }

    return {
      active: true,
      session: this.toPublicSession(session as StoredRefreshToken),
      deviceId: input.deviceId,
    };
  }

  async startPasswordRecovery(emailInput: string): Promise<PasswordRecoveryStartResponse> {
    const email = this.normalizeEmail(emailInput);
    await this.assertRateLimit(`auth:recovery:start:${email}`, 5, 15 * 60 * 1000);
    const expiresAt = new Date(Date.now() + this.recoveryWindowMs);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { recoveryQuestions: { orderBy: { createdAt: 'asc' } } },
    });

    this.auditService?.logAuthEvent('auth.recovery.started', user?.id, {
      email,
      hasAccount: Boolean(user),
    });

    return {
      email,
      expiresAt: expiresAt.toISOString(),
      questions: user
        ? user.recoveryQuestions.slice(0, 2).map((question) => ({
            id: question.id,
            question: question.question,
          }))
        : [],
    };
  }

  async completePasswordRecovery(input: PasswordRecoveryCompleteInput) {
    const email = this.normalizeEmail(input.email);
    await this.assertRateLimit(`auth:recovery:complete:${email}`, 5, 30 * 60 * 1000);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { recoveryQuestions: { orderBy: { createdAt: 'asc' } } },
    });
    if (!user) {
      this.securityService?.addSignal(email, 'auth_recovery_unknown_email');
      throw new UnauthorizedException('Recovery details are invalid.');
    }

    if (user.recoveryQuestions.length < 2) {
      throw new UnauthorizedException('Recovery is not configured for this account.');
    }

    const validAnswers = await this.verifyRecoveryAnswers(user.recoveryQuestions, input.answers);
    const validPin = await this.verifyPinForUser(user.id, input.pin, {
      purpose: 'password_recovery',
      skipSessionFreshening: true,
    });
    if (!validAnswers || !validPin.verified) {
      await this.recordSecurityEvent(user.id, 'auth.recovery.failed', 'high', {
        email,
        validAnswers,
        validPin: validPin.verified,
      });
      this.securityService?.addSignal(user.id, 'auth_recovery_failed');
      throw new UnauthorizedException('Recovery details are invalid.');
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now, lastUsedAt: now },
      });
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: await hashAuthSecret(input.newPassword),
          trustState: 'continuity_active',
          updatedAt: now,
        },
      });
    });

    await this.recordSecurityEvent(user.id, 'auth.password_reset.completed', 'medium', {
      email,
      priorSessionsRevoked: true,
    });

    const updatedUser = await this.prisma.user.findUnique({ where: { id: user.id } });
    return this.issueAuthResponse(updatedUser ?? user, input.device, {
      trusted: false,
      suspiciousScore: 15,
      trustState: 'new_device',
    });
  }

  async verifyPinForUser(
    userId: string,
    pin: string,
    options: {
      purpose?: string;
      sessionId?: string;
      skipSessionFreshening?: boolean;
    } = {},
  ) {
    this.assertPinFormat(pin);
    const purpose = options.purpose || 'protected_action';
    await this.assertRateLimit(`auth:pin:${userId}:${purpose}`, 5, 10 * 60 * 1000);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const verified = await verifyAuthSecret(pin, user?.pinHash);
    if (!user || !verified) {
      await this.recordSecurityEvent(userId, 'auth.pin.failed', 'medium', { purpose });
      this.securityService?.addSignal(userId, 'auth_pin_failed');
      throw new UnauthorizedException('Security PIN is invalid.');
    }

    const verifiedAt = new Date();
    if (options.sessionId && !options.skipSessionFreshening) {
      await this.prisma.refreshToken.update({
        where: { id: options.sessionId },
        data: { pinVerifiedAt: verifiedAt, lastUsedAt: verifiedAt },
      });
    }

    await this.recordSecurityEvent(user.id, 'auth.pin.verified', 'low', {
      purpose,
      sessionId: options.sessionId,
    });

    return {
      verified: true,
      userId: user.id,
      purpose,
      verifiedAt: verifiedAt.toISOString(),
      pinFreshUntil: new Date(verifiedAt.getTime() + this.pinFreshnessMs).toISOString(),
    };
  }

  async updateRecoveryCredentials(userId: string, input: RecoveryCredentialUpdateInput) {
    const recoveryQuestions = this.normalizeRecoveryQuestions(input.recoveryQuestions);
    const rows = await Promise.all(
      recoveryQuestions.map(async (question) => ({
        question: question.question,
        answerHash: await hashAuthSecret(normalizeRecoveryAnswer(question.answer)),
      })),
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.recoveryQuestion.deleteMany({ where: { userId } });
      await tx.recoveryQuestion.createMany({
        data: rows.map((row) => ({ ...row, userId })),
      });
    });

    await this.recordSecurityEvent(userId, 'auth.recovery_credentials.updated', 'medium', {
      questionCount: rows.length,
    });

    return {
      updated: true,
      questionCount: rows.length,
    };
  }

  async setBiometricPreference(
    userId: string,
    sessionId: string | undefined,
    enabled: boolean,
    deviceInput?: AuthDeviceInput,
  ) {
    const session = sessionId
      ? await this.prisma.refreshToken.findUnique({ where: { id: sessionId } })
      : undefined;
    if (!session || session.userId !== userId || !this.isActiveRefreshToken(session)) {
      throw new UnauthorizedException('Active session is required.');
    }

    const device = this.normalizeDeviceInput({
      ...deviceInput,
      deviceId: deviceInput?.deviceId ?? session.deviceId ?? undefined,
      biometricEnabled: enabled,
    });
    await this.prisma.refreshToken.update({
      where: { id: session.id },
      data: {
        biometricEnabled: enabled,
        trusted: true,
        lastUsedAt: new Date(),
      },
    });
    await this.upsertDeviceTrust(userId, device, {
      trusted: true,
      biometricEnabled: enabled,
      suspiciousScore: session.suspiciousScore ?? 0,
      trustState: 'trusted',
    });

    await this.recordSecurityEvent(userId, 'auth.biometric.preference.updated', 'low', {
      enabled,
      deviceId: device.deviceId,
      installId: device.installId,
    });

    return {
      enabled,
      deviceId: device.deviceId,
      backendStoresBiometricTemplate: false,
    };
  }

  async listTrustedDevices(userId: string) {
    const devices = await this.prisma.trustedDevice.findMany({
      where: { userId },
      orderBy: { lastSeenAt: 'desc' },
      take: 100,
    });

    return devices.map((device) => ({
      id: device.id,
      installId: device.installId,
      deviceId: device.deviceId ?? undefined,
      os: device.os ?? undefined,
      appVersion: device.appVersion ?? undefined,
      ipRegion: device.ipRegion ?? undefined,
      trusted: device.trusted,
      biometricEnabled: device.biometricEnabled,
      trustState: device.trustState,
      suspiciousFlags: device.suspiciousFlags,
      lastSeenAt: device.lastSeenAt.toISOString(),
      revokedAt: device.revokedAt?.toISOString(),
      createdAt: device.createdAt.toISOString(),
    }));
  }

  async revokeTrustedDevice(userId: string, trustedDeviceId: string) {
    const device = await this.prisma.trustedDevice.findUnique({ where: { id: trustedDeviceId } });
    if (!device || device.userId !== userId) {
      throw new NotFoundException('Trusted device was not found.');
    }

    const now = new Date();
    await this.prisma.trustedDevice.update({
      where: { id: trustedDeviceId },
      data: { trusted: false, trustState: 'revoked', revokedAt: now },
    });
    if (device.deviceId) {
      await this.revokeDeviceSessions(userId, device.deviceId);
    }

    await this.recordSecurityEvent(userId, 'auth.trusted_device.revoked', 'medium', {
      trustedDeviceId,
      deviceId: device.deviceId,
    });

    return { revoked: true, trustedDeviceId };
  }

  private async revokeRefreshReplayFamily(
    client: any,
    session: StoredRefreshToken,
    now = new Date(),
  ) {
    const familyIds = [session.id, session.rotatedTo].filter(Boolean) as string[];
    const sameDeviceActive = session.deviceId
      ? { deviceId: session.deviceId, revokedAt: null }
      : { revokedAt: null };

    await client.refreshToken.updateMany({
      where: {
        userId: session.userId,
        OR: [
          ...(familyIds.length ? [{ id: { in: familyIds } }] : []),
          sameDeviceActive,
        ],
      },
      data: {
        revokedAt: now,
        lastUsedAt: now,
      },
    });

    if (session.deviceId) {
      await client.deviceSession.updateMany({
        where: {
          userId: session.userId,
          deviceId: session.deviceId,
        },
        data: {
          revokedAt: now,
          trustState: 'revoked',
          trusted: false,
        },
      });
    }

    this.auditService?.logAuthEvent('auth.refresh.replay_revoked', session.userId, {
      sessionId: session.id,
      rotatedTo: session.rotatedTo,
      deviceId: session.deviceId,
    });
  }

  private async issueAuthResponse(
    user: StoredAuthUser,
    deviceInput?: AuthDeviceInput,
    trust: {
      trusted?: boolean;
      suspiciousScore?: number;
      biometricEnabled?: boolean;
      trustState?: 'trusted' | 'new_device' | 'suspicious';
    } = {},
    client: any = this.prisma,
  ) {
    const device = this.normalizeDeviceInput(deviceInput);
    const normalizedDeviceId = device.deviceId;
    await this.upsertDeviceTrust(user.id, device, {
      trusted: Boolean(trust.trusted),
      biometricEnabled: Boolean(device.biometricEnabled ?? trust.biometricEnabled),
      suspiciousScore: trust.suspiciousScore ?? 0,
      trustState: trust.trustState ?? (trust.trusted ? 'trusted' : 'new_device'),
    }, client);

    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + this.refreshTokenDays * 24 * 60 * 60 * 1000);
    const session = await client.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashOpaqueToken(refreshToken),
        deviceId: normalizedDeviceId,
        expiresAt,
        trusted: Boolean(trust.trusted),
        biometricEnabled: Boolean(device.biometricEnabled ?? trust.biometricEnabled),
        suspiciousScore: trust.suspiciousScore ?? 0,
        lastUsedAt: new Date(),
      },
    });

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: this.publicRole(user.role),
      verified: Boolean(user.isVerified),
      sid: session.id,
      did: normalizedDeviceId,
    });

    return {
      accessToken,
      refreshToken,
      session: this.toPublicSession(session),
      user: this.toPublicUser(user),
      trustedDevice: {
        deviceId: normalizedDeviceId,
        installId: device.installId,
        trusted: Boolean(trust.trusted),
        biometricEnabled: Boolean(device.biometricEnabled ?? trust.biometricEnabled),
        trustState: trust.trustState ?? (trust.trusted ? 'trusted' : 'new_device'),
        suspiciousScore: trust.suspiciousScore ?? 0,
      },
      nextActions: [
        'offer_biometric_quick_unlock',
        ...(trust.suspiciousScore && trust.suspiciousScore >= 60 ? ['reconfirm_pin_for_sensitive_actions'] : []),
      ],
    };
  }

  private async upsertDeviceTrust(
    userId: string,
    device: Required<Pick<AuthDeviceInput, 'deviceId' | 'installId'>> & AuthDeviceInput,
    trust: {
      trusted: boolean;
      biometricEnabled: boolean;
      suspiciousScore: number;
      trustState: 'trusted' | 'new_device' | 'suspicious' | 'downgraded';
    },
    client: any = this.prisma,
  ) {
    const now = new Date();
    await client.deviceSession.upsert({
      where: {
        userId_deviceId: {
          userId,
          deviceId: device.deviceId,
        },
      },
      update: {
        installId: device.installId,
        deviceFingerprint: device.deviceFingerprint,
        deviceName: device.deviceName,
        ipAddress: device.ipAddress,
        ipRegion: device.ipRegion,
        userAgent: device.userAgent,
        platform: device.platform,
        os: device.os,
        appVersion: device.appVersion,
        biometricEnabled: trust.biometricEnabled,
        trusted: trust.trusted,
        trustState: trust.trustState,
        suspiciousScore: trust.suspiciousScore,
        lastSeenAt: now,
        revokedAt: null,
      },
      create: {
        userId,
        deviceId: device.deviceId,
        installId: device.installId,
        deviceFingerprint: device.deviceFingerprint,
        deviceName: device.deviceName,
        ipAddress: device.ipAddress,
        ipRegion: device.ipRegion,
        userAgent: device.userAgent,
        platform: device.platform,
        os: device.os,
        appVersion: device.appVersion,
        biometricEnabled: trust.biometricEnabled,
        trusted: trust.trusted,
        trustState: trust.trustState,
        suspiciousScore: trust.suspiciousScore,
      },
    });

    if (trust.trusted && device.installId) {
      await client.trustedDevice.upsert({
        where: {
          userId_installId: {
            userId,
            installId: device.installId,
          },
        },
        update: {
          deviceId: device.deviceId,
          deviceFingerprint: device.deviceFingerprint,
          os: device.os,
          appVersion: device.appVersion,
          ipRegion: device.ipRegion,
          biometricEnabled: trust.biometricEnabled,
          trusted: true,
          trustState: 'trusted',
          suspiciousFlags: [],
          revokedAt: null,
          lastSeenAt: now,
        },
        create: {
          userId,
          installId: device.installId,
          deviceId: device.deviceId,
          deviceFingerprint: device.deviceFingerprint,
          os: device.os,
          appVersion: device.appVersion,
          ipRegion: device.ipRegion,
          biometricEnabled: trust.biometricEnabled,
          trusted: true,
          trustState: 'trusted',
          suspiciousFlags: [],
        },
      });
    }
  }

  private async scoreLoginRisk(userId: string, email: string, device: AuthDeviceInput): Promise<LoginRisk> {
    const flags: string[] = [];
    let score = 0;

    const knownDevice = await this.prisma.trustedDevice.findFirst({
      where: {
        userId,
        OR: [
          ...(device.installId ? [{ installId: device.installId }] : []),
          ...(device.deviceFingerprint ? [{ deviceFingerprint: device.deviceFingerprint }] : []),
          ...(device.deviceId ? [{ deviceId: device.deviceId }] : []),
        ],
        trusted: true,
        revokedAt: null,
      },
      orderBy: { lastSeenAt: 'desc' },
    });

    if (!knownDevice) {
      score += 15;
      flags.push('new_device');
    }

    const lastAttempt = await this.prisma.loginAttempt.findFirst({
      where: {
        userId,
        success: true,
        ipRegion: { not: null },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (device.ipRegion && lastAttempt?.ipRegion && device.ipRegion !== lastAttempt.ipRegion) {
      score += 35;
      flags.push('region_shift');
    }

    const recentFailures = await this.prisma.loginAttempt.count({
      where: {
        OR: [{ userId }, { email }],
        success: false,
        createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) },
      },
    });
    if (recentFailures >= 3) {
      score += 25;
      flags.push('recent_failed_attempts');
    }

    return {
      score,
      flags,
      trusted: score < 50,
      trustState: score >= 60 ? 'suspicious' : score < 15 ? 'trusted' : 'new_device',
    };
  }

  private async verifyRecoveryAnswers(
    questions: Array<{ id: string; question: string; answerHash: string }>,
    answers: Array<{ questionId?: string; question?: string; answer: string }>,
  ) {
    if (!Array.isArray(answers) || answers.length < 2) {
      return false;
    }

    let valid = 0;
    for (const expected of questions.slice(0, 2)) {
      const provided = answers.find(
        (answer) =>
          answer.questionId === expected.id ||
          this.normalizeQuestion(answer.question) === this.normalizeQuestion(expected.question),
      );
      if (provided && (await verifyAuthSecret(normalizeRecoveryAnswer(provided.answer), expected.answerHash))) {
        valid += 1;
      }
    }

    return valid >= 2;
  }

  private async recordLoginAttempt(input: {
    email: string;
    userId?: string;
    device: AuthDeviceInput;
    success: boolean;
    failureReason?: string;
    suspiciousScore?: number;
  }) {
    await this.prisma.loginAttempt
      .create({
        data: {
          email: input.email,
          userId: input.userId,
          deviceId: input.device.deviceId,
          ipAddress: input.device.ipAddress,
          ipRegion: input.device.ipRegion,
          success: input.success,
          failureReason: input.failureReason,
          suspiciousScore: input.suspiciousScore ?? 0,
        },
      })
      .catch(() => undefined);
  }

  private async recordSecurityEvent(
    userId: string | undefined,
    eventType: string,
    severity: 'low' | 'medium' | 'high' | 'critical',
    metadata?: Record<string, unknown>,
  ) {
    await this.prisma.securityEvent
      ?.create({
        data: {
          userId,
          eventType,
          severity,
          metadata,
        },
      })
      .catch(() => undefined);
    this.auditService?.logSecurityEvent(eventType, userId, metadata);
  }

  private toPublicUser(user: StoredAuthUser) {
    return {
      id: user.id,
      email: user.email,
      phoneNumber: user.phone ?? undefined,
      fullName: user.fullName,
      role: this.publicRole(user.role),
      verified: Boolean(user.isVerified),
      verificationStatus: user.verificationStatus,
      continuityScore: user.continuityScore ?? 0,
      trustState: user.trustState ?? 'continuity_active',
      createdAt: user.createdAt.toISOString(),
    };
  }

  private hashOpaqueToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async assertRateLimit(key: string, limit: number, windowMs: number) {
    const result =
      (await this.securityService?.checkRateLimitAsync(key, limit, windowMs)) ??
      this.securityService?.checkRateLimit(key, limit, windowMs);

    if (result && !result.allowed) {
      throw new UnauthorizedException('Too many attempts. Please try again later.');
    }
  }

  private toPublicSession(session: StoredRefreshToken): PublicRefreshSession {
    return {
      id: session.id,
      userId: session.userId,
      deviceId: session.deviceId ?? undefined,
      expiresAt: session.expiresAt.toISOString(),
      createdAt: session.createdAt.toISOString(),
      lastUsedAt: session.lastUsedAt?.toISOString(),
      revokedAt: session.revokedAt?.toISOString(),
      rotatedTo: session.rotatedTo ?? undefined,
      active: this.isActiveRefreshToken(session),
      trusted: Boolean(session.trusted),
      biometricEnabled: Boolean(session.biometricEnabled),
      suspiciousScore: session.suspiciousScore ?? 0,
      pinVerifiedAt: session.pinVerifiedAt?.toISOString(),
    };
  }

  private isActiveRefreshToken(session?: StoredRefreshToken | null): session is StoredRefreshToken {
    return isRefreshSessionActive(session);
  }

  private normalizeEmail(email: string) {
    return `${email ?? ''}`.trim().toLowerCase();
  }

  private normalizePhone(phone?: string | null) {
    const normalized = `${phone ?? ''}`.trim().replace(/\s+/g, '');
    return normalized || undefined;
  }

  private normalizeFullName(fullName: string | undefined, email: string) {
    const normalized = `${fullName ?? ''}`.trim();
    if (normalized) {
      return normalized;
    }

    return email.split('@')[0] || 'LifeNest Patient';
  }

  private normalizeDeviceInput(input: AuthDeviceInput = {}) {
    const deviceId = this.normalizeDeviceId(input.deviceId) ?? `device-${randomUUID()}`;
    const installId = `${input.installId ?? ''}`.trim() || deviceId;

    return {
      deviceId,
      installId,
      deviceFingerprint: this.optionalString(input.deviceFingerprint),
      deviceName: this.optionalString(input.deviceName),
      ipAddress: this.optionalString(input.ipAddress),
      ipRegion: this.optionalString(input.ipRegion),
      userAgent: this.optionalString(input.userAgent),
      platform: this.optionalString(input.platform),
      os: this.optionalString(input.os),
      appVersion: this.optionalString(input.appVersion),
      biometricEnabled: Boolean(input.biometricEnabled),
    };
  }

  private normalizeDeviceId(deviceId?: string | null) {
    const normalized = `${deviceId ?? ''}`.trim();
    return normalized || undefined;
  }

  private optionalString(value?: string | null) {
    const normalized = `${value ?? ''}`.trim();
    return normalized || undefined;
  }

  private normalizeRecoveryQuestions(questions: RecoveryQuestionInput[] = []) {
    if (!Array.isArray(questions) || questions.length !== 2) {
      throw new BadRequestException('Exactly two custom recovery questions are required.');
    }

    return questions.map((question) => {
      const normalizedQuestion = `${question.question ?? ''}`.trim().replace(/\s+/g, ' ');
      const answer = normalizeRecoveryAnswer(question.answer);
      if (normalizedQuestion.length < 8 || answer.length < 2) {
        throw new BadRequestException('Recovery questions and answers must be meaningful.');
      }

      return {
        question: normalizedQuestion,
        answer,
      };
    });
  }

  private normalizeQuestion(question?: string) {
    return `${question ?? ''}`.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  private assertPinFormat(pin: string) {
    if (!/^\d{4}$/.test(`${pin ?? ''}`)) {
      throw new BadRequestException('Security PIN must be exactly 4 digits.');
    }
  }

  private publicRole(role: unknown): AuthRole {
    return normalizeAuthRole(role) ?? 'user';
  }
}

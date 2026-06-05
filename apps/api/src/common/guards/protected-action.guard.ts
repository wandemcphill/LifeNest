import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { verifyAuthSecret } from '../security/secret-hashing';
import { PROTECTED_ACTION_KEY, type ProtectedActionOptions } from '../decorators/protected-action.decorator';
import { AuditService } from '../../modules/audit/audit.service';
import { SecurityService } from '../../modules/security/security.service';

@Injectable()
export class ProtectedActionGuard implements CanActivate {
  private readonly defaultMaxAgeMs = Number(process.env.PIN_FRESHNESS_MS ?? 5 * 60 * 1000);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly security: SecurityService,
    private readonly audit?: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<ProtectedActionOptions>(PROTECTED_ACTION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user?.id) {
      throw new UnauthorizedException('A signed-in session is required for this protected action.');
    }

    const session = user.sessionId
      ? await this.prisma.refreshToken.findUnique({ where: { id: user.sessionId } })
      : undefined;
    if (!session || session.userId !== user.id || session.revokedAt || session.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('A current session is required for this protected action.');
    }

    if (this.hasFreshPin(session.pinVerifiedAt, options.maxAgeMs ?? this.defaultMaxAgeMs)) {
      return true;
    }

    const pin = this.extractPin(request);
    if (!pin) {
      throw new ForbiddenException('Security PIN is required for this protected action.');
    }

    if (!/^\d{4}$/.test(pin)) {
      throw new ForbiddenException('Security PIN is invalid.');
    }

    const rateLimit = await this.security.checkRateLimitAsync(
      `protected-action:${options.purpose}:${user.id}`,
      5,
      10 * 60 * 1000,
    );
    if (!rateLimit.allowed) {
      throw new ForbiddenException('Too many PIN attempts. Please try again later.');
    }

    const storedUser = await this.prisma.user.findUnique({ where: { id: user.id } });
    const verified = await verifyAuthSecret(pin, storedUser?.pinHash);
    if (!verified) {
      this.security.addSignal(user.id, `pin_failed:${options.purpose}`);
      this.audit?.logSecurityEvent('protected_action.pin_failed', user.id, {
        purpose: options.purpose,
        sessionId: user.sessionId,
      });
      await this.writeSecurityEvent(user.id, 'protected_action.pin_failed', 'medium', {
        purpose: options.purpose,
        sessionId: user.sessionId,
      });
      throw new ForbiddenException('Security PIN is invalid.');
    }

    await this.prisma.refreshToken.update({
      where: { id: session.id },
      data: { pinVerifiedAt: new Date(), lastUsedAt: new Date() },
    });
    this.audit?.logSecurityEvent('protected_action.pin_verified', user.id, {
      purpose: options.purpose,
      sessionId: user.sessionId,
    });

    return true;
  }

  private hasFreshPin(pinVerifiedAt?: Date | null, maxAgeMs = this.defaultMaxAgeMs) {
    return Boolean(pinVerifiedAt && Date.now() - pinVerifiedAt.getTime() <= maxAgeMs);
  }

  private extractPin(request: any) {
    return (
      request.headers?.['x-lifenest-pin'] ||
      request.headers?.['x-security-pin'] ||
      request.body?.pin ||
      request.body?.securityPin ||
      request.body?.security?.pin
    )?.toString();
  }

  private async writeSecurityEvent(
    userId: string,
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
  }
}

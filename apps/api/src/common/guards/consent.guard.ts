import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { REQUIRED_CONSENT_SCOPES_KEY } from '../decorators/requires-consent.decorator';
import type { RequestUser } from '../auth/current-user.decorator';

@Injectable()
export class ConsentGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const scopes = this.reflector.getAllAndOverride<string[]>(REQUIRED_CONSENT_SCOPES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!scopes?.length) {
      return true;
    }

    const user = context.switchToHttp().getRequest().user as RequestUser | undefined;
    if (!user?.id) {
      throw new ForbiddenException('Consent requires an authenticated user.');
    }

    const grants = await this.prisma.consentGrant.findMany({
      where: {
        userId: user.id,
        scope: { in: scopes },
        granted: true,
        revokedAt: null,
      },
    });
    const grantedScopes = new Set(grants.map((grant) => grant.scope));
    const missingScopes = scopes.filter((scope) => !grantedScopes.has(scope));
    if (missingScopes.length) {
      throw new ForbiddenException({
        message: 'Required consent has not been granted.',
        missingScopes,
      });
    }

    return true;
  }
}

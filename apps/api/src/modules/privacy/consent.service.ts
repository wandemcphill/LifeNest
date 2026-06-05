import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface ConsentGrantInput {
  userId: string;
  scope: string;
  granted?: boolean;
  ipAddress?: string;
  deviceId?: string;
}

@Injectable()
export class ConsentService {
  constructor(private readonly prisma: PrismaService) {}

  async grant(input: ConsentGrantInput) {
    const scope = this.normalizeScope(input.scope);
    return this.prisma.consentGrant.upsert({
      where: {
        userId_scope: {
          userId: input.userId,
          scope,
        },
      },
      update: {
        granted: input.granted ?? true,
        grantedAt: new Date(),
        revokedAt: null,
        ipAddress: input.ipAddress,
        deviceId: input.deviceId,
      },
      create: {
        userId: input.userId,
        scope,
        granted: input.granted ?? true,
        ipAddress: input.ipAddress,
        deviceId: input.deviceId,
      },
    });
  }

  async revoke(userId: string, scope: string) {
    return this.prisma.consentGrant.update({
      where: {
        userId_scope: {
          userId,
          scope: this.normalizeScope(scope),
        },
      },
      data: {
        granted: false,
        revokedAt: new Date(),
      },
    });
  }

  async hasConsent(userId: string, scope: string): Promise<boolean> {
    const grant = await this.prisma.consentGrant.findUnique({
      where: {
        userId_scope: {
          userId,
          scope: this.normalizeScope(scope),
        },
      },
    });

    return Boolean(grant?.granted && !grant.revokedAt);
  }

  async requireConsent(userId: string, scopes: readonly string[]) {
    const missing: string[] = [];
    for (const scope of scopes) {
      if (!(await this.hasConsent(userId, scope))) {
        missing.push(this.normalizeScope(scope));
      }
    }

    if (missing.length) {
      throw new ForbiddenException({
        message: 'Required consent has not been granted.',
        missingScopes: missing,
      });
    }

    return true;
  }

  private normalizeScope(scope: string) {
    const normalized = `${scope ?? ''}`.trim().toLowerCase();
    if (!normalized) {
      throw new Error('Consent scope is required.');
    }

    return normalized;
  }
}

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { normalizeAuthRole } from '../../common/auth/roles';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import {
  isDeviceSessionActive,
  isRefreshSessionActiveForUser,
} from './session-revocation';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: resolveJwtSecret(),
    });
  }

  async validate(payload: JwtPayload) {
    if (!payload.sub || !payload.sid) {
      throw new UnauthorizedException('JWT session is missing.');
    }

    const [user, session] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          guardianAccessAsGuardian: {
            where: {
              status: 'active',
              scope: 'sensitive_healthcare',
            },
            select: {
              dependentId: true,
              expiresAt: true,
              revokedAt: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.refreshToken.findUnique({ where: { id: payload.sid } }),
    ]);

    if (!user || !isRefreshSessionActiveForUser(session, user.id)) {
      throw new UnauthorizedException('JWT session is no longer active.');
    }

    if (payload.did) {
      const deviceSession = await this.prisma.deviceSession.findUnique({
        where: {
          userId_deviceId: {
            userId: user.id,
            deviceId: payload.did,
          },
        },
      });

      if (!isDeviceSessionActive(deviceSession)) {
        throw new UnauthorizedException('Device session is no longer active.');
      }
    }

    const now = Date.now();
    const activeDependentIds =
      user.guardianAccessAsGuardian
        ?.filter(
          (grant) =>
            !grant.revokedAt &&
            (!grant.expiresAt || grant.expiresAt.getTime() > now),
        )
        .map((grant) => grant.dependentId) ?? [];

    return {
      id: user.id,
      email: user.email,
      role: normalizeAuthRole(user.role) ?? 'user',
      verified: Boolean(user.isVerified),
      sessionId: payload.sid,
      deviceId: payload.did,
      isMinor: Boolean(user.isMinor),
      guardianId: user.guardianId ?? undefined,
      guardianAccessStatus: activeDependentIds.length > 0 ? 'active' : undefined,
      dependentIds: activeDependentIds,
    };
  }
}

function resolveJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required before serving authenticated API traffic.');
  }

  return secret;
}

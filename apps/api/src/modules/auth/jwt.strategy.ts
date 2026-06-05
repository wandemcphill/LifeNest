import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { normalizeAuthRole } from '../../common/auth/roles';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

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
      this.prisma.user.findUnique({ where: { id: payload.sub } }),
      this.prisma.refreshToken.findUnique({ where: { id: payload.sid } }),
    ]);

    if (
      !user ||
      !session ||
      session.userId !== user.id ||
      session.revokedAt ||
      session.expiresAt.getTime() < Date.now()
    ) {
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

      if (!deviceSession || deviceSession.revokedAt) {
        throw new UnauthorizedException('Device session is no longer active.');
      }
    }

    return {
      id: user.id,
      email: user.email,
      role: normalizeAuthRole(user.role) ?? 'user',
      verified: Boolean(user.isVerified),
      sessionId: payload.sid,
      deviceId: payload.did,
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

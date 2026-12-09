import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuditModule } from '../audit/audit.module';
import { SecurityModule } from '../security/security.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { OtpEmailDelivery } from './otp-delivery';

@Module({
  imports: [
    AuditModule,
    SecurityModule,
    PassportModule,
    JwtModule.register({
      secret: resolveJwtSecret(),
      signOptions: {
        expiresIn: process.env.JWT_EXPIRES_IN ?? '15m',
      },
    }),
  ],
  providers: [AuthService, JwtStrategy, OtpEmailDelivery],
  exports: [AuthService, JwtModule],
  controllers: [AuthController],
})
export class AuthModule {}

function resolveJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required before serving authenticated API traffic.');
  }

  return secret;
}

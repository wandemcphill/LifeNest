import { Module, OnModuleInit } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuditModule } from '../audit/audit.module';
import { SecurityModule } from '../security/security.module';
import { AdminBootstrapService } from './admin-bootstrap.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';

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
  providers: [AuthService, JwtStrategy, AdminBootstrapService],
  exports: [AuthService, JwtModule],
  controllers: [AuthController],
})
export class AuthModule implements OnModuleInit {
  constructor(private readonly adminBootstrap: AdminBootstrapService) {}

  async onModuleInit(): Promise<void> {
    await this.adminBootstrap.run();
  }
}

function resolveJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required before serving authenticated API traffic.');
  }

  return secret;
}

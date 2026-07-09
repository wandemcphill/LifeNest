import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { logRuntimeEvent } from '../../common/observability/runtime-logger';
import { hashAuthSecret, verifyAuthSecret } from '../../common/security/secret-hashing';

/**
 * Registration always sets role: 'user' (auth.service.ts) and there is no
 * public endpoint that promotes anyone to 'admin' — by design, so a stray
 * request can never mint an admin. That leaves no way to create the FIRST
 * admin account without hand-editing the database. This closes that gap:
 *
 * If BOOTSTRAP_ADMIN_EMAIL is set, and a user with that email already exists
 * (register the account normally first — this never creates a user, only
 * promotes one that's already there), ensure their role is 'admin'.
 *
 * Idempotent and safe to leave set permanently across every deploy: once the
 * account is already 'admin' this is a single indexed lookup and a no-op.
 *
 * BOOTSTRAP_ADMIN_PASSWORD is a companion recovery lever for the same
 * account: this app has no logged-in "change password" endpoint, only an
 * SMTP-dependent forgot/reset email flow, so if SMTP isn't configured there
 * was no way to change a lost/forgotten admin password at all. When set,
 * every boot enforces that password on the BOOTSTRAP_ADMIN_EMAIL account
 * (skipped once it already matches, so this doesn't re-hash and write every
 * restart). This is deliberately re-enforced on every boot, not one-time —
 * unlike the role promotion, "set once then ignore" would defeat the point
 * of a password-recovery lever. Trust boundary: only someone with Render
 * dashboard env-var access can use this.
 */
@Injectable()
export class AdminBootstrapService {
  constructor(private readonly prisma: PrismaService) {}

  async run(): Promise<void> {
    const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
    if (!email) {
      return;
    }

    try {
      const user = await this.prisma.user.findUnique({ where: { email } });
      if (!user) {
        logRuntimeEvent({
          level: 'warn',
          event: 'admin_bootstrap_user_not_found',
          message:
            'BOOTSTRAP_ADMIN_EMAIL is set but no user with that email has ' +
            'registered yet. Register the account, then the next boot ' +
            'promotes it automatically.',
          metadata: { email },
        });
        return;
      }

      if (user.role !== 'admin') {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { role: 'admin' },
        });

        logRuntimeEvent({
          event: 'admin_bootstrap_promoted',
          message: 'Promoted the BOOTSTRAP_ADMIN_EMAIL account to admin.',
          metadata: { email, userId: user.id, previousRole: user.role },
        });
      }

      await this.syncPassword(email, user.id, user.passwordHash);
    } catch (error) {
      // Never let a bootstrap failure block the API from starting.
      logRuntimeEvent({
        level: 'error',
        event: 'admin_bootstrap_failed',
        error,
        metadata: { email },
      });
    }
  }

  private async syncPassword(
    email: string,
    userId: string,
    currentPasswordHash: string | null | undefined,
  ): Promise<void> {
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (!password) {
      return;
    }

    const alreadyMatches = await verifyAuthSecret(password, currentPasswordHash);
    if (alreadyMatches) {
      return;
    }

    const passwordHash = await hashAuthSecret(password);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    // Never log the password itself — only that a change happened.
    logRuntimeEvent({
      event: 'admin_bootstrap_password_synced',
      message: 'Set the BOOTSTRAP_ADMIN_EMAIL account password to match BOOTSTRAP_ADMIN_PASSWORD.',
      metadata: { email, userId },
    });
  }
}

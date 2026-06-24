import { Controller, Get, Optional, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QueueRegistryService } from '../redis/queue-registry.service';
import { WalletService } from '../wallet/wallet.service';
import { CoinLedgerService } from '../coins/coin-ledger.service';

@Public()
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueueRegistryService,
    @Optional() private readonly wallet?: WalletService,
    @Optional() private readonly coins?: CoinLedgerService,
  ) {}

  @Get('health')
  health() {
    return {
      status: 'healthy',
      service: 'lifenest-api',
      checkedAt: new Date().toISOString(),
    };
  }

  @Get('ready')
  async ready() {
    // Each dependency probe is bounded so a hung TCP connection (Postgres or
    // Redis outage) can never make /api/ready hang. A timed-out probe is
    // treated as 'unavailable' which fails the readiness gate closed. All
    // probes run in parallel, so worst-case latency is one timeout (2s),
    // comfortably inside the 5s readiness SLA.
    const [postgres, prismaMigrations, redis, bullmq] = await Promise.all([
      this.withTimeout(this.checkPostgres()),
      this.withTimeout(this.checkPrismaMigrations()),
      this.withTimeout(this.checkRedis()),
      this.withTimeout(this.checkBullMq()),
    ]);
    const balanceAuthority = this.checkBalanceAuthority();
    const checks = { postgres, prismaMigrations, redis, bullmq, balanceAuthority };
    const healthy = Object.values(checks).every((status) => status === 'healthy' || status === 'skipped');
    const body = {
      status: healthy ? 'ready' : 'degraded',
      checks,
      runtime: this.queues.describeRuntimeRoles(),
      checkedAt: new Date().toISOString(),
    };

    if (!healthy) {
      throw new ServiceUnavailableException(body);
    }

    return body;
  }

  @Get('readiness')
  readyAlias() {
    return this.ready();
  }

  private async withTimeout(
    probe: Promise<string>,
    timeoutMs = 2000,
  ): Promise<string> {
    let timer: NodeJS.Timeout | undefined;
    const guard = new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve('unavailable'), timeoutMs);
      timer.unref?.();
    });
    try {
      return await Promise.race([probe, guard]);
    } catch {
      return 'unavailable';
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  /**
   * Readiness fails closed if the money services are not durable-authoritative
   * while a database is configured — i.e. they silently fell back to legacy
   * in-memory mode. Mirrors the boot-time guard so a degraded instance is also
   * pulled from the load balancer, not just blocked at startup.
   */
  private checkBalanceAuthority(): string {
    if (!process.env.DATABASE_URL) {
      return 'skipped';
    }
    const walletOk = !this.wallet || this.wallet.isDurableAuthoritative();
    const coinsOk = !this.coins || this.coins.isDurableAuthoritative();
    return walletOk && coinsOk ? 'healthy' : 'unavailable';
  }

  private async checkPostgres() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'healthy';
    } catch {
      return 'unavailable';
    }
  }

  private async checkRedis() {
    try {
      return (await this.queues.checkRedis()) ? 'healthy' : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  private async checkBullMq() {
    try {
      return (await this.queues.checkBullMqProducers()) ? 'healthy' : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  private async checkPrismaMigrations() {
    if (process.env.LIFENEST_PRISMA_READINESS_CHECK === 'false') {
      return 'skipped';
    }

    try {
      const failed = (await this.prisma.$queryRawUnsafe(
        'SELECT COUNT(*) AS count FROM "_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL',
      )) as Array<{ count: bigint | number | string }>;
      const applied = (await this.prisma.$queryRawUnsafe(
        'SELECT COUNT(*) AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL',
      )) as Array<{ count: bigint | number | string }>;
      const failedCount = Number(failed[0]?.count ?? 0);
      const appliedCount = Number(applied[0]?.count ?? 0);

      return failedCount === 0 && appliedCount > 0 ? 'healthy' : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }
}

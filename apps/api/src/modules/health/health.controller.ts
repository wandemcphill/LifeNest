import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QueueRegistryService } from '../redis/queue-registry.service';

@Public()
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueueRegistryService,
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
    const checks = {
      postgres: await this.checkPostgres(),
      prismaMigrations: await this.checkPrismaMigrations(),
      redis: await this.checkRedis(),
      bullmq: await this.checkBullMq(),
    };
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

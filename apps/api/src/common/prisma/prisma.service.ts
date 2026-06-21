import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

type PrismaClientLike = {
  [key: string]: any;
  $connect?: () => Promise<void>;
  $disconnect?: () => Promise<void>;
};

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  [key: string]: any;

  private readonly client: PrismaClientLike;

  constructor() {
    this.client = this.createClient();

    return new Proxy(this, {
      get: (target, property, receiver) => {
        if (property in target) {
          return Reflect.get(target, property, receiver);
        }

        return target.client[property as string];
      },
    });
  }

  async onModuleInit() {
    await this.client.$connect?.();
  }

  async onModuleDestroy() {
    await this.client.$disconnect?.();
  }

  private createClient(): PrismaClientLike {
    try {
      const prisma = require('@prisma/client');
      if (typeof prisma.PrismaClient === 'function') {
        const url = this.poolerSafeUrl(process.env.DATABASE_URL);
        return url
          ? new prisma.PrismaClient({ datasources: { db: { url } } })
          : new prisma.PrismaClient();
      }
    } catch {
      // Dependency health checks surface the missing generated client separately.
    }

    return this.unavailableClient();
  }

  /**
   * Supabase's transaction-mode pooler (PgBouncer, port 6543) multiplexes
   * connections, which breaks Prisma's named prepared statements ("prepared
   * statement s37 already exists" / "does not exist"). `pgbouncer=true` tells
   * the query engine to stop caching prepared statements. We add it defensively
   * so a misconfigured DATABASE_URL secret cannot take down the outbox dispatcher.
   * The direct connection (5432, used by DIRECT_URL/migrations) is never touched.
   */
  private poolerSafeUrl(raw?: string): string | undefined {
    if (!raw) {
      return undefined;
    }

    try {
      const url = new URL(raw);
      const isPooler = url.hostname.includes('pooler.supabase.com');
      const isTransactionPort = url.port === '6543';
      if (!isPooler && !isTransactionPort) {
        return undefined;
      }

      if (!url.searchParams.has('pgbouncer')) {
        url.searchParams.set('pgbouncer', 'true');
      }
      if (!url.searchParams.has('connection_limit')) {
        url.searchParams.set('connection_limit', '1');
      }

      return url.toString();
    } catch {
      return undefined;
    }
  }

  private unavailableClient(): PrismaClientLike {
    return new Proxy(
      {},
      {
        get(_target, property) {
          if (property === '$connect' || property === '$disconnect') {
            return async () => undefined;
          }

          throw new Error(
            'Prisma Client is not generated. Run prisma generate with the Phase 1 schema before serving API traffic.',
          );
        },
      },
    );
  }
}

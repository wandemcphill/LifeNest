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
        return new prisma.PrismaClient();
      }
    } catch {
      // Dependency health checks surface the missing generated client separately.
    }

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

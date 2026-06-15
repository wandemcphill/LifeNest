import { Module } from '@nestjs/common';
import { ResourceOwnerGuard } from '../../common/guards/resource-owner.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditModule } from '../audit/audit.module';
import { WalletController } from './controllers/wallet.controller';
import { WalletService } from './wallet.service';
import { WALLET_DURABLE_BALANCE_STORE } from './wallet-durable-balance-store.token';
import {
  PrismaWalletDurableBalanceStore,
  type WalletDurableBalanceStore,
} from './wallet-durable-balance-store';

@Module({
  imports: [AuditModule],
  controllers: [WalletController],
  providers: [
    WalletService,
    ResourceOwnerGuard,
    {
      // Production binding: a Postgres-backed, transaction-serialized, CAS balance
      // authority that makes wallet writes multi-instance safe. When Prisma is
      // unavailable the store is undefined and WalletService falls back to the
      // single-instance in-memory authority (safe only for one writer).
      provide: WALLET_DURABLE_BALANCE_STORE,
      inject: [{ token: PrismaService, optional: true }],
      useFactory: (prisma?: PrismaService): WalletDurableBalanceStore | undefined =>
        prisma ? new PrismaWalletDurableBalanceStore(prisma as never) : undefined,
    },
  ],
  exports: [WalletService],
})
export class WalletModule {}

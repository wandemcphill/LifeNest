import { Module, OnModuleInit } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsModule } from '../payments/payments.module';
import { ConsultationsModule } from '../consultations/consultations.module';
import {
  createProtectedTransactionTimeoutsPayload,
  getQueueContract,
  queueDelayUntil,
  ProtectedTransactionTimeoutsPayload,
} from '../redis/queue-contracts';
import { createQueueProcessorResult } from '../redis/queue-processors';
import { QueueRegistryService } from '../redis/queue-registry.service';
import { RedisModule } from '../redis/redis.module';
import { SchedulerOwnerService } from '../redis/scheduler-owner.service';
import { SecurityModule } from '../security/security.module';
import { StorageService } from '../storage/storage.service';
import { WalletModule } from '../wallet/wallet.module';
import { ProtectedTransactionsController } from './protected-transactions.controller';
import { ProtectedTransactionsService } from './protected-transactions.service';

const PROTECTED_TRANSACTION_TIMEOUT_QUEUE = 'protected-transaction-timeouts' as const;

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    WalletModule,
    PaymentsModule,
    AuditModule,
    AnalyticsModule,
    NotificationsModule,
    SecurityModule,
    ConsultationsModule,
  ],
  controllers: [ProtectedTransactionsController],
  providers: [ProtectedTransactionsService, StorageService],
  exports: [ProtectedTransactionsService],
})
export class ProtectedTransactionsModule implements OnModuleInit {
  constructor(
    private readonly protectedTransactions: ProtectedTransactionsService,
    private readonly queueRegistry: QueueRegistryService,
    private readonly scheduler: SchedulerOwnerService,
  ) {}

  async onModuleInit() {
    this.queueRegistry.registerProcessor(
      PROTECTED_TRANSACTION_TIMEOUT_QUEUE,
      async (job) => {
        const payload = job.data as ProtectedTransactionTimeoutsPayload &
          Record<string, unknown>;
        const execution = await this.protectedTransactions.runTimeouts(payload.runAt);

        await this.enqueueTimeoutSweep('processor');

        return createQueueProcessorResult(
          PROTECTED_TRANSACTION_TIMEOUT_QUEUE,
          job,
          payload,
          'Protected transaction timeout sweep completed payment expiry and auto-release checks.',
          'completed',
          execution,
        );
      },
    );

    await this.enqueueTimeoutSweep('module_init');
  }

  private async enqueueTimeoutSweep(source: 'module_init' | 'processor') {
    const payload = createProtectedTransactionTimeoutsPayload();
    const contract = getQueueContract(PROTECTED_TRANSACTION_TIMEOUT_QUEUE);

    try {
      const claim = await this.scheduler.enqueueScheduledJob({
        resource: `scheduler:${PROTECTED_TRANSACTION_TIMEOUT_QUEUE}:${payload.runAt}`,
        queueName: PROTECTED_TRANSACTION_TIMEOUT_QUEUE,
        jobName: contract.jobName,
        payload: payload as unknown as Record<string, unknown>,
        delayMs: queueDelayUntil(payload.runAt),
        ttlMs: Math.max(payload.cadenceMs, 30_000),
        metadata: {
          source,
          runAt: payload.runAt,
          cadenceMs: payload.cadenceMs,
        },
      });

      if (!claim.enqueued) {
        this.logQueueSkipped(
          claim.skippedReason === 'not_scheduler_role'
            ? 'protected_transaction_timeout_scheduler_skipped'
            : 'protected_transaction_timeout_scheduler_lease_held',
          source,
        );
      }
    } catch (error) {
      this.logQueueError('protected_transaction_timeout_enqueue_failed', source, error);
    }
  }

  private logQueueSkipped(event: string, source: string) {
    console.log(
      JSON.stringify({
        service: 'lifenest-api',
        event,
        queueName: PROTECTED_TRANSACTION_TIMEOUT_QUEUE,
        source,
        runtime: this.queueRegistry.describeRuntimeRoles(),
      }),
    );
  }

  private logQueueError(event: string, source: string, error: unknown) {
    const message = error instanceof Error ? error.message : String(error);

    console.error(
      JSON.stringify({
        service: 'lifenest-api',
        event,
        queueName: PROTECTED_TRANSACTION_TIMEOUT_QUEUE,
        source,
        error: message,
      }),
    );
  }
}

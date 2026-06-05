import { Module, OnModuleInit } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  createVisitSafetyNoCheckoutPayload,
  getQueueContract,
  queueDelayUntil,
  VisitSafetyNoCheckoutPayload,
} from '../redis/queue-contracts';
import { createQueueProcessorResult } from '../redis/queue-processors';
import { QueueRegistryService } from '../redis/queue-registry.service';
import { RedisModule } from '../redis/redis.module';
import { SchedulerOwnerService } from '../redis/scheduler-owner.service';
import { VisitSafetyController } from './visit-safety.controller';
import { VisitSafetyService } from './visit-safety.service';

const VISIT_SAFETY_NO_CHECKOUT_QUEUE = 'visit-safety-no-checkout' as const;

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    AuditModule,
    AnalyticsModule,
    NotificationsModule,
  ],
  controllers: [VisitSafetyController],
  providers: [VisitSafetyService],
  exports: [VisitSafetyService],
})
export class VisitSafetyModule implements OnModuleInit {
  constructor(
    private readonly visitSafety: VisitSafetyService,
    private readonly queueRegistry: QueueRegistryService,
    private readonly scheduler: SchedulerOwnerService,
  ) {}

  async onModuleInit() {
    this.queueRegistry.registerProcessor(
      VISIT_SAFETY_NO_CHECKOUT_QUEUE,
      async (job) => {
        const payload = job.data as VisitSafetyNoCheckoutPayload &
          Record<string, unknown>;
        const execution = this.visitSafety.detectNoCheckouts(payload.runAt);

        await this.enqueueNoCheckoutDetection('processor');

        return createQueueProcessorResult(
          VISIT_SAFETY_NO_CHECKOUT_QUEUE,
          job,
          payload,
          'Visit safety no-checkout detection completed.',
          'completed',
          execution,
        );
      },
    );

    await this.enqueueNoCheckoutDetection('module_init');
  }

  private async enqueueNoCheckoutDetection(source: 'module_init' | 'processor') {
    const payload = createVisitSafetyNoCheckoutPayload();
    const contract = getQueueContract(VISIT_SAFETY_NO_CHECKOUT_QUEUE);

    try {
      const claim = await this.scheduler.enqueueScheduledJob({
        resource: `scheduler:${VISIT_SAFETY_NO_CHECKOUT_QUEUE}:${payload.runAt}`,
        queueName: VISIT_SAFETY_NO_CHECKOUT_QUEUE,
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
            ? 'visit_safety_no_checkout_scheduler_skipped'
            : 'visit_safety_no_checkout_scheduler_lease_held',
          source,
        );
      }
    } catch (error) {
      this.logQueueError('visit_safety_no_checkout_enqueue_failed', source, error);
    }
  }

  private logQueueSkipped(event: string, source: string) {
    console.log(
      JSON.stringify({
        service: 'lifenest-api',
        event,
        queueName: VISIT_SAFETY_NO_CHECKOUT_QUEUE,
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
        queueName: VISIT_SAFETY_NO_CHECKOUT_QUEUE,
        source,
        error: message,
      }),
    );
  }
}

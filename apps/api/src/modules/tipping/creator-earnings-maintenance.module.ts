import { Global, Module, OnModuleInit } from '@nestjs/common';
import {
  createCreatorEarningsMaintenancePayload,
  CreatorEarningsMaintenancePayload,
  getQueueContract,
  queueDelayUntil,
} from '../redis/queue-contracts';
import { createQueueProcessorResult } from '../redis/queue-processors';
import { QueueRegistryService } from '../redis/queue-registry.service';
import { RedisModule } from '../redis/redis.module';
import { SchedulerOwnerService } from '../redis/scheduler-owner.service';
import { CreatorEarningsMaintenanceService } from './creator-earnings-maintenance.service';
import { CreatorMaintenanceHealthService } from './creator-maintenance-health.service';
import {
  creatorMaintenanceReadinessRequired,
  evaluateCreatorMaintenanceReadiness,
} from './creator-maintenance-readiness';
import { TippingModule } from './tipping.module';

const CREATOR_EARNINGS_MAINTENANCE_QUEUE = 'creator-earnings-maintenance' as const;

/**
 * R4/R5 scheduler. Drives the creator-earnings maintenance tick (release due
 * earnings + reverse orphaned tip debits) on a repeating interval using the same
 * self-rescheduling BullMQ + distributed-lease pattern as the other domain ops
 * jobs (healthcare-marketplace-ops, protected-transaction-timeouts):
 *   - onModuleInit registers the processor and enqueues the first run;
 *   - the processor runs the tick, then re-enqueues the next run with a delay,
 *     so the chain perpetuates without an external cron;
 *   - SchedulerOwnerService gates enqueueing behind a distributed lease + the
 *     'scheduler' runtime role, so exactly one instance enqueues each tick even
 *     with many workers. The tick itself is idempotent, so duplicate processing
 *     is harmless regardless.
 */
@Global()
@Module({
  imports: [RedisModule, TippingModule],
  providers: [CreatorEarningsMaintenanceService, CreatorMaintenanceHealthService],
  exports: [CreatorEarningsMaintenanceService, CreatorMaintenanceHealthService],
})
export class CreatorEarningsMaintenanceModule implements OnModuleInit {
  constructor(
    private readonly maintenance: CreatorEarningsMaintenanceService,
    private readonly queueRegistry: QueueRegistryService,
    private readonly scheduler: SchedulerOwnerService,
  ) {}

  async onModuleInit() {
    const registration = this.queueRegistry.registerProcessor(
      CREATOR_EARNINGS_MAINTENANCE_QUEUE,
      async (job) => {
        const payload = job.data as CreatorEarningsMaintenancePayload &
          Record<string, unknown>;
        const execution = await this.maintenance.runMaintenance(payload.jobKind);

        // Self-reschedule the next tick before returning.
        await this.enqueueMaintenance('processor');

        return createQueueProcessorResult(
          CREATOR_EARNINGS_MAINTENANCE_QUEUE,
          job,
          payload,
          'Creator earnings maintenance tick completed.',
          'completed',
          execution,
        );
      },
    );

    await this.enqueueMaintenance('module_init');

    this.assertMaintenanceRuntimeOrFailClosed(registration);
  }

  /**
   * M-2 startup assertion. On a node that IS the maintenance runtime (worker /
   * scheduler / all role), a missing role or a failed processor registration means
   * creator earnings would be silently stranded. In production (unless explicitly
   * opted out) we throw, which rejects bootstrapDomainContext → the worker entrypoint
   * pages via emitFatalAlert and exits non-zero so the platform restarts it, instead
   * of lingering alive-but-idle. A pure api/producer node is not responsible and is
   * left untouched (it must still boot to serve traffic).
   *
   * Documented exception: this is a STRUCTURAL check (roles + processor registration).
   * Redis connectivity is intentionally NOT asserted here — it is verified
   * asynchronously by the worker's waitUntilReady() (queue-registry
   * waitForRegisteredProcessorsReady), which already fails the worker closed, and a
   * boot-time Redis blip should not hard-crash before that retry path runs.
   */
  private assertMaintenanceRuntimeOrFailClosed(registration: {
    registered: boolean;
    reason?: string;
  }) {
    const roles = this.queueRegistry.describeRuntimeRoles().roles;
    const inScope =
      roles.includes('worker') ||
      roles.includes('scheduler') ||
      roles.includes('all');

    if (!inScope) {
      // Producer/api node: not responsible for maintenance processing.
      return;
    }

    const required = creatorMaintenanceReadinessRequired();
    const snapshot = evaluateCreatorMaintenanceReadiness({
      roles,
      redisConnected: true, // structural check; Redis covered by waitUntilReady
      processorRegistered: registration.registered === true,
      observedWorkers: 0,
      required,
    });

    if (snapshot.status === 'healthy' || snapshot.status === 'skipped') {
      console.log(
        JSON.stringify({
          service: 'lifenest-api',
          event: 'creator_earnings_maintenance_runtime_asserted',
          status: snapshot.status,
          schedulerPresent: snapshot.schedulerPresent,
          workerPresent: snapshot.workerPresent,
          processorRegistered: snapshot.processorRegistered,
          required: snapshot.required,
          roles,
        }),
      );
      return;
    }

    const detail = {
      service: 'lifenest-api',
      event: 'creator_earnings_maintenance_runtime_fail_closed',
      schedulerPresent: snapshot.schedulerPresent,
      workerPresent: snapshot.workerPresent,
      processorRegistered: snapshot.processorRegistered,
      registrationReason: registration.reason,
      roles,
    };
    console.error(JSON.stringify(detail));
    throw new Error(
      `creator-earnings maintenance runtime is misconfigured and cannot run; ` +
        `refusing to start (schedulerPresent=${snapshot.schedulerPresent}, ` +
        `workerPresent=${snapshot.workerPresent}, ` +
        `processorRegistered=${snapshot.processorRegistered}). ` +
        `Set CREATOR_MAINTENANCE_READINESS_REQUIRED=false to override.`,
    );
  }

  private async enqueueMaintenance(source: 'module_init' | 'processor') {
    const payload = createCreatorEarningsMaintenancePayload();
    const contract = getQueueContract(CREATOR_EARNINGS_MAINTENANCE_QUEUE);

    try {
      const claim = await this.scheduler.enqueueScheduledJob({
        resource: `scheduler:${CREATOR_EARNINGS_MAINTENANCE_QUEUE}:${payload.jobKind}:${payload.runAt}`,
        queueName: CREATOR_EARNINGS_MAINTENANCE_QUEUE,
        jobName: contract.jobName,
        payload: payload as unknown as Record<string, unknown>,
        delayMs: queueDelayUntil(payload.runAt),
        ttlMs: Math.max(payload.cadenceMs, 30_000),
        metadata: {
          source,
          runAt: payload.runAt,
          cadenceMs: payload.cadenceMs,
          jobKind: payload.jobKind,
        },
      });

      if (!claim.enqueued) {
        // not_scheduler_role / lease_held are the EXPECTED outcomes on
        // non-scheduler nodes or when a peer already claimed this tick — the
        // chain lives on elsewhere, so these are benign skips, not failures.
        this.logQueueSkipped(
          claim.skippedReason === 'not_scheduler_role'
            ? 'creator_earnings_maintenance_scheduler_skipped'
            : 'creator_earnings_maintenance_scheduler_lease_held',
          source,
        );
      }
    } catch (error) {
      this.logQueueError('creator_earnings_maintenance_enqueue_failed', source, error);

      // GAP-1: when the self-reschedule from inside the processor fails (Redis /
      // Postgres transient), swallowing the error would let BullMQ mark the job
      // 'completed' and the self-perpetuating maintenance chain would stop
      // forever with no alert. Re-throw so BullMQ marks the job 'failed' and
      // retries it (BULLMQ_ATTEMPTS), keeping the chain alive. module_init
      // failures stay non-fatal: boot must not crash on a transient enqueue, and
      // the next processor tick (or a restart) re-arms the chain.
      if (source === 'processor') {
        throw error;
      }
    }
  }

  private logQueueSkipped(event: string, source: string) {
    console.log(
      JSON.stringify({
        service: 'lifenest-api',
        event,
        queueName: CREATOR_EARNINGS_MAINTENANCE_QUEUE,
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
        queueName: CREATOR_EARNINGS_MAINTENANCE_QUEUE,
        source,
        error: message,
      }),
    );
  }
}

import { Global, Module, OnModuleInit } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ConsultationsModule } from '../consultations/consultations.module';
import { HealthcareMarketplacePersistenceModule } from '../healthcare-marketplace/healthcare-marketplace-persistence.module';
import { MedicalModule } from '../medical/medical.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  createHealthcareMarketplaceOpsPayload,
  getQueueContract,
  HealthcareMarketplaceOpsPayload,
  queueDelayUntil,
} from '../redis/queue-contracts';
import { createQueueProcessorResult } from '../redis/queue-processors';
import { QueueRegistryService } from '../redis/queue-registry.service';
import { RedisModule } from '../redis/redis.module';
import { SchedulerOwnerService } from '../redis/scheduler-owner.service';
import { VerificationModule } from '../verification/verification.module';
import { HealthcareOperationalGovernanceService } from './healthcare-operational-governance.service';
import { HealthcarePilotOperationsService } from './healthcare-pilot-operations.service';
import { HealthcareMarketplaceOpsService } from './healthcare-marketplace-ops.service';

const HEALTHCARE_MARKETPLACE_OPS_QUEUE = 'healthcare-marketplace-ops' as const;

@Global()
@Module({
  imports: [
    AuditModule,
    ConsultationsModule,
    HealthcareMarketplacePersistenceModule,
    MedicalModule,
    NotificationsModule,
    RedisModule,
    VerificationModule,
  ],
  providers: [
    HealthcareMarketplaceOpsService,
    HealthcareOperationalGovernanceService,
    HealthcarePilotOperationsService,
  ],
  exports: [
    HealthcareMarketplaceOpsService,
    HealthcareOperationalGovernanceService,
    HealthcarePilotOperationsService,
  ],
})
export class HealthcareMarketplaceOpsModule implements OnModuleInit {
  constructor(
    private readonly ops: HealthcareMarketplaceOpsService,
    private readonly queueRegistry: QueueRegistryService,
    private readonly scheduler: SchedulerOwnerService,
  ) {}

  async onModuleInit() {
    this.queueRegistry.registerProcessor(
      HEALTHCARE_MARKETPLACE_OPS_QUEUE,
      async (job) => {
        const payload = job.data as HealthcareMarketplaceOpsPayload &
          Record<string, unknown>;
        const execution = this.runPayload(payload);

        await this.enqueueOpsSweep('processor');

        return createQueueProcessorResult(
          HEALTHCARE_MARKETPLACE_OPS_QUEUE,
          job,
          payload,
          'Healthcare marketplace operations sweep completed.',
          'completed',
          execution,
        );
      },
    );

    await this.enqueueOpsSweep('module_init');
  }

  private runPayload(payload: HealthcareMarketplaceOpsPayload) {
    switch (payload.jobKind) {
      case 'credential_expiry_reminders':
        return this.ops.runCredentialExpiryReminderJob({ now: payload.runAt });
      case 'badge_revocation_on_expiry':
        return this.ops.runBadgeRevocationOnExpiryJob({ now: payload.runAt });
      case 'stale_slot_hold_release':
        return this.ops.runStaleSlotHoldReleaseJob({ now: payload.runAt });
      case 'availability_cleanup':
        return this.ops.runAvailabilityCleanupJob({ now: payload.runAt });
      case 'full_sweep':
      default:
        return this.ops.runAllHealthcareMarketplaceOps({
          credentialExpiryReminders: { now: payload.runAt },
          badgeRevocationOnExpiry: { now: payload.runAt },
          staleSlotHoldRelease: { now: payload.runAt },
          availabilityCleanup: { now: payload.runAt },
        });
    }
  }

  private async enqueueOpsSweep(source: 'module_init' | 'processor') {
    const payload = createHealthcareMarketplaceOpsPayload();
    const contract = getQueueContract(HEALTHCARE_MARKETPLACE_OPS_QUEUE);

    try {
      const claim = await this.scheduler.enqueueScheduledJob({
        resource: `scheduler:${HEALTHCARE_MARKETPLACE_OPS_QUEUE}:${payload.jobKind}:${payload.runAt}`,
        queueName: HEALTHCARE_MARKETPLACE_OPS_QUEUE,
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
        // sweep chain lives on elsewhere, so these are benign skips, not failures.
        this.logQueueSkipped(
          claim.skippedReason === 'not_scheduler_role'
            ? 'healthcare_marketplace_ops_scheduler_skipped'
            : 'healthcare_marketplace_ops_scheduler_lease_held',
          source,
        );
      }
    } catch (error) {
      this.logQueueError('healthcare_marketplace_ops_enqueue_failed', source, error);

      // GAP-1: when the self-reschedule from inside the processor fails (Redis /
      // Postgres transient), swallowing the error would let BullMQ mark the job
      // 'completed' and the self-perpetuating sweep chain would stop forever with
      // no alert. Re-throw so BullMQ marks the job 'failed' and retries it
      // (BULLMQ_ATTEMPTS), keeping the chain alive. module_init failures stay
      // non-fatal: boot must not crash on a transient enqueue, and the next
      // processor tick (or a restart) re-arms the chain.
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
        queueName: HEALTHCARE_MARKETPLACE_OPS_QUEUE,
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
        queueName: HEALTHCARE_MARKETPLACE_OPS_QUEUE,
        source,
        error: message,
      }),
    );
  }
}

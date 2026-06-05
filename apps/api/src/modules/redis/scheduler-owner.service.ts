import { Injectable } from '@nestjs/common';
import {
  getQueueContract,
  LifeNestQueueName,
  queueJobId,
} from './queue-contracts';
import {
  type DistributedLeaseClaim,
  type DistributedLeaseService,
} from './distributed-lease.service';
import type { QueueRegistryService } from './queue-registry.service';
import { logRuntimeEvent } from '../../common/observability/runtime-logger';

export interface ScheduledJobClaimInput {
  readonly resource: string;
  readonly queueName: LifeNestQueueName;
  readonly jobName?: string;
  readonly payload: Record<string, unknown>;
  readonly delayMs?: number;
  readonly ttlMs: number;
  readonly metadata?: Record<string, unknown>;
}

export interface ScheduledJobClaimResult {
  readonly acquired: boolean;
  readonly enqueued: boolean;
  readonly lease: DistributedLeaseClaim;
  readonly jobId?: string | number;
  readonly queueJobId?: string;
  readonly skippedReason?: 'not_scheduler_role' | 'lease_held';
}

@Injectable()
export class SchedulerOwnerService {
  constructor(
    private readonly leases: DistributedLeaseService,
    private readonly queues: QueueRegistryService,
  ) {}

  async enqueueScheduledJob(
    input: ScheduledJobClaimInput,
  ): Promise<ScheduledJobClaimResult> {
    const queueJobKey = queueJobId(input.queueName, input.payload);

    if (!this.queues.canSchedule()) {
      logRuntimeEvent({
        event: 'scheduler.lease.skipped',
        service: 'lifenest-worker',
        correlation: { schedulerLeaseId: input.resource },
        metadata: {
          resource: input.resource,
          queueName: input.queueName,
          queueJobId: queueJobKey,
          ownerId: this.leases.ownerId,
          skippedReason: 'not_scheduler_role',
        },
      });
      return {
        acquired: false,
        enqueued: false,
        lease: Object.freeze({
          acquired: false,
          resource: input.resource,
          ownerId: this.leases.ownerId,
          metadata: Object.freeze({ ...(input.metadata || {}) }),
        }),
        queueJobId: queueJobKey,
        skippedReason: 'not_scheduler_role',
      };
    }

    const lease = await this.leases.acquire(input.resource, input.ttlMs, {
      queueName: input.queueName,
      queueJobId: queueJobKey,
      ...(input.metadata || {}),
    });

    if (!lease.acquired) {
      logRuntimeEvent({
        level: 'warn',
        event: 'scheduler.lease_contention',
        service: 'lifenest-worker',
        correlation: { schedulerLeaseId: input.resource },
        metadata: {
          resource: input.resource,
          queueName: input.queueName,
          queueJobId: queueJobKey,
          ownerId: this.leases.ownerId,
          holderOwnerId: lease.holderOwnerId,
          leaseUntil: lease.leaseUntil,
          skippedReason: 'lease_held',
        },
      });
      return {
        acquired: false,
        enqueued: false,
        lease,
        queueJobId: queueJobKey,
        skippedReason: 'lease_held',
      };
    }

    try {
      const job = await this.queues.enqueue(
        input.queueName,
        input.jobName || getQueueContract(input.queueName).jobName,
        input.payload,
        {
          jobId: queueJobKey,
          delayMs: input.delayMs,
        },
      );

      logRuntimeEvent({
        event: 'scheduler.lease_claimed',
        service: 'lifenest-worker',
        correlation: {
          schedulerLeaseId: input.resource,
          workerJobId: String(job.id ?? queueJobKey),
        },
        metadata: {
          resource: input.resource,
          queueName: input.queueName,
          queueJobId: queueJobKey,
          jobId: job.id,
          ownerId: this.leases.ownerId,
          leaseUntil: lease.leaseUntil,
        },
      });

      return {
        acquired: true,
        enqueued: true,
        lease,
        jobId: job.id,
        queueJobId: queueJobKey,
      };
    } catch (error) {
      await this.leases.release(input.resource).catch(() => undefined);
      throw error;
    }
  }
}

import { Injectable } from '@nestjs/common';
import { QueueRegistryService } from '../redis/queue-registry.service';
import {
  CREATOR_EARNINGS_MAINTENANCE_QUEUE_NAME,
  CreatorMaintenanceReadinessSnapshot,
  creatorMaintenanceReadinessRequired,
  evaluateCreatorMaintenanceReadiness,
} from './creator-maintenance-readiness';

/**
 * Gathers the live runtime facts (roles, Redis, processor registration, cross-node
 * worker presence) and runs them through the pure {@link evaluateCreatorMaintenanceReadiness}
 * evaluator. Used by the HTTP readiness probe so a misconfigured maintenance
 * subsystem fails closed instead of reporting a silent-green health state.
 */
@Injectable()
export class CreatorMaintenanceHealthService {
  constructor(private readonly queues: QueueRegistryService) {}

  async snapshot(): Promise<CreatorMaintenanceReadinessSnapshot> {
    const roles = this.queues.describeRuntimeRoles().roles;
    const required = creatorMaintenanceReadinessRequired();
    const redisConnected = await this.safe(() => this.queues.checkRedis(), false);
    const processorRegistered = this.queues
      .registeredProcessorNames()
      .includes(CREATOR_EARNINGS_MAINTENANCE_QUEUE_NAME);

    const inScope =
      roles.includes('worker') ||
      roles.includes('scheduler') ||
      roles.includes('all');

    // Only a pure api/producer node needs cross-node evidence — and only bother
    // querying Redis for it when Redis is actually reachable.
    let observedWorkers = 0;
    if (!inScope && redisConnected) {
      observedWorkers = await this.safe(
        () =>
          this.queues.countQueueWorkers(CREATOR_EARNINGS_MAINTENANCE_QUEUE_NAME),
        0,
      );
    }

    return evaluateCreatorMaintenanceReadiness({
      roles,
      redisConnected,
      processorRegistered,
      observedWorkers,
      required,
    });
  }

  private async safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  }
}

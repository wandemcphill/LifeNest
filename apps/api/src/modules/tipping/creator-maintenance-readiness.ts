/**
 * M-2 — creator-earnings maintenance runtime assurance.
 *
 * The creator-earnings release (R5) and tip-reconciliation (R4) sagas only run if
 * the periodic `creator-earnings-maintenance` BullMQ job is actually processed AND
 * re-scheduled. That depends on four runtime facts being simultaneously true on the
 * maintenance node:
 *
 *   1. scheduler role present  — so the self-rescheduling chain can enqueue ticks
 *   2. worker role present     — so the enqueued ticks are processed
 *   3. Redis connected         — BullMQ's transport
 *   4. processor registered    — the Worker for the queue was actually created
 *
 * If any is false in production, creator earnings can be silently stranded. This
 * module turns that invisible failure into a fail-closed, observable signal: a pure
 * evaluator used by both the readiness probe (HealthController) and the bootstrap
 * assertion (CreatorEarningsMaintenanceModule).
 *
 * This file is intentionally dependency-free (no Nest, no BullMQ) so it is trivially
 * unit-testable and safe to import from anywhere.
 */

export const CREATOR_EARNINGS_MAINTENANCE_QUEUE_NAME =
  'creator-earnings-maintenance' as const;

/** Env var that lets an operator explicitly opt OUT of fail-closed enforcement. */
export const CREATOR_MAINTENANCE_READINESS_REQUIRED_ENV =
  'CREATOR_MAINTENANCE_READINESS_REQUIRED' as const;

export type CreatorMaintenanceReadinessStatus = 'healthy' | 'unhealthy' | 'skipped';

export interface CreatorMaintenanceReadinessInput {
  /** Resolved queue runtime roles for THIS node (e.g. ['worker','scheduler']). */
  readonly roles: readonly string[];
  /** Whether Redis answered a ping. */
  readonly redisConnected: boolean;
  /** Whether THIS node registered the maintenance processor (created the Worker). */
  readonly processorRegistered: boolean;
  /**
   * Cross-node evidence: number of BullMQ workers currently attached to the
   * maintenance queue. Only consulted for nodes NOT themselves in the maintenance
   * runtime (pure `api`/producer nodes), so an API instance can still detect that
   * the worker/scheduler service is missing entirely.
   */
  readonly observedWorkers?: number;
  /** Whether fail-closed enforcement is active (production & not opted out). */
  readonly required: boolean;
}

export interface CreatorMaintenanceReadinessSnapshot {
  readonly schedulerPresent: boolean;
  readonly workerPresent: boolean;
  readonly redisConnected: boolean;
  readonly processorRegistered: boolean;
  readonly required: boolean;
  readonly status: CreatorMaintenanceReadinessStatus;
}

function hasRole(roles: readonly string[], role: string): boolean {
  return roles.includes('all') || roles.includes(role);
}

/**
 * Pure readiness evaluation. Deterministic from its inputs — this is the single
 * source of truth shared by the HTTP readiness probe and the startup assertion.
 *
 * Rules:
 *   - A node carrying any of worker/scheduler/all roles is the maintenance runtime
 *     ("in scope"): it is judged ONLY on its own local roles + processor (cross-node
 *     observation cannot mask a locally-missing role — that is the M-2 trap).
 *   - A pure api/producer node is not itself responsible; it instead proves the
 *     subsystem is alive cross-node via observedWorkers > 0. If Redis is up but no
 *     worker is attached, the maintenance subsystem is stranded → unhealthy.
 *   - When not required (non-production or explicitly disabled), status is 'skipped'
 *     so the gate never blocks dev/test, but the booleans are still reported.
 */
export function evaluateCreatorMaintenanceReadiness(
  input: CreatorMaintenanceReadinessInput,
): CreatorMaintenanceReadinessSnapshot {
  const inScope =
    hasRole(input.roles, 'worker') || hasRole(input.roles, 'scheduler');
  const crossNodeWorker = Math.max(0, input.observedWorkers ?? 0) > 0;

  const schedulerPresent = inScope
    ? hasRole(input.roles, 'scheduler')
    : crossNodeWorker;
  const workerPresent = inScope ? hasRole(input.roles, 'worker') : crossNodeWorker;
  const processorRegistered = inScope ? input.processorRegistered : crossNodeWorker;
  const redisConnected = input.redisConnected;

  const allGreen =
    schedulerPresent && workerPresent && redisConnected && processorRegistered;

  const status: CreatorMaintenanceReadinessStatus = !input.required
    ? 'skipped'
    : allGreen
      ? 'healthy'
      : 'unhealthy';

  return Object.freeze({
    schedulerPresent,
    workerPresent,
    redisConnected,
    processorRegistered,
    required: input.required,
    status,
  });
}

/**
 * Whether fail-closed enforcement is active. Explicit env override wins; otherwise
 * enforcement is on in production and off everywhere else (so unit/dev runs don't
 * trip the gate). Set CREATOR_MAINTENANCE_READINESS_REQUIRED=false to opt out even
 * in production (the documented escape hatch), or =true to force it on elsewhere.
 */
export function creatorMaintenanceReadinessRequired(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const explicit = env[CREATOR_MAINTENANCE_READINESS_REQUIRED_ENV];
  if (explicit !== undefined && explicit.trim() !== '') {
    return explicit.trim().toLowerCase() === 'true';
  }
  return (env.NODE_ENV ?? '').toLowerCase() === 'production';
}

/** The all-false snapshot used when the health service is not wired in a context. */
export function skippedCreatorMaintenanceSnapshot(
  required = false,
): CreatorMaintenanceReadinessSnapshot {
  return Object.freeze({
    schedulerPresent: false,
    workerPresent: false,
    redisConnected: false,
    processorRegistered: false,
    required,
    status: required ? 'unhealthy' : 'skipped',
  });
}

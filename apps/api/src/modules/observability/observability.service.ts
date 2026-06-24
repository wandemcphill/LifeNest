import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ModerationCaseStatus, ModerationService } from '../moderation/moderation.service';
import { PaymentService, WebhookReceipt } from '../payments/payment.service';
import { ProtectedTransactionsService } from '../protected-transactions/protected-transactions.service';
import { QueueRegistryService } from '../redis/queue-registry.service';
import { VerificationService } from '../verification/verification.service';
import { WalletService } from '../wallet/wallet.service';

type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
type IncidentStatus = 'pass' | 'fail' | 'unavailable';
type IncidentKind =
  | 'stuck_release_pending'
  | 'replay_storms'
  | 'dlq_growth'
  | 'moderation_backlog'
  | 'stale_trust_states'
  | 'scheduler_lease_contention'
  | 'wallet_drift'
  | 'webhook_replay_anomalies'
  | 'stranded_creator_earnings';

interface IncidentSnapshot {
  readonly kind: IncidentKind;
  readonly checkedAt: string;
  readonly status: IncidentStatus;
  readonly severity: IncidentSeverity;
  readonly summary: Record<string, unknown>;
  readonly evidence: ReadonlyArray<Record<string, unknown>>;
  readonly runbook: string;
}

const DEFAULT_STALE_RELEASE_PENDING_MINUTES = 15;
const DEFAULT_MODERATION_BACKLOG_MINUTES = 30;
const DEFAULT_REPLAY_STORM_DUPLICATES = 5;
const DEFAULT_STRANDED_EARNINGS_MINUTES = 30;
const STRANDED_EARNINGS_EVIDENCE_LIMIT = 20;

@Injectable()
export class ObservabilityService {
  constructor(
    @Optional() private readonly queueRegistry?: QueueRegistryService,
    @Optional() private readonly payments?: PaymentService,
    @Optional() private readonly protectedTransactions?: ProtectedTransactionsService,
    @Optional() private readonly wallet?: WalletService,
    @Optional() private readonly moderation?: ModerationService,
    @Optional() private readonly verification?: VerificationService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  coverageReport() {
    return Object.freeze({
      generatedAt: new Date().toISOString(),
      scope: 'observability_incident_operations_runtime_forensics',
      correlationIds: Object.freeze([
        'requestId',
        'webhookEventId',
        'transactionId',
        'escrowId',
        'consultationId',
        'moderationCaseId',
        'outboxEventId',
        'workerJobId',
        'schedulerLeaseId',
      ]),
      propagation: Object.freeze({
        logs: 'structured runtime logger emits critical IDs as top-level JSON fields',
        audit: 'audit metadata is enriched with extracted correlation IDs before persistence/outbox fanout',
        outbox: 'outbox payload lineage carries correlation IDs and dispatch logs include outboxEventId',
        queueProcessing: 'BullMQ enqueue, retry, completion, failure, and DLQ logs include workerJobId and payload correlation',
        reconciliation: 'payment, escrow, wallet, webhook, lease, and trust snapshots expose reconstructable IDs',
      }),
      runtimeLogs: Object.freeze([
        'startup',
        'shutdown',
        'worker_crashes',
        'retries',
        'dead_letter_queue',
        'lease_claims',
        'webhook_processing',
        'escrow_release',
        'payout_execution',
        'moderation_escalation',
        'clinical_continuity_failures',
      ]),
      incidentSnapshots: Object.freeze([
        'stuck_release_pending',
        'replay_storms',
        'dlq_growth',
        'moderation_backlog',
        'stale_trust_states',
        'scheduler_lease_contention',
        'wallet_drift',
        'webhook_replay_anomalies',
        'stranded_creator_earnings',
      ]),
    });
  }

  async collectMetrics() {
    const checkedAt = new Date().toISOString();
    const queueMetrics = await this.safeQueueMetrics();
    const outbox = await this.outboxMetrics();
    const leases = await this.schedulerLeaseMetrics();
    const receipts = this.safeWebhookReceipts();
    const paymentReports = this.payments?.listReconciliationReports() ?? [];
    const latestPaymentReport = paymentReports[0];
    const latestEscrowReport = this.protectedTransactions?.listReconciliationReports()?.[0];
    const staleEscrows = this.staleReleasePendingEscrows();
    const moderation = this.moderationBacklog();
    const trust = this.trustStateSummary();
    const wallet = this.walletDriftSummary();
    const incidents = await this.generateIncidentSnapshots();

    return Object.freeze({
      checkedAt,
      queues: queueMetrics,
      outbox,
      schedulerLeases: leases,
      webhooks: Object.freeze({
        receiptCount: receipts.length,
        statusCounts: this.countBy(receipts, (receipt) => receipt.processingStatus),
        duplicateCount: receipts.reduce((total, receipt) => total + receipt.duplicateCount, 0),
        latency: this.webhookLatency(receipts),
      }),
      reconciliation: Object.freeze({
        paymentMismatchCount: latestPaymentReport?.mismatches?.length ?? 0,
        paymentMissingProviderRecordCount: latestPaymentReport?.missingProviderRecords?.length ?? 0,
        escrowReleasedWithoutPaymentCount:
          Number((latestEscrowReport?.summary as any)?.releasedWithoutPayment?.length ?? 0),
        escrowDisputedHeldCount:
          Number((latestEscrowReport?.summary as any)?.disputedHeld?.length ?? 0),
        staleEscrowCount: staleEscrows.length,
      }),
      moderation: Object.freeze({
        backlogCount: moderation.backlog.length,
        criticalOpenCount: moderation.criticalOpenCount,
        statusCounts: moderation.statusCounts,
      }),
      trust: Object.freeze({
        suspensionCount: trust.suspensionCount,
        staleTrustStateCount: trust.stale.length,
        statusCounts: trust.statusCounts,
      }),
      wallet: Object.freeze({
        valid: wallet.valid,
        ledgerFailureCount: wallet.ledgerFailureCount,
        entryCount: wallet.entryCount,
      }),
      incidents: Object.freeze({
        severityCounts: this.incidentSeverityCounts(incidents),
        failingCount: incidents.filter((snapshot) => snapshot.status === 'fail').length,
      }),
    });
  }

  async generateIncidentSnapshots(kind?: IncidentKind): Promise<ReadonlyArray<IncidentSnapshot>> {
    const snapshots = [
      await this.stuckReleasePendingSnapshot(),
      this.replayStormSnapshot(),
      await this.dlqGrowthSnapshot(),
      this.moderationBacklogSnapshot(),
      this.staleTrustStatesSnapshot(),
      await this.schedulerLeaseContentionSnapshot(),
      this.walletDriftSnapshot(),
      this.webhookReplayAnomaliesSnapshot(),
      await this.strandedCreatorEarningsSnapshot(),
    ];

    return Object.freeze(kind ? snapshots.filter((snapshot) => snapshot.kind === kind) : snapshots);
  }

  private async stuckReleasePendingSnapshot(): Promise<IncidentSnapshot> {
    const checkedAt = new Date().toISOString();
    const stale = this.staleReleasePendingEscrows();
    return Object.freeze({
      kind: 'stuck_release_pending',
      checkedAt,
      status: stale.length > 0 ? 'fail' : 'pass',
      severity: stale.length > 0 ? 'high' : 'low',
      summary: {
        staleCount: stale.length,
        thresholdMinutes: this.positiveEnvNumber(
          'OBSERVABILITY_STALE_RELEASE_PENDING_MINUTES',
          DEFAULT_STALE_RELEASE_PENDING_MINUTES,
        ),
      },
      evidence: stale,
      runbook: 'docs/OPS_RUNBOOKS.md#stuck-release-pending-and-worker-crash-recovery',
    });
  }

  /**
   * Chain-liveness watchdog for the R4/R5 creator-earnings maintenance tick.
   * `/api/ready` proves a worker is ATTACHED to the maintenance queue, not that
   * the self-rescheduling tick is actually FIRING. If the chain dead-letters
   * between restarts, earnings strand in pending/releasing past their hold with a
   * silent-green health state. This detector surfaces that symptom directly:
   * entries whose hold elapsed more than the threshold ago but were never
   * released. A failing snapshot means the maintenance chain (or its money path)
   * has stalled and creator funds are not being paid out.
   */
  private async strandedCreatorEarningsSnapshot(): Promise<IncidentSnapshot> {
    const checkedAt = new Date().toISOString();
    const thresholdMinutes = this.positiveEnvNumber(
      'OBSERVABILITY_STRANDED_EARNINGS_MINUTES',
      DEFAULT_STRANDED_EARNINGS_MINUTES,
    );
    const model = (this.prisma as any)?.creatorEarningsEntry;
    if (!model?.findMany || !model?.count) {
      return Object.freeze({
        kind: 'stranded_creator_earnings',
        checkedAt,
        status: 'unavailable',
        severity: 'low',
        summary: { thresholdMinutes, reason: 'creator_earnings_store_unavailable' },
        evidence: Object.freeze([]),
        runbook: 'docs/OPS_RUNBOOKS.md#stranded-creator-earnings-and-maintenance-chain-stall',
      });
    }

    const cutoff = new Date(Date.now() - thresholdMinutes * 60_000);
    const where = {
      status: { in: ['pending', 'releasing'] },
      holdUntil: { lte: cutoff },
    };

    try {
      const [strandedCount, rows] = await Promise.all([
        model.count({ where }),
        model.findMany({
          where,
          orderBy: { holdUntil: 'asc' },
          take: STRANDED_EARNINGS_EVIDENCE_LIMIT,
        }),
      ]);

      const evidence = Object.freeze(
        (rows ?? []).map((row: any) =>
          Object.freeze({
            earningsId: row.id,
            tipId: row.tipId,
            recipientId: row.recipientId,
            recipientType: row.recipientType,
            status: row.status,
            creatorAmount: this.numberFrom(row.creatorAmount),
            currency: row.currency,
            holdUntil: this.isoString(row.holdUntil),
            releaseAttempts: Number(row.releaseAttempts ?? 0),
            releaseLeaseOwner: row.releaseLeaseOwner ?? undefined,
            releaseLeaseUntil: this.isoString(row.releaseLeaseUntil),
          }),
        ),
      );

      const failing = strandedCount > 0;
      return Object.freeze({
        kind: 'stranded_creator_earnings',
        checkedAt,
        status: failing ? 'fail' : 'pass',
        severity: failing ? 'high' : 'low',
        summary: { strandedCount, thresholdMinutes, sampled: evidence.length },
        evidence,
        runbook: 'docs/OPS_RUNBOOKS.md#stranded-creator-earnings-and-maintenance-chain-stall',
      });
    } catch (error) {
      return Object.freeze({
        kind: 'stranded_creator_earnings',
        checkedAt,
        status: 'unavailable',
        severity: 'low',
        summary: {
          thresholdMinutes,
          error: error instanceof Error ? error.message : String(error),
        },
        evidence: Object.freeze([]),
        runbook: 'docs/OPS_RUNBOOKS.md#stranded-creator-earnings-and-maintenance-chain-stall',
      });
    }
  }

  private replayStormSnapshot(): IncidentSnapshot {
    const checkedAt = new Date().toISOString();
    const threshold = this.positiveEnvNumber(
      'OBSERVABILITY_REPLAY_STORM_DUPLICATE_THRESHOLD',
      DEFAULT_REPLAY_STORM_DUPLICATES,
    );
    const offenders = this.safeWebhookReceipts()
      .filter((receipt) => receipt.duplicateCount >= threshold)
      .map((receipt) => this.webhookEvidence(receipt));

    return Object.freeze({
      kind: 'replay_storms',
      checkedAt,
      status: offenders.length > 0 ? 'fail' : 'pass',
      severity: offenders.length > 0 ? 'high' : 'low',
      summary: { duplicateThreshold: threshold, replayStormCount: offenders.length },
      evidence: offenders,
      runbook: 'docs/OPS_RUNBOOKS.md#webhook-replay-recovery',
    });
  }

  private async dlqGrowthSnapshot(): Promise<IncidentSnapshot> {
    const checkedAt = new Date().toISOString();
    const queueMetrics = await this.safeQueueMetrics();
    const totals = (queueMetrics as any).totals || {};
    const dlqCount =
      Number(totals.dlqWaiting || 0) +
      Number(totals.dlqFailed || 0) +
      Number(totals.dlqCompleted || 0);

    if ((queueMetrics as any).available === false) {
      return Object.freeze({
        kind: 'dlq_growth',
        checkedAt,
        status: 'unavailable',
        severity: 'high',
        summary: { reason: (queueMetrics as any).error || 'queue_metrics_unavailable' },
        evidence: [],
        runbook: 'docs/OPS_RUNBOOKS.md#redis-outage-recovery',
      });
    }

    return Object.freeze({
      kind: 'dlq_growth',
      checkedAt,
      status: dlqCount > 0 ? 'fail' : 'pass',
      severity: dlqCount > 0 ? 'high' : 'low',
      summary: { dlqCount, totals },
      evidence: ((queueMetrics as any).queues || []).filter((queue: any) => {
        const dead = queue.deadLetter || {};
        return Number(dead.waiting || 0) + Number(dead.failed || 0) + Number(dead.completed || 0) > 0;
      }),
      runbook: 'docs/OPS_RUNBOOKS.md#worker-crash-recovery',
    });
  }

  private moderationBacklogSnapshot(): IncidentSnapshot {
    const checkedAt = new Date().toISOString();
    const backlog = this.moderationBacklog();
    const failing = backlog.backlog.length > 0 || backlog.criticalOpenCount > 0;

    return Object.freeze({
      kind: 'moderation_backlog',
      checkedAt,
      status: failing ? 'fail' : 'pass',
      severity: backlog.criticalOpenCount > 0 ? 'critical' : failing ? 'medium' : 'low',
      summary: {
        backlogCount: backlog.backlog.length,
        criticalOpenCount: backlog.criticalOpenCount,
        thresholdMinutes: this.positiveEnvNumber(
          'OBSERVABILITY_MODERATION_BACKLOG_MINUTES',
          DEFAULT_MODERATION_BACKLOG_MINUTES,
        ),
        statusCounts: backlog.statusCounts,
      },
      evidence: backlog.backlog,
      runbook: 'docs/OPS_RUNBOOKS.md#moderation-emergency-response',
    });
  }

  private staleTrustStatesSnapshot(): IncidentSnapshot {
    const checkedAt = new Date().toISOString();
    const trust = this.trustStateSummary();

    return Object.freeze({
      kind: 'stale_trust_states',
      checkedAt,
      status: trust.stale.length > 0 ? 'fail' : 'pass',
      severity: trust.stale.length > 0 ? 'high' : 'low',
      summary: {
        staleTrustStateCount: trust.stale.length,
        suspensionCount: trust.suspensionCount,
        statusCounts: trust.statusCounts,
      },
      evidence: trust.stale,
      runbook: 'docs/OPS_RUNBOOKS.md#healthcare-trust-freeze',
    });
  }

  private async schedulerLeaseContentionSnapshot(): Promise<IncidentSnapshot> {
    const checkedAt = new Date().toISOString();
    const leases = await this.schedulerLeaseMetrics();
    const expiredCount = Number((leases as any).expiredCount || 0);

    if ((leases as any).available === false) {
      return Object.freeze({
        kind: 'scheduler_lease_contention',
        checkedAt,
        status: 'unavailable',
        severity: 'high',
        summary: { reason: (leases as any).error || 'scheduler_lease_metrics_unavailable' },
        evidence: [],
        runbook: 'docs/OPS_RUNBOOKS.md#redis-outage-recovery',
      });
    }

    return Object.freeze({
      kind: 'scheduler_lease_contention',
      checkedAt,
      status: expiredCount > 0 ? 'fail' : 'pass',
      severity: expiredCount > 0 ? 'medium' : 'low',
      summary: {
        activeCount: Number((leases as any).activeCount || 0),
        expiredCount,
        leaseCount: Number((leases as any).leaseCount || 0),
      },
      evidence: ((leases as any).leases || []).filter((lease: any) => lease.expired),
      runbook: 'docs/OPS_RUNBOOKS.md#redis-outage-recovery',
    });
  }

  private walletDriftSnapshot(): IncidentSnapshot {
    const checkedAt = new Date().toISOString();
    const wallet = this.walletDriftSummary();

    return Object.freeze({
      kind: 'wallet_drift',
      checkedAt,
      status: wallet.valid ? 'pass' : 'fail',
      severity: wallet.valid ? 'low' : 'critical',
      summary: {
        valid: wallet.valid,
        ledgerFailureCount: wallet.ledgerFailureCount,
        entryCount: wallet.entryCount,
      },
      evidence: wallet.failures.map((failure) => ({ failure })),
      runbook: 'docs/OPS_RUNBOOKS.md#payment-mismatch-recovery',
    });
  }

  private webhookReplayAnomaliesSnapshot(): IncidentSnapshot {
    const checkedAt = new Date().toISOString();
    const now = Date.now();
    const receipts = this.safeWebhookReceipts();
    const anomalies = receipts
      .filter((receipt) => {
        const leaseExpired =
          receipt.processingStatus === 'processing' &&
          receipt.leaseUntil &&
          Date.parse(receipt.leaseUntil) <= now;
        return (
          leaseExpired ||
          receipt.processingStatus === 'failed' ||
          receipt.processingStatus === 'retryable'
        );
      })
      .map((receipt) => this.webhookEvidence(receipt));

    return Object.freeze({
      kind: 'webhook_replay_anomalies',
      checkedAt,
      status: anomalies.length > 0 ? 'fail' : 'pass',
      severity: anomalies.length > 0 ? 'high' : 'low',
      summary: { anomalyCount: anomalies.length },
      evidence: anomalies,
      runbook: 'docs/OPS_RUNBOOKS.md#webhook-replay-recovery',
    });
  }

  private safeWebhookReceipts(): ReadonlyArray<WebhookReceipt> {
    try {
      return this.payments?.listWebhookReceipts() ?? [];
    } catch {
      return [];
    }
  }

  private async safeQueueMetrics() {
    try {
      if (!this.queueRegistry) {
        return Object.freeze({ available: false, error: 'queue_registry_unavailable' });
      }
      const metrics = await this.queueRegistry.collectQueueMetrics();
      return Object.freeze({ available: true, ...metrics });
    } catch (error) {
      return Object.freeze({
        available: false,
        checkedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async outboxMetrics() {
    const model = (this.prisma as any)?.operationalOutboxEvent;
    if (!model?.count) {
      return Object.freeze({ available: false, error: 'operational_outbox_delegate_unavailable' });
    }

    try {
      const statuses = ['pending', 'processing', 'processed', 'failed'];
      const counts = Object.fromEntries(
        await Promise.all(
          statuses.map(async (status) => [status, await model.count({ where: { status } })]),
        ),
      );
      return Object.freeze({ available: true, counts });
    } catch (error) {
      return Object.freeze({
        available: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async schedulerLeaseMetrics() {
    const model = (this.prisma as any)?.distributedLease;
    if (!model?.findMany) {
      return Object.freeze({ available: false, error: 'distributed_lease_delegate_unavailable' });
    }

    try {
      const now = Date.now();
      const rows = await model.findMany({
        orderBy: { leaseUntil: 'asc' },
        take: 100,
      });
      const leases = (Array.isArray(rows) ? rows : []).map((row) => {
        const leaseUntil = this.isoString(row.leaseUntil);
        const expired = leaseUntil ? Date.parse(leaseUntil) <= now : true;
        return Object.freeze({
          resource: String(row.resource || ''),
          ownerId: String(row.ownerId || ''),
          leaseUntil,
          expired,
          metadata: row.metadata || undefined,
        });
      });

      return Object.freeze({
        available: true,
        checkedAt: new Date().toISOString(),
        leaseCount: leases.length,
        activeCount: leases.filter((lease) => !lease.expired).length,
        expiredCount: leases.filter((lease) => lease.expired).length,
        leases: Object.freeze(leases),
      });
    } catch (error) {
      return Object.freeze({
        available: false,
        checkedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private staleReleasePendingEscrows() {
    const thresholdMinutes = this.positiveEnvNumber(
      'OBSERVABILITY_STALE_RELEASE_PENDING_MINUTES',
      DEFAULT_STALE_RELEASE_PENDING_MINUTES,
    );
    const cutoff = Date.now() - thresholdMinutes * 60_000;

    return Object.freeze(
      (this.protectedTransactions?.listTransactions({ status: 'release_pending' }) ?? [])
        .filter((escrow) => Date.parse(escrow.updatedAt) <= cutoff)
        .map((escrow) =>
          Object.freeze({
            escrowId: escrow.id,
            status: escrow.status,
            updatedAt: escrow.updatedAt,
            paymentReference: escrow.paymentReference,
            protectedReference: escrow.protectedReference,
            principalAmount: escrow.principalAmount,
            escrowFeeAmount: escrow.escrowFeeAmount,
          }),
        ),
    );
  }

  private moderationBacklog() {
    const thresholdMinutes = this.positiveEnvNumber(
      'OBSERVABILITY_MODERATION_BACKLOG_MINUTES',
      DEFAULT_MODERATION_BACKLOG_MINUTES,
    );
    const cutoff = Date.now() - thresholdMinutes * 60_000;
    const cases = this.moderation?.listCases() ?? [];
    const activeStatuses: ModerationCaseStatus[] = [
      'open',
      'in_review',
      'escalated',
      'crisis_escalated',
      'medical_escalated',
    ];
    const backlog = cases
      .filter((caseRecord) => activeStatuses.includes(caseRecord.status))
      .filter(
        (caseRecord) =>
          Date.parse(caseRecord.createdAt) <= cutoff ||
          caseRecord.status === 'crisis_escalated' ||
          caseRecord.status === 'medical_escalated',
      )
      .map((caseRecord) =>
        Object.freeze({
          moderationCaseId: caseRecord.id,
          status: caseRecord.status,
          severity: caseRecord.severity,
          escalationStatus: caseRecord.escalationStatus,
          createdAt: caseRecord.createdAt,
          updatedAt: caseRecord.updatedAt,
          version: caseRecord.version,
        }),
      );

    return Object.freeze({
      backlog: Object.freeze(backlog),
      criticalOpenCount: cases.filter(
        (caseRecord) =>
          activeStatuses.includes(caseRecord.status) && caseRecord.severity === 'critical',
      ).length,
      statusCounts: this.countBy(cases, (caseRecord) => caseRecord.status),
    });
  }

  private trustStateSummary() {
    const now = Date.now();
    const records = this.verification?.listVerifications() ?? [];
    const stale = records
      .filter((record) => {
        const hasTrustBadge = Boolean(record.trustBadge);
        const expired =
          record.expiresAt && Date.parse(record.expiresAt) > 0 && Date.parse(record.expiresAt) <= now;
        return (record.status !== 'approved' && hasTrustBadge) || Boolean(expired);
      })
      .map((record) =>
        Object.freeze({
          verificationId: record.id,
          subjectType: record.subjectType,
          subjectId: record.subjectId,
          status: record.status,
          expiresAt: record.expiresAt,
          trustBadgeType: record.trustBadge?.type,
        }),
      );

    return Object.freeze({
      stale: Object.freeze(stale),
      suspensionCount: records.filter((record) =>
        ['suspended', 'revoked', 'expired', 'rejected'].includes(String(record.status)),
      ).length,
      statusCounts: this.countBy(records, (record) => String(record.status)),
    });
  }

  private walletDriftSummary() {
    try {
      const integrity = this.wallet?.verifyLedgerIntegrity();
      return Object.freeze({
        valid: integrity?.valid ?? false,
        entryCount: integrity?.entryCount ?? 0,
        ledgerFailureCount: integrity?.failures?.length ?? 0,
        failures: Object.freeze([...(integrity?.failures ?? [])]),
      });
    } catch (error) {
      return Object.freeze({
        valid: false,
        entryCount: 0,
        ledgerFailureCount: 1,
        failures: Object.freeze([error instanceof Error ? error.message : String(error)]),
      });
    }
  }

  private webhookLatency(receipts: ReadonlyArray<WebhookReceipt>) {
    const latencies = receipts
      .map((receipt) => {
        if (!receipt.appliedAt) {
          return undefined;
        }
        const started = Date.parse(receipt.receivedAt);
        const ended = Date.parse(receipt.appliedAt);
        return Number.isFinite(started) && Number.isFinite(ended) ? Math.max(0, ended - started) : undefined;
      })
      .filter((value): value is number => value !== undefined)
      .sort((left, right) => left - right);

    return Object.freeze({
      sampleCount: latencies.length,
      averageMs:
        latencies.length > 0
          ? Math.round(latencies.reduce((total, value) => total + value, 0) / latencies.length)
          : 0,
      p95Ms: latencies.length > 0 ? latencies[Math.floor((latencies.length - 1) * 0.95)] : 0,
      maxMs: latencies.length > 0 ? latencies[latencies.length - 1] : 0,
    });
  }

  private webhookEvidence(receipt: WebhookReceipt) {
    return Object.freeze({
      webhookEventId: receipt.eventId,
      key: receipt.key,
      provider: receipt.provider,
      processingStatus: receipt.processingStatus,
      transactionId: receipt.transactionReference,
      receivedCount: receipt.receivedCount,
      duplicateCount: receipt.duplicateCount,
      processingAttempts: receipt.processingAttempts,
      lastReceivedAt: receipt.lastReceivedAt,
      leaseUntil: receipt.leaseUntil,
      lastError: receipt.lastError,
    });
  }

  private incidentSeverityCounts(snapshots: ReadonlyArray<IncidentSnapshot>) {
    return Object.freeze({
      low: snapshots.filter((snapshot) => snapshot.severity === 'low').length,
      medium: snapshots.filter((snapshot) => snapshot.severity === 'medium').length,
      high: snapshots.filter((snapshot) => snapshot.severity === 'high').length,
      critical: snapshots.filter((snapshot) => snapshot.severity === 'critical').length,
    });
  }

  private countBy<T>(items: ReadonlyArray<T>, selector: (item: T) => string | undefined) {
    return Object.freeze(
      items.reduce<Record<string, number>>((counts, item) => {
        const key = selector(item) || 'unknown';
        counts[key] = (counts[key] || 0) + 1;
        return counts;
      }, {}),
    );
  }

  private positiveEnvNumber(name: string, fallback: number) {
    const value = Number(process.env[name]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  }

  private isoString(value: unknown): string | undefined {
    if (!value) {
      return undefined;
    }
    if (value instanceof Date) {
      return value.toISOString();
    }
    const date = new Date(String(value));
    return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
  }

  private numberFrom(value: unknown): number {
    if (value == null) {
      return 0;
    }
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
}

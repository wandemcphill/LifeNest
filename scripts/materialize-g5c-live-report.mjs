import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Socket } from 'node:net';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const artifactRoot = resolve(root, 'artifacts/turbulence/live-certification');
const reportPath = resolve(artifactRoot, 'g5c-live-current.json');
const docsPath = resolve(root, 'docs/THREAD_G5C_LIVE_CERTIFICATION_REPORT.md');

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(path, payload) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(payload, null, 2)}\n`);
}

function commandExists(command) {
  const probe = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [command], {
    stdio: 'ignore',
  });
  return probe.status === 0;
}

function tcpProbe(host, port, timeoutMs = 500) {
  return new Promise((resolveProbe) => {
    const socket = new Socket();
    let settled = false;
    const finish = (status) => {
      if (settled) {
        return;
      }
      settled = true;
      socket.destroy();
      resolveProbe(status);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish('open'));
    socket.once('timeout', () => finish('timeout'));
    socket.once('error', () => finish('closed'));
    socket.connect(port, host);
  });
}

function resultById(report, id) {
  return report.results.find((result) => result.id === id);
}

function drillStatus(results) {
  if (results.some((result) => result?.status === 'failed')) {
    return 'failed';
  }
  if (results.some((result) => result?.status === 'blocked') || results.some((result) => !result)) {
    return 'blocked';
  }
  if (results.length > 0 && results.every((result) => result?.status === 'passed')) {
    return 'passed';
  }
  return 'blocked';
}

function makeDrillReport({ report, name, requiredOutput, scenarioIds, requiredLiveActions, additionalBlockedReason }) {
  const results = scenarioIds.map((id) => resultById(report, id)).filter(Boolean);
  const missingScenarioIds = scenarioIds.filter((id) => !resultById(report, id));
  const status = drillStatus([...results, ...missingScenarioIds.map(() => undefined)]);
  const blockedReasons = [
    ...results
      .filter((result) => result.status === 'blocked')
      .map((result) => ({
        scenarioId: result.id,
        reason: result.error,
        details: result.details || {},
      })),
    ...missingScenarioIds.map((scenarioId) => ({
      scenarioId,
      reason: 'No live scenario artifact was produced for this G5-C drill.',
      details: { requiredOutput },
    })),
  ];
  if (additionalBlockedReason) {
    blockedReasons.push(additionalBlockedReason);
  }

  return {
    reportType: requiredOutput.replace(/\.json$/, ''),
    drill: name,
    status,
    certified: status === 'passed',
    runId: report.runId,
    generatedAt: new Date().toISOString(),
    sourceReport: reportPath,
    requiredLiveActions,
    evidence: results.map((result) => ({
      scenarioId: result.id,
      title: result.title,
      status: result.status,
      durationMs: result.durationMs,
      error: result.error,
      details: result.details || {},
      scenarioArtifact: resolve(artifactRoot, report.runId, 'scenarios', `${result.id}.json`),
    })),
    blockedReasons,
    reproductionPath: [
      'From repository root, run npm run certify:g5b:config to validate compose control plane.',
      'Run npm run certify:g5b:up to launch the disposable topology, or expose equivalent live endpoints.',
      'Run node scripts/run-production-turbulence-certification.mjs --mutate-infra with the G5-C endpoint URLs and restart controls.',
      `Review ${requiredOutput} and ${reportPath}.`,
    ],
    operationalRiskLevel: status === 'passed' ? 'low_for_this_drill' : 'critical_certification_blocker',
    correctiveActions:
      status === 'passed'
        ? []
        : [
            'Expose real Redis, Postgres, API, worker, and scheduler endpoints to this certification runner.',
            'Provide a restart/crash control plane: Docker CLI, Kubernetes access, or safe custom restart commands.',
            'Rerun the drill until all required live scenarios pass with no blocked checks.',
          ],
  };
}

function mdTable(rows, headers) {
  const headerLine = `| ${headers.join(' |')} |`;
  const divider = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => `| ${headers.map((header) => String(row[header] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`);
  return [headerLine, divider, ...body].join('\n');
}

async function main() {
  if (!existsSync(reportPath)) {
    throw new Error(`Missing source report: ${reportPath}`);
  }

  const report = readJson(reportPath);
  mkdirSync(artifactRoot, { recursive: true });

  const ports = [
    ['postgres', 55432],
    ['redis', 56379],
    ['api-a', 3401],
    ['api-b', 3402],
    ['worker-a', 3501],
    ['worker-b', 3502],
    ['scheduler', 3503],
  ];
  const portStatuses = {};
  for (const [name, port] of ports) {
    portStatuses[name] = {
      host: '127.0.0.1',
      port,
      status: await tcpProbe('127.0.0.1', port),
    };
  }

  const dockerProbe = spawnSync('docker', ['--version'], { cwd: root, encoding: 'utf8' });
  const wslProbe = spawnSync('wsl.exe', ['-l', '-v'], { cwd: root, encoding: 'utf8' });
  const environmentProbe = {
    generatedAt: new Date().toISOString(),
    dockerAvailable: commandExists('docker'),
    dockerVersionStatus: dockerProbe.status,
    dockerVersionStdout: dockerProbe.stdout,
    dockerVersionStderr: dockerProbe.stderr,
    wslStatus: wslProbe.status,
    wslStdout: wslProbe.stdout,
    wslStderr: wslProbe.stderr,
    declaredCertificationPorts: portStatuses,
    topologyReachable: Object.values(portStatuses).every((probe) => probe.status === 'open'),
  };
  writeJson(resolve(artifactRoot, 'environment-probe.json'), environmentProbe);

  const drillDefinitions = [
    {
      name: 'Redis Restart Turbulence',
      requiredOutput: 'redis-restart-report.json',
      scenarioIds: ['redis-connectivity', 'bullmq-multi-worker', 'redis-restart', 'redis-interruption'],
      requiredLiveActions: ['stop Redis during active queue processing', 'restart Redis', 'verify queue replay recovery'],
    },
    {
      name: 'Worker Crash Turbulence',
      requiredOutput: 'worker-crash-report.json',
      scenarioIds: ['worker-crash-recovery', 'worker-a-restart-readiness', 'postgres-outbox-claim-race'],
      requiredLiveActions: ['kill workers during webhook settlement', 'kill workers during outbox dispatch', 'verify idempotent replay'],
    },
    {
      name: 'API Crash Turbulence',
      requiredOutput: 'api-crash-report.json',
      scenarioIds: ['api-readiness', 'api-a-restart-readiness', 'api-webhook-storm'],
      requiredLiveActions: ['crash APIs during webhook claim ownership', 'verify resumable API recovery'],
    },
    {
      name: 'Scheduler Contention',
      requiredOutput: 'scheduler-contention-report.json',
      scenarioIds: ['postgres-lease-contention', 'scheduler-restart-readiness'],
      requiredLiveActions: ['run multiple schedulers', 'force lease expiration', 'verify deterministic takeover'],
    },
    {
      name: 'Webhook Replay Storm',
      requiredOutput: 'webhook-storm-report.json',
      scenarioIds: ['postgres-webhook-storm', 'api-webhook-storm'],
      requiredLiveActions: ['replay duplicate events', 'replay reordered events', 'replay stale refunds after paid'],
    },
    {
      name: 'Discovery and Trust Turbulence',
      requiredOutput: 'trust-turbulence-report.json',
      scenarioIds: ['distributed-topology-readiness', 'correlation-lineage-source-audit'],
      requiredLiveActions: ['suspend providers', 'revoke pharmacies', 'invalidate discovery visibility under restart/replay'],
      additionalBlockedReason: {
        scenarioId: 'g5c-trust-specific-live-drill',
        reason:
          'The live topology was unreachable, so provider suspension, pharmacy revocation, stale badge suppression, and trust review replay could not be executed.',
        details: { requiredOutput: 'trust-turbulence-report.json' },
      },
    },
    {
      name: 'Clinical Continuity Recovery',
      requiredOutput: 'clinical-continuity-report.json',
      scenarioIds: ['distributed-topology-readiness', 'correlation-lineage-source-audit'],
      requiredLiveActions: ['crash during consultation persistence', 'crash during attachment lifecycle changes', 'verify no orphaned clinical state'],
      additionalBlockedReason: {
        scenarioId: 'g5c-clinical-specific-live-drill',
        reason:
          'The live topology was unreachable, so consultation, lab, prescription, and attachment continuity crash drills could not be executed.',
        details: { requiredOutput: 'clinical-continuity-report.json' },
      },
    },
    {
      name: 'Reconciliation Verification',
      requiredOutput: 'reconciliation-report.json',
      scenarioIds: ['postgres-reconciliation-readback', 'postgres-webhook-storm', 'postgres-outbox-claim-race'],
      requiredLiveActions: ['verify webhook inbox', 'verify wallet ledger', 'verify escrow/payout/audit/outbox lineage'],
    },
  ];

  const drillReports = drillDefinitions.map((definition) =>
    makeDrillReport({
      report,
      ...definition,
    }),
  );

  for (const drillReport of drillReports) {
    writeJson(resolve(artifactRoot, `${drillReport.reportType}.json`), drillReport);
  }

  const matrix = drillReports.map((drillReport) => ({
    Drill: drillReport.drill,
    Status: drillReport.status.toUpperCase(),
    Certified: drillReport.certified ? 'yes' : 'no',
    Output: `${drillReport.reportType}.json`,
  }));
  const blockedMatrix = drillReports
    .filter((drillReport) => drillReport.status !== 'passed')
    .map((drillReport) => ({
      Drill: drillReport.drill,
      Blocker: drillReport.blockedReasons.map((reason) => `${reason.scenarioId}: ${reason.reason}`).join('<br>'),
      Risk: drillReport.operationalRiskLevel,
    }));

  const certified = report.summary?.certified === true && drillReports.every((drillReport) => drillReport.certified);
  const doc = `# THREAD G5-C Live Certification Report

Generated: ${new Date().toISOString()}

Source report: \`${reportPath}\`

Run id: \`${report.runId}\`

## Certification Decision

**NOT CERTIFIED.**

This G5-C execution did not prove live distributed survivability. The declared certification topology was not reachable from this runner, and the restart/crash control plane was unavailable.

## Environment Probe

- Docker CLI available: ${environmentProbe.dockerAvailable ? 'yes' : 'no'}
- WSL status: ${environmentProbe.wslStatus === 0 ? 'available' : 'no installed distro or unavailable'}
- Declared topology reachable: ${environmentProbe.topologyReachable ? 'yes' : 'no'}
- Redis: ${portStatuses.redis.status} at 127.0.0.1:56379
- Postgres: ${portStatuses.postgres.status} at 127.0.0.1:55432
- API A/B: ${portStatuses['api-a'].status}, ${portStatuses['api-b'].status}
- Worker A/B: ${portStatuses['worker-a'].status}, ${portStatuses['worker-b'].status}
- Scheduler: ${portStatuses.scheduler.status}

## Pass/Fail Matrix

${mdTable(matrix, ['Drill', 'Status', 'Certified', 'Output'])}

## Blocked Matrix

${mdTable(blockedMatrix, ['Drill', 'Blocker', 'Risk'])}

## Launch Readiness Assessment

LifeNest is **not ready for launch based on G5-C**. Blocked checks are not passes. No claim can be made that the system survives Redis instability, webhook storms, replay storms, worker crashes, API crashes, scheduler contention, trust invalidation races, clinical continuity crashes, or reconciliation turbulence from this run.

## Pilot Boundary Recommendation

No production or clinical/payment pilot boundary is safe from this evidence. A pilot can be considered only after the same G5-C suite runs against real Redis, Postgres, 2+ APIs, 2+ workers, scheduler, live BullMQ, and real migrations, with every drill passing and no blocked checks.

## Unresolved Production Risks

- Redis queue survivability was not exercised.
- Worker crash idempotency was not exercised against live payment/trust/clinical paths.
- API crash recovery was not exercised.
- Scheduler lease takeover was not exercised.
- Webhook replay monotonicity was not exercised through live API processes.
- Trust invalidation and stale visibility suppression were not exercised.
- Clinical continuity recovery was not exercised.
- Financial reconciliation across inbox, ledger, escrow, payout, audit, and outbox lineage was not exercised.

## Required Corrective Actions

1. Make the certification topology reachable from this runner or provide the correct endpoint URLs.
2. Install/provide a restart and crash control plane: Docker, Kubernetes, or safe explicit restart/kill commands.
3. Rerun G5-C with \`--mutate-infra\` against live Redis/Postgres/API/worker/scheduler processes.
4. Treat any blocked or failed drill as a release blocker.

Final certified value: \`${certified}\`
`;

  mkdirSync(dirname(docsPath), { recursive: true });
  writeFileSync(docsPath, doc);
  console.log(`Wrote G5-C drill reports to ${artifactRoot}`);
  console.log(`Wrote ${docsPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

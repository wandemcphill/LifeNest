import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useAdminAuth } from '../../modules/auth/admin-auth';
import {
  fetchObservabilityCoverage,
  fetchObservabilityIncidents,
  fetchObservabilityMetrics,
  type ObservabilityCoverage,
  type ObservabilityIncidentSnapshot,
  type ObservabilityMetrics,
} from '../../modules/observability/observability.api';

type ObservabilityLoadStatus = 'loading' | 'ready' | 'error';
type ObservabilitySourceState = 'live' | 'error';

type ObservabilitySource = {
  name: string;
  state: ObservabilitySourceState;
  detail: string;
};

type ObservabilityReadState = {
  status: ObservabilityLoadStatus;
  metrics?: ObservabilityMetrics;
  incidents: ObservabilityIncidentSnapshot[];
  coverage?: ObservabilityCoverage;
  loadedAt?: string;
  message?: string;
  sources: ObservabilitySource[];
};

type MetricCard = {
  label: string;
  value: string;
  detail: string;
  tone: 'ok' | 'warn' | 'danger' | 'neutral';
};

const initialReadState: ObservabilityReadState = {
  status: 'loading',
  incidents: [],
  message: 'Loading ops observability reads...',
  sources: [],
};

export default function ObservabilityDashboard() {
  const { authorizedRequest } = useAdminAuth();
  const [readState, setReadState] = useState<ObservabilityReadState>(initialReadState);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setReadState((current) => ({
        ...current,
        status: 'loading',
        message: 'Loading ops observability reads...',
        sources: [],
      }));

      const [metricsRead, incidentsRead, coverageRead] = await Promise.all([
        readObservabilitySource(
          'Metrics',
          () =>
            authorizedRequest((token) =>
              fetchObservabilityMetrics({ accessToken: token, signal }),
            ),
          metricsSourceDetail,
        ),
        readObservabilitySource(
          'Incidents',
          () =>
            authorizedRequest((token) =>
              fetchObservabilityIncidents({ accessToken: token, signal }),
            ),
          (incidents) => `${incidents.length} incident snapshots`,
        ),
        readObservabilitySource(
          'Coverage',
          () =>
            authorizedRequest((token) =>
              fetchObservabilityCoverage({ accessToken: token, signal }),
            ),
          coverageSourceDetail,
        ),
      ]);

      if (signal?.aborted) {
        return;
      }

      const sources = [metricsRead.source, incidentsRead.source, coverageRead.source];
      const hasLiveSource = sources.some((source) => source.state === 'live');

      setReadState({
        status: hasLiveSource ? 'ready' : 'error',
        metrics: metricsRead.data,
        incidents: incidentsRead.data ?? [],
        coverage: coverageRead.data,
        loadedAt: new Date().toISOString(),
        message: hasLiveSource ? undefined : 'All ops observability reads failed.',
        sources,
      });
    },
    [authorizedRequest],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);

    return () => controller.abort();
  }, [load]);

  const metricCards = useMemo(
    () => (readState.metrics ? buildMetricCards(readState.metrics) : []),
    [readState.metrics],
  );

  return (
    <main
      style={{
        minHeight: '100vh',
        padding: 32,
        background: '#F6F7F4',
        color: '#1F2923',
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 20,
          marginBottom: 18,
        }}
      >
        <div style={{ minWidth: 0, maxWidth: 760 }}>
          <p style={eyebrowStyle}>Ops observability</p>
          <h1 style={{ margin: 0, color: '#17211B', fontSize: 32, lineHeight: 1.15 }}>
            Launch Readiness
          </h1>
          <p style={{ margin: '10px 0 0', color: '#5D665F', fontSize: 15, lineHeight: 1.5 }}>
            Live incident snapshots, operational metrics, and correlation coverage for protected transactions,
            moderation, queues, payments, wallet, and trust state.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Link href="/" style={buttonStyle}>
            Dashboard
          </Link>
          <button
            type="button"
            onClick={() => void load()}
            disabled={readState.status === 'loading'}
            style={{
              ...buttonStyle,
              background: readState.status === 'loading' ? '#EEF1EC' : '#FFFFFF',
              color: readState.status === 'loading' ? '#778176' : '#223027',
              cursor: readState.status === 'loading' ? 'not-allowed' : 'pointer',
            }}
          >
            {readState.status === 'loading' ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </header>

      <ReadStateBanner readState={readState} onRetry={load} />

      <section style={launchGridStyle} aria-label="Launch control shortcuts">
        <ShortcutCard
          href="/protected-transactions"
          title="TrustCore"
          detail="Open the protected transaction monitor, evidence hooks, and dispute queue."
          tone={readState.metrics?.reconciliation?.staleEscrowCount ? 'warn' : 'ok'}
        />
        <ShortcutCard
          href="/moderation?status=medical_escalated"
          title="Clinician review"
          detail="Jump straight to medical escalations and health-claim review cases."
          tone={numberField(readState.metrics?.moderation ?? {}, 'criticalOpenCount') ? 'danger' : 'ok'}
        />
        <ShortcutCard
          href="/moderation?status=crisis_escalated"
          title="Crisis handoff"
          detail="Open the crisis queue for active handoffs and resolution tracking."
          tone="danger"
        />
        <ShortcutCard
          href="/reports"
          title="Reports"
          detail="Resolve report follow-through after moderation decisions are recorded."
          tone="neutral"
        />
        <ShortcutCard
          href="/rooms"
          title="Rooms"
          detail="Check live room volume and community-facing activity."
          tone="ok"
        />
      </section>

      {metricCards.length > 0 ? (
        <section style={metricGridStyle} aria-label="Observability metrics">
          {metricCards.map((card) => (
            <MetricCardView key={card.label} card={card} />
          ))}
        </section>
      ) : null}

      <section style={sectionStyle}>
        <SectionHeader
          title="Incident Snapshots"
          detail="Current pass, fail, and unavailable snapshots from the ops observability endpoint."
        />
        {readState.status === 'loading' && readState.incidents.length === 0 ? (
          <StatePanel title="Loading incident snapshots" detail="Reading live incident state from ops observability." />
        ) : null}
        {readState.status !== 'loading' && readState.incidents.length === 0 ? (
          <StatePanel
            title="No incident snapshots available"
            detail="The incidents read returned no rows or failed before any snapshot could be displayed."
          />
        ) : null}
        {readState.incidents.length > 0 ? (
          <div style={{ display: 'grid', gap: 12 }}>
            {readState.incidents.map((incident) => (
              <IncidentCard
                key={`${incident.kind}-${incident.checkedAt ?? 'latest'}`}
                incident={incident}
              />
            ))}
          </div>
        ) : null}
      </section>

      <section style={sectionStyle}>
        <SectionHeader
          title="Coverage"
          detail="Correlation IDs, runtime log families, and incident snapshot coverage advertised by the API."
        />
        {readState.coverage ? (
          <CoveragePanel coverage={readState.coverage} />
        ) : (
          <StatePanel
            title="Coverage read unavailable"
            detail="No coverage payload is available from the current live read."
          />
        )}
      </section>
    </main>
  );
}

function ReadStateBanner({
  readState,
  onRetry,
}: {
  readState: ObservabilityReadState;
  onRetry: () => void;
}) {
  const hasSourceErrors = readState.sources.some((source) => source.state === 'error');
  const tone =
    readState.status === 'error' || hasSourceErrors
      ? { background: '#FFF1F1', border: '#E6B8B8', color: '#7F1D1D' }
      : readState.status === 'loading'
        ? { background: '#EEF4FB', border: '#C7D8EA', color: '#1E4B7A' }
        : { background: '#EAF6EE', border: '#BFDCC8', color: '#166534' };
  const title =
    readState.status === 'error'
      ? 'Ops observability read failed'
      : hasSourceErrors
        ? 'Ops observability loaded with source errors'
        : readState.status === 'loading'
          ? 'Loading ops observability'
          : 'Ops observability loaded';

  return (
    <section
      role={readState.status === 'error' || hasSourceErrors ? 'alert' : 'status'}
      style={{
        marginBottom: 16,
        padding: 14,
        border: `1px solid ${tone.border}`,
        borderRadius: 8,
        background: tone.background,
        color: tone.color,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: 'block', fontSize: 14 }}>{title}</strong>
          {readState.message ? (
            <div style={{ marginTop: 4, fontSize: 13, lineHeight: 1.45 }}>{readState.message}</div>
          ) : null}
          {readState.loadedAt ? (
            <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.45 }}>
              Last checked {formatDateTime(readState.loadedAt)}
            </div>
          ) : null}
        </div>
        {readState.status !== 'loading' ? (
          <button type="button" style={buttonStyle} onClick={() => void onRetry()}>
            Retry live reads
          </button>
        ) : null}
      </div>
      {readState.sources.length > 0 ? (
        <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {readState.sources.map((source) => (
            <span key={`${source.name}-${source.state}`} style={sourceChipStyleFor(source.state)}>
              {source.name}: {source.state} - {source.detail}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function MetricCardView({ card }: { card: MetricCard }) {
  const tone = metricTone[card.tone];

  return (
    <article
      style={{
        padding: 14,
        border: `1px solid ${tone.border}`,
        borderRadius: 8,
        background: tone.background,
        color: tone.color,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 800 }}>{card.label}</div>
      <div style={{ marginTop: 6, color: '#17211B', fontSize: 24, fontWeight: 800, lineHeight: 1.1 }}>
        {card.value}
      </div>
      <p style={{ margin: '8px 0 0', color: '#4D5A51', fontSize: 13, lineHeight: 1.45 }}>
        {card.detail}
      </p>
    </article>
  );
}

function IncidentCard({ incident }: { incident: ObservabilityIncidentSnapshot }) {
  const evidenceCount = Array.isArray(incident.evidence) ? incident.evidence.length : 0;
  const summary = Object.entries(incident.summary ?? {}).slice(0, 6);

  return (
    <article style={panelStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: '#637065', fontSize: 12, fontWeight: 800 }}>
            {formatToken(incident.kind)}
          </div>
          <h2 style={{ margin: '6px 0 0', color: '#17211B', fontSize: 18, lineHeight: 1.25 }}>
            {formatToken(incident.status)} - {formatToken(incident.severity)}
          </h2>
          {incident.checkedAt ? (
            <div style={{ marginTop: 4, color: '#5D665F', fontSize: 13 }}>
              Checked {formatDateTime(incident.checkedAt)}
            </div>
          ) : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
          <StatusPill label={formatToken(incident.status)} tone={incident.status === 'fail' ? 'danger' : 'ok'} />
          <StatusPill label={formatToken(incident.severity)} tone={severityTone(incident.severity)} />
        </div>
      </div>

      {summary.length > 0 ? (
        <div style={summaryGridStyle}>
          {summary.map(([key, value]) => (
            <InfoBlock key={key} label={formatToken(key)} value={formatSummaryValue(value)} />
          ))}
        </div>
      ) : null}

      <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <span style={chipStyle}>Evidence rows: {evidenceCount}</span>
        {incident.runbook ? <span style={chipStyle}>{incident.runbook}</span> : null}
      </div>
    </article>
  );
}

function CoveragePanel({ coverage }: { coverage: ObservabilityCoverage }) {
  const propagation = Object.entries(coverage.propagation ?? {});

  return (
    <article style={panelStyle}>
      <div style={{ display: 'grid', gap: 14 }}>
        <TokenList label="Correlation IDs" values={coverage.correlationIds ?? []} />
        <TokenList label="Runtime Logs" values={coverage.runtimeLogs ?? []} />
        <TokenList label="Incident Snapshots" values={coverage.incidentSnapshots ?? []} />
      </div>
      {propagation.length > 0 ? (
        <div style={{ marginTop: 14, display: 'grid', gap: 8 }}>
          {propagation.map(([label, value]) => (
            <InfoBlock key={label} label={formatToken(label)} value={value} />
          ))}
        </div>
      ) : null}
    </article>
  );
}

function TokenList({ label, values }: { label: string; values: string[] }) {
  return (
    <div>
      <div style={{ color: '#637065', fontSize: 12, fontWeight: 800 }}>{label}</div>
      <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {values.length > 0 ? (
          values.map((value) => (
            <span key={value} style={chipStyle}>
              {value}
            </span>
          ))
        ) : (
          <span style={chipStyle}>None reported</span>
        )}
      </div>
    </div>
  );
}

function SectionHeader({ title, detail }: { title: string; detail: string }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <h2 style={{ margin: 0, color: '#17211B', fontSize: 20, lineHeight: 1.2 }}>{title}</h2>
      <p style={{ margin: '6px 0 0', color: '#5D665F', fontSize: 14, lineHeight: 1.45 }}>{detail}</p>
    </div>
  );
}

function StatePanel({ title, detail }: { title: string; detail: string }) {
  return (
    <div style={panelStyle}>
      <div style={{ fontSize: 15, fontWeight: 800 }}>{title}</div>
      <p style={{ margin: '6px 0 0', color: '#647067', fontSize: 14, lineHeight: 1.45 }}>{detail}</p>
    </div>
  );
}

function StatusPill({ label, tone }: { label: string; tone: MetricCard['tone'] }) {
  const colors = metricTone[tone];

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: 28,
        padding: '4px 9px',
        border: `1px solid ${colors.border}`,
        borderRadius: 6,
        background: colors.background,
        color: colors.color,
        fontSize: 12,
        fontWeight: 800,
      }}
    >
      {label}
    </span>
  );
}

async function readObservabilitySource<T>(
  name: string,
  request: () => Promise<T>,
  detailFor: (data: T) => string,
): Promise<{ data?: T; source: ObservabilitySource }> {
  try {
    const data = await request();

    return {
      data,
      source: {
        name,
        state: 'live',
        detail: detailFor(data),
      },
    };
  } catch (error) {
    return {
      source: {
        name,
        state: 'error',
        detail: messageFromError(error),
      },
    };
  }
}

function buildMetricCards(metrics: ObservabilityMetrics): MetricCard[] {
  const queues = metrics.queues ?? {};
  const incidents = metrics.incidents ?? {};
  const moderation = metrics.moderation ?? {};
  const trust = metrics.trust ?? {};
  const wallet = metrics.wallet ?? {};
  const reconciliation = metrics.reconciliation ?? {};

  const failingIncidents = numberField(incidents, 'failingCount') ?? 0;
  const moderationBacklog = numberField(moderation, 'backlogCount') ?? 0;
  const criticalOpen = numberField(moderation, 'criticalOpenCount') ?? 0;
  const staleTrust = numberField(trust, 'staleTrustStateCount') ?? 0;
  const walletValid = booleanField(wallet, 'valid');
  const staleEscrow = numberField(reconciliation, 'staleEscrowCount') ?? 0;

  return [
    {
      label: 'Queue Metrics',
      value: availabilityLabel(queues),
      detail: queueDetail(queues),
      tone: queues.available === false ? 'danger' : 'ok',
    },
    {
      label: 'Failing Incidents',
      value: String(failingIncidents),
      detail: `Severity counts: ${formatCounts(recordField(incidents, 'severityCounts'))}.`,
      tone: failingIncidents > 0 ? 'danger' : 'ok',
    },
    {
      label: 'Moderation Backlog',
      value: String(moderationBacklog),
      detail: `${criticalOpen} critical open cases. ${formatCounts(recordField(moderation, 'statusCounts'))}.`,
      tone: criticalOpen > 0 ? 'danger' : moderationBacklog > 0 ? 'warn' : 'ok',
    },
    {
      label: 'Trust State',
      value: String(staleTrust),
      detail: `${numberField(trust, 'suspensionCount') ?? 0} suspensions. ${formatCounts(
        recordField(trust, 'statusCounts'),
      )}.`,
      tone: staleTrust > 0 ? 'danger' : 'ok',
    },
    {
      label: 'Wallet Integrity',
      value: walletValid === false ? 'Drift' : walletValid === true ? 'Valid' : 'Unknown',
      detail: `${numberField(wallet, 'ledgerFailureCount') ?? 0} ledger failures across ${
        numberField(wallet, 'entryCount') ?? 0
      } entries.`,
      tone: walletValid === false ? 'danger' : walletValid === true ? 'ok' : 'neutral',
    },
    {
      label: 'Escrow Reconciliation',
      value: String(staleEscrow),
      detail: `${numberField(reconciliation, 'paymentMismatchCount') ?? 0} payment mismatches, ${
        numberField(reconciliation, 'escrowReleasedWithoutPaymentCount') ?? 0
      } released without payment.`,
      tone: staleEscrow > 0 ? 'warn' : 'ok',
    },
  ];
}

function metricsSourceDetail(metrics: ObservabilityMetrics) {
  const failing = numberField(metrics.incidents ?? {}, 'failingCount') ?? 0;
  const checkedAt = metrics.checkedAt ? ` checked ${formatDateTime(metrics.checkedAt)}` : '';

  return `${failing} failing incidents${checkedAt}`;
}

function coverageSourceDetail(coverage: ObservabilityCoverage) {
  return `${coverage.incidentSnapshots?.length ?? 0} incident snapshot families, ${
    coverage.correlationIds?.length ?? 0
  } correlation IDs`;
}

function queueDetail(queues: Record<string, unknown>) {
  if (queues.available === false) {
    return stringValue(queues.error) || 'Queue metrics unavailable.';
  }

  const totals = recordField(queues, 'totals');
  if (totals) {
    return formatCounts(totals);
  }

  return 'Queue metrics reported without aggregate totals.';
}

function availabilityLabel(record: Record<string, unknown>) {
  if (record.available === false) {
    return 'Unavailable';
  }

  if (record.available === true) {
    return 'Available';
  }

  return 'Reported';
}

function severityTone(severity: string): MetricCard['tone'] {
  if (severity === 'critical' || severity === 'high') {
    return 'danger';
  }

  if (severity === 'medium') {
    return 'warn';
  }

  return 'ok';
}

function recordField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return isRecord(value) ? value : undefined;
}

function numberField(record: Record<string, unknown>, key: string) {
  const value = record[key];

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function booleanField(record: Record<string, unknown>, key: string) {
  return typeof record[key] === 'boolean' ? record[key] : undefined;
}

function formatCounts(record?: Record<string, unknown>) {
  if (!record) {
    return 'No counts reported';
  }

  const entries = Object.entries(record)
    .filter(([, value]) => value !== undefined && value !== null)
    .slice(0, 5);

  return entries.length
    ? entries.map(([key, value]) => `${formatToken(key)} ${String(value)}`).join(', ')
    : 'No counts reported';
}

function formatSummaryValue(value: unknown) {
  if (value === undefined || value === null || value === '') {
    return 'None';
  }

  if (typeof value === 'object') {
    return truncate(JSON.stringify(value), 120);
  }

  return truncate(String(value), 120);
}

function formatDateTime(value: string) {
  const timestamp = Date.parse(value);

  if (Number.isNaN(timestamp)) {
    return value;
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(timestamp);
}

function formatToken(value: string) {
  return value
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function truncate(value: string, length: number) {
  return value.length > length ? `${value.slice(0, length - 1)}...` : value;
}

function stringValue(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function messageFromError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Ops observability request failed.';
}

function ShortcutCard({
  href,
  title,
  detail,
  tone,
}: {
  href: string;
  title: string;
  detail: string;
  tone: MetricCard['tone'];
}) {
  const colors = metricTone[tone];

  return (
    <Link
      href={href}
      style={{
        display: 'block',
        padding: 14,
        border: `1px solid ${colors.border}`,
        borderRadius: 8,
        background: colors.background,
        color: colors.color,
        textDecoration: 'none',
        boxShadow: '0 1px 2px rgba(22, 33, 27, 0.05)',
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase' }}>{title}</div>
      <p style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.45 }}>{detail}</p>
    </Link>
  );
}

const metricTone: Record<MetricCard['tone'], { background: string; border: string; color: string }> = {
  ok: { background: '#EAF6EE', border: '#BFDCC8', color: '#166534' },
  warn: { background: '#FFF7D6', border: '#E8D58D', color: '#745706' },
  danger: { background: '#FCE8E8', border: '#EDB8B8', color: '#991B1B' },
  neutral: { background: '#F3F4F6', border: '#D1D5DB', color: '#4B5563' },
};

const eyebrowStyle: CSSProperties = {
  margin: '0 0 8px',
  color: '#647067',
  fontSize: 13,
  fontWeight: 700,
  letterSpacing: 0,
  textTransform: 'uppercase',
};

const buttonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: 34,
  padding: '7px 10px',
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
  fontWeight: 800,
  textDecoration: 'none',
  cursor: 'pointer',
};

const metricGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
  gap: 12,
  marginBottom: 18,
};

const launchGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 12,
  marginBottom: 18,
};

const sectionStyle: CSSProperties = {
  marginTop: 18,
};

const panelStyle: CSSProperties = {
  padding: 16,
  border: '1px solid #DDE3DA',
  borderRadius: 8,
  background: '#FFFFFF',
  boxShadow: '0 1px 2px rgba(22, 33, 27, 0.05)',
};

const summaryGridStyle: CSSProperties = {
  marginTop: 12,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
  gap: 8,
};

const chipStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  maxWidth: '100%',
  minHeight: 26,
  padding: '4px 8px',
  border: '1px solid #DDE4DA',
  borderRadius: 6,
  background: '#F8FAF6',
  color: '#253028',
  fontSize: 12,
  fontWeight: 700,
  lineHeight: 1.35,
};

const sourceChipStyle: CSSProperties = {
  ...chipStyle,
  background: 'rgba(255, 255, 255, 0.72)',
};

function sourceChipStyleFor(state: ObservabilitySourceState): CSSProperties {
  if (state === 'error') {
    return {
      ...sourceChipStyle,
      border: '1px solid #E6B8B8',
      background: '#FFF7F7',
      color: '#7F1D1D',
    };
  }

  return sourceChipStyle;
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        minWidth: 0,
        padding: 10,
        border: '1px solid #E4E9E0',
        borderRadius: 8,
        background: '#F8FAF6',
      }}
    >
      <div style={{ color: '#68736B', fontSize: 12, fontWeight: 700 }}>{label}</div>
      <div style={{ marginTop: 4, color: '#253028', fontSize: 13, fontWeight: 800, lineHeight: 1.35 }}>
        {value}
      </div>
    </div>
  );
}

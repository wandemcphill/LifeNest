import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  adminApiForToken,
  type ObservabilityCoverageRecord,
  type ObservabilityIncidentSnapshotRecord,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';
import {
  AdminAlert,
  AdminButton,
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminTabs,
  AdminToolbar,
  CopyableId,
  StatusBadge,
  adminInputStyle,
  formatWhen,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';

type SectionResult<T> = { ok: true; data: T } | { ok: false; message: string };
type ObservabilityTab = 'incidents' | 'runtime' | 'analytics';

const INCIDENT_KINDS: ReadonlyArray<{ readonly kind: string; readonly label: string }> = [
  { kind: 'stuck_release_pending', label: 'Stuck Release Pending' },
  { kind: 'replay_storms', label: 'Replay Storms' },
  { kind: 'dlq_growth', label: 'DLQ Growth' },
  { kind: 'moderation_backlog', label: 'Moderation Backlog' },
  { kind: 'stale_trust_states', label: 'Stale Trust States' },
  { kind: 'scheduler_lease_contention', label: 'Scheduler Lease Contention' },
  { kind: 'wallet_drift', label: 'Wallet Drift' },
  { kind: 'webhook_replay_anomalies', label: 'Webhook Replay Anomalies' },
];

export default function ObservabilityPage() {
  const { authorizedRequest } = useAdminAuth();
  const [tab, setTab] = useState<ObservabilityTab>('incidents');
  const [district, setDistrict] = useState('');
  const [creatorId, setCreatorId] = useState('');
  const [since, setSince] = useState('');
  const [until, setUntil] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();

  const [incidents, setIncidents] = useState<SectionResult<ObservabilityIncidentSnapshotRecord[]>>();
  const [selectedKind, setSelectedKind] = useState<string>();
  const [kindDetail, setKindDetail] = useState<SectionResult<ObservabilityIncidentSnapshotRecord[]>>();
  const [kindLoading, setKindLoading] = useState(false);

  const [coverage, setCoverage] = useState<SectionResult<ObservabilityCoverageRecord>>();
  const [metrics, setMetrics] = useState<SectionResult<Record<string, unknown>>>();

  const [pipeline, setPipeline] = useState<SectionResult<Record<string, unknown>>>();
  const [retention, setRetention] = useState<SectionResult<Record<string, unknown>>>();
  const [report, setReport] = useState<SectionResult<Record<string, unknown>>>();
  const [reportLoading, setReportLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);
    const scopedDistrict = district.trim() || undefined;

    try {
      const next = await authorizedRequest(async (token) => {
        const api = adminApiForToken(token);
        const [incidentsRes, coverageRes, metricsRes, pipelineRes, retentionRes] = await Promise.all([
          capture(async () => normalizeSnapshots(await api.observability.listIncidents())),
          capture(() => api.observability.getCoverage()),
          capture(() => api.observability.getMetrics()),
          capture(() => api.analytics.getPipeline(scopedDistrict)),
          capture(() => api.analytics.getRetention(scopedDistrict)),
        ]);
        return { incidentsRes, coverageRes, metricsRes, pipelineRes, retentionRes };
      });
      setIncidents(next.incidentsRes);
      setCoverage(next.coverageRes);
      setMetrics(next.metricsRes);
      setPipeline(next.pipelineRes);
      setRetention(next.retentionRes);
    } catch (error) {
      setIncidents(undefined);
      setCoverage(undefined);
      setMetrics(undefined);
      setPipeline(undefined);
      setRetention(undefined);
      setLoadError(messageFromUnknown(error, 'Observability telemetry could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, district]);

  useEffect(() => {
    void load();
  }, [load]);

  const inspectKind = useCallback(
    async (kind: string) => {
      setSelectedKind(kind);
      setKindLoading(true);
      setKindDetail(undefined);
      try {
        const res = await authorizedRequest((token) =>
          capture(async () => normalizeSnapshots(await adminApiForToken(token).observability.getIncident(kind))),
        );
        setKindDetail(res);
      } catch (error) {
        setKindDetail({
          ok: false,
          message: messageFromUnknown(error, `Incident detector ${kind} could not be inspected.`),
        });
      } finally {
        setKindLoading(false);
      }
    },
    [authorizedRequest],
  );

  const runAnalyticsReport = useCallback(async () => {
    setReportLoading(true);
    try {
      const res = await authorizedRequest((token) =>
        capture(() =>
          adminApiForToken(token).analytics.getReport({
            ...(district.trim() ? { district: district.trim() } : {}),
            ...(creatorId.trim() ? { creatorId: creatorId.trim() } : {}),
            ...(since.trim() ? { since: since.trim() } : {}),
            ...(until.trim() ? { until: until.trim() } : {}),
          }),
        ),
      );
      setReport(res);
    } catch (error) {
      setReport({
        ok: false,
        message: messageFromUnknown(error, 'Analytics report could not be generated.'),
      });
    } finally {
      setReportLoading(false);
    }
  }, [authorizedRequest, creatorId, district, since, until]);

  const failingCount = useMemo(() => {
    if (!incidents?.ok) return 0;
    return incidents.data.filter((item) => item.status === 'fail').length;
  }, [incidents]);

  return (
    <AdminPage
      eyebrow="Platform & Security Operations"
      title="Observability & Analytics"
      description="Live incident detector snapshots, runtime metric counters, observability coverage, and district analytics pipeline telemetry."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh telemetry'}
        </AdminButton>
      }
    >
      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}

      <AdminTabs<ObservabilityTab>
        active={tab}
        onChange={setTab}
        tabs={[
          {
            id: 'incidents',
            label: 'Incident Snapshots',
            count: incidents?.ok ? incidents.data.length : undefined,
          },
          { id: 'runtime', label: 'Runtime Metrics & Coverage' },
          { id: 'analytics', label: 'Analytics Pipeline & Retention' },
        ]}
      />

      {tab === 'incidents' ? (
        <div className="ln-split">
          <AdminPanel
            title="Live incident detectors"
            meta={
              incidents?.ok
                ? `${returnedLabel(incidents.data.length, 'detectors')} · ${failingCount} failing`
                : 'GET /ops/observability/incidents'
            }
          >
            {loading && !incidents ? (
              <AdminState title="Running incident detectors" detail="Evaluating operational invariants across the API." />
            ) : null}
            {incidents && incidents.ok === false ? <AdminAlert tone="error" message={incidents.message} /> : null}
            {incidents?.ok && incidents.data.length === 0 ? (
              <AdminState title="No incident snapshots returned" detail="The observability endpoint returned an empty list." />
            ) : null}

            {incidents?.ok ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {incidents.data.map((snapshot) => {
                  const selected = selectedKind === snapshot.kind;
                  return (
                    <div
                      key={snapshot.kind}
                      className="ln-nested-card"
                      style={{
                        borderColor: selected ? 'var(--ln-accent)' : undefined,
                        background: selected ? 'var(--ln-accent-soft)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 13.5, color: 'var(--ln-ink)' }}>{formatKind(snapshot.kind)}</strong>
                          <StatusBadge status={snapshot.status} />
                          <StatusBadge status={snapshot.severity} />
                        </div>
                        <AdminButton
                          tone={selected ? 'selected' : 'default'}
                          onClick={() => void inspectKind(snapshot.kind)}
                        >
                          {selected ? 'Inspecting' : 'Inspect evidence'}
                        </AdminButton>
                      </div>
                      <div style={{ marginTop: 10 }}>
                        <AdminFacts
                          items={[
                            { label: 'Detector key', value: <CopyableId value={snapshot.kind} /> },
                            { label: 'Checked at', value: formatWhen(snapshot.checkedAt) },
                            { label: 'Evidence rows', value: String(snapshot.evidence?.length ?? 0) },
                            { label: 'Runbook', value: textOrMissing(snapshot.runbook) },
                          ]}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}

            <div style={{ marginTop: 16 }}>
              <div className="ln-field-label" style={{ marginBottom: 8 }}>
                Direct detector lookup
              </div>
              <AdminToolbar>
                {INCIDENT_KINDS.map((item) => (
                  <AdminButton
                    key={item.kind}
                    tone={selectedKind === item.kind ? 'selected' : 'default'}
                    onClick={() => void inspectKind(item.kind)}
                  >
                    {item.label}
                  </AdminButton>
                ))}
              </AdminToolbar>
            </div>
          </AdminPanel>

          <div className="ln-split-sticky">
            <AdminPanel
              title="Detector evidence & runbook"
              meta={selectedKind ? `GET /ops/observability/incidents/${selectedKind}` : 'Select a detector'}
            >
              {!selectedKind ? (
                <AdminState
                  title="No detector selected"
                  detail="Choose any incident snapshot on the left to inspect its summary payload, evidence rows, and runbook."
                />
              ) : null}
              {kindLoading ? (
                <AdminState title="Loading detector evidence" detail={`Querying ${selectedKind} directly.`} />
              ) : null}
              {kindDetail && kindDetail.ok === false ? <AdminAlert tone="error" message={kindDetail.message} /> : null}
              {kindDetail?.ok
                ? kindDetail.data.map((snap) => (
                    <div key={`${snap.kind}-${snap.checkedAt ?? 'now'}`} style={{ display: 'grid', gap: 12 }}>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <strong style={{ fontSize: 14, color: 'var(--ln-ink)' }}>{formatKind(snap.kind)}</strong>
                        <StatusBadge status={snap.status} />
                        <StatusBadge status={snap.severity} />
                      </div>
                      <AdminFacts
                        items={[
                          { label: 'Checked at', value: formatWhen(snap.checkedAt) },
                          { label: 'Runbook', value: textOrMissing(snap.runbook) },
                          { label: 'Evidence count', value: String(snap.evidence?.length ?? 0) },
                        ]}
                      />
                      {snap.summary && Object.keys(snap.summary).length > 0 ? (
                        <div>
                          <div className="ln-field-label" style={{ marginBottom: 6 }}>
                            Summary metrics
                          </div>
                          <AdminFacts
                            items={Object.entries(snap.summary).map(([key, value]) => ({
                              label: key,
                              value: formatUnknown(value),
                            }))}
                          />
                        </div>
                      ) : null}
                      <div>
                        <div className="ln-field-label" style={{ marginBottom: 6 }}>
                          Evidence payload
                        </div>
                        {snap.evidence && snap.evidence.length > 0 ? (
                          <pre style={jsonPreStyle}>{JSON.stringify(snap.evidence, null, 2)}</pre>
                        ) : (
                          <AdminState title="No anomalies recorded" detail="This detector returned zero evidence items." />
                        )}
                      </div>
                    </div>
                  ))
                : null}
            </AdminPanel>
          </div>
        </div>
      ) : null}

      {tab === 'runtime' ? (
        <div style={{ display: 'grid', gap: 18 }}>
          <AdminPanel title="Observability coverage" meta="GET /ops/observability/coverage">
            {loading && !coverage ? (
              <AdminState title="Loading coverage" detail="Reading observability instrumentation inventory." />
            ) : null}
            {coverage && coverage.ok === false ? <AdminAlert tone="error" message={coverage.message} /> : null}
            {coverage?.ok ? (
              <div style={{ display: 'grid', gap: 14 }}>
                <AdminFacts
                  items={[
                    { label: 'Scope', value: textOrMissing(coverage.data.scope) },
                    { label: 'Generated at', value: formatWhen(coverage.data.generatedAt) },
                    {
                      label: 'Correlation IDs',
                      value: coverage.data.correlationIds?.length ? coverage.data.correlationIds.join(', ') : 'Not provided',
                    },
                    {
                      label: 'Runtime log streams',
                      value: coverage.data.runtimeLogs?.length ? coverage.data.runtimeLogs.join(', ') : 'Not provided',
                    },
                    {
                      label: 'Registered detectors',
                      value: String(coverage.data.incidentSnapshots?.length ?? 0),
                    },
                  ]}
                />
                {coverage.data.propagation ? (
                  <AdminFacts
                    items={Object.entries(coverage.data.propagation).map(([key, value]) => ({
                      label: `Header · ${key}`,
                      value,
                    }))}
                  />
                ) : null}
              </div>
            ) : null}
          </AdminPanel>

          <AdminPanel title="Runtime metrics snapshot" meta="GET /ops/observability/metrics">
            {loading && !metrics ? (
              <AdminState title="Loading metrics" detail="Reading live API counters and gauges." />
            ) : null}
            {metrics && metrics.ok === false ? <AdminAlert tone="error" message={metrics.message} /> : null}
            {metrics?.ok ? <RecordInspector data={metrics.data} /> : null}
          </AdminPanel>
        </div>
      ) : null}

      {tab === 'analytics' ? (
        <div style={{ display: 'grid', gap: 18 }}>
          <AdminPanel title="Analytics scope & custom report" meta="GET /analytics/pipeline · /retention · /report">
            <div style={filterGridStyle}>
              <AdminField label="District">
                <input
                  value={district}
                  onChange={(event) => setDistrict(event.target.value)}
                  placeholder="Optional (e.g. vively, medsphere)"
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="Creator ID (report only)">
                <input
                  value={creatorId}
                  onChange={(event) => setCreatorId(event.target.value)}
                  placeholder="Optional creator UUID"
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="Since (ISO timestamp)">
                <input
                  value={since}
                  onChange={(event) => setSince(event.target.value)}
                  placeholder="2026-01-01T00:00:00Z"
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="Until (ISO timestamp)">
                <input
                  value={until}
                  onChange={(event) => setUntil(event.target.value)}
                  placeholder="2026-12-31T23:59:59Z"
                  style={adminInputStyle}
                />
              </AdminField>
            </div>
            <div style={{ marginTop: 14 }}>
              <AdminToolbar>
                <AdminButton disabled={loading} onClick={() => void load()}>
                  {loading ? 'Loading...' : 'Reload pipeline & retention'}
                </AdminButton>
                <AdminButton variant="primary" disabled={reportLoading} onClick={() => void runAnalyticsReport()}>
                  {reportLoading ? 'Generating report...' : 'Generate analytics report'}
                </AdminButton>
              </AdminToolbar>
            </div>
          </AdminPanel>

          {report ? (
            <AdminPanel title="Generated analytics report" meta="GET /analytics/report">
              {report.ok === false ? <AdminAlert tone="error" message={report.message} /> : <RecordInspector data={report.data} />}
            </AdminPanel>
          ) : null}

          <AdminPanel title="Analytics pipeline summary" meta="GET /analytics/pipeline">
            {loading && !pipeline ? <AdminState title="Loading pipeline" detail="Querying event pipeline counts." /> : null}
            {pipeline && pipeline.ok === false ? <AdminAlert tone="error" message={pipeline.message} /> : null}
            {pipeline?.ok ? <RecordInspector data={pipeline.data} /> : null}
          </AdminPanel>

          <AdminPanel title="Retention cohorts" meta="GET /analytics/retention">
            {loading && !retention ? <AdminState title="Loading retention" detail="Querying district retention telemetry." /> : null}
            {retention && retention.ok === false ? <AdminAlert tone="error" message={retention.message} /> : null}
            {retention?.ok ? <RecordInspector data={retention.data} /> : null}
          </AdminPanel>
        </div>
      ) : null}
    </AdminPage>
  );
}

function RecordInspector({ data }: { data: Record<string, unknown> }) {
  const entries = Object.entries(data);
  const scalars = entries.filter(([, value]) => value === null || typeof value !== 'object');
  const nested = entries.filter(([, value]) => value !== null && typeof value === 'object');

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {scalars.length > 0 ? (
        <AdminFacts
          items={scalars.map(([key, value]) => ({
            label: key,
            value: formatUnknown(value),
          }))}
        />
      ) : null}
      {nested.map(([key, value]) => (
        <div key={key}>
          <div className="ln-field-label" style={{ marginBottom: 6 }}>
            {key}
          </div>
          <pre style={jsonPreStyle}>{JSON.stringify(value, null, 2)}</pre>
        </div>
      ))}
    </div>
  );
}

function normalizeSnapshots(
  payload:
    | ObservabilityIncidentSnapshotRecord
    | ReadonlyArray<ObservabilityIncidentSnapshotRecord>
    | {
        readonly snapshots?: ReadonlyArray<ObservabilityIncidentSnapshotRecord>;
        readonly incidents?: ReadonlyArray<ObservabilityIncidentSnapshotRecord>;
      },
): ObservabilityIncidentSnapshotRecord[] {
  if (Array.isArray(payload)) {
    return [...payload];
  }
  if (payload && typeof payload === 'object') {
    if ('snapshots' in payload && Array.isArray(payload.snapshots)) {
      return [...payload.snapshots];
    }
    if ('incidents' in payload && Array.isArray(payload.incidents)) {
      return [...payload.incidents];
    }
    if ('kind' in payload) {
      return [payload as ObservabilityIncidentSnapshotRecord];
    }
  }
  return [];
}

function formatKind(kind: string): string {
  const match = INCIDENT_KINDS.find((item) => item.kind === kind);
  return match ? match.label : kind.replace(/_/g, ' ');
}

function formatUnknown(value: unknown): string {
  if (value === null || value === undefined) return 'Not provided';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  return JSON.stringify(value);
}

async function capture<T>(work: () => Promise<T>): Promise<SectionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (isUnauthorized(error)) {
      throw error;
    }
    return { ok: false, message: messageFromUnknown(error, 'Request failed.') };
  }
}

function isUnauthorized(error: unknown) {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'status' in error &&
      (error as { status?: number }).status === 401,
  );
}

const filterGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 12,
};

const jsonPreStyle = {
  margin: 0,
  padding: 12,
  borderRadius: 10,
  border: '1px solid var(--ln-border)',
  background: 'var(--ln-surface-subtle)',
  color: 'var(--ln-ink)',
  fontFamily: 'var(--ln-font-mono)',
  fontSize: 12,
  lineHeight: 1.5,
  overflowX: 'auto' as const,
  maxHeight: 360,
};

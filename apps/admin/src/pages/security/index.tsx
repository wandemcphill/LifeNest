import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  requireAdminApiList,
  type SecurityRateLimitBucketRecord,
  type SecuritySignalSnapshotRecord,
  type SecuritySubjectAssessmentRecord,
} from '../../lib/admin-api';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import { callAdminApi } from '../../modules/auth/admin-api-session';
import {
  AdminAlert,
  AdminButton,
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminTabs,
  CopyableId,
  StatusBadge,
  formatWhen,
  messageFromUnknown,
  returnedLabel,
} from '../../modules/ui/admin-console';

type SecurityTab = 'signals' | 'rate-limits';

const SecurityPage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [tab, setTab] = useState<SecurityTab>('signals');
  const [signals, setSignals] = useState<SecuritySignalSnapshotRecord[]>([]);
  const [rateLimits, setRateLimits] = useState<SecurityRateLimitBucketRecord[]>([]);
  const [subjectFilter, setSubjectFilter] = useState('');
  const [keyFilter, setKeyFilter] = useState('');
  const [assessment, setAssessment] = useState<SecuritySubjectAssessmentRecord>();
  const [loading, setLoading] = useState(true);
  const [inspecting, setInspecting] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const [nextSignals, nextBuckets] = await authorizedRequest((token) =>
        callAdminApi(token, async (api) => {
          const [rawSignals, rawBuckets] = await Promise.all([
            api.security.listSignals(subjectFilter.trim() || undefined),
            api.security.listRateLimits(keyFilter.trim() || undefined),
          ]);
          return [
            requireAdminApiList<SecuritySignalSnapshotRecord>(rawSignals, 'Security signals'),
            requireAdminApiList<SecurityRateLimitBucketRecord>(rawBuckets, 'Rate limit buckets'),
          ] as const;
        }),
      );
      setSignals([...nextSignals]);
      setRateLimits([...nextBuckets]);
    } catch (caught) {
      setError(messageFromUnknown(caught, 'Security telemetry could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, keyFilter, subjectFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function inspectSubject(subjectId: string) {
    const trimmed = subjectId.trim();
    if (!trimmed) return;
    setInspecting(true);
    setError(undefined);
    try {
      const result = await authorizedRequest((token) =>
        callAdminApi(token, (api) => api.security.getSubjectSignals(trimmed)),
      );
      setAssessment(result);
    } catch (caught) {
      setError(messageFromUnknown(caught, 'Subject security assessment could not be loaded.'));
    } finally {
      setInspecting(false);
    }
  }

  function onFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load();
  }

  return (
    <AdminPage
      title="Security Signals & Rate Limits"
      description="Monitor suspicious activity signals per subject and inspect active API rate-limit buckets."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {error ? <AdminAlert tone="error" message={error} /> : null}

      <AdminTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'signals', label: 'Suspicious Signals', count: signals.length },
          { id: 'rate-limits', label: 'Rate-Limit Buckets', count: rateLimits.length },
        ]}
      />

      {tab === 'signals' ? (
        <>
          <AdminPanel title="Subject filter & direct assessment">
            <form onSubmit={onFilterSubmit} className="ln-form-grid">
              <AdminField label="Subject ID">
                <input
                  className="ln-input ln-mono"
                  value={subjectFilter}
                  onChange={(event) => setSubjectFilter(event.target.value)}
                  placeholder="user or IP subject key"
                />
              </AdminField>
              <div className="ln-toolbar" style={{ marginBottom: 0 }}>
                <AdminButton type="submit" variant="primary" disabled={loading}>
                  Filter signals
                </AdminButton>
                <AdminButton
                  disabled={inspecting || !subjectFilter.trim()}
                  onClick={() => void inspectSubject(subjectFilter)}
                >
                  {inspecting ? 'Assessing...' : 'Run risk assessment'}
                </AdminButton>
                {subjectFilter ? (
                  <AdminButton
                    variant="ghost"
                    onClick={() => {
                      setSubjectFilter('');
                      setAssessment(undefined);
                    }}
                  >
                    Clear
                  </AdminButton>
                ) : null}
              </div>
            </form>
          </AdminPanel>

          {assessment ? (
            <AdminPanel
              title={`Assessment for ${assessment.subjectId}`}
              actions={<StatusBadge status={assessment.severity} label={`Severity: ${assessment.severity}`} />}
            >
              <AdminFacts
                items={[
                  { label: 'Subject ID', value: assessment.subjectId, mono: true },
                  { label: 'Suspicious', value: assessment.suspicious ? 'Yes' : 'No' },
                  {
                    label: 'Recorded signals',
                    value: assessment.signals.length > 0 ? assessment.signals.join(', ') : 'None',
                  },
                ]}
              />
            </AdminPanel>
          ) : null}

          {loading && signals.length === 0 ? (
            <AdminState title="Loading security signals" detail="Querying recorded security signals from the API." />
          ) : null}

          {!loading && signals.length === 0 ? (
            <AdminState
              title="No suspicious signals recorded"
              detail="No subjects currently carry active suspicious activity flags."
            />
          ) : null}

          {signals.length > 0 ? (
            <div className="ln-table-wrap">
              <table className="ln-table">
                <thead>
                  <tr>
                    <th>Subject ID</th>
                    <th>Signal count</th>
                    <th>Signals</th>
                    <th>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {signals.map((row) => (
                    <tr key={row.subjectId}>
                      <td>
                        <CopyableId value={row.subjectId} />
                      </td>
                      <td className="ln-mono">{row.signalCount}</td>
                      <td>
                        {row.signals.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {row.signals.map((sig, idx) => (
                              <StatusBadge key={`${row.subjectId}-${idx}`} status="hold" label={sig} />
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--ln-muted)' }}>None</span>
                        )}
                      </td>
                      <td>
                        <AdminButton size="sm" onClick={() => void inspectSubject(row.subjectId)}>
                          Assess
                        </AdminButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <AdminPanel title="Filter rate-limit buckets">
            <form onSubmit={onFilterSubmit} className="ln-form-grid">
              <AdminField label="Bucket key">
                <input
                  className="ln-input ln-mono"
                  value={keyFilter}
                  onChange={(event) => setKeyFilter(event.target.value)}
                  placeholder="Exact rate-limit key"
                />
              </AdminField>
              <div className="ln-toolbar" style={{ marginBottom: 0 }}>
                <AdminButton type="submit" variant="primary" disabled={loading}>
                  Apply filter
                </AdminButton>
                <span style={{ color: 'var(--ln-muted)', fontSize: 12, fontWeight: 700 }}>
                  {returnedLabel(rateLimits.length, 'buckets')}
                </span>
              </div>
            </form>
          </AdminPanel>

          {rateLimits.length === 0 ? (
            <AdminState
              title="No active rate-limit buckets"
              detail="No local rate-limit buckets are recorded for the current filter."
            />
          ) : (
            <div className="ln-table-wrap">
              <table className="ln-table">
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>Hits</th>
                    <th>Status</th>
                    <th>Resets at</th>
                    <th>Retry after</th>
                  </tr>
                </thead>
                <tbody>
                  {rateLimits.map((bucket) => (
                    <tr key={bucket.key}>
                      <td className="ln-mono">{bucket.key}</td>
                      <td className="ln-mono">{bucket.count}</td>
                      <td>
                        <StatusBadge
                          status={bucket.expired ? 'expired' : 'active'}
                          label={bucket.expired ? 'Expired' : 'Active'}
                        />
                      </td>
                      <td className="ln-mono">{formatWhen(bucket.resetAt)}</td>
                      <td className="ln-mono">{Math.ceil(bucket.retryAfterMs / 1000)}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </AdminPage>
  );
};

SecurityPage.requiredRoles = ['admin'];

export default SecurityPage;

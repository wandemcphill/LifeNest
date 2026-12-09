import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAdminAuth } from '../../modules/auth/admin-auth';
import {
  addVisitSafetyAdminNote,
  caseHasEscalationSignal,
  listEscalationCases,
  listVisitSafetyLogs,
  listVisitSafetySessions,
  runVisitSafetyNoCheckoutDetection,
  type EscalationCaseRecord,
  type VisitSafetyLogRecord,
  type VisitSafetySessionRecord,
} from '../../modules/support/escalation-system';
import {
  AdminAlert,
  AdminButton,
  AdminConfirmDialog,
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
import type { VisitSafetySessionStatus } from '../../types/admin-api';

const sessionFilters: ReadonlyArray<{ label: string; value: '' | VisitSafetySessionStatus }> = [
  { label: 'All', value: '' },
  { label: 'Scheduled', value: 'scheduled' },
  { label: 'Checked in', value: 'checked_in' },
  { label: 'No checkout', value: 'no_checkout' },
  { label: 'Suspicious', value: 'suspicious' },
  { label: 'Escalated', value: 'escalated' },
  { label: 'Checked out', value: 'checked_out' },
  { label: 'Cancelled', value: 'cancelled' },
];

type SectionResult<T> = { ok: true; data: T } | { ok: false; message: string };
type EscalationsTab = 'cases' | 'sessions' | 'logs';

export default function EscalationsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [tab, setTab] = useState<EscalationsTab>('cases');
  const [signalOnly, setSignalOnly] = useState(true);
  const [sessionStatus, setSessionStatus] = useState<'' | VisitSafetySessionStatus>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [cases, setCases] = useState<SectionResult<EscalationCaseRecord[]>>();
  const [sessions, setSessions] = useState<SectionResult<VisitSafetySessionRecord[]>>();
  const [logs, setLogs] = useState<SectionResult<VisitSafetyLogRecord[]>>();
  const [selectedSessionId, setSelectedSessionId] = useState<string>();
  const [note, setNote] = useState('');
  const [escalate, setEscalate] = useState(false);
  const [confirmNoCheckout, setConfirmNoCheckout] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);

    try {
      const next = await authorizedRequest(async (token) => {
        const [caseResult, sessionResult, logResult] = await Promise.all([
          capture(() => listEscalationCases(token)),
          capture(() => listVisitSafetySessions(token, sessionStatus || undefined)),
          capture(() => listVisitSafetyLogs(token)),
        ]);
        return { caseResult, sessionResult, logResult };
      });
      setCases(next.caseResult);
      setSessions(next.sessionResult);
      setLogs(next.logResult);
    } catch (error) {
      setCases(undefined);
      setSessions(undefined);
      setLogs(undefined);
      setLoadError(messageFromUnknown(error, 'Escalation data could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, sessionStatus]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleCases = useMemo(() => {
    if (!cases?.ok) {
      return [];
    }

    return signalOnly ? cases.data.filter(caseHasEscalationSignal) : cases.data;
  }, [cases, signalOnly]);

  const selectedSession = useMemo(() => {
    if (!sessions?.ok || !selectedSessionId) return undefined;
    return sessions.data.find((item) => item.id === selectedSessionId);
  }, [sessions, selectedSessionId]);

  async function runNoCheckoutDetection() {
    setBusy(true);
    setActionError(undefined);
    setNotice(undefined);
    try {
      const result = await authorizedRequest((token) =>
        runVisitSafetyNoCheckoutDetection(token),
      );
      setConfirmNoCheckout(false);
      setNotice(
        `No-checkout detection checked at ${result.checkedAt}: ${result.flagged.length} session(s) flagged.`,
      );
      await load();
    } catch (error) {
      setActionError(messageFromUnknown(error, 'No-checkout detection could not be run.'));
    } finally {
      setBusy(false);
    }
  }

  async function submitNote() {
    if (!selectedSessionId) {
      setActionError('Select a visit session before adding a note.');
      return;
    }

    if (!note.trim()) {
      setActionError('Enter an admin note.');
      return;
    }

    setBusy(true);
    setActionError(undefined);
    setNotice(undefined);

    try {
      const result = await authorizedRequest((token) =>
        addVisitSafetyAdminNote(token, selectedSessionId, {
          note: note.trim(),
          escalate,
        }),
      );
      setSessions((current) => {
        if (!current?.ok) {
          return current;
        }

        return {
          ok: true,
          data: current.data.map((session) =>
            session.id === result.session.id ? result.session : session,
          ),
        };
      });
      setLogs((current) => {
        if (!current?.ok) {
          return { ok: true, data: [result.log] };
        }

        return { ok: true, data: [result.log, ...current.data.filter((log) => log.id !== result.log.id)] };
      });
      setNote('');
      setEscalate(false);
      setNotice(`Admin note ${result.log.id} was saved on session ${result.session.id}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Visit safety admin note could not be saved.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminPage
      eyebrow="Trust & Safety"
      title="Escalations & Visit Safety"
      description="High-severity moderation escalations, in-person visit safety sessions, no-checkout sweeps, and immutable safety event logs."
      actions={
        <AdminToolbar>
          <AdminButton
            variant="primary"
            disabled={loading || busy}
            onClick={() => setConfirmNoCheckout(true)}
          >
            Run no-checkout sweep
          </AdminButton>
          <AdminButton disabled={loading} onClick={() => void load()}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </AdminButton>
        </AdminToolbar>
      }
    >
      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

      <AdminTabs<EscalationsTab>
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'cases', label: 'Escalation Cases', count: visibleCases.length },
          {
            id: 'sessions',
            label: 'Visit Safety Sessions',
            count: sessions?.ok ? sessions.data.length : undefined,
          },
          {
            id: 'logs',
            label: 'Safety Logs',
            count: logs?.ok ? logs.data.length : undefined,
          },
        ]}
      />

      {tab === 'cases' ? (
        <AdminPanel
          title="Moderation severity & escalation queue"
          meta={
            cases?.ok
              ? `${returnedLabel(visibleCases.length, 'cases')} from ${cases.data.length} loaded`
              : 'GET /moderation/cases'
          }
        >
          <AdminToolbar>
            <AdminButton tone={signalOnly ? 'selected' : 'default'} onClick={() => setSignalOnly(true)}>
              Escalation signals only
            </AdminButton>
            <AdminButton tone={!signalOnly ? 'selected' : 'default'} onClick={() => setSignalOnly(false)}>
              All loaded cases
            </AdminButton>
          </AdminToolbar>
          {loading && !cases ? <AdminState title="Loading moderation cases" detail="Reading the moderation queue." /> : null}
          {cases && cases.ok === false ? <AdminAlert tone="error" message={cases.message} /> : null}
          {cases?.ok && visibleCases.length === 0 ? (
            <AdminState
              title="No matching cases"
              detail={
                signalOnly
                  ? 'None of the loaded moderation cases carried an escalation signal.'
                  : 'The moderation case list was empty.'
              }
            />
          ) : null}
          <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
            {visibleCases.map((caseRecord) => (
              <div key={caseRecord.id} className="ln-nested-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <CopyableId value={caseRecord.id} />
                    <StatusBadge status={caseRecord.severity} />
                    <StatusBadge status={caseRecord.status} />
                    {caseRecord.escalationStatus ? <StatusBadge status={caseRecord.escalationStatus} /> : null}
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--ln-muted)' }}>{formatWhen(caseRecord.updatedAt)}</span>
                </div>
                <AdminFacts
                  items={[
                    { label: 'Escalation required', value: textOrMissing(caseRecord.escalationRequired) },
                    { label: 'Source', value: textOrMissing(caseRecord.source) },
                    { label: 'Updated', value: formatWhen(caseRecord.updatedAt) },
                  ]}
                />
                <p style={copyStyle}>{textOrMissing(caseRecord.reason || caseRecord.content)}</p>
                <SignalList signals={caseRecord.signals} />
              </div>
            ))}
          </div>
        </AdminPanel>
      ) : null}

      {tab === 'sessions' ? (
        <div className="ln-split">
          <AdminPanel
            title="Visit safety sessions"
            meta={sessions?.ok ? returnedLabel(sessions.data.length, 'sessions') : 'GET /visit-safety/sessions'}
          >
            <AdminToolbar>
              {sessionFilters.map((filter) => (
                <AdminButton
                  key={filter.value || 'all'}
                  tone={sessionStatus === filter.value ? 'selected' : 'default'}
                  onClick={() => setSessionStatus(filter.value)}
                >
                  {filter.label}
                </AdminButton>
              ))}
            </AdminToolbar>
            {loading && !sessions ? <AdminState title="Loading visit sessions" detail="Reading visit safety." /> : null}
            {sessions && sessions.ok === false ? <AdminAlert tone="error" message={sessions.message} /> : null}
            {sessions?.ok && sessions.data.length === 0 ? (
              <AdminState title="No visit sessions returned" detail="The visit-safety session list was empty." />
            ) : null}
            {sessions?.ok ? (
              <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                {sessions.data.map((session) => {
                  const isSelected = selectedSessionId === session.id;
                  return (
                    <div
                      key={session.id}
                      className="ln-nested-card"
                      style={{
                        borderColor: isSelected ? 'var(--ln-accent)' : undefined,
                        background: isSelected ? 'var(--ln-accent-soft)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <CopyableId value={session.id} />
                          <StatusBadge status={session.status} />
                          {session.suspicious ? <StatusBadge status="suspicious" /> : null}
                        </div>
                        <AdminButton
                          tone={isSelected ? 'selected' : 'default'}
                          onClick={() => setSelectedSessionId(session.id)}
                        >
                          {isSelected ? 'Selected' : 'Select for note'}
                        </AdminButton>
                      </div>
                      <AdminFacts
                        items={[
                          { label: 'Participant', value: <CopyableId value={session.participantId} /> },
                          { label: 'Provider', value: <CopyableId value={session.providerId} /> },
                          {
                            label: 'Suspicious reasons',
                            value: session.suspiciousReasons?.length
                              ? session.suspiciousReasons.join(', ')
                              : 'None',
                          },
                          { label: 'No checkout detected', value: formatWhen(session.noCheckoutDetectedAt) },
                          { label: 'Updated', value: formatWhen(session.updatedAt) },
                        ]}
                      />
                    </div>
                  );
                })}
              </div>
            ) : null}
          </AdminPanel>

          <div className="ln-split-sticky">
            <AdminPanel
              title="Visit safety note composer"
              meta={selectedSessionId ? `Session ${selectedSessionId}` : 'Select a session'}
            >
              {!selectedSessionId ? (
                <AdminState
                  title="No visit session selected"
                  detail="Choose a session from the list to attach a safety note or escalate it."
                />
              ) : (
                <div style={{ display: 'grid', gap: 12 }}>
                  {selectedSession ? (
                    <AdminFacts
                      items={[
                        { label: 'Session ID', value: <CopyableId value={selectedSession.id} /> },
                        { label: 'Status', value: <StatusBadge status={selectedSession.status} /> },
                        { label: 'Participant', value: textOrMissing(selectedSession.participantId) },
                        { label: 'Provider', value: textOrMissing(selectedSession.providerId) },
                      ]}
                    />
                  ) : null}
                  <AdminField label="Admin safety note">
                    <textarea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      rows={4}
                      placeholder="Document follow-up contact, safety verification, or escalation context..."
                      style={{ ...adminInputStyle, minHeight: 100, resize: 'vertical' }}
                    />
                  </AdminField>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ln-ink-secondary)', fontSize: 13, fontWeight: 700 }}>
                    <input type="checkbox" checked={escalate} onChange={(event) => setEscalate(event.target.checked)} />
                    Escalate this visit session
                  </label>
                  <AdminButton variant="primary" disabled={busy || !selectedSessionId} onClick={() => void submitNote()}>
                    {busy ? 'Saving...' : escalate ? 'Save note & escalate' : 'Save admin note'}
                  </AdminButton>
                </div>
              )}
            </AdminPanel>
          </div>
        </div>
      ) : null}

      {tab === 'logs' ? (
        <AdminPanel title="Visit safety event logs" meta={logs?.ok ? returnedLabel(logs.data.length, 'logs') : 'GET /visit-safety/logs'}>
          {loading && !logs ? <AdminState title="Loading visit logs" detail="Reading visit safety logs." /> : null}
          {logs && logs.ok === false ? <AdminAlert tone="error" message={logs.message} /> : null}
          {logs?.ok && logs.data.length === 0 ? (
            <AdminState title="No visit logs returned" detail="The visit-safety log list was empty." />
          ) : null}
          {logs?.ok ? (
            <div style={{ display: 'grid', gap: 10 }}>
              {logs.data.map((log) => (
                <div key={log.id} className="ln-nested-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <CopyableId value={log.id} />
                      <StatusBadge status={log.eventType} />
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--ln-muted)' }}>{formatWhen(log.createdAt)}</span>
                  </div>
                  <AdminFacts
                    items={[
                      { label: 'Session', value: <CopyableId value={log.sessionId} /> },
                      { label: 'Actor', value: <CopyableId value={log.actorId} /> },
                      { label: 'Note', value: noteFromMetadata(log) },
                    ]}
                  />
                </div>
              ))}
            </div>
          ) : null}
        </AdminPanel>
      ) : null}

      <AdminConfirmDialog
        open={confirmNoCheckout}
        title="Run visit safety no-checkout detection?"
        detail="This scans active checked-in visit sessions for missed checkout deadlines and flags overdue sessions for safety follow-up."
        confirmLabel="Run detection sweep"
        busy={busy}
        onCancel={() => setConfirmNoCheckout(false)}
        onConfirm={() => void runNoCheckoutDetection()}
      />
    </AdminPage>
  );
}

function SignalList({
  signals,
}: {
  signals?: ReadonlyArray<{ code: string; severity: string; message: string; matchedTerms?: ReadonlyArray<string> }>;
}) {
  if (!signals?.length) {
    return <p style={copyStyle}>No automated signals were attached to this case.</p>;
  }

  return (
    <ul style={{ margin: '10px 0 0', paddingLeft: 18, color: 'var(--ln-ink-secondary)', fontSize: 13, lineHeight: 1.55 }}>
      {signals.map((signal) => (
        <li key={`${signal.code}-${signal.message}`}>
          <strong>{signal.code}</strong> · {signal.severity} · {signal.message}
          {signal.matchedTerms?.length ? ` · ${signal.matchedTerms.join(', ')}` : ''}
        </li>
      ))}
    </ul>
  );
}

function noteFromMetadata(log: VisitSafetyLogRecord) {
  const note = log.metadata && typeof log.metadata === 'object' ? log.metadata.note : undefined;
  return typeof note === 'string' && note.trim() ? note : 'Not provided';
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

const copyStyle = {
  margin: '10px 0 0',
  color: 'var(--ln-ink-secondary)',
  fontSize: 13,
  lineHeight: 1.5,
};

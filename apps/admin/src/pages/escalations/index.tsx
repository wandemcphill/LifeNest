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
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminToolbar,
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

export default function EscalationsPage() {
  const { authorizedRequest } = useAdminAuth();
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

  async function runNoCheckoutDetection() {
    setBusy(true);
    setActionError(undefined);
    setNotice(undefined);
    try {
      const result = await authorizedRequest((token) =>
        runVisitSafetyNoCheckoutDetection(token),
      );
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
      eyebrow="Trust and safety"
      title="Escalations"
      description="Severity and escalation signals come from moderation cases. Visit notes are posted to the visit-safety admin note API."
      actions={
        <AdminToolbar>
          <AdminButton disabled={loading || busy} onClick={() => void runNoCheckoutDetection()}>
            {busy ? 'Working...' : 'Run no-checkout detection'}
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

      <AdminPanel
        title="Moderation severity"
        meta={
          cases?.ok
            ? `${returnedLabel(visibleCases.length, 'cases')} from ${cases.data.length} loaded`
            : 'GET /moderation/cases'
        }
      >
        <AdminToolbar>
          <AdminButton tone={signalOnly ? 'selected' : 'default'} onClick={() => setSignalOnly(true)}>
            Escalation signals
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
        {visibleCases.map((caseRecord) => (
          <div key={caseRecord.id} style={nestedCardStyle}>
            <AdminFacts
              items={[
                { label: 'Case', value: textOrMissing(caseRecord.id) },
                { label: 'Severity', value: textOrMissing(caseRecord.severity) },
                { label: 'Status', value: textOrMissing(caseRecord.status) },
                { label: 'Escalation', value: textOrMissing(caseRecord.escalationStatus) },
                { label: 'Escalation required', value: textOrMissing(caseRecord.escalationRequired) },
                { label: 'Source', value: textOrMissing(caseRecord.source) },
                { label: 'Updated', value: formatWhen(caseRecord.updatedAt) },
              ]}
            />
            <p style={copyStyle}>{textOrMissing(caseRecord.reason || caseRecord.content)}</p>
            <SignalList signals={caseRecord.signals} />
          </div>
        ))}
      </AdminPanel>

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
        {sessions?.ok
          ? sessions.data.map((session) => (
              <div key={session.id} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Session', value: textOrMissing(session.id) },
                    { label: 'Status', value: textOrMissing(session.status) },
                    { label: 'Participant', value: textOrMissing(session.participantId) },
                    { label: 'Provider', value: textOrMissing(session.providerId) },
                    { label: 'Suspicious', value: textOrMissing(session.suspicious) },
                    {
                      label: 'Reasons',
                      value: session.suspiciousReasons?.length
                        ? session.suspiciousReasons.join(', ')
                        : 'Not provided',
                    },
                    { label: 'No checkout', value: formatWhen(session.noCheckoutDetectedAt) },
                    { label: 'Updated', value: formatWhen(session.updatedAt) },
                  ]}
                />
                <div style={{ marginTop: 10 }}>
                  <AdminButton
                    tone={selectedSessionId === session.id ? 'selected' : 'default'}
                    onClick={() => setSelectedSessionId(session.id)}
                  >
                    {selectedSessionId === session.id ? 'Selected for note' : 'Add note'}
                  </AdminButton>
                </div>
              </div>
            ))
          : null}
        <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
          <AdminField label="Admin note">
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={4}
              style={{ ...adminInputStyle, minHeight: 96, resize: 'vertical' }}
            />
          </AdminField>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#344139', fontSize: 13, fontWeight: 800 }}>
            <input type="checkbox" checked={escalate} onChange={(event) => setEscalate(event.target.checked)} />
            Escalate this session
          </label>
          <AdminButton disabled={busy || !selectedSessionId} onClick={() => void submitNote()}>
            {busy ? 'Saving...' : 'Save admin note'}
          </AdminButton>
        </div>
      </AdminPanel>

      <AdminPanel title="Visit safety logs" meta={logs?.ok ? returnedLabel(logs.data.length, 'logs') : 'GET /visit-safety/logs'}>
        {loading && !logs ? <AdminState title="Loading visit logs" detail="Reading visit safety logs." /> : null}
        {logs && logs.ok === false ? <AdminAlert tone="error" message={logs.message} /> : null}
        {logs?.ok && logs.data.length === 0 ? (
          <AdminState title="No visit logs returned" detail="The visit-safety log list was empty." />
        ) : null}
        {logs?.ok
          ? logs.data.map((log) => (
              <div key={log.id} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Log', value: textOrMissing(log.id) },
                    { label: 'Session', value: textOrMissing(log.sessionId) },
                    { label: 'Event', value: textOrMissing(log.eventType) },
                    { label: 'Actor', value: textOrMissing(log.actorId) },
                    { label: 'Created', value: formatWhen(log.createdAt) },
                    { label: 'Note', value: noteFromMetadata(log) },
                  ]}
                />
              </div>
            ))
          : null}
      </AdminPanel>
    </AdminPage>
  );
}

function SignalList({
  signals,
}: {
  signals?: ReadonlyArray<{ code: string; severity: string; message: string; matchedTerms?: ReadonlyArray<string> }>;
}) {
  if (!signals?.length) {
    return <p style={copyStyle}>No signals were returned for this case.</p>;
  }

  return (
    <ul style={{ margin: '10px 0 0', paddingLeft: 18, color: '#344139', fontSize: 13, lineHeight: 1.5 }}>
      {signals.map((signal) => (
        <li key={`${signal.code}-${signal.message}`}>
          {signal.code} · {signal.severity} · {signal.message}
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

const nestedCardStyle = {
  marginTop: 12,
  padding: 12,
  border: '1px solid #E1E5DD',
  borderRadius: 8,
  background: '#FBFCFA',
};

const copyStyle = {
  margin: '10px 0 0',
  color: '#5D665F',
  fontSize: 13,
  lineHeight: 1.45,
};

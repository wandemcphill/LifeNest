import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import {
  applyModerationCaseAction,
  fetchModerationCases,
  type ModerationCaseAction,
  type ModerationCaseRecord,
  type ModerationCaseStatus,
  type ModerationSeverity,
  type ModerationSignalRecord,
} from '../../modules/moderation/moderation.api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type ModerationVisibilityState = 'ok' | 'watch' | 'hold' | 'blocked';

type ModerationPriority = 'standard' | 'elevated' | 'urgent';

type StatusFilter = 'all' | ModerationCaseStatus;

type QueuePreset = {
  label: string;
  description: string;
  value: StatusFilter;
  highlight: string;
  detail: string;
};

type ModerationSignal = {
  state: ModerationVisibilityState;
  label: string;
  detail: string;
};

type ModerationQueueItem = {
  id: string;
  type: string;
  status: ModerationCaseStatus;
  statusState: ModerationVisibilityState;
  queue: string;
  title: string;
  source: string;
  submittedAt: string;
  reason: string;
  priority: ModerationPriority;
  trust: ModerationSignal & {
    score: number;
    tier: string;
  };
  claim: ModerationSignal & {
    scope: string;
  };
  misinformation: ModerationSignal & {
    risk: number;
  };
  amplification: ModerationSignal & {
    allowed: boolean;
  };
  nextAction: string;
};

const statusFilters: Array<{ label: string; value: StatusFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Open', value: 'open' },
  { label: 'In review', value: 'in_review' },
  { label: 'Escalated', value: 'escalated' },
  { label: 'Medical', value: 'medical_escalated' },
  { label: 'Crisis', value: 'crisis_escalated' },
  { label: 'Resolved', value: 'resolved' },
  { label: 'Dismissed', value: 'dismissed' },
];

const queuePresets: QueuePreset[] = [
  {
    label: 'Medical review',
    description: 'Prescription, lab, and health-claim escalations routed to clinician review.',
    value: 'medical_escalated',
    highlight: 'Clinical safety',
    detail: 'Keeps medical content in a dedicated review queue until disposition is recorded.',
  },
  {
    label: 'Crisis handoff',
    description: 'Crisis-response cases that need acknowledgement, assignment, and closeout.',
    value: 'crisis_escalated',
    highlight: 'Safety response',
    detail: 'Surfaces urgent handoffs so the escalation path does not get lost in the general queue.',
  },
  {
    label: 'Media quarantine',
    description: 'Scan-failed or quarantined uploads waiting for quarantine, retry, or delete actions.',
    value: 'in_review',
    highlight: 'Media pipeline',
    detail: 'Helps the review team separate media holds from the broader trust-and-safety queue.',
  },
];

const statusLabel: Record<ModerationCaseStatus, string> = {
  open: 'Open',
  in_review: 'In review',
  escalated: 'Escalated',
  crisis_escalated: 'Crisis escalated',
  medical_escalated: 'Medical escalated',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
};

const moderationStatuses = new Set<ModerationCaseStatus>([
  'open',
  'in_review',
  'escalated',
  'crisis_escalated',
  'medical_escalated',
  'resolved',
  'dismissed',
]);

function statusFilterFromQuery(value: string | string[] | undefined): StatusFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && moderationStatuses.has(raw as ModerationCaseStatus)
    ? (raw as ModerationCaseStatus)
    : 'all';
}

const actionLabel: Record<ModerationCaseAction, string> = {
  approve: 'Approve',
  reject: 'Reject',
  escalate: 'Escalate',
  resolve: 'Resolve',
  lock: 'Lock amplification',
  unlock: 'Unlock amplification',
};

const stateTone: Record<
  ModerationVisibilityState,
  {
    background: string;
    border: string;
    color: string;
  }
> = {
  ok: {
    background: '#EAF6EE',
    border: '#BFDCC8',
    color: '#166534',
  },
  watch: {
    background: '#FFF7D6',
    border: '#E8D58D',
    color: '#745706',
  },
  hold: {
    background: '#FFF1DE',
    border: '#E8C59B',
    color: '#8A4B12',
  },
  blocked: {
    background: '#FCE8E8',
    border: '#EDB8B8',
    color: '#991B1B',
  },
};

const priorityTone = {
  standard: stateTone.ok,
  elevated: stateTone.hold,
  urgent: stateTone.blocked,
};

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function StatusPill({
  label,
  state,
}: {
  label: string;
  state: ModerationVisibilityState;
}) {
  const tone = stateTone[state];

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        width: 'fit-content',
        maxWidth: '100%',
        minHeight: 28,
        padding: '5px 9px',
        border: `1px solid ${tone.border}`,
        borderRadius: 6,
        background: tone.background,
        color: tone.color,
        fontSize: 13,
        fontWeight: 700,
        lineHeight: 1.25,
      }}
    >
      {label}
    </span>
  );
}

function SignalCell({
  label,
  value,
  state,
  detail,
  metric,
}: {
  label: string;
  value: string;
  state: ModerationVisibilityState;
  detail: string;
  metric?: string;
}) {
  return (
    <div
      style={{
        minWidth: 0,
        padding: 14,
        border: '1px solid #E1E5DD',
        borderRadius: 8,
        background: '#FBFCFA',
      }}
    >
      <div
        style={{
          marginBottom: 10,
          color: '#5E675D',
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: 0,
          textTransform: 'uppercase',
        }}
      >
        {label}
      </div>
      <StatusPill label={value} state={state} />
      {metric ? (
        <div
          style={{
            marginTop: 9,
            color: '#29312C',
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {metric}
        </div>
      ) : null}
      <p
        style={{
          margin: '8px 0 0',
          color: '#5D665F',
          fontSize: 13,
          lineHeight: 1.45,
        }}
      >
        {detail}
      </p>
    </div>
  );
}

function ActionButton({
  action,
  disabled,
  busy,
  onClick,
}: {
  action: ModerationCaseAction;
  disabled: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        minHeight: 34,
        padding: '7px 10px',
        border: '1px solid #B9C8B8',
        borderRadius: 6,
        background: disabled ? '#EEF1EC' : '#FFFFFF',
        color: disabled ? '#778176' : '#223027',
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontSize: 13,
        fontWeight: 800,
      }}
    >
      {busy ? 'Working...' : actionLabel[action]}
    </button>
  );
}

export default function ModerationDashboard() {
  const router = useRouter();
  const { authorizedRequest } = useAdminAuth();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() =>
    statusFilterFromQuery(router.query.status),
  );
  const [cases, setCases] = useState<ModerationCaseRecord[]>([]);
  const [lastLoadedAt, setLastLoadedAt] = useState<string>();
  const [lastLoadedFilter, setLastLoadedFilter] = useState<StatusFilter>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [actionNotice, setActionNotice] = useState<string>();
  const [actionInFlight, setActionInFlight] = useState<{
    id: string;
    action: ModerationCaseAction;
  }>();

  useEffect(() => {
    if (!router.isReady) {
      return;
    }

    const nextStatus = statusFilterFromQuery(router.query.status);
    setStatusFilter((currentStatus) =>
      currentStatus === nextStatus ? currentStatus : nextStatus,
    );
  }, [router.isReady, router.query.status]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setLoadError(undefined);
    setCases([]);
    setLastLoadedAt(undefined);
    setLastLoadedFilter(undefined);

    authorizedRequest((token) =>
      fetchModerationCases({
        status: statusFilter === 'all' ? undefined : statusFilter,
        signal: controller.signal,
        accessToken: token,
      }),
    )
      .then((nextCases) => {
        if (active) {
          setCases(nextCases);
          setLastLoadedAt(new Date().toISOString());
          setLastLoadedFilter(statusFilter);
        }
      })
      .catch((error) => {
        if (active && !isAbortError(error)) {
          setCases([]);
          setLastLoadedAt(undefined);
          setLastLoadedFilter(undefined);
          setLoadError(messageFromError(error));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [authorizedRequest, statusFilter]);

  const moderationItems = useMemo(() => cases.map(mapCaseToQueueItem), [cases]);
  const claimReviewCount = moderationItems.filter((item) => item.claim.state !== 'ok').length;
  const amplificationLockedCount = moderationItems.filter((item) => !item.amplification.allowed).length;
  const misinformationWatchCount = moderationItems.filter((item) => item.misinformation.state !== 'ok').length;
  const medicalQueueCount = moderationItems.filter((item) => item.status === 'medical_escalated').length;
  const crisisQueueCount = moderationItems.filter((item) => item.status === 'crisis_escalated').length;
  const quarantineQueueCount = moderationItems.filter(
    (item) => item.status === 'in_review' && !item.amplification.allowed,
  ).length;

  function selectStatusFilter(nextFilter: StatusFilter) {
    setStatusFilter(nextFilter);
    const query = nextFilter === 'all' ? {} : { status: nextFilter };
    void router.replace({ pathname: router.pathname, query }, undefined, {
      shallow: true,
    });
  }

  async function refreshCases() {
    setRefreshing(true);
    setLoadError(undefined);

    try {
      const nextCases = await authorizedRequest((token) =>
        fetchModerationCases({
          status: statusFilter === 'all' ? undefined : statusFilter,
          accessToken: token,
        }),
      );

      setCases(nextCases);
      setLastLoadedAt(new Date().toISOString());
      setLastLoadedFilter(statusFilter);
    } catch (error) {
      setLoadError(messageFromError(error));
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAction(id: string, action: ModerationCaseAction) {
    const caseRecord = cases.find((currentCase) => currentCase.id === id);

    if (!caseRecord) {
      setActionError('Moderation case is no longer visible in the current live queue. Refresh before acting.');
      return;
    }

    setActionInFlight({ id, action });
    setActionError(undefined);
    setActionNotice(undefined);

    try {
      const updated = await authorizedRequest((token) =>
        applyModerationCaseAction(id, action, {
          accessToken: token,
          expectedVersion: typeof caseRecord.version === 'number' ? caseRecord.version : undefined,
          idempotencyKey: moderationActionIdempotencyKey(caseRecord, action),
        }),
      );

      setCases((currentCases) => {
        const shouldRemainVisible = statusFilter === 'all' || updated.status === statusFilter;

        if (!shouldRemainVisible) {
          return currentCases.filter((caseRecord) => caseRecord.id !== id);
        }

        return currentCases.map((caseRecord) => (caseRecord.id === id ? updated : caseRecord));
      });
      setActionNotice(`${actionLabel[action]} applied to ${id}.`);
    } catch (error) {
      setActionError(messageFromError(error));
    } finally {
      setActionInFlight(undefined);
    }
  }

  return (
    <div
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
          marginBottom: 24,
        }}
      >
        <div>
          <p
            style={{
              margin: '0 0 8px',
              color: '#647067',
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: 0,
              textTransform: 'uppercase',
            }}
          >
            Trust and safety
          </p>
          <h1
            style={{
              margin: 0,
              color: '#17211B',
              fontSize: 32,
              lineHeight: 1.15,
            }}
          >
            Moderation Queue
          </h1>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: 10,
            width: 'min(100%, 520px)',
          }}
        >
          <div style={{ padding: 14, border: '1px solid #DDE3DA', borderRadius: 8, background: 'white' }}>
            <div style={{ color: '#637065', fontSize: 12, fontWeight: 700 }}>Claim review</div>
            <div style={{ marginTop: 4, fontSize: 24, fontWeight: 800 }}>{claimReviewCount}</div>
          </div>
          <div style={{ padding: 14, border: '1px solid #DDE3DA', borderRadius: 8, background: 'white' }}>
            <div style={{ color: '#637065', fontSize: 12, fontWeight: 700 }}>Misinformation watch</div>
            <div style={{ marginTop: 4, fontSize: 24, fontWeight: 800 }}>{misinformationWatchCount}</div>
          </div>
          <div style={{ padding: 14, border: '1px solid #DDE3DA', borderRadius: 8, background: 'white' }}>
            <div style={{ color: '#637065', fontSize: 12, fontWeight: 700 }}>Amplification locked</div>
            <div style={{ marginTop: 4, fontSize: 24, fontWeight: 800 }}>{amplificationLockedCount}</div>
          </div>
        </div>
      </header>

      <section
        aria-label="Launch-critical queue presets"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 12,
          marginBottom: 16,
        }}
      >
        {queuePresets.map((preset) => {
          const selected = statusFilter === preset.value;
          const count =
            preset.value === 'medical_escalated'
              ? medicalQueueCount
              : preset.value === 'crisis_escalated'
                ? crisisQueueCount
                : quarantineQueueCount;

          return (
            <button
              key={preset.value}
              type="button"
              aria-pressed={selected}
              onClick={() => selectStatusFilter(preset.value)}
              style={{
                textAlign: 'left',
                padding: 16,
                border: selected ? '1px solid #5E7E5D' : '1px solid #DDE3DA',
                borderRadius: 8,
                background: selected ? '#EEF7EC' : '#FFFFFF',
                color: '#1F2923',
                cursor: 'pointer',
                boxShadow: selected ? '0 0 0 1px rgba(94, 126, 93, 0.08)' : '0 1px 2px rgba(22, 33, 27, 0.04)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 10,
                  marginBottom: 10,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: '#637065', fontSize: 12, fontWeight: 800 }}>{preset.highlight}</div>
                  <div style={{ marginTop: 4, fontSize: 18, fontWeight: 800 }}>{preset.label}</div>
                </div>
                <div
                  style={{
                    minWidth: 46,
                    padding: '4px 8px',
                    borderRadius: 999,
                    background: '#F3F6F2',
                    color: '#344139',
                    fontSize: 13,
                    fontWeight: 800,
                    textAlign: 'center',
                  }}
                >
                  {count}
                </div>
              </div>
              <p style={{ margin: 0, color: '#5D665F', fontSize: 13, lineHeight: 1.45 }}>{preset.description}</p>
              <p style={{ margin: '10px 0 0', color: '#3D4A42', fontSize: 12, lineHeight: 1.45 }}>
                {preset.detail}
              </p>
            </button>
          );
        })}
      </section>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div
          aria-label="Moderation status filters"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          {statusFilters.map((filter) => {
            const selected = statusFilter === filter.value;

            return (
              <button
                key={filter.value}
                type="button"
                onClick={() => selectStatusFilter(filter.value)}
                style={{
                  minHeight: 34,
                  padding: '7px 10px',
                  border: selected ? '1px solid #5E7E5D' : '1px solid #CAD4C8',
                  borderRadius: 6,
                  background: selected ? '#E8F1E6' : '#FFFFFF',
                  color: selected ? '#1F4D24' : '#344139',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 800,
                }}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={refreshCases}
          disabled={loading || refreshing}
          style={{
            minHeight: 34,
            padding: '7px 10px',
            border: '1px solid #B9C8B8',
            borderRadius: 6,
            background: loading || refreshing ? '#EEF1EC' : '#FFFFFF',
            color: loading || refreshing ? '#778176' : '#223027',
            cursor: loading || refreshing ? 'not-allowed' : 'pointer',
            fontSize: 13,
            fontWeight: 800,
          }}
        >
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <LiveReadStatus
        loading={loading}
        refreshing={refreshing}
        error={loadError}
        loadedAt={lastLoadedAt}
        loadedFilter={lastLoadedFilter}
        selectedFilter={statusFilter}
        rowCount={moderationItems.length}
      />
      {actionError ? (
        <Alert tone="error" message={actionError} />
      ) : null}
      {actionNotice ? (
        <Alert tone="success" message={actionNotice} />
      ) : null}

      <section
        style={{
          display: 'grid',
          gap: 14,
        }}
      >
        {loading && !moderationItems.length ? (
          <StatePanel title="Loading live moderation cases" detail="Reading the protected moderation queue." />
        ) : null}

        {!loading && loadError && !moderationItems.length ? (
          <StatePanel
            title="Live moderation read failed"
            detail="No cached moderation rows are displayed for this filter. Retry after checking the ops incident feed."
          />
        ) : null}

        {!loading && !loadError && !moderationItems.length ? (
          <StatePanel title="No moderation cases" detail="The selected live queue has no cases right now." />
        ) : null}

        {moderationItems.map((item) => {
          const terminal = isTerminalStatus(item.status);
          const disabled = Boolean(actionInFlight) || terminal;

          return (
            <div
              key={item.id}
              style={{
                background: 'white',
                padding: 20,
                border: '1px solid #DDE3DA',
                borderRadius: 8,
                boxShadow: '0 1px 2px rgba(22, 33, 27, 0.05)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  gap: 14,
                  marginBottom: 16,
                }}
              >
                <div style={{ minWidth: 0, flex: '1 1 360px' }}>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <span style={{ color: '#5F6C63', fontSize: 13, fontWeight: 700 }}>{item.queue}</span>
                    <span style={{ color: '#9AA39B', fontSize: 13 }}>-</span>
                    <span style={{ color: '#5F6C63', fontSize: 13 }}>{item.submittedAt}</span>
                  </div>
                  <h2
                    style={{
                      margin: 0,
                      color: '#17211B',
                      fontSize: 19,
                      lineHeight: 1.3,
                    }}
                  >
                    {item.title}
                  </h2>
                  <p
                    style={{
                      margin: '8px 0 0',
                      color: '#5D665F',
                      fontSize: 14,
                    }}
                  >
                    {item.source} - {item.reason}
                  </p>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    flexWrap: 'wrap',
                    justifyContent: 'flex-end',
                  }}
                >
                  <StatusPill label={statusLabel[item.status]} state={item.statusState} />
                  <span
                    style={{
                      alignSelf: 'flex-start',
                      padding: '6px 10px',
                      border: `1px solid ${priorityTone[item.priority].border}`,
                      borderRadius: 6,
                      background: priorityTone[item.priority].background,
                      color: priorityTone[item.priority].color,
                      fontSize: 13,
                      fontWeight: 800,
                      textTransform: 'capitalize',
                    }}
                  >
                    {item.priority}
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                  gap: 12,
                }}
              >
                <SignalCell
                  label="Trust status"
                  value={item.trust.label}
                  state={item.trust.state}
                  metric={`Score ${formatPercent(item.trust.score)}`}
                  detail={item.trust.detail}
                />
                <SignalCell
                  label="Claim status"
                  value={item.claim.label}
                  state={item.claim.state}
                  metric={item.claim.scope.replace(/_/g, ' ')}
                  detail={item.claim.detail}
                />
                <SignalCell
                  label="Misinformation status"
                  value={item.misinformation.label}
                  state={item.misinformation.state}
                  metric={`Risk ${formatPercent(item.misinformation.risk)}`}
                  detail={item.misinformation.detail}
                />
                <SignalCell
                  label="Amplification status"
                  value={item.amplification.label}
                  state={item.amplification.state}
                  metric={item.amplification.allowed ? 'Allowed' : 'Not allowed'}
                  detail={item.amplification.detail}
                />
              </div>

              <div
                style={{
                  marginTop: 14,
                  padding: '12px 14px',
                  border: '1px solid #E1E5DD',
                  borderRadius: 8,
                  background: '#F8FAF6',
                  color: '#344139',
                  fontSize: 14,
                  lineHeight: 1.45,
                }}
              >
                <strong>Next action:</strong> {item.nextAction}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'flex-end',
                  gap: 8,
                  marginTop: 14,
                }}
              >
                {([
                  'approve',
                  'reject',
                  'escalate',
                  'resolve',
                  item.amplification.allowed ? 'lock' : 'unlock',
                ] as ModerationCaseAction[]).map((action) => {
                  const busy = actionInFlight?.id === item.id && actionInFlight.action === action;
                  const actionDisabled = disabled || (action === 'escalate' && item.status.includes('escalated'));

                  return (
                    <ActionButton
                      key={action}
                      action={action}
                      disabled={actionDisabled}
                      busy={busy}
                      onClick={() => handleAction(item.id, action)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function Alert({ tone, message }: { tone: 'error' | 'success'; message: string }) {
  const isError = tone === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      style={{
        marginBottom: 14,
        padding: '12px 14px',
        border: `1px solid ${isError ? '#EDB8B8' : '#BFDCC8'}`,
        borderRadius: 8,
        background: isError ? '#FCE8E8' : '#EAF6EE',
        color: isError ? '#991B1B' : '#166534',
        fontSize: 14,
        fontWeight: 700,
        lineHeight: 1.45,
      }}
    >
      {message}
    </div>
  );
}

function LiveReadStatus({
  loading,
  refreshing,
  error,
  loadedAt,
  loadedFilter,
  selectedFilter,
  rowCount,
}: {
  loading: boolean;
  refreshing: boolean;
  error?: string;
  loadedAt?: string;
  loadedFilter?: StatusFilter;
  selectedFilter: StatusFilter;
  rowCount: number;
}) {
  const hasError = Boolean(error);
  const selectedLabel = filterLabelFor(selectedFilter);
  const loadedLabel = loadedFilter ? filterLabelFor(loadedFilter) : selectedLabel;
  const tone = hasError
    ? { background: '#FCE8E8', border: '#EDB8B8', color: '#991B1B' }
    : loading || refreshing
      ? { background: '#EEF4FB', border: '#C7D8EA', color: '#1E4B7A' }
      : { background: '#EAF6EE', border: '#BFDCC8', color: '#166534' };
  const title = loading
    ? 'Loading live moderation cases'
    : hasError
      ? 'Live moderation read failed'
      : refreshing
        ? 'Refreshing live moderation cases'
        : 'Live moderation read loaded';
  const detail = liveReadDetail({
    error,
    loadedAt,
    loadedLabel,
    rowCount,
    selectedLabel,
  });

  return (
    <div
      role={hasError ? 'alert' : 'status'}
      style={{
        marginBottom: 14,
        padding: '12px 14px',
        border: `1px solid ${tone.border}`,
        borderRadius: 8,
        background: tone.background,
        color: tone.color,
        fontSize: 14,
        lineHeight: 1.45,
      }}
    >
      <strong style={{ display: 'block' }}>{title}</strong>
      <span>{detail}</span>
    </div>
  );
}

function StatePanel({ title, detail }: { title: string; detail: string }) {
  return (
    <div
      style={{
        padding: 20,
        border: '1px solid #DDE3DA',
        borderRadius: 8,
        background: '#FFFFFF',
        color: '#344139',
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 800 }}>{title}</div>
      <p style={{ margin: '6px 0 0', color: '#647067', fontSize: 14 }}>{detail}</p>
    </div>
  );
}

function mapCaseToQueueItem(caseRecord: ModerationCaseRecord): ModerationQueueItem {
  const signals = caseRecord.signals ?? [];
  const claimSignals = signals.filter(isClaimSignal);
  const misinformationSignals = signals.filter(isMisinformationSignal);
  const misinformationRisk = misinformationRiskScore(caseRecord, misinformationSignals);
  const amplificationLocked = isAmplificationLocked(caseRecord);
  const queue = queueForCase(caseRecord);
  const misinformationState = misinformationSignals.length
    ? stateForSignals(misinformationSignals)
    : riskToState(misinformationRisk);

  return {
    id: caseRecord.id,
    type: caseRecord.type,
    status: caseRecord.status,
    statusState: statusToVisibility(caseRecord.status),
    queue,
    title: titleForCase(caseRecord),
    source: sourceForCase(caseRecord),
    submittedAt: formatRelativeTime(caseRecord.createdAt),
    reason: reasonForCase(caseRecord),
    priority: priorityForSeverity(caseRecord.severity),
    trust: {
      state: statusToVisibility(caseRecord.status),
      label: formatToken(caseRecord.source),
      detail: trustDetailForCase(caseRecord),
      score: scoreForSeverity(caseRecord.severity),
      tier: caseRecord.source,
    },
    claim: {
      state: claimSignals.length ? stateForSignals(claimSignals) : 'ok',
      label: claimSignals.length ? 'Health claim signal' : 'No claim signal',
      detail: claimSignals[0]?.message ?? 'No health claim signal is attached to this case.',
      scope: caseRecord.type,
    },
    misinformation: {
      state: misinformationState,
      label: misinformationRisk >= 0.75 ? 'High risk' : misinformationRisk >= 0.35 ? 'Elevated risk' : 'Low risk',
      detail:
        misinformationSignals[0]?.message ??
        caseRecord.medicalGuardrail?.reviewReasons?.join(', ') ??
        'No misinformation signal is attached to this case.',
      risk: misinformationRisk,
    },
    amplification: {
      state: amplificationLocked ? 'blocked' : 'ok',
      label: amplificationLocked ? 'Amplification locked' : 'Distribution allowed',
      detail: amplificationLocked
        ? 'Recommendations and wider distribution stay blocked while this case is active.'
        : 'No active amplification lock is reported for this case.',
      allowed: !amplificationLocked,
    },
    nextAction: nextActionForCase(caseRecord),
  };
}

function priorityForSeverity(severity: ModerationSeverity): ModerationPriority {
  if (severity === 'critical' || severity === 'high') {
    return 'urgent';
  }

  if (severity === 'medium') {
    return 'elevated';
  }

  return 'standard';
}

function statusToVisibility(status: ModerationCaseStatus): ModerationVisibilityState {
  if (status === 'resolved') {
    return 'ok';
  }

  if (status === 'dismissed' || status === 'in_review') {
    return 'hold';
  }

  if (status.includes('escalated')) {
    return 'blocked';
  }

  return 'watch';
}

function stateForSignals(signals: ModerationSignalRecord[]): ModerationVisibilityState {
  const weight = Math.max(...signals.map((signal) => severityWeight(signal.severity)));

  if (weight >= severityWeight('high')) {
    return 'blocked';
  }

  if (weight === severityWeight('medium')) {
    return 'hold';
  }

  return 'watch';
}

function riskToState(risk: number): ModerationVisibilityState {
  if (risk >= 0.75) {
    return 'blocked';
  }

  if (risk >= 0.35) {
    return 'hold';
  }

  return 'ok';
}

function severityWeight(severity: ModerationSeverity) {
  const weights: Record<ModerationSeverity, number> = {
    low: 1,
    medium: 2,
    high: 3,
    critical: 4,
  };

  return weights[severity];
}

function scoreForSeverity(severity: ModerationSeverity) {
  const scores: Record<ModerationSeverity, number> = {
    low: 0.86,
    medium: 0.64,
    high: 0.38,
    critical: 0.16,
  };

  return scores[severity];
}

function misinformationRiskScore(
  caseRecord: ModerationCaseRecord,
  misinformationSignals: ModerationSignalRecord[],
) {
  const riskLevel = caseRecord.medicalGuardrail?.misinformationReview?.riskLevel;

  if (riskLevel === 'high') {
    return 0.9;
  }

  if (riskLevel === 'medium') {
    return 0.55;
  }

  if (misinformationSignals.length) {
    return Math.max(...misinformationSignals.map((signal) => severityWeight(signal.severity))) / 4;
  }

  return caseRecord.medicalGuardrail?.misinformationDetected ? 0.55 : 0.08;
}

function isClaimSignal(signal: ModerationSignalRecord) {
  const text = `${signal.code} ${signal.message}`.toLowerCase();

  return [
    'claim',
    'cure',
    'treatment',
    'dose',
    'dosage',
    'medical',
    'herbal',
    'diagnosis',
    'medicine',
  ].some((term) => text.includes(term));
}

function isMisinformationSignal(signal: ModerationSignalRecord) {
  const text = `${signal.code} ${signal.message}`.toLowerCase();

  return ['misinformation', 'miracle', 'anti_treatment', 'cure', 'herbal', 'unsupported'].some((term) =>
    text.includes(term),
  );
}

function isAmplificationLocked(caseRecord: ModerationCaseRecord) {
  if (typeof caseRecord.amplificationLocked === 'boolean') {
    return caseRecord.amplificationLocked;
  }

  return (
    !isTerminalStatus(caseRecord.status) &&
    (caseRecord.escalationRequired ||
      caseRecord.safeResponseRequired ||
      caseRecord.medicalGuardrail?.amplificationAllowed === false)
  );
}

function isTerminalStatus(status: ModerationCaseStatus) {
  return status === 'resolved' || status === 'dismissed';
}

function queueForCase(caseRecord: ModerationCaseRecord) {
  if (caseRecord.status === 'crisis_escalated' || caseRecord.type === 'crisis_escalation') {
    return 'Crisis response';
  }

  if (caseRecord.status === 'medical_escalated' || caseRecord.type.includes('medical')) {
    return 'Medical safety';
  }

  if (caseRecord.type.includes('credential')) {
    return 'Credential review';
  }

  if (caseRecord.type.includes('support_group')) {
    return 'Community safety';
  }

  return 'Content safety';
}

function titleForCase(caseRecord: ModerationCaseRecord) {
  const content = normalizeWhitespace(caseRecord.content);

  if (content) {
    return truncate(content, 96);
  }

  if (caseRecord.report?.targetId) {
    return `${formatToken(caseRecord.type)} for ${formatToken(caseRecord.report.targetType)} ${caseRecord.report.targetId}`;
  }

  return `${formatToken(caseRecord.type)} moderation case`;
}

function sourceForCase(caseRecord: ModerationCaseRecord) {
  const source = formatToken(caseRecord.source);
  const target = caseRecord.report?.targetType ? formatToken(caseRecord.report.targetType) : '';
  const targetId = caseRecord.report?.targetId;

  return [source, targetId ? `${target} ${targetId}` : target].filter(Boolean).join(' - ');
}

function reasonForCase(caseRecord: ModerationCaseRecord) {
  if (caseRecord.report?.reason) {
    return caseRecord.report.reason;
  }

  const signalCodes = (caseRecord.signals ?? []).map((signal) => signal.code);

  return signalCodes.length ? signalCodes.slice(0, 3).join(', ') : formatToken(caseRecord.type);
}

function trustDetailForCase(caseRecord: ModerationCaseRecord) {
  if (caseRecord.humanReviewRequired) {
    return `Human review required for a ${formatToken(caseRecord.severity)} severity ${formatToken(caseRecord.source)} case.`;
  }

  return `No human review requirement is attached to this ${formatToken(caseRecord.source)} case.`;
}

function nextActionForCase(caseRecord: ModerationCaseRecord) {
  if (caseRecord.status === 'resolved') {
    return 'Case is resolved. Keep the history available for audit review.';
  }

  if (caseRecord.status === 'dismissed') {
    return 'Case is dismissed. No operational action is currently required.';
  }

  if (caseRecord.status === 'crisis_escalated') {
    return 'Coordinate crisis response handling and resolve only after the safety path is complete.';
  }

  if (caseRecord.status === 'medical_escalated') {
    return 'Route to medical safety review and keep amplification locked until disposition.';
  }

  if (caseRecord.status === 'escalated') {
    return 'Escalation is active. Resolve after the owner records the operational outcome.';
  }

  if (caseRecord.safeResponseRequired) {
    return 'Review the safe-response requirement, then approve, reject, escalate, or resolve.';
  }

  return 'Review the signals, then approve, reject, escalate, or resolve.';
}

function formatRelativeTime(value: string) {
  const timestamp = new Date(value).getTime();

  if (!Number.isFinite(timestamp)) {
    return 'Unknown time';
  }

  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));

  if (seconds < 60) {
    return 'Just now';
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} hr ago`;
  }

  const days = Math.floor(hours / 24);

  return `${days} day${days === 1 ? '' : 's'} ago`;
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

function filterLabelFor(value: StatusFilter) {
  return statusFilters.find((filter) => filter.value === value)?.label ?? formatToken(value);
}

function liveReadDetail({
  error,
  loadedAt,
  loadedLabel,
  rowCount,
  selectedLabel,
}: {
  error?: string;
  loadedAt?: string;
  loadedLabel: string;
  rowCount: number;
  selectedLabel: string;
}) {
  if (error) {
    if (rowCount > 0 && loadedAt) {
      return `Showing ${rowCount} case${rowCount === 1 ? '' : 's'} from the last successful ${loadedLabel} read at ${formatDateTime(
        loadedAt,
      )}. Latest ${selectedLabel} read failed: ${error}`;
    }

    return `No cached rows are displayed for ${selectedLabel}. ${error}`;
  }

  if (!loadedAt) {
    return `Reading ${selectedLabel} from the protected moderation API.`;
  }

  return `${rowCount} case${rowCount === 1 ? '' : 's'} loaded for ${loadedLabel} at ${formatDateTime(
    loadedAt,
  )}.`;
}

function moderationActionIdempotencyKey(
  caseRecord: ModerationCaseRecord,
  action: ModerationCaseAction,
) {
  const version = typeof caseRecord.version === 'number' ? `v${caseRecord.version}` : safeKeyPart(caseRecord.updatedAt);

  return ['admin-moderation', safeKeyPart(caseRecord.id), version, action].join(':');
}

function safeKeyPart(value: string) {
  return value.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown';
}

function formatToken(value: string) {
  return value
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function normalizeWhitespace(value: string) {
  return `${value ?? ''}`.replace(/\s+/g, ' ').trim();
}

function truncate(value: string, length: number) {
  return value.length > length ? `${value.slice(0, length - 1)}...` : value;
}

function messageFromError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Moderation request failed.';
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError';
}

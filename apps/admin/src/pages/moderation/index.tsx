import { useEffect, useMemo, useState } from 'react';
import {
  applyModerationCaseAction,
  fetchModerationCases,
  probeModerationText,
  submitCreatorUploadMetadata,
  type CreatorUploadModerationSubmissionDto,
  type ModerationCaseAction,
  type ModerationCaseRecord,
  type ModerationCaseStatus,
  type ModerationSeverity,
  type ModerationSignalRecord,
  type ModerationTextAssessment,
  type ModerationTextProbeKind,
} from '../../modules/moderation/moderation.api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type ModerationVisibilityState = 'ok' | 'watch' | 'hold' | 'blocked';

type ModerationPriority = 'standard' | 'elevated' | 'urgent';

type StatusFilter = 'all' | ModerationCaseStatus;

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

const statusLabel: Record<ModerationCaseStatus, string> = {
  open: 'Open',
  in_review: 'In review',
  escalated: 'Escalated',
  crisis_escalated: 'Crisis escalated',
  medical_escalated: 'Medical escalated',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
};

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
  const { authorizedRequest } = useAdminAuth();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [cases, setCases] = useState<ModerationCaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [actionNotice, setActionNotice] = useState<string>();
  const [actionInFlight, setActionInFlight] = useState<{
    id: string;
    action: ModerationCaseAction;
  }>();
  const [probeContent, setProbeContent] = useState('');
  const [probeBusy, setProbeBusy] = useState<ModerationTextProbeKind>();
  const [probeError, setProbeError] = useState<string>();
  const [probeResult, setProbeResult] = useState<{
    kind: ModerationTextProbeKind;
    assessment: ModerationTextAssessment;
  }>();
  const [creatorTitle, setCreatorTitle] = useState('');
  const [creatorCaption, setCreatorCaption] = useState('');
  const [creatorCategory, setCreatorCategory] = useState('');
  const [creatorTags, setCreatorTags] = useState('');
  const [creatorHealthClaims, setCreatorHealthClaims] = useState('');
  const [creatorDeclaresHealthClaim, setCreatorDeclaresHealthClaim] = useState(false);
  const [creatorBusy, setCreatorBusy] = useState(false);
  const [creatorError, setCreatorError] = useState<string>();
  const [creatorResult, setCreatorResult] = useState<CreatorUploadModerationSubmissionDto>();

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setLoadError(undefined);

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
        }
      })
      .catch((error) => {
        if (active && !isAbortError(error)) {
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
    } catch (error) {
      setLoadError(messageFromError(error));
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAction(id: string, action: ModerationCaseAction) {
    setActionInFlight({ id, action });
    setActionError(undefined);
    setActionNotice(undefined);

    try {
      const updated = await authorizedRequest((token) =>
        applyModerationCaseAction(id, action, { accessToken: token }),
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

  async function handleProbe(kind: ModerationTextProbeKind) {
    const content = probeContent.trim();
    if (!content) {
      setProbeError('Enter content before running a moderation probe.');
      return;
    }

    setProbeBusy(kind);
    setProbeError(undefined);
    setProbeResult(undefined);

    try {
      const assessment = await authorizedRequest((token) =>
        probeModerationText(kind, content, { accessToken: token }),
      );
      setProbeResult({ kind, assessment });
    } catch (error) {
      setProbeError(messageFromError(error));
    } finally {
      setProbeBusy(undefined);
    }
  }

  async function handleCreatorUploadProbe() {
    const title = creatorTitle.trim();
    const caption = creatorCaption.trim();
    if (!title && !caption) {
      setCreatorError('Enter a title or caption before submitting creator upload metadata.');
      return;
    }

    setCreatorBusy(true);
    setCreatorError(undefined);
    setCreatorResult(undefined);

    const tags = creatorTags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    const healthClaims = creatorHealthClaims
      .split(',')
      .map((claim) => claim.trim())
      .filter(Boolean);

    try {
      const submission = await authorizedRequest((token) =>
        submitCreatorUploadMetadata(
          {
            title: title || undefined,
            caption: caption || undefined,
            category: creatorCategory.trim() || undefined,
            tags: tags.length ? tags : undefined,
            healthClaims: healthClaims.length ? healthClaims : undefined,
            declaresHealthClaim: creatorDeclaresHealthClaim || undefined,
            visibility: 'private',
          },
          { accessToken: token },
        ),
      );
      setCreatorResult(submission);
    } catch (error) {
      setCreatorError(messageFromError(error));
    } finally {
      setCreatorBusy(false);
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
        style={{
          marginBottom: 24,
          padding: 16,
          border: '1px solid #DDE3DA',
          borderRadius: 8,
          background: 'white',
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Text probes</h2>
        <p style={{ marginTop: 0, color: '#637065', fontSize: 13 }}>
          Runs analyze, medical-misinformation, or healthcare-marketplace against the content below.
          A case id appears only when the API creates one.
        </p>
        <textarea
          value={probeContent}
          onChange={(event) => setProbeContent(event.target.value)}
          rows={4}
          placeholder="Paste content to probe"
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: 12,
            border: '1px solid #DDE3DA',
            borderRadius: 6,
            resize: 'vertical',
          }}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          {(
            [
              ['analyze', 'Analyze'],
              ['medical_misinformation', 'Medical misinformation'],
              ['healthcare_marketplace', 'Healthcare marketplace'],
            ] as const
          ).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              disabled={Boolean(probeBusy)}
              onClick={() => void handleProbe(kind)}
              style={{
                padding: '8px 12px',
                border: '1px solid #C9D2C6',
                borderRadius: 6,
                background: probeBusy === kind ? '#E8EEE6' : 'white',
                cursor: probeBusy ? 'wait' : 'pointer',
              }}
            >
              {probeBusy === kind ? `${label}…` : label}
            </button>
          ))}
        </div>
        {probeError ? <p style={{ color: '#991B1B' }}>{probeError}</p> : null}
        {probeResult ? (
          <div style={{ marginTop: 12, fontSize: 13, color: '#3F3F46' }}>
            <div>
              Probe {probeResult.kind} · severity {String(probeResult.assessment.severity)} · outcome{' '}
              {String(probeResult.assessment.reviewOutcome)}
            </div>
            <div>
              Allowed {String(probeResult.assessment.allowed)} · human review{' '}
              {String(probeResult.assessment.humanReviewRequired)} · escalation{' '}
              {String(probeResult.assessment.escalationStatus)}
            </div>
            <div>
              Signals{' '}
              {probeResult.assessment.signals?.length
                ? probeResult.assessment.signals
                    .map((signal) => signal.code || signal.message || 'signal')
                    .join(', ')
                : 'none returned'}
            </div>
            <div>
              Case{' '}
              {probeResult.assessment.case?.id
                ? probeResult.assessment.case.id
                : probeResult.assessment.caseCreated
                  ? 'created without id'
                  : 'none returned'}
            </div>
            {probeResult.assessment.publicGuidance ? (
              <div>Guidance {probeResult.assessment.publicGuidance}</div>
            ) : null}
          </div>
        ) : null}
      </section>

      <section
        style={{
          marginBottom: 24,
          padding: 16,
          border: '1px solid #DDE3DA',
          borderRadius: 8,
          background: 'white',
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Creator upload metadata</h2>
        <p style={{ marginTop: 0, color: '#637065', fontSize: 13 }}>
          Submits metadata-only creator upload review. Media stays deferred until review; publish and
          amplification remain blocked by the API response.
        </p>
        <div style={{ display: 'grid', gap: 10 }}>
          <input
            value={creatorTitle}
            onChange={(event) => setCreatorTitle(event.target.value)}
            placeholder="Title"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: 12,
              border: '1px solid #DDE3DA',
              borderRadius: 6,
            }}
          />
          <textarea
            value={creatorCaption}
            onChange={(event) => setCreatorCaption(event.target.value)}
            rows={3}
            placeholder="Caption"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: 12,
              border: '1px solid #DDE3DA',
              borderRadius: 6,
              resize: 'vertical',
            }}
          />
          <input
            value={creatorCategory}
            onChange={(event) => setCreatorCategory(event.target.value)}
            placeholder="Category"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: 12,
              border: '1px solid #DDE3DA',
              borderRadius: 6,
            }}
          />
          <input
            value={creatorTags}
            onChange={(event) => setCreatorTags(event.target.value)}
            placeholder="Tags (comma-separated)"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: 12,
              border: '1px solid #DDE3DA',
              borderRadius: 6,
            }}
          />
          <input
            value={creatorHealthClaims}
            onChange={(event) => setCreatorHealthClaims(event.target.value)}
            placeholder="Health claims (comma-separated)"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: 12,
              border: '1px solid #DDE3DA',
              borderRadius: 6,
            }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={creatorDeclaresHealthClaim}
              onChange={(event) => setCreatorDeclaresHealthClaim(event.target.checked)}
            />
            Declares health claim
          </label>
        </div>
        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            disabled={creatorBusy}
            onClick={() => void handleCreatorUploadProbe()}
            style={{
              padding: '8px 12px',
              border: '1px solid #C9D2C6',
              borderRadius: 6,
              background: creatorBusy ? '#E8EEE6' : 'white',
              cursor: creatorBusy ? 'wait' : 'pointer',
            }}
          >
            {creatorBusy ? 'Submitting…' : 'Submit metadata'}
          </button>
        </div>
        {creatorError ? <p style={{ color: '#991B1B' }}>{creatorError}</p> : null}
        {creatorResult ? (
          <div style={{ marginTop: 12, fontSize: 13, color: '#3F3F46' }}>
            <div>
              Submission {creatorResult.submissionId} · status {String(creatorResult.status)} · gate{' '}
              {String(creatorResult.reviewGate)}
            </div>
            <div>
              Publish {String(creatorResult.publishAllowed)} · amplification{' '}
              {String(creatorResult.amplificationAllowed)} · media{' '}
              {String(creatorResult.mediaUploadState)} · accepted{' '}
              {String(creatorResult.mediaAccepted)}
            </div>
            <div>
              Review required {String(creatorResult.reviewRequired)} · human{' '}
              {String(creatorResult.humanReviewRequired)} · health claim{' '}
              {String(creatorResult.healthClaimReviewRequired)} · severity{' '}
              {String(creatorResult.severity)}
            </div>
            <div>
              Signals{' '}
              {creatorResult.signalCodes?.length
                ? creatorResult.signalCodes.join(', ')
                : 'none returned'}
            </div>
            <div>
              Case{' '}
              {creatorResult.moderationCaseId
                ? creatorResult.moderationCaseId
                : 'none returned'}
            </div>
            {creatorResult.publicGuidance ? (
              <div>Guidance {creatorResult.publicGuidance}</div>
            ) : null}
          </div>
        ) : null}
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
                onClick={() => setStatusFilter(filter.value)}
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

      {loadError ? (
        <Alert tone="error" message={loadError} />
      ) : null}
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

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
import {
  AdminAlert,
  AdminButton,
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminTabs,
} from '../../modules/ui/admin-console';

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
  const [activeTab, setActiveTab] = useState<'queue' | 'probes' | 'creator'>('queue');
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
    <AdminPage
      title="Moderation Queue"
      description="Triage health-claim reviews, misinformation escalations, and amplification locks. Developer content probes and creator upload checks live in secondary tabs."
    >
      <div className="ln-kpi-grid">
        <div className="ln-kpi">
          <span className="ln-kpi-label">Claim review</span>
          <span className="ln-kpi-value">{claimReviewCount}</span>
        </div>
        <div className="ln-kpi">
          <span className="ln-kpi-label">Misinformation watch</span>
          <span className="ln-kpi-value">{misinformationWatchCount}</span>
        </div>
        <div className="ln-kpi">
          <span className="ln-kpi-label">Amplification locked</span>
          <span className="ln-kpi-value">{amplificationLockedCount}</span>
        </div>
      </div>

      <AdminTabs
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'queue', label: 'Live Queue', count: cases.length },
          { id: 'probes', label: 'Text Probes' },
          { id: 'creator', label: 'Creator Upload Check' },
        ]}
      />

      {activeTab === 'probes' ? (
        <AdminPanel
          title="Text probes"
          meta="Runs analyze, medical-misinformation, or healthcare-marketplace checks against pasted content. A case ID appears only when the API creates one."
        >
          <AdminField label="Content to analyze">
            <textarea
              className="ln-input"
              value={probeContent}
              onChange={(event) => setProbeContent(event.target.value)}
              rows={4}
              placeholder="Paste text content to run through moderation guardrails..."
            />
          </AdminField>
          <div className="ln-toolbar" style={{ marginTop: 12 }}>
            {(
              [
                ['analyze', 'Analyze'],
                ['medical_misinformation', 'Medical misinformation'],
                ['healthcare_marketplace', 'Healthcare marketplace'],
              ] as const
            ).map(([kind, label]) => (
              <AdminButton
                key={kind}
                variant={kind === 'analyze' ? 'primary' : 'default'}
                disabled={Boolean(probeBusy)}
                onClick={() => void handleProbe(kind)}
              >
                {probeBusy === kind ? `${label}...` : label}
              </AdminButton>
            ))}
          </div>
          {probeError ? <AdminAlert tone="error" message={probeError} /> : null}
          {probeResult ? (
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--ln-border)' }}>
              <AdminFacts
                items={[
                  { label: 'Probe', value: probeResult.kind },
                  { label: 'Severity', value: String(probeResult.assessment.severity) },
                  { label: 'Outcome', value: String(probeResult.assessment.reviewOutcome) },
                  { label: 'Allowed', value: probeResult.assessment.allowed ? 'Yes' : 'No' },
                  {
                    label: 'Human review required',
                    value: probeResult.assessment.humanReviewRequired ? 'Yes' : 'No',
                  },
                  { label: 'Escalation', value: String(probeResult.assessment.escalationStatus) },
                  {
                    label: 'Signals',
                    value: probeResult.assessment.signals?.length
                      ? probeResult.assessment.signals
                          .map((signal) => signal.code || signal.message || 'signal')
                          .join(', ')
                      : 'None returned',
                  },
                  {
                    label: 'Case',
                    value: probeResult.assessment.case?.id
                      ? probeResult.assessment.case.id
                      : probeResult.assessment.caseCreated
                        ? 'Created without ID'
                        : 'None returned',
                    mono: true,
                  },
                  ...(probeResult.assessment.publicGuidance
                    ? [{ label: 'Guidance', value: probeResult.assessment.publicGuidance }]
                    : []),
                ]}
              />
            </div>
          ) : null}
        </AdminPanel>
      ) : null}

      {activeTab === 'creator' ? (
        <AdminPanel
          title="Creator upload metadata check"
          meta="Submits metadata-only creator upload review. Media stays deferred until review; publish and amplification remain blocked by the API response."
        >
          <div style={{ display: 'grid', gap: 12 }}>
            <AdminField label="Title">
              <input
                className="ln-input"
                value={creatorTitle}
                onChange={(event) => setCreatorTitle(event.target.value)}
                placeholder="Post or video title"
              />
            </AdminField>
            <AdminField label="Caption">
              <textarea
                className="ln-input"
                value={creatorCaption}
                onChange={(event) => setCreatorCaption(event.target.value)}
                rows={3}
                placeholder="Caption body"
              />
            </AdminField>
            <div className="ln-form-grid">
              <AdminField label="Category">
                <input
                  className="ln-input"
                  value={creatorCategory}
                  onChange={(event) => setCreatorCategory(event.target.value)}
                  placeholder="e.g. nutrition, wellness"
                />
              </AdminField>
              <AdminField label="Tags (comma-separated)">
                <input
                  className="ln-input"
                  value={creatorTags}
                  onChange={(event) => setCreatorTags(event.target.value)}
                  placeholder="tag1, tag2"
                />
              </AdminField>
              <AdminField label="Health claims (comma-separated)">
                <input
                  className="ln-input"
                  value={creatorHealthClaims}
                  onChange={(event) => setCreatorHealthClaims(event.target.value)}
                  placeholder="claim1, claim2"
                />
              </AdminField>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={creatorDeclaresHealthClaim}
                onChange={(event) => setCreatorDeclaresHealthClaim(event.target.checked)}
              />
              Declares health claim
            </label>
          </div>
          <div style={{ marginTop: 14 }}>
            <AdminButton
              variant="primary"
              disabled={creatorBusy}
              onClick={() => void handleCreatorUploadProbe()}
            >
              {creatorBusy ? 'Submitting...' : 'Submit metadata'}
            </AdminButton>
          </div>
          {creatorError ? <AdminAlert tone="error" message={creatorError} /> : null}
          {creatorResult ? (
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--ln-border)' }}>
              <AdminFacts
                items={[
                  { label: 'Submission ID', value: creatorResult.submissionId, mono: true },
                  { label: 'Status', value: String(creatorResult.status) },
                  { label: 'Review gate', value: String(creatorResult.reviewGate) },
                  { label: 'Publish allowed', value: creatorResult.publishAllowed ? 'Yes' : 'No' },
                  {
                    label: 'Amplification allowed',
                    value: creatorResult.amplificationAllowed ? 'Yes' : 'No',
                  },
                  { label: 'Media upload state', value: String(creatorResult.mediaUploadState) },
                  { label: 'Severity', value: String(creatorResult.severity) },
                  {
                    label: 'Signals',
                    value: creatorResult.signalCodes?.length
                      ? creatorResult.signalCodes.join(', ')
                      : 'None returned',
                  },
                  {
                    label: 'Moderation case',
                    value: creatorResult.moderationCaseId ?? 'None returned',
                    mono: true,
                  },
                  ...(creatorResult.publicGuidance
                    ? [{ label: 'Guidance', value: creatorResult.publicGuidance }]
                    : []),
                ]}
              />
            </div>
          ) : null}
        </AdminPanel>
      ) : null}

      {activeTab === 'queue' ? (
        <>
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
        </>
      ) : null}
    </AdminPage>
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

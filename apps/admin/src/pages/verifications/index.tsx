import { useCallback, useEffect, useState } from 'react';
import { adminApiForToken } from '../../lib/admin-api';
import {
  fetchAllowedTransitions,
  fetchExpiringVerifications,
  fetchMyVerifications,
  fetchSubjectTrust,
  fetchVerification,
  fetchVerificationRequests,
  submitVerification,
  updateCredentialDocumentStatus,
  type SubjectTrustRecord,
  type VerificationDetailRecord,
  type VerificationRequestRecord,
} from '../../modules/verifications/verification-review';
import { useAdminAuth } from '../../modules/auth/admin-auth';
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
  formatWhen,
  humanizeStatus,
  textOrMissing,
} from '../../modules/ui/admin-console';
import type {
  AdminCredentialUploadIntentDto,
  AdminVerificationSubjectType,
} from '../../types/admin-api';

const subjectTypeOptions = [
  'professional',
  'pharmacy',
  'hospital',
  'lab',
  'laboratory',
  'storefront',
  'creator',
] as const satisfies ReadonlyArray<AdminVerificationSubjectType>;

type VerificationTab = 'queue' | 'expiring' | 'intake' | 'credentials';

const DESTRUCTIVE_ACTIONS = new Set<VerificationAction>(['reject', 'suspend', 'revoke', 'expire']);

export default function VerificationsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [tab, setTab] = useState<VerificationTab>('queue');
  const [records, setRecords] = useState<VerificationRequestRecord[]>([]);
  const [queueMode, setQueueMode] = useState<'all' | 'mine'>('all');
  const [expiring, setExpiring] = useState<VerificationRequestRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expiringError, setExpiringError] = useState<string | null>(null);
  const [transitionsByStatus, setTransitionsByStatus] = useState<
    Record<string, readonly VerificationAction[]>
  >({});
  const [transitionsError, setTransitionsError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [rowNotices, setRowNotices] = useState<Record<string, string>>({});
  const [trustByRecordId, setTrustByRecordId] = useState<Record<string, SubjectTrustRecord>>({});
  const [trustErrors, setTrustErrors] = useState<Record<string, string>>({});
  const [detailByRecordId, setDetailByRecordId] = useState<
    Record<string, VerificationDetailRecord>
  >({});
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});
  const [documentForms, setDocumentForms] = useState<
    Record<string, { scanStatus: string; moderationStatus: string }>
  >({});
  const [documentNotices, setDocumentNotices] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    id: string;
    label: string;
    action: VerificationAction;
  }>();

  const [submitSubjectType, setSubmitSubjectType] =
    useState<AdminVerificationSubjectType>('professional');
  const [submitSubjectId, setSubmitSubjectId] = useState('');
  const [submitCredentialType, setSubmitCredentialType] = useState('');
  const [submitDocumentIds, setSubmitDocumentIds] = useState('');
  const [submitExpiresAt, setSubmitExpiresAt] = useState('');
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [submittedDetail, setSubmittedDetail] = useState<VerificationDetailRecord>();

  const [intentSubjectType, setIntentSubjectType] =
    useState<AdminVerificationSubjectType>('professional');
  const [intentSubjectId, setIntentSubjectId] = useState('');
  const [intentCredentialType, setIntentCredentialType] = useState('');
  const [intentSha256, setIntentSha256] = useState('');
  const [intentMimeType, setIntentMimeType] = useState('');
  const [intentFilename, setIntentFilename] = useState('');
  const [intentBusy, setIntentBusy] = useState(false);
  const [intentError, setIntentError] = useState<string | null>(null);
  const [intentResult, setIntentResult] = useState<AdminCredentialUploadIntentDto>();

  const [licenseProfessionalId, setLicenseProfessionalId] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [hospitalId, setHospitalId] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewResult, setReviewResult] = useState<{
    verified?: boolean;
    id?: string;
    status?: string;
    subjectId?: string;
  }>();

  const load = useCallback(() => {
    setLoading(true);
    return authorizedRequest(async (token) => {
      const next =
        queueMode === 'mine'
          ? await fetchMyVerifications(token)
          : await fetchVerificationRequests(token);
      let nextExpiring: VerificationRequestRecord[] = [];
      let nextExpiringError: string | null = null;
      if (queueMode === 'all') {
        try {
          nextExpiring = await fetchExpiringVerifications(token);
        } catch (reason: unknown) {
          nextExpiringError =
            reason instanceof Error
              ? reason.message
              : 'Expiring verifications could not be loaded.';
        }
      }

      const statuses = Array.from(
        new Set(next.map((record) => record.status).filter((status) => status.trim().length > 0)),
      );
      const nextTransitions: Record<string, readonly VerificationAction[]> = {};
      let nextTransitionsError: string | null = null;

      await Promise.all(
        statuses.map(async (status) => {
          try {
            const allowed = await fetchAllowedTransitions(token, status);
            nextTransitions[status] = actionsFromAllowedTransitions(status, allowed);
          } catch (reason: unknown) {
            nextTransitionsError =
              reason instanceof Error
                ? reason.message
                : 'Allowed verification transitions could not be loaded.';
          }
        }),
      );

      return {
        next,
        nextExpiring,
        nextExpiringError,
        nextTransitions,
        nextTransitionsError,
      };
    })
      .then(({ next, nextExpiring, nextExpiringError, nextTransitions, nextTransitionsError }) => {
        setRecords(next);
        setExpiring(nextExpiring);
        setExpiringError(nextExpiringError);
        setTransitionsByStatus(nextTransitions);
        setTransitionsError(nextTransitionsError);
        setError(null);
      })
      .catch((reason: unknown) => {
        setError(
          reason instanceof Error
            ? reason.message
            : queueMode === 'mine'
              ? 'Verifications filed by you could not be loaded.'
              : 'Verification requests could not be loaded.',
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }, [authorizedRequest, queueMode]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitIntake() {
    const subjectId = submitSubjectId.trim();
    if (!subjectId) {
      setSubmitError('Subject ID is required.');
      return;
    }

    const documentIds = submitDocumentIds
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);

    setSubmitBusy(true);
    setSubmitError(null);
    setSubmitNotice(null);
    setSubmittedDetail(undefined);
    try {
      const submitted = await authorizedRequest((token) =>
        submitVerification(token, {
          subjectType: submitSubjectType,
          subjectId,
          credentialType: submitCredentialType.trim() || undefined,
          documentIds: documentIds.length ? documentIds : undefined,
          expiresAt: submitExpiresAt.trim() || undefined,
        }),
      );
      let detail = submitted;
      try {
        detail = await authorizedRequest((token) => fetchVerification(token, submitted.id));
      } catch {
        // Submit response is still shown when get fails.
      }
      setSubmittedDetail(detail);
      setSubmitNotice(`Submitted verification ${detail.id} (${humanizeStatus(detail.status)}).`);
      await load();
    } catch (reason: unknown) {
      setSubmitError(
        reason instanceof Error ? reason.message : 'Verification could not be submitted.',
      );
    } finally {
      setSubmitBusy(false);
    }
  }

  async function createUploadIntent() {
    const subjectId = intentSubjectId.trim();
    const sha256 = intentSha256.trim();
    const mimeType = intentMimeType.trim();
    if (!subjectId || !sha256 || !mimeType) {
      setIntentError('Subject ID, SHA-256 hash, and MIME type are required.');
      setIntentResult(undefined);
      return;
    }

    setIntentBusy(true);
    setIntentError(null);
    setIntentResult(undefined);
    try {
      const result = await authorizedRequest((token) =>
        adminApiForToken(token).verification.createCredentialUploadIntent({
          subjectType: intentSubjectType,
          subjectId,
          sha256,
          mimeType,
          credentialType: intentCredentialType.trim() || undefined,
          filename: intentFilename.trim() || undefined,
        }),
      );
      setIntentResult(result);
    } catch (reason: unknown) {
      setIntentError(
        reason instanceof Error ? reason.message : 'Credential upload intent could not be created.',
      );
    } finally {
      setIntentBusy(false);
    }
  }

  async function submitLicenseReview(kind: 'professional' | 'hospital') {
    const professionalId = licenseProfessionalId.trim();
    const license = licenseNumber.trim();
    const facilityId = hospitalId.trim();
    const registration = registrationNumber.trim();
    if (kind === 'professional' && (!professionalId || !license)) {
      setReviewError('Professional ID and license number are required.');
      setReviewResult(undefined);
      return;
    }
    if (kind === 'hospital' && (!facilityId || !registration)) {
      setReviewError('Hospital ID and registration number are required.');
      setReviewResult(undefined);
      return;
    }
    setReviewBusy(true);
    setReviewError(null);
    setReviewResult(undefined);
    try {
      const result = await authorizedRequest((token) =>
        kind === 'professional'
          ? adminApiForToken(token).verification.verifyProfessionalLicense({
              professionalId,
              licenseNumber: license,
            })
          : adminApiForToken(token).verification.verifyHospitalRegistration({
              hospitalId: facilityId,
              registrationNumber: registration,
            }),
      );
      setReviewResult(result);
      await load();
    } catch (reason: unknown) {
      setReviewError(reason instanceof Error ? reason.message : 'License review could not be submitted.');
    } finally {
      setReviewBusy(false);
    }
  }

  async function decide(id: string, action: VerificationAction) {
    setBusyId(id);
    setRowErrors((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setRowNotices((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    try {
      await authorizedRequest((token) => {
        const verification = adminApiForToken(token).verification;
        switch (action) {
          case 'review':
            return verification.beginReview(id);
          case 'approve':
            return verification.approve(id);
          case 'reject':
            return verification.reject(id);
          case 'suspend':
            return verification.suspend(id);
          case 'revoke':
            return verification.revoke(id);
          case 'expire':
            return verification.expire(id);
          case 'resubmit':
            return verification.resubmit(id);
        }
      });
      setRowNotices((current) => ({
        ...current,
        [id]: `${actionLabel[action]} completed.`,
      }));
      await load();
    } catch (reason: unknown) {
      setRowErrors((current) => ({
        ...current,
        [id]: reason instanceof Error ? reason.message : 'The verification action failed.',
      }));
    } finally {
      setBusyId(null);
      setConfirmState(undefined);
    }
  }

  async function loadTrust(record: VerificationRequestRecord) {
    setBusyId(record.id);
    setTrustErrors((current) => {
      const next = { ...current };
      delete next[record.id];
      return next;
    });
    try {
      const trust = await authorizedRequest((token) =>
        fetchSubjectTrust(token, record.subjectType, record.subjectId),
      );
      setTrustByRecordId((current) => ({ ...current, [record.id]: trust }));
    } catch (reason: unknown) {
      setTrustErrors((current) => ({
        ...current,
        [record.id]: reason instanceof Error ? reason.message : 'Subject trust could not be loaded.',
      }));
    } finally {
      setBusyId(null);
    }
  }

  async function loadDetail(record: VerificationRequestRecord) {
    setBusyId(record.id);
    setDetailErrors((current) => {
      const next = { ...current };
      delete next[record.id];
      return next;
    });
    try {
      const detail = await authorizedRequest((token) => fetchVerification(token, record.id));
      setDetailByRecordId((current) => ({ ...current, [record.id]: detail }));
    } catch (reason: unknown) {
      setDetailErrors((current) => ({
        ...current,
        [record.id]:
          reason instanceof Error ? reason.message : 'Verification detail could not be loaded.',
      }));
    } finally {
      setBusyId(null);
    }
  }

  async function saveDocumentStatus(recordId: string, documentId: string) {
    const form = documentForms[documentId] ?? { scanStatus: '', moderationStatus: '' };
    const scanStatus = form.scanStatus.trim();
    const moderationStatus = form.moderationStatus.trim();
    if (!scanStatus && !moderationStatus) {
      setDetailErrors((current) => ({
        ...current,
        [recordId]: 'Enter a scan status and/or moderation status before updating.',
      }));
      return;
    }

    setBusyId(recordId);
    setDetailErrors((current) => {
      const next = { ...current };
      delete next[recordId];
      return next;
    });
    setDocumentNotices((current) => {
      const next = { ...current };
      delete next[documentId];
      return next;
    });
    try {
      const updated = await authorizedRequest((token) =>
        updateCredentialDocumentStatus(token, documentId, {
          ...(scanStatus ? { scanStatus } : {}),
          ...(moderationStatus ? { moderationStatus } : {}),
        }),
      );
      const updatedRecord =
        updated && typeof updated === 'object' ? (updated as Record<string, unknown>) : {};
      const returnedId =
        typeof updatedRecord.id === 'string' && updatedRecord.id.trim()
          ? updatedRecord.id.trim()
          : documentId;
      const returnedScan =
        typeof updatedRecord.scanStatus === 'string' ? updatedRecord.scanStatus : 'not provided';
      const returnedModeration =
        typeof updatedRecord.moderationStatus === 'string'
          ? updatedRecord.moderationStatus
          : 'not provided';
      setDocumentNotices((current) => ({
        ...current,
        [documentId]: `${returnedId}: scan ${returnedScan} · moderation ${returnedModeration}`,
      }));
    } catch (reason: unknown) {
      setDetailErrors((current) => ({
        ...current,
        [recordId]:
          reason instanceof Error
            ? reason.message
            : 'Credential document status could not be updated.',
      }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AdminPage
      title="Identity & Credential Verifications"
      description="Triage pending identity and clinical credential requests, audit expiring certifications, and register license intake records."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {error ? <AdminAlert tone="error" message={error} /> : null}
      {transitionsError ? <AdminAlert tone="error" message={transitionsError} /> : null}

      <AdminTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'queue', label: 'Review Queue', count: records.length },
          { id: 'expiring', label: 'Expiring', count: expiring.length },
          { id: 'intake', label: 'Submit Verification' },
          { id: 'credentials', label: 'Upload Intents & License Intake' },
        ]}
      />

      {tab === 'queue' ? (
        <>
          <AdminToolbar>
            <AdminButton
              size="sm"
              tone={queueMode === 'all' ? 'selected' : 'default'}
              onClick={() => setQueueMode('all')}
            >
              All requests
            </AdminButton>
            <AdminButton
              size="sm"
              tone={queueMode === 'mine' ? 'selected' : 'default'}
              onClick={() => setQueueMode('mine')}
            >
              Filed by me
            </AdminButton>
          </AdminToolbar>

          {loading && records.length === 0 ? (
            <AdminState
              title="Loading verifications"
              detail={
                queueMode === 'mine'
                  ? 'Retrieving verification requests filed under your operator account.'
                  : 'Retrieving active verification requests and allowed transitions.'
              }
            />
          ) : null}

          {!loading && !error && records.length === 0 ? (
            <AdminState
              title="No verification requests"
              detail={
                queueMode === 'mine'
                  ? 'No verification requests were filed by your account.'
                  : 'The verification review queue is currently empty.'
              }
            />
          ) : null}

          {records.map((record) => {
            const trust = trustByRecordId[record.id];
            const detail = detailByRecordId[record.id];
            const actions = transitionsByStatus[record.status] ?? [];
            const documentIds = detail?.documentIds ?? [];
            const isBusy = busyId === record.id;

            return (
              <AdminPanel
                key={record.id}
                title={`${humanizeStatus(record.subjectType)} · ${record.subjectId}`}
                meta={`Request ID: ${record.id}`}
                actions={<StatusBadge status={record.status} />}
              >
                <div className="ln-toolbar">
                  {actions.map((action) => {
                    const isDestructive = DESTRUCTIVE_ACTIONS.has(action);
                    return (
                      <AdminButton
                        key={action}
                        size="sm"
                        variant={action === 'approve' ? 'primary' : isDestructive ? 'danger' : 'default'}
                        disabled={isBusy}
                        onClick={() => {
                          if (isDestructive) {
                            setConfirmState({
                              id: record.id,
                              label: `${record.subjectType} ${record.subjectId}`,
                              action,
                            });
                          } else {
                            void decide(record.id, action);
                          }
                        }}
                      >
                        {actionLabel[action]}
                      </AdminButton>
                    );
                  })}
                  <AdminButton size="sm" disabled={isBusy} onClick={() => void loadDetail(record)}>
                    Load detail
                  </AdminButton>
                  <AdminButton
                    size="sm"
                    disabled={isBusy || !record.subjectId}
                    onClick={() => void loadTrust(record)}
                  >
                    Load trust
                  </AdminButton>
                </div>

                {rowNotices[record.id] ? <AdminAlert tone="success" message={rowNotices[record.id]} /> : null}
                {rowErrors[record.id] ? <AdminAlert tone="error" message={rowErrors[record.id]} /> : null}
                {detailErrors[record.id] ? <AdminAlert tone="error" message={detailErrors[record.id]} /> : null}
                {trustErrors[record.id] ? <AdminAlert tone="error" message={trustErrors[record.id]} /> : null}

                {detail ? (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--ln-border)' }}>
                    <AdminFacts
                      items={[
                        { label: 'Credential type', value: textOrMissing(detail.credentialType) },
                        { label: 'Submitted by', value: textOrMissing(detail.submittedBy), mono: true },
                        { label: 'Expires', value: formatWhen(detail.expiresAt) },
                        { label: 'Updated', value: formatWhen(detail.updatedAt) },
                        {
                          label: 'Notes',
                          value: detail.notes?.length ? detail.notes.join(' · ') : 'None returned',
                        },
                        {
                          label: 'Evidence',
                          value:
                            detail.evidence && Object.keys(detail.evidence).length > 0
                              ? JSON.stringify(detail.evidence)
                              : 'None returned',
                          mono: true,
                        },
                      ]}
                    />

                    {documentIds.length > 0 ? (
                      <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
                        {documentIds.map((documentId) => {
                          const form = documentForms[documentId] ?? {
                            scanStatus: '',
                            moderationStatus: '',
                          };
                          return (
                            <div
                              key={documentId}
                              style={{
                                padding: 12,
                                border: '1px solid var(--ln-border)',
                                borderRadius: 8,
                                background: '#FAFBF9',
                              }}
                            >
                              <div style={{ marginBottom: 8, fontWeight: 700, fontSize: 12 }}>
                                Document <CopyableId value={documentId} />
                              </div>
                              <div className="ln-form-grid">
                                <AdminField label="Scan status">
                                  <input
                                    className="ln-input"
                                    value={form.scanStatus}
                                    placeholder="e.g. clean, infected, pending"
                                    onChange={(event) =>
                                      setDocumentForms((current) => ({
                                        ...current,
                                        [documentId]: { ...form, scanStatus: event.target.value },
                                      }))
                                    }
                                  />
                                </AdminField>
                                <AdminField label="Moderation status">
                                  <input
                                    className="ln-input"
                                    value={form.moderationStatus}
                                    placeholder="e.g. approved, flagged"
                                    onChange={(event) =>
                                      setDocumentForms((current) => ({
                                        ...current,
                                        [documentId]: { ...form, moderationStatus: event.target.value },
                                      }))
                                    }
                                  />
                                </AdminField>
                                <div>
                                  <AdminButton
                                    size="sm"
                                    disabled={isBusy}
                                    onClick={() => void saveDocumentStatus(record.id, documentId)}
                                  >
                                    Update document status
                                  </AdminButton>
                                </div>
                              </div>
                              {documentNotices[documentId] ? (
                                <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--ln-ok-ink)', fontWeight: 600 }}>
                                  {documentNotices[documentId]}
                                </p>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {trust ? (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--ln-border)' }}>
                    <AdminFacts
                      items={[
                        { label: 'Trust state', value: humanizeStatus(trust.verificationState) },
                        { label: 'Directory eligible', value: trust.directoryEligible ? 'Yes' : 'No' },
                        { label: 'Consultation eligible', value: trust.consultationEligible ? 'Yes' : 'No' },
                        { label: 'Last verified', value: formatWhen(trust.lastVerifiedAt) },
                        { label: 'Verified until', value: formatWhen(trust.verifiedUntil) },
                        {
                          label: 'Trust badges',
                          value:
                            trust.trustBadges.length === 0
                              ? 'None'
                              : trust.trustBadges
                                  .map((badge) =>
                                    badge && typeof badge === 'object' && 'code' in badge
                                      ? String((badge as { code?: unknown }).code ?? 'badge')
                                      : 'badge',
                                  )
                                  .join(', '),
                        },
                      ]}
                    />
                  </div>
                ) : null}
              </AdminPanel>
            );
          })}
        </>
      ) : null}

      {tab === 'expiring' ? (
        <>
          {expiringError ? <AdminAlert tone="error" message={expiringError} /> : null}
          {!loading && !expiringError && expiring.length === 0 ? (
            <AdminState
              title="No expiring verifications"
              detail="No approved credentials are currently approaching expiration."
            />
          ) : null}
          {expiring.length > 0 ? (
            <div className="ln-table-wrap">
              <table className="ln-table">
                <thead>
                  <tr>
                    <th>Request ID</th>
                    <th>Subject Type</th>
                    <th>Subject ID</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {expiring.map((record) => (
                    <tr key={`expiring-${record.id}`}>
                      <td>
                        <CopyableId value={record.id} />
                      </td>
                      <td>{humanizeStatus(record.subjectType)}</td>
                      <td className="ln-mono">{record.subjectId}</td>
                      <td>
                        <StatusBadge status={record.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}

      {tab === 'intake' ? (
        <AdminPanel
          title="Submit verification for review"
          meta="Creates a submitted verification record for manual review. This does not auto-approve."
        >
          {submitError ? <AdminAlert tone="error" message={submitError} /> : null}
          {submitNotice ? <AdminAlert tone="success" message={submitNotice} /> : null}

          <div className="ln-form-grid">
            <AdminField label="Subject type">
              <select
                className="ln-input"
                value={submitSubjectType}
                onChange={(event) =>
                  setSubmitSubjectType(event.target.value as AdminVerificationSubjectType)
                }
              >
                {subjectTypeOptions.map((type) => (
                  <option key={type} value={type}>
                    {humanizeStatus(type)}
                  </option>
                ))}
              </select>
            </AdminField>
            <AdminField label="Subject ID">
              <input
                className="ln-input ln-mono"
                value={submitSubjectId}
                onChange={(event) => setSubmitSubjectId(event.target.value)}
                placeholder="Required real subject ID"
              />
            </AdminField>
            <AdminField label="Credential type (optional)">
              <input
                className="ln-input"
                value={submitCredentialType}
                onChange={(event) => setSubmitCredentialType(event.target.value)}
                placeholder="e.g. medical_license"
              />
            </AdminField>
            <AdminField label="Document IDs (comma-separated)">
              <input
                className="ln-input ln-mono"
                value={submitDocumentIds}
                onChange={(event) => setSubmitDocumentIds(event.target.value)}
                placeholder="doc-1, doc-2"
              />
            </AdminField>
            <AdminField label="Expires at (ISO timestamp)">
              <input
                className="ln-input ln-mono"
                value={submitExpiresAt}
                onChange={(event) => setSubmitExpiresAt(event.target.value)}
                placeholder="2027-12-31T00:00:00Z"
              />
            </AdminField>
            <div>
              <AdminButton variant="primary" disabled={submitBusy} onClick={() => void submitIntake()}>
                {submitBusy ? 'Submitting...' : 'Submit for review'}
              </AdminButton>
            </div>
          </div>

          {submittedDetail ? (
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--ln-border)' }}>
              <AdminFacts
                items={[
                  { label: 'Verification ID', value: submittedDetail.id, mono: true },
                  { label: 'Subject', value: `${submittedDetail.subjectType} · ${submittedDetail.subjectId}`, mono: true },
                  { label: 'Status', value: humanizeStatus(submittedDetail.status) },
                  { label: 'Credential', value: textOrMissing(submittedDetail.credentialType) },
                  { label: 'Submitted by', value: textOrMissing(submittedDetail.submittedBy), mono: true },
                  { label: 'Expires', value: formatWhen(submittedDetail.expiresAt) },
                ]}
              />
            </div>
          ) : null}
        </AdminPanel>
      ) : null}

      {tab === 'credentials' ? (
        <>
          <AdminPanel
            title="Create credential upload intent"
            meta="Issues a private upload intent record. Files are uploaded separately by the client."
          >
            {intentError ? <AdminAlert tone="error" message={intentError} /> : null}
            <div className="ln-form-grid">
              <AdminField label="Subject type">
                <select
                  className="ln-input"
                  value={intentSubjectType}
                  onChange={(event) =>
                    setIntentSubjectType(event.target.value as AdminVerificationSubjectType)
                  }
                >
                  {subjectTypeOptions.map((type) => (
                    <option key={type} value={type}>
                      {humanizeStatus(type)}
                    </option>
                  ))}
                </select>
              </AdminField>
              <AdminField label="Subject ID">
                <input
                  className="ln-input ln-mono"
                  value={intentSubjectId}
                  onChange={(event) => setIntentSubjectId(event.target.value)}
                />
              </AdminField>
              <AdminField label="SHA-256 hash">
                <input
                  className="ln-input ln-mono"
                  value={intentSha256}
                  onChange={(event) => setIntentSha256(event.target.value)}
                />
              </AdminField>
              <AdminField label="MIME type">
                <input
                  className="ln-input ln-mono"
                  value={intentMimeType}
                  onChange={(event) => setIntentMimeType(event.target.value)}
                  placeholder="application/pdf"
                />
              </AdminField>
              <AdminField label="Credential type (optional)">
                <input
                  className="ln-input"
                  value={intentCredentialType}
                  onChange={(event) => setIntentCredentialType(event.target.value)}
                />
              </AdminField>
              <AdminField label="Filename (optional)">
                <input
                  className="ln-input"
                  value={intentFilename}
                  onChange={(event) => setIntentFilename(event.target.value)}
                />
              </AdminField>
              <div>
                <AdminButton variant="primary" disabled={intentBusy} onClick={() => void createUploadIntent()}>
                  {intentBusy ? 'Creating...' : 'Create upload intent'}
                </AdminButton>
              </div>
            </div>
            {intentResult ? (
              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--ln-border)' }}>
                <AdminAlert
                  tone="info"
                  message="Upload intent created. The credential file itself has not been uploaded from this console."
                />
                <AdminFacts
                  items={[
                    { label: 'Document ID', value: textOrMissing(intentResult.document?.id), mono: true },
                    { label: 'Object key', value: textOrMissing(intentResult.upload?.objectKey), mono: true },
                    { label: 'Scan status', value: textOrMissing(intentResult.upload?.scanStatus) },
                    { label: 'Moderation status', value: textOrMissing(intentResult.upload?.moderationStatus) },
                  ]}
                />
              </div>
            ) : null}
          </AdminPanel>

          <AdminPanel
            title="License & hospital registration review intake"
            meta="Files a pending manual review record for a professional license or hospital registration number."
          >
            {reviewError ? <AdminAlert tone="error" message={reviewError} /> : null}
            <div className="ln-form-grid">
              <AdminField label="Professional ID">
                <input
                  className="ln-input ln-mono"
                  value={licenseProfessionalId}
                  onChange={(event) => setLicenseProfessionalId(event.target.value)}
                />
              </AdminField>
              <AdminField label="License number">
                <input
                  className="ln-input ln-mono"
                  value={licenseNumber}
                  onChange={(event) => setLicenseNumber(event.target.value)}
                />
              </AdminField>
              <div>
                <AdminButton
                  disabled={reviewBusy}
                  onClick={() => void submitLicenseReview('professional')}
                >
                  Submit professional license
                </AdminButton>
              </div>
            </div>

            <div className="ln-form-grid" style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--ln-border)' }}>
              <AdminField label="Hospital ID">
                <input
                  className="ln-input ln-mono"
                  value={hospitalId}
                  onChange={(event) => setHospitalId(event.target.value)}
                />
              </AdminField>
              <AdminField label="Registration number">
                <input
                  className="ln-input ln-mono"
                  value={registrationNumber}
                  onChange={(event) => setRegistrationNumber(event.target.value)}
                />
              </AdminField>
              <div>
                <AdminButton
                  disabled={reviewBusy}
                  onClick={() => void submitLicenseReview('hospital')}
                >
                  Submit hospital registration
                </AdminButton>
              </div>
            </div>

            {reviewResult ? (
              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--ln-border)' }}>
                <AdminFacts
                  items={[
                    { label: 'Record ID', value: textOrMissing(reviewResult.id), mono: true },
                    { label: 'Subject ID', value: textOrMissing(reviewResult.subjectId), mono: true },
                    { label: 'Status', value: humanizeStatus(reviewResult.status) },
                    { label: 'Verified', value: reviewResult.verified ? 'Yes' : 'No (pending manual review)' },
                  ]}
                />
              </div>
            ) : null}
          </AdminPanel>
        </>
      ) : null}

      <AdminConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState ? `${actionLabel[confirmState.action]} verification?` : ''}
        detail={
          confirmState
            ? `This will mark ${confirmState.label} as ${confirmState.action} and update subject trust eligibility.`
            : ''
        }
        confirmLabel={confirmState ? actionLabel[confirmState.action] : 'Confirm'}
        destructive
        busy={Boolean(busyId)}
        onCancel={() => setConfirmState(undefined)}
        onConfirm={() => {
          if (confirmState) {
            void decide(confirmState.id, confirmState.action);
          }
        }}
      />
    </AdminPage>
  );
}

type VerificationAction =
  | 'review'
  | 'approve'
  | 'reject'
  | 'suspend'
  | 'revoke'
  | 'expire'
  | 'resubmit';

const actionLabel: Record<VerificationAction, string> = {
  review: 'Start review',
  approve: 'Approve',
  reject: 'Reject',
  suspend: 'Suspend',
  revoke: 'Revoke',
  expire: 'Expire',
  resubmit: 'Resubmit',
};

function actionsFromAllowedTransitions(
  currentStatus: string,
  allowed: readonly string[],
): VerificationAction[] {
  const actions: VerificationAction[] = [];
  for (const next of allowed) {
    if (next === 'in_review') {
      actions.push('review');
      continue;
    }
    if (next === 'approved') {
      actions.push('approve');
      continue;
    }
    if (next === 'rejected') {
      actions.push('reject');
      continue;
    }
    if (next === 'suspended') {
      actions.push('suspend');
      continue;
    }
    if (next === 'revoked') {
      actions.push('revoke');
      continue;
    }
    if (next === 'expired') {
      actions.push('expire');
      continue;
    }
    if (
      next === 'submitted' &&
      (currentStatus === 'rejected' || currentStatus === 'expired')
    ) {
      actions.push('resubmit');
    }
  }
  return Array.from(new Set(actions));
}

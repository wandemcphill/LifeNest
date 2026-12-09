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

export default function VerificationsPage() {
  const { authorizedRequest } = useAdminAuth();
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
      for (const status of statuses) {
        try {
          const allowed = await fetchAllowedTransitions(token, status);
          nextTransitions[status] = actionsFromAllowedTransitions(status, allowed);
        } catch (reason: unknown) {
          nextTransitionsError =
            reason instanceof Error
              ? reason.message
              : 'Allowed verification transitions could not be loaded.';
        }
      }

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
      setSubmitError('Subject id is required. Do not submit without a real subject id.');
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
      setSubmitNotice(
        `Submitted ${detail.id} · status ${detail.status}. Evidence and notes may be stripped on submit.`,
      );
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
      setIntentError('Subject id, SHA-256, and MIME type are required.');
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
      setReviewError('Professional id and license number are required.');
      setReviewResult(undefined);
      return;
    }
    if (kind === 'hospital' && (!facilityId || !registration)) {
      setReviewError('Hospital id and registration number are required.');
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
      await load();
    } catch (reason: unknown) {
      setRowErrors((current) => ({
        ...current,
        [id]: reason instanceof Error ? reason.message : 'The verification action failed.',
      }));
    } finally {
      setBusyId(null);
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
        [documentId]: `${returnedId} scan ${returnedScan} · moderation ${returnedModeration}`,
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
    <main style={{ minHeight: '100vh', padding: 32, background: '#F6F4F0', color: '#18181B' }}>
      <h1 style={{ marginTop: 0 }}>Verifications</h1>

      <section
        style={{
          marginBottom: 24,
          padding: 16,
          border: '1px solid #D6D3D1',
          borderRadius: 8,
          background: 'white',
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Submit verification</h2>
        <p style={{ marginTop: 0, color: '#57534E', fontSize: 13 }}>
          Creates a submitted record for review. Subject id is required. This does not approve.
        </p>
        <div style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Subject type
            <select
              value={submitSubjectType}
              onChange={(event) =>
                setSubmitSubjectType(event.target.value as AdminVerificationSubjectType)
              }
              style={{ padding: 8 }}
            >
              {subjectTypeOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Subject id
            <input
              value={submitSubjectId}
              onChange={(event) => setSubmitSubjectId(event.target.value)}
              style={{ padding: 8 }}
            />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Credential type (optional)
            <input
              value={submitCredentialType}
              onChange={(event) => setSubmitCredentialType(event.target.value)}
              style={{ padding: 8 }}
            />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Document ids (comma-separated, optional)
            <input
              value={submitDocumentIds}
              onChange={(event) => setSubmitDocumentIds(event.target.value)}
              style={{ padding: 8 }}
            />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Expires at (optional)
            <input
              value={submitExpiresAt}
              onChange={(event) => setSubmitExpiresAt(event.target.value)}
              style={{ padding: 8 }}
              placeholder="ISO timestamp"
            />
          </label>
          <button
            type="button"
            disabled={submitBusy}
            onClick={() => void submitIntake()}
            style={{ justifySelf: 'start', padding: '8px 12px' }}
          >
            {submitBusy ? 'Submitting…' : 'Submit for review'}
          </button>
        </div>
        {submitError ? <p style={{ color: '#991B1B' }}>{submitError}</p> : null}
        {submitNotice ? <p style={{ color: '#166534' }}>{submitNotice}</p> : null}
        {submittedDetail ? (
          <div style={{ marginTop: 8, fontSize: 13, color: '#3F3F46' }}>
            <div>
              {submittedDetail.id} · {submittedDetail.subjectType} {submittedDetail.subjectId} ·{' '}
              {submittedDetail.status}
            </div>
            <div>
              Credential {submittedDetail.credentialType ?? 'not provided'} · submitted by{' '}
              {submittedDetail.submittedBy ?? 'not provided'}
            </div>
            <div>Expires {submittedDetail.expiresAt ?? 'not provided'}</div>
          </div>
        ) : null}
      </section>

      <section
        style={{
          marginBottom: 24,
          padding: 16,
          border: '1px solid #D6D3D1',
          borderRadius: 8,
          background: 'white',
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Credential upload intent</h2>
        <p style={{ marginTop: 0, color: '#57534E', fontSize: 13 }}>
          Creates a private upload intent only. The file is not uploaded from this page.
        </p>
        <div style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Subject type
            <select
              value={intentSubjectType}
              onChange={(event) =>
                setIntentSubjectType(event.target.value as AdminVerificationSubjectType)
              }
              style={{ padding: 8 }}
            >
              {subjectTypeOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Subject id
            <input
              value={intentSubjectId}
              onChange={(event) => setIntentSubjectId(event.target.value)}
              style={{ padding: 8 }}
            />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            SHA-256
            <input
              value={intentSha256}
              onChange={(event) => setIntentSha256(event.target.value)}
              style={{ padding: 8 }}
            />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            MIME type
            <input
              value={intentMimeType}
              onChange={(event) => setIntentMimeType(event.target.value)}
              style={{ padding: 8 }}
            />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Credential type (optional)
            <input
              value={intentCredentialType}
              onChange={(event) => setIntentCredentialType(event.target.value)}
              style={{ padding: 8 }}
            />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Filename (optional)
            <input
              value={intentFilename}
              onChange={(event) => setIntentFilename(event.target.value)}
              style={{ padding: 8 }}
            />
          </label>
          <button
            type="button"
            disabled={intentBusy}
            onClick={() => void createUploadIntent()}
            style={{ justifySelf: 'start', padding: '8px 12px' }}
          >
            {intentBusy ? 'Creating intent…' : 'Create upload intent'}
          </button>
        </div>
        {intentError ? <p style={{ color: '#991B1B' }}>{intentError}</p> : null}
        {intentResult ? (
          <div style={{ marginTop: 8, fontSize: 13, color: '#3F3F46' }}>
            <div>Intent only. The file was not uploaded.</div>
            <div>Document {intentResult.document?.id ?? 'not returned'}</div>
            <div>
              Object key{' '}
              {intentResult.document?.objectKey ?? intentResult.upload?.objectKey ?? 'not returned'}
            </div>
            <div>
              Allowed{' '}
              {intentResult.upload?.allowed === true
                ? 'yes'
                : intentResult.upload?.allowed === false
                  ? 'no'
                  : 'not returned'}
            </div>
            <div>
              Scan{' '}
              {intentResult.upload?.scanStatus ??
                intentResult.document?.scanStatus ??
                'not returned'}
            </div>
            <div>
              Moderation{' '}
              {intentResult.upload?.moderationStatus ??
                intentResult.document?.moderationStatus ??
                'not returned'}
            </div>
            <div>
              Private{' '}
              {intentResult.document?.private === true
                ? 'yes'
                : intentResult.document?.private === false
                  ? 'no'
                  : 'not returned'}
            </div>
            <div>Signed URL {intentResult.upload?.signedUrl ? 'returned' : 'not returned'}</div>
          </div>
        ) : null}
      </section>

      <section
        style={{
          marginBottom: 24,
          padding: 16,
          border: '1px solid #D6D3D1',
          borderRadius: 8,
          background: 'white',
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 18 }}>License review intake</h2>
        <p style={{ marginTop: 0, color: '#57534E', fontSize: 13 }}>
          Submits a license or registration for review. It does not approve or mark the record verified.
        </p>
        <div style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Professional id
            <input value={licenseProfessionalId} onChange={(event) => setLicenseProfessionalId(event.target.value)} style={{ padding: 8 }} />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            License number
            <input value={licenseNumber} onChange={(event) => setLicenseNumber(event.target.value)} style={{ padding: 8 }} />
          </label>
          <button type="button" disabled={reviewBusy} onClick={() => void submitLicenseReview('professional')} style={{ justifySelf: 'start', padding: '8px 12px' }}>
            Submit professional license
          </button>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Hospital id
            <input value={hospitalId} onChange={(event) => setHospitalId(event.target.value)} style={{ padding: 8 }} />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            Registration number
            <input value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} style={{ padding: 8 }} />
          </label>
          <button type="button" disabled={reviewBusy} onClick={() => void submitLicenseReview('hospital')} style={{ justifySelf: 'start', padding: '8px 12px' }}>
            Submit hospital registration
          </button>
        </div>
        {reviewError ? <p style={{ color: '#991B1B' }}>{reviewError}</p> : null}
        {reviewResult ? (
          <div style={{ marginTop: 8, fontSize: 13, color: '#3F3F46' }}>
            <div>Verified {reviewResult.verified === true ? 'yes' : 'no'}</div>
            <div>Status {reviewResult.status ?? 'not returned'}</div>
            <div>Id {reviewResult.id ?? 'not returned'}</div>
            <div>Subject {reviewResult.subjectId ?? 'not returned'}</div>
          </div>
        ) : null}
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          disabled={loading || queueMode === 'all'}
          onClick={() => setQueueMode('all')}
          style={{ padding: '8px 12px' }}
        >
          Review queue
        </button>
        <button
          type="button"
          disabled={loading || queueMode === 'mine'}
          onClick={() => setQueueMode('mine')}
          style={{ padding: '8px 12px' }}
        >
          Filed by me
        </button>
      </div>

      {loading ? (
        <p>
          {queueMode === 'mine'
            ? 'Loading verifications filed by you.'
            : 'Loading verification requests.'}
        </p>
      ) : null}
      {error ? <p>{error}</p> : null}
      {transitionsError ? <p>{transitionsError}</p> : null}
      {!loading && !error && records.length === 0 ? (
        <p>
          {queueMode === 'mine'
            ? 'No verifications filed by you were returned. Evidence and notes are stripped on this endpoint.'
            : 'No verification requests.'}
        </p>
      ) : null}
      {queueMode === 'mine' && records.length > 0 ? (
        <p style={{ color: '#57534E', fontSize: 13 }}>
          Filed by me. Evidence and notes are stripped by the API.
        </p>
      ) : null}
      <ul>
        {records.map((record) => {
          const trust = trustByRecordId[record.id];
          const detail = detailByRecordId[record.id];
          const actions = transitionsByStatus[record.status] ?? [];
          const documentIds = detail?.documentIds ?? [];
          return (
            <li key={record.id} style={{ marginBottom: 12 }}>
              <div>
                {record.id} · {record.subjectType} {record.subjectId} · {record.status}
              </div>
              {actions.map((action) => (
                <button
                  key={action}
                  type="button"
                  disabled={busyId === record.id}
                  onClick={() => void decide(record.id, action)}
                  style={{ marginRight: 8 }}
                >
                  {actionLabel[action]}
                </button>
              ))}
              <button
                type="button"
                disabled={busyId === record.id}
                onClick={() => void loadDetail(record)}
                style={{ marginRight: 8 }}
              >
                Load detail
              </button>
              <button
                type="button"
                disabled={busyId === record.id || !record.subjectId}
                onClick={() => void loadTrust(record)}
                style={{ marginRight: 8 }}
              >
                Load trust
              </button>
              {rowErrors[record.id] ? <p>{rowErrors[record.id]}</p> : null}
              {detailErrors[record.id] ? <p>{detailErrors[record.id]}</p> : null}
              {trustErrors[record.id] ? <p>{trustErrors[record.id]}</p> : null}
              {detail ? (
                <div style={{ marginTop: 8, fontSize: 13, color: '#3F3F46' }}>
                  <div>
                    Credential {detail.credentialType ?? 'not provided'} · submitted by{' '}
                    {detail.submittedBy ?? 'not provided'}
                  </div>
                  <div>
                    Expires {detail.expiresAt ?? 'not provided'} · updated{' '}
                    {detail.updatedAt ?? 'not provided'}
                  </div>
                  <div>
                    Notes{' '}
                    {!detail.notes || detail.notes.length === 0
                      ? 'none returned'
                      : detail.notes.join(' · ')}
                  </div>
                  <div>
                    Evidence{' '}
                    {detail.evidence && Object.keys(detail.evidence).length > 0
                      ? JSON.stringify(detail.evidence)
                      : 'none returned'}
                  </div>
                  <div>
                    Documents{' '}
                    {documentIds.length === 0 ? 'none returned' : documentIds.join(', ')}
                  </div>
                  {documentIds.map((documentId) => {
                    const form = documentForms[documentId] ?? {
                      scanStatus: '',
                      moderationStatus: '',
                    };
                    return (
                      <div key={documentId} style={{ marginTop: 8 }}>
                        <div>Document {documentId}</div>
                        <input
                          value={form.scanStatus}
                          placeholder="scan status"
                          onChange={(event) =>
                            setDocumentForms((current) => ({
                              ...current,
                              [documentId]: {
                                ...form,
                                scanStatus: event.target.value,
                              },
                            }))
                          }
                          style={{ marginRight: 8 }}
                        />
                        <input
                          value={form.moderationStatus}
                          placeholder="moderation status"
                          onChange={(event) =>
                            setDocumentForms((current) => ({
                              ...current,
                              [documentId]: {
                                ...form,
                                moderationStatus: event.target.value,
                              },
                            }))
                          }
                          style={{ marginRight: 8 }}
                        />
                        <button
                          type="button"
                          disabled={busyId === record.id}
                          onClick={() => void saveDocumentStatus(record.id, documentId)}
                        >
                          Update document status
                        </button>
                        {documentNotices[documentId] ? (
                          <p>{documentNotices[documentId]}</p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
              {trust ? (
                <div style={{ marginTop: 8, fontSize: 13, color: '#3F3F46' }}>
                  <div>
                    Trust state {trust.verificationState} · directory{' '}
                    {String(trust.directoryEligible)} · consultation{' '}
                    {String(trust.consultationEligible)}
                  </div>
                  <div>
                    Last verified {trust.lastVerifiedAt ?? 'not provided'} · until{' '}
                    {trust.verifiedUntil ?? 'not provided'}
                  </div>
                  <div>
                    Badges{' '}
                    {trust.trustBadges.length === 0
                      ? 'none returned'
                      : trust.trustBadges
                          .map((badge) => {
                            if (badge && typeof badge === 'object' && 'code' in badge) {
                              return String((badge as { code?: unknown }).code ?? 'badge');
                            }
                            return 'badge';
                          })
                          .join(', ')}
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {queueMode === 'all' ? (
        <section style={{ marginTop: 32 }}>
          <h2>Expiring</h2>
          {expiringError ? <p>{expiringError}</p> : null}
          {!loading && !expiringError && expiring.length === 0 ? (
            <p>No expiring verifications.</p>
          ) : null}
          <ul>
            {expiring.map((record) => (
              <li key={`expiring-${record.id}`} style={{ marginBottom: 8 }}>
                {record.id} · {record.subjectType} {record.subjectId} · {record.status}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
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

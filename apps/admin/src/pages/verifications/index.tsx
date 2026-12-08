import { useCallback, useEffect, useState } from 'react';
import { adminApiForToken } from '../../lib/admin-api';
import {
  fetchAllowedTransitions,
  fetchExpiringVerifications,
  fetchSubjectTrust,
  fetchVerification,
  fetchVerificationRequests,
  updateCredentialDocumentStatus,
  type SubjectTrustRecord,
  type VerificationDetailRecord,
  type VerificationRequestRecord,
} from '../../modules/verifications/verification-review';
import { useAdminAuth } from '../../modules/auth/admin-auth';

export default function VerificationsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [records, setRecords] = useState<VerificationRequestRecord[]>([]);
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

  const load = useCallback(() => {
    setLoading(true);
    return authorizedRequest(async (token) => {
      const next = await fetchVerificationRequests(token);
      let nextExpiring: VerificationRequestRecord[] = [];
      let nextExpiringError: string | null = null;
      try {
        nextExpiring = await fetchExpiringVerifications(token);
      } catch (reason: unknown) {
        nextExpiringError =
          reason instanceof Error ? reason.message : 'Expiring verifications could not be loaded.';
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
        setError(reason instanceof Error ? reason.message : 'Verification requests could not be loaded.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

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
      {loading ? <p>Loading verification requests.</p> : null}
      {error ? <p>{error}</p> : null}
      {transitionsError ? <p>{transitionsError}</p> : null}
      {!loading && !error && records.length === 0 ? <p>No verification requests.</p> : null}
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

import { useCallback, useEffect, useState } from 'react';
import { adminApiForToken } from '../../lib/admin-api';
import {
  fetchExpiringVerifications,
  fetchSubjectTrust,
  fetchVerificationRequests,
  type SubjectTrustRecord,
  type VerificationRequestRecord,
} from '../../modules/verifications/verification-review';
import { useAdminAuth } from '../../modules/auth/admin-auth';

export default function VerificationsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [records, setRecords] = useState<VerificationRequestRecord[]>([]);
  const [expiring, setExpiring] = useState<VerificationRequestRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expiringError, setExpiringError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [trustByRecordId, setTrustByRecordId] = useState<Record<string, SubjectTrustRecord>>({});
  const [trustErrors, setTrustErrors] = useState<Record<string, string>>({});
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
      return { next, nextExpiring, nextExpiringError };
    })
      .then(({ next, nextExpiring, nextExpiringError }) => {
        setRecords(next);
        setExpiring(nextExpiring);
        setExpiringError(nextExpiringError);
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

  return (
    <main style={{ minHeight: '100vh', padding: 32, background: '#F6F4F0', color: '#18181B' }}>
      <h1 style={{ marginTop: 0 }}>Verifications</h1>
      {loading ? <p>Loading verification requests.</p> : null}
      {error ? <p>{error}</p> : null}
      {!loading && !error && records.length === 0 ? <p>No verification requests.</p> : null}
      <ul>
        {records.map((record) => {
          const trust = trustByRecordId[record.id];
          return (
            <li key={record.id} style={{ marginBottom: 12 }}>
              <div>
                {record.id} · {record.subjectType} {record.subjectId} · {record.status}
              </div>
              {actionsForStatus(record.status).map((action) => (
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
                disabled={busyId === record.id || !record.subjectId}
                onClick={() => void loadTrust(record)}
                style={{ marginRight: 8 }}
              >
                Load trust
              </button>
              {rowErrors[record.id] ? <p>{rowErrors[record.id]}</p> : null}
              {trustErrors[record.id] ? <p>{trustErrors[record.id]}</p> : null}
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

type VerificationAction = 'review' | 'approve' | 'reject' | 'suspend' | 'revoke' | 'expire';

const actionLabel: Record<VerificationAction, string> = {
  review: 'Start review',
  approve: 'Approve',
  reject: 'Reject',
  suspend: 'Suspend',
  revoke: 'Revoke',
  expire: 'Expire',
};

const actionsByStatus: Record<string, readonly VerificationAction[]> = {
  pending: ['review', 'reject'],
  submitted: ['review', 'reject', 'suspend'],
  in_review: ['approve', 'reject', 'suspend', 'revoke'],
  approved: ['suspend', 'revoke', 'expire'],
  suspended: ['review', 'reject', 'revoke'],
};

function actionsForStatus(status: string) {
  return actionsByStatus[status] ?? [];
}

import { useCallback, useEffect, useState } from 'react';
import { adminApiForToken } from '../../lib/admin-api';
import {
  fetchVerificationRequests,
  type VerificationRequestRecord,
} from '../../modules/verifications/verification-review';
import { useAdminAuth } from '../../modules/auth/admin-auth';

export default function VerificationsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [records, setRecords] = useState<VerificationRequestRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    return authorizedRequest((token) => fetchVerificationRequests(token))
      .then((next) => {
        setRecords(next);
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

  return (
    <main style={{ minHeight: '100vh', padding: 32, background: '#F6F4F0', color: '#18181B' }}>
      <h1 style={{ marginTop: 0 }}>Verifications</h1>
      {loading ? <p>Loading verification requests.</p> : null}
      {error ? <p>{error}</p> : null}
      {!loading && !error && records.length === 0 ? <p>No verification requests.</p> : null}
      <ul>
        {records.map((record) => (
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
            {rowErrors[record.id] ? <p>{rowErrors[record.id]}</p> : null}
          </li>
        ))}
      </ul>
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

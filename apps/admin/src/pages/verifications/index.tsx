import { useEffect, useState } from 'react';
import {
  fetchVerificationRequests,
  type VerificationRequestRecord,
} from '../../modules/verifications/verification-review';
import { useAdminAuth } from '../../modules/auth/admin-auth';

export default function VerificationsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [records, setRecords] = useState<VerificationRequestRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    authorizedRequest((token) => fetchVerificationRequests(token))
      .then((next) => {
        if (!cancelled) {
          setRecords(next);
          setError(null);
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : 'Verification requests could not be loaded.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [authorizedRequest]);

  return (
    <main style={{ minHeight: '100vh', padding: 32, background: '#F6F4F0', color: '#18181B' }}>
      <h1 style={{ marginTop: 0 }}>Verifications</h1>
      {loading ? <p>Loading verification requests.</p> : null}
      {error ? <p>{error}</p> : null}
      {!loading && !error && records.length === 0 ? <p>No verification requests.</p> : null}
      <ul>
        {records.map((record) => (
          <li key={record.id}>
            {record.id} · {record.subjectType} {record.subjectId} · {record.status}
          </li>
        ))}
      </ul>
    </main>
  );
}

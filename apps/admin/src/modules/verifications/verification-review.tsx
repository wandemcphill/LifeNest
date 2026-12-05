
import { resolveAdminApiBaseUrl } from '../../lib/admin-runtime-config';

export type VerificationRequestRecord = {
  id: string;
  status: string;
  subjectType: string;
  subjectId: string;
};

export async function fetchVerificationRequests(accessToken?: string) {
  const response = await fetch(`${resolveAdminApiBaseUrl()}/verification/requests`, {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });

  if (!response.ok) {
    throw new Error(`Verification request failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as unknown;
  const records = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { requests?: unknown }).requests)
      ? (payload as { requests: unknown[] }).requests
      : payload && typeof payload === 'object' && Array.isArray((payload as { items?: unknown }).items)
        ? (payload as { items: unknown[] }).items
        : [];

  return records.map((record, index) => normalizeVerificationRequest(record, index));
}

function normalizeVerificationRequest(record: unknown, index: number): VerificationRequestRecord {
  const value = record && typeof record === 'object' ? (record as Record<string, unknown>) : {};
  return {
    id: stringField(value.id, `verification-${index + 1}`),
    status: stringField(value.status, 'unknown'),
    subjectType: stringField(value.subjectType, 'subject'),
    subjectId: stringField(value.subjectId, ''),
  };
}

function stringField(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

export const pendingProfessionals = [
  {
    name: 'Dr. Adaeze',
    role: 'Gynecologist',
    status: 'pending',
  },
  {
    name: 'PharmCare Plus',
    role: 'Pharmacy',
    status: 'pending',
  },
];

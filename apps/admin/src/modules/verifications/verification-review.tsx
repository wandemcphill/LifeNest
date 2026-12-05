import { resolveAdminApiBaseUrl } from '../../lib/admin-runtime-config';
import {
  verificationRequestsFromPayload,
  type VerificationRequestRecord,
} from './verification-requests';

export type { VerificationRequestRecord };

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
  return verificationRequestsFromPayload(payload);
}

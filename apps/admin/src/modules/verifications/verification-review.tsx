import { adminApiForToken } from '../../lib/admin-api';
import {
  verificationRequestsFromPayload,
  type VerificationRequestRecord,
} from './verification-requests';

export type { VerificationRequestRecord };

export async function fetchVerificationRequests(accessToken?: string) {
  if (!accessToken) {
    throw new Error('An access token is required to load verification requests.');
  }

  const records = await adminApiForToken(accessToken).verification.list();
  return verificationRequestsFromPayload(records);
}

export async function fetchExpiringVerifications(accessToken?: string) {
  if (!accessToken) {
    throw new Error('An access token is required to load expiring verifications.');
  }

  const records = await adminApiForToken(accessToken).verification.expiring();
  return verificationRequestsFromPayload(records);
}

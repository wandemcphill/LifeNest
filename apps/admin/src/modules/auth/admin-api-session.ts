import { adminApiForToken, isAdminApiError } from '../../lib/admin-api';
import { AdminApiError } from './admin-auth';

export type TokenAdminApi = ReturnType<typeof adminApiForToken>;

export async function callAdminApi<T>(
  token: string,
  work: (api: TokenAdminApi) => Promise<T>,
): Promise<T> {
  try {
    return await work(adminApiForToken(token));
  } catch (error) {
    throw toSessionAdminError(error);
  }
}

function toSessionAdminError(error: unknown) {
  if (error instanceof AdminApiError) {
    return error;
  }

  const status = readStatus(error);

  if (status === 401 || status === 403) {
    const message = error instanceof Error ? error.message : 'Admin API request failed.';
    return new AdminApiError(message, status, error);
  }

  return error;
}

function readStatus(error: unknown) {
  if (isAdminApiError(error)) {
    return error.status || error.statusCode;
  }

  if (!error || typeof error !== 'object') {
    return undefined;
  }

  if ('status' in error && typeof error.status === 'number') {
    return error.status;
  }

  if ('statusCode' in error && typeof error.statusCode === 'number') {
    return error.statusCode;
  }

  return undefined;
}

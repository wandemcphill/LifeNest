declare const process:
  | {
      readonly env?: Record<string, string | undefined>;
    }
  | undefined;

const DEV_ADMIN_API_BASE_URL = 'http://localhost:3000/api';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

export function resolveAdminApiBaseUrl(configured?: string): string {
  const candidate =
    clean(configured) ||
    clean(process?.env?.NEXT_PUBLIC_LIFENEST_API_BASE_URL) ||
    clean(process?.env?.NEXT_PUBLIC_ADMIN_API_BASE_URL) ||
    clean(process?.env?.NEXT_PUBLIC_API_BASE_URL);

  if (!candidate) {
    if (isDevelopmentRuntime()) {
      return DEV_ADMIN_API_BASE_URL;
    }

    throw new Error(
      'NEXT_PUBLIC_LIFENEST_API_BASE_URL or NEXT_PUBLIC_ADMIN_API_BASE_URL is required outside development.',
    );
  }

  const normalized = normalizeAdminApiBaseUrl(candidate);
  assertNoLocalhostOutsideDevelopment(normalized);
  return normalized;
}

export function normalizeAdminApiBaseUrl(configured: string) {
  const trimmed = configured.replace(/\/+$/, '');

  try {
    const url = new URL(trimmed);
    return url.pathname === '/' || url.pathname === '' ? `${trimmed}/api` : trimmed;
  } catch {
    if (!trimmed) {
      throw new Error('Admin API base URL must not be empty.');
    }
    return trimmed;
  }
}

function clean(value?: string) {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

function isDevelopmentRuntime() {
  return process?.env?.NODE_ENV === 'development';
}

function assertNoLocalhostOutsideDevelopment(value: string) {
  if (isDevelopmentRuntime()) {
    return;
  }

  try {
    const url = new URL(value, 'http://lifenest.invalid');
    if (LOCAL_HOSTS.has(url.hostname.toLowerCase())) {
      throw new Error('Admin API base URL must not point at localhost outside development.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('localhost')) {
      throw error;
    }
  }
}

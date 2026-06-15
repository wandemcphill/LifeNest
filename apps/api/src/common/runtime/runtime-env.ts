export type RuntimeServiceRole = 'api' | 'worker' | 'scheduler' | 'migrate' | 'turbulence-runner';

export interface RuntimeValidationOptions {
  readonly service: RuntimeServiceRole;
}

interface RuntimeValidationResult {
  readonly service: RuntimeServiceRole;
  readonly nodeEnv: string;
  readonly strict: boolean;
  readonly requiredSecrets: string[];
  readonly dependencyHosts: Record<string, string>;
}

const criticalRuntimeVars = [
  'DATABASE_URL',
  'REDIS_URL',
  'BULLMQ_PREFIX',
  'JWT_SECRET',
  'ENCRYPTION_KEY',
  'PAYSTACK_SECRET_KEY',
  'PAYSTACK_WEBHOOK_SECRET',
  'KORAPAY_SECRET_KEY',
  'KORAPAY_WEBHOOK_SECRET',
] as const;

const placeholderFragments = [
  'change-before-production',
  'change-me',
  'example',
  'placeholder',
  'replace-with',
  'staging-only',
  'test-only',
];

export function validateRuntimeEnvironment(
  options: RuntimeValidationOptions,
): RuntimeValidationResult {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const strict = isStrictRuntime(nodeEnv);
  const dependencyHosts = runtimeDependencySummary();

  if (!strict) {
    return {
      service: options.service,
      nodeEnv,
      strict,
      requiredSecrets: [],
      dependencyHosts,
    };
  }

  const failures: string[] = [];

  for (const name of criticalRuntimeVars) {
    if (!present(process.env[name])) {
      failures.push(`${name} is required`);
    }
  }

  validateUrl('DATABASE_URL', ['postgres:', 'postgresql:'], failures);
  validateUrl('REDIS_URL', ['redis:', 'rediss:'], failures);

  if (nodeEnv === 'production') {
    for (const name of criticalRuntimeVars) {
      const value = process.env[name];
      if (value && isPlaceholder(value)) {
        failures.push(`${name} must not use a placeholder value in production`);
      }
    }
  }

  if (nodeEnv === 'production' || nodeEnv === 'staging') {
    for (const name of ['DATABASE_URL', 'REDIS_URL'] as const) {
      const host = dependencyHosts[name.toLowerCase()];
      if (host && isLocalHost(host)) {
        failures.push(`${name} must not target localhost in ${nodeEnv}`);
      }
    }
  }

  // Object storage: when a real (non-local) provider is selected, its credentials
  // and endpoint must be present, otherwise uploads/downloads fail silently at
  // call-time. Fail closed at boot instead so a misconfigured storage tier can
  // never reach users.
  const storageProvider = `${process.env.OBJECT_STORAGE_PROVIDER ?? process.env.STORAGE_PROVIDER ?? 'local'}`
    .trim()
    .toLowerCase();
  if (storageProvider && storageProvider !== 'local') {
    for (const name of [
      'OBJECT_STORAGE_ACCESS_KEY_ID',
      'OBJECT_STORAGE_SECRET_ACCESS_KEY',
      'OBJECT_STORAGE_ENDPOINT',
      'OBJECT_STORAGE_PRIVATE_BUCKET',
      'OBJECT_STORAGE_PUBLIC_BUCKET',
    ] as const) {
      if (!present(process.env[name])) {
        failures.push(`${name} is required when OBJECT_STORAGE_PROVIDER='${storageProvider}'`);
      }
    }
  }

  if (failures.length > 0) {
    const error = new Error(`Runtime environment validation failed: ${failures.join('; ')}`);
    logRuntimeEvent('runtime.env.invalid', {
      service: options.service,
      nodeEnv,
      strict,
      failures,
      dependencyHosts,
    }, 'error');
    throw error;
  }

  const result = {
    service: options.service,
    nodeEnv,
    strict,
    requiredSecrets: [...criticalRuntimeVars],
    dependencyHosts,
  };

  logRuntimeEvent('runtime.env.validated', result);
  return result;
}

export function runtimeDependencySummary() {
  return {
    database_url: summarizeUrl(process.env.DATABASE_URL),
    redis_url: summarizeUrl(process.env.REDIS_URL),
  };
}

export function logRuntimeEvent(
  event: string,
  payload: Record<string, unknown> = {},
  level: 'log' | 'warn' | 'error' = 'log',
) {
  const body = {
    service: payload.service ?? 'lifenest-runtime',
    event,
    instanceId: process.env.LIFENEST_INSTANCE_ID ?? process.env.HOSTNAME,
    runtimeRole: process.env.LIFENEST_QUEUE_RUNTIME_ROLE,
    checkedAt: new Date().toISOString(),
    ...payload,
  };
  const line = JSON.stringify(body);
  if (level === 'error') {
    console.error(line);
    return;
  }
  if (level === 'warn') {
    console.warn(line);
    return;
  }
  console.log(line);
}

function isStrictRuntime(nodeEnv: string) {
  if (process.env.LIFENEST_RUNTIME_ENV_VALIDATION === 'strict') {
    return true;
  }

  return ['certification', 'production', 'staging'].includes(nodeEnv);
}

function present(value: string | undefined) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateUrl(name: string, allowedProtocols: string[], failures: string[]) {
  const value = process.env[name];
  if (!value) {
    return;
  }

  try {
    const parsed = new URL(value);
    if (!allowedProtocols.includes(parsed.protocol)) {
      failures.push(`${name} must use ${allowedProtocols.join(' or ')}`);
    }
    if (!parsed.hostname) {
      failures.push(`${name} must include a host`);
    }
  } catch (error) {
    failures.push(`${name} is not a valid URL: ${(error as Error).message}`);
  }
}

function summarizeUrl(value: string | undefined) {
  if (!value) {
    return '<missing>';
  }

  try {
    const parsed = new URL(value);
    return `${parsed.protocol}//${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}`;
  } catch {
    return '<invalid>';
  }
}

function isPlaceholder(value: string) {
  const normalized = value.toLowerCase();
  return placeholderFragments.some((fragment) => normalized.includes(fragment));
}

function isLocalHost(host: string) {
  return ['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(host);
}

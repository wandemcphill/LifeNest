type Argon2Module = {
  argon2id: number;
  hash(secret: string, options: Record<string, unknown>): Promise<string>;
  verify(hash: string, secret: string): Promise<boolean>;
};

type BcryptModule = {
  hash(secret: string, saltOrRounds: number): Promise<string>;
  compare(secret: string, hash: string): Promise<boolean>;
};

const BCRYPT_COST = Number(process.env.AUTH_BCRYPT_FALLBACK_COST ?? 12);
const ARGON2_OPTIONS = Object.freeze({
  type: 'argon2id',
  memoryCost: Number(process.env.AUTH_ARGON2_MEMORY_COST ?? 19_456),
  timeCost: Number(process.env.AUTH_ARGON2_TIME_COST ?? 2),
  parallelism: Number(process.env.AUTH_ARGON2_PARALLELISM ?? 1),
});

let argon2Module: Argon2Module | undefined | null;
let bcryptModule: BcryptModule | undefined | null;

export async function hashAuthSecret(secret: string): Promise<string> {
  const argon2 = loadArgon2();
  if (argon2) {
    return argon2.hash(secret, {
      ...ARGON2_OPTIONS,
      type: argon2.argon2id,
    });
  }

  return loadBcrypt().hash(secret, BCRYPT_COST);
}

export async function verifyAuthSecret(secret: string, hash?: string | null): Promise<boolean> {
  if (!hash) {
    return false;
  }

  if (hash.startsWith('$argon2')) {
    const argon2 = loadArgon2();
    if (!argon2) {
      return false;
    }

    return argon2.verify(hash, secret);
  }

  return loadBcrypt().compare(secret, hash);
}

export function normalizeRecoveryAnswer(answer: string): string {
  return `${answer ?? ''}`
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function loadArgon2(): Argon2Module | undefined {
  if (argon2Module !== undefined) {
    return argon2Module || undefined;
  }

  try {
    argon2Module = require('argon2') as Argon2Module;
  } catch {
    argon2Module = null;
  }

  return argon2Module || undefined;
}

// Lazy-load bcrypt the same way argon2 is loaded above, so that a missing
// optional/native bcrypt binding does not crash module loading. bcrypt is only
// the fallback hasher (argon2 is primary), so it is required on demand and
// fails loudly only if it is genuinely needed but unavailable.
function loadBcrypt(): BcryptModule {
  if (bcryptModule === undefined) {
    try {
      bcryptModule = require('bcrypt') as BcryptModule;
    } catch {
      bcryptModule = null;
    }
  }

  if (!bcryptModule) {
    throw new Error(
      'bcrypt is unavailable; install the bcrypt native dependency to use the bcrypt fallback hasher.',
    );
  }

  return bcryptModule;
}

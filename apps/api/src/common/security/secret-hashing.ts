import * as bcrypt from 'bcrypt';

type Argon2Module = {
  argon2id: number;
  hash(secret: string, options: Record<string, unknown>): Promise<string>;
  verify(hash: string, secret: string): Promise<boolean>;
};

const BCRYPT_COST = Number(process.env.AUTH_BCRYPT_FALLBACK_COST ?? 12);
const ARGON2_OPTIONS = Object.freeze({
  type: 'argon2id',
  memoryCost: Number(process.env.AUTH_ARGON2_MEMORY_COST ?? 19_456),
  timeCost: Number(process.env.AUTH_ARGON2_TIME_COST ?? 2),
  parallelism: Number(process.env.AUTH_ARGON2_PARALLELISM ?? 1),
});

let argon2Module: Argon2Module | undefined | null;

export async function hashAuthSecret(secret: string): Promise<string> {
  const argon2 = loadArgon2();
  if (argon2) {
    return argon2.hash(secret, {
      ...ARGON2_OPTIONS,
      type: argon2.argon2id,
    });
  }

  return bcrypt.hash(secret, BCRYPT_COST);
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

  return bcrypt.compare(secret, hash);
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

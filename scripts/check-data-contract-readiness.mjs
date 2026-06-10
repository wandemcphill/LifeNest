import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

const files = {
  contractsEnums: 'packages/contracts/src/enums.ts',
  contractsClinicalLifecycle: 'packages/contracts/src/clinical-lifecycle.ts',
  apiClinicalLifecycle: 'apps/api/src/modules/consultations/clinical-lifecycle.ts',
  paymentService: 'apps/api/src/modules/payments/payment.service.ts',
  verificationService: 'apps/api/src/modules/verification/verification.service.ts',
  prismaSchema: 'apps/api/src/database/prisma/schema.prisma',
  prismaSeed: 'apps/api/src/database/prisma/seed.mjs',
};

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing source file: ${relativePath}`);
    return '';
  }

  return readFileSync(absolutePath, 'utf8');
}

function extractConstArray(content, constName, relativePath) {
  const pattern = new RegExp(`export\\s+const\\s+${constName}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s+as\\s+const`);
  const match = content.match(pattern);
  if (!match) {
    failures.push(`${relativePath}: missing exported const array ${constName}.`);
    return [];
  }

  return [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map((entry) => entry[1]);
}

function extractUnionType(content, typeName, relativePath) {
  const pattern = new RegExp(`export\\s+type\\s+${typeName}\\s*=([\\s\\S]*?);`);
  const match = content.match(pattern);
  if (!match) {
    failures.push(`${relativePath}: missing exported union type ${typeName}.`);
    return [];
  }

  return [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map((entry) => entry[1]);
}

function extractPrismaEnum(content, enumName, relativePath) {
  const pattern = new RegExp(`enum\\s+${enumName}\\s+\\{([\\s\\S]*?)\\}`);
  const match = content.match(pattern);
  if (!match) {
    failures.push(`${relativePath}: missing Prisma enum ${enumName}.`);
    return [];
  }

  return match[1]
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('//'))
    .map((line) => line.split(/\s+/)[0]);
}

function diffSets(leftName, left, rightName, right) {
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  return {
    missingFromRight: left.filter((value) => !rightSet.has(value)),
    missingFromLeft: right.filter((value) => !leftSet.has(value)),
    leftName,
    rightName,
  };
}

function requireExactParity(leftName, left, rightName, right) {
  const diff = diffSets(leftName, left, rightName, right);
  if (diff.missingFromRight.length > 0) {
    failures.push(`${rightName}: missing ${diff.missingFromRight.join(', ')} from ${leftName}.`);
  }

  if (diff.missingFromLeft.length > 0) {
    failures.push(`${leftName}: missing ${diff.missingFromLeft.join(', ')} from ${rightName}.`);
  }
}

function requireSubset(subsetName, subset, supersetName, superset) {
  const supersetValues = new Set(superset);
  const missing = subset.filter((value) => !supersetValues.has(value));
  if (missing.length > 0) {
    failures.push(`${supersetName}: missing ${missing.join(', ')} required by ${subsetName}.`);
  }
}

function requireNoMatch(relativePath, content, pattern, message) {
  if (pattern.test(content)) {
    failures.push(`${relativePath}: ${message}`);
  }
}

const contractsEnums = read(files.contractsEnums);
const contractsClinicalLifecycle = read(files.contractsClinicalLifecycle);
const apiClinicalLifecycle = read(files.apiClinicalLifecycle);
const paymentService = read(files.paymentService);
const verificationService = read(files.verificationService);
const prismaSchema = read(files.prismaSchema);
const prismaSeed = read(files.prismaSeed);

const contractPaymentStatuses = extractConstArray(
  contractsEnums,
  'PAYMENT_STATUSES',
  files.contractsEnums,
);
const apiPaymentStatuses = extractUnionType(paymentService, 'PaymentStatus', files.paymentService);
requireExactParity(
  'apps/api PaymentStatus',
  apiPaymentStatuses,
  'packages/contracts PAYMENT_STATUSES',
  contractPaymentStatuses,
);

const prismaPaymentStatuses = extractPrismaEnum(prismaSchema, 'PaymentStatus', files.prismaSchema);
requireSubset(
  'packages/contracts PAYMENT_STATUSES after API-to-Prisma status normalization',
  ['pending', 'completed', 'failed', 'reversed', 'refunded'],
  'Prisma PaymentStatus',
  prismaPaymentStatuses,
);

const contractVerificationStatuses = extractConstArray(
  contractsEnums,
  'VERIFICATION_STATUSES',
  files.contractsEnums,
);
const apiVerificationStates = extractUnionType(
  verificationService,
  'VerificationState',
  files.verificationService,
);
requireExactParity(
  'apps/api VerificationState',
  apiVerificationStates,
  'packages/contracts VERIFICATION_STATUSES',
  contractVerificationStatuses,
);

const contractVerificationSubjects = extractConstArray(
  contractsEnums,
  'VERIFICATION_SUBJECT_TYPES',
  files.contractsEnums,
);
const apiVerificationSubjects = extractUnionType(
  verificationService,
  'VerificationSubjectType',
  files.verificationService,
);
requireExactParity(
  'apps/api VerificationSubjectType',
  apiVerificationSubjects,
  'packages/contracts VERIFICATION_SUBJECT_TYPES',
  contractVerificationSubjects,
);

const prismaVerificationStatuses = extractPrismaEnum(
  prismaSchema,
  'VerificationStatus',
  files.prismaSchema,
);
requireSubset(
  'packages/contracts VERIFICATION_STATUSES',
  contractVerificationStatuses,
  'Prisma VerificationStatus',
  prismaVerificationStatuses,
);

for (const constName of [
  'PRESCRIPTION_LIFECYCLE_STATUSES',
  'LAB_TEST_ORDER_LIFECYCLE_STATUSES',
  'CRISIS_HANDOFF_STATUSES',
  'GUARDIAN_ACCESS_STATUSES',
  'MEDIA_PIPELINE_STATUSES',
]) {
  const contractStatuses = extractConstArray(
    contractsClinicalLifecycle,
    constName,
    files.contractsClinicalLifecycle,
  );
  const apiStatuses = extractConstArray(
    apiClinicalLifecycle,
    constName,
    files.apiClinicalLifecycle,
  );
  requireExactParity(
    `apps/api ${constName}`,
    apiStatuses,
    `packages/contracts ${constName}`,
    contractStatuses,
  );
}

requireNoMatch(
  files.prismaSeed,
  prismaSeed,
  /\bnew\s+PrismaClient\b|\bprisma\.\w+\.(?:create|createMany|upsert|update|delete|deleteMany)\b/,
  'default seed must remain no-write until reviewed local seed data is approved.',
);

if (failures.length > 0) {
  console.error('LifeNest data/contract readiness check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest data/contract readiness check passed.');
console.log(
  `Verified payment, verification, clinical lifecycle, Prisma enum coverage, and no-write seed guard across ${Object.keys(files).length} source files.`,
);

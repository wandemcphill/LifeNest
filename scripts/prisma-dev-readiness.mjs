import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(root, 'apps/api');
const schemaPath = resolve(apiDir, 'src/database/prisma/schema.prisma');
const migrationsDir = resolve(apiDir, 'src/database/prisma/migrations');
const migrationLockPath = resolve(migrationsDir, 'migration_lock.toml');
const placeholderDatabaseUrl = 'postgresql://lifenest:lifenest@localhost:5432/lifenest?schema=public';
const strict = process.argv.includes('--strict');

const ok = [];
const skipped = [];
const failures = [];
const hints = [];

function usage() {
  return `LifeNest Prisma dev readiness

Runs non-destructive local readiness checks for the Phase 1 Prisma schema.

Usage:
  node scripts/prisma-dev-readiness.mjs [--strict]

This command never runs migrations. If DATABASE_URL or the local Prisma CLI is
missing, it reports a SKIP with next steps instead of attempting a database
change.

Options:
  --strict  Treat missing generated client and migration artifacts as failures.`;
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(usage());
  process.exit(0);
}

const unknownArgs = process.argv.slice(2).filter((arg) => !['--help', '-h', '--strict'].includes(arg));
if (unknownArgs.length > 0) {
  console.error(`FAIL - Unknown argument: ${unknownArgs[0]}`);
  console.log(usage());
  process.exit(1);
}

function readEnvFile(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    return null;
  }

  const values = new Map();
  const lines = readFileSync(absolutePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || match[1].startsWith('#')) {
      continue;
    }

    values.set(match[1], unquoteEnvValue(match[2].trim()));
  }

  return values;
}

function readJsonFile(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function unquoteEnvValue(value) {
  const quote = value[0];
  if ((quote === '"' || quote === "'") && value.endsWith(quote)) {
    return value.slice(1, -1);
  }

  return value;
}

function findDatabaseUrl() {
  if (process.env.DATABASE_URL) {
    return { value: process.env.DATABASE_URL, source: 'process.env.DATABASE_URL' };
  }

  for (const relativePath of ['.env', 'apps/api/.env', 'apps/api/src/database/prisma/.env']) {
    const values = readEnvFile(relativePath);
    const value = values?.get('DATABASE_URL');
    if (value) {
      return { value, source: relativePath };
    }
  }

  return null;
}

function exampleDatabaseUrl() {
  const values = readEnvFile('.env.example');
  return values?.get('DATABASE_URL') ?? placeholderDatabaseUrl;
}

function validateDatabaseUrl(databaseUrl) {
  if (!databaseUrl) {
    readinessGap('prisma validate skipped because DATABASE_URL was not found.', false);
    hints.push(`Create .env from .env.example or export DATABASE_URL, for example: ${maskDatabaseUrl(exampleDatabaseUrl())}`);
    return null;
  }

  let parsed;
  try {
    parsed = new URL(databaseUrl.value);
  } catch (error) {
    failures.push(`DATABASE_URL from ${databaseUrl.source} is not a valid URL: ${error.message}`);
    return null;
  }

  if (!['postgresql:', 'postgres:'].includes(parsed.protocol)) {
    failures.push(`DATABASE_URL must use postgresql:// or postgres://, got ${parsed.protocol}`);
  }

  if (!parsed.hostname) {
    failures.push('DATABASE_URL must include a database host.');
  }

  if (!parsed.pathname || parsed.pathname === '/') {
    failures.push('DATABASE_URL must include a database name.');
  }

  ok.push(`DATABASE_URL loaded from ${databaseUrl.source}: ${maskDatabaseUrl(databaseUrl.value)}`);
  return parsed;
}

function maskDatabaseUrl(value) {
  try {
    const parsed = new URL(value);
    if (parsed.password) {
      parsed.password = '***';
    }

    return parsed.toString();
  } catch {
    return '<invalid DATABASE_URL>';
  }
}

function packageParts(packageName) {
  return packageName.split('/');
}

function readPackageState(packageName) {
  for (const base of [apiDir, root]) {
    const directory = resolve(base, 'node_modules', ...packageParts(packageName));
    const metadata = resolve(directory, 'package.json');

    if (!existsSync(metadata)) {
      continue;
    }

    const parsed = readJsonFile(metadata);
    return { base, directory, version: parsed.version };
  }

  return null;
}

function majorVersion(version) {
  const match = String(version ?? '').match(/^(\d+)\./);
  return match ? Number.parseInt(match[1], 10) : null;
}

function inspectSchemaSource() {
  if (!existsSync(schemaPath)) {
    failures.push(`Prisma schema not found at ${schemaPath}`);
    return false;
  }

  const schema = readFileSync(schemaPath, 'utf8');
  const provider = schemaProvider(schema);
  const urlEnv = schema.match(/datasource\s+db\s*\{[\s\S]*?url\s*=\s*env\("([^"]+)"\)/)?.[1];
  const modelNames = schemaModelNames(schema);
  const modelCount = modelNames.length;
  const enumCount = (schema.match(/^enum\s+\w+\s+\{/gm) ?? []).length;

  if (provider !== 'postgresql') {
    failures.push(`Prisma datasource provider must be postgresql for Phase 1 local dev, found ${provider ?? '<missing>'}.`);
  }

  if (urlEnv !== 'DATABASE_URL') {
    failures.push(`Prisma datasource URL must read env("DATABASE_URL"), found ${urlEnv ? `env("${urlEnv}")` : '<missing>'}.`);
  }

  if (modelCount === 0) {
    failures.push('Prisma schema does not define any models.');
  }

  if (failures.length === 0) {
    ok.push(`Schema source is present and targets PostgreSQL with DATABASE_URL (${modelCount} models, ${enumCount} enums).`);
  }

  return failures.length === 0 ? { provider, modelNames } : null;
}

function schemaProvider(schema) {
  return schema.match(/datasource\s+db\s*\{[\s\S]*?provider\s*=\s*"([^"]+)"/)?.[1];
}

function schemaModelNames(schema) {
  return [...schema.matchAll(/^model\s+(\w+)\s+\{/gm)].map((match) => match[1]);
}

function readinessGap(message, strictEligible = true) {
  if (strict && strictEligible) {
    failures.push(message);
    return;
  }

  skipped.push(message);
}

function inspectClientPackage(prismaCli) {
  const client = readPackageState('@prisma/client');
  if (!client) {
    readinessGap('@prisma/client is not installed for apps/api.');
    hints.push('Install workspace dependencies with: npm install');
    return null;
  }

  if (majorVersion(client.version) !== 5) {
    failures.push(`@prisma/client must be version 5.x for this workspace, found ${client.version}.`);
    return null;
  }

  if (prismaCli?.version && majorVersion(prismaCli.version) !== majorVersion(client.version)) {
    failures.push(`Prisma CLI ${prismaCli.version} and @prisma/client ${client.version} must use the same major version.`);
    return null;
  }

  ok.push(`@prisma/client ${client.version} is installed at ${client.directory}.`);
  return client;
}

function inspectGeneratedClient(client, modelNames) {
  if (!client) {
    return;
  }

  const generatedDir = resolve(client.base, 'node_modules/.prisma/client');
  const indexTypesPath = resolve(generatedDir, 'index.d.ts');
  const indexJsPath = resolve(generatedDir, 'index.js');

  if (!existsSync(indexTypesPath) || !existsSync(indexJsPath)) {
    readinessGap(`Generated Prisma Client is missing at ${generatedDir}.`);
    hints.push('Generate it after Prisma dependencies are restored: npm run prisma:generate');
    return;
  }

  const indexTypes = readFileSync(indexTypesPath, 'utf8');
  const missingModels = modelNames.filter((modelName) => {
    const modelType = new RegExp(`\\bexport\\s+type\\s+${modelName}\\b`);
    const delegateType = new RegExp(`\\b${modelName}Delegate\\b`);
    return !modelType.test(indexTypes) && !delegateType.test(indexTypes);
  });

  if (missingModels.length > 0) {
    const sample = missingModels.slice(0, 5).join(', ');
    readinessGap(`Generated Prisma Client does not include schema model types (${sample}${missingModels.length > 5 ? ', ...' : ''}).`);
    hints.push('Regenerate the client from the Phase 1 schema: npm run prisma:generate');
    return;
  }

  ok.push(`Generated Prisma Client includes ${modelNames.length} schema model type(s).`);
}

function inspectMigrationArtifacts(provider) {
  if (!existsSync(migrationsDir)) {
    readinessGap('Prisma migrations directory is not present; no migration artifact is ready for review.');
    hints.push('Create a reviewable migration without applying it: npm run prisma:migrate:create-only');
    return;
  }

  const migrationEntries = readdirSafe(migrationsDir, { withFileTypes: true });
  const migrationDirs = migrationEntries.filter((entry) => entry.isDirectory() && /^\d{14}_/.test(entry.name));
  const migrationSqlFiles = migrationDirs
    .map((entry) => resolve(migrationsDir, entry.name, 'migration.sql'))
    .filter((path) => existsSync(path));

  if (!existsSync(migrationLockPath)) {
    readinessGap('Prisma migration_lock.toml is missing from the migrations directory.');
    hints.push('Generate migration artifacts with Prisma so the provider lock is recorded before review.');
  } else {
    const lock = readFileSync(migrationLockPath, 'utf8');
    const lockProvider = lock.match(/provider\s*=\s*"([^"]+)"/)?.[1];
    if (lockProvider !== provider) {
      failures.push(`Prisma migration lock provider must be ${provider}, found ${lockProvider ?? '<missing>'}.`);
    } else {
      ok.push(`Prisma migration lock targets ${lockProvider}.`);
    }
  }

  if (migrationDirs.length === 0 || migrationSqlFiles.length === 0) {
    readinessGap('No timestamped Prisma migration.sql artifact is present for review.');
    hints.push('Use --create-only locally, review the generated SQL, then commit the migration directory.');
    return;
  }

  if (migrationSqlFiles.length !== migrationDirs.length) {
    readinessGap('One or more Prisma migration directories are missing migration.sql.');
    return;
  }

  ok.push(`Prisma migration artifacts are present (${migrationSqlFiles.length} migration.sql file(s)).`);
}

function readdirSafe(path, options) {
  try {
    return existsSync(path) ? readdirSync(path, options) : [];
  } catch {
    return [];
  }
}

function inspectSeedReadiness() {
  const apiPackagePath = resolve(apiDir, 'package.json');
  if (!existsSync(apiPackagePath)) {
    failures.push(`API package.json not found at ${apiPackagePath}`);
    return;
  }

  const apiPackage = readJsonFile(apiPackagePath);
  const seedCommand = apiPackage.prisma?.seed ?? apiPackage.scripts?.seed ?? apiPackage.scripts?.['db:seed'];
  if (!seedCommand) {
    readinessGap('No Prisma seed command is declared for apps/api.');
    hints.push('Before adding seed data, declare an apps/api seed command and keep review-gated NextGen, clinical, and prescription data out of default seeds.');
    return;
  }

  ok.push(`Seed command is declared for apps/api: ${seedCommand}`);
}

function inspectPrismaCli() {
  const prisma = readPackageState('prisma');
  if (!prisma) {
    readinessGap('prisma validate skipped because the local Prisma CLI package is not installed.', false);
    hints.push('Install workspace dependencies with: npm install');
    return null;
  }

  const cliPath = resolve(prisma.directory, 'build/index.js');
  if (!existsSync(cliPath)) {
    readinessGap(`prisma validate skipped because the Prisma CLI entrypoint is missing at ${cliPath}.`, false);
    hints.push('Restore the local Prisma install with: npm install');
    return null;
  }

  if (majorVersion(prisma.version) !== 5) {
    failures.push(`Prisma CLI must be version 5.x for this workspace, found ${prisma.version}.`);
    return null;
  }

  ok.push(`Prisma CLI package ${prisma.version} is installed with entrypoint ${cliPath}.`);
  return { cliPath, version: prisma.version };
}

function runPrisma(cliPath, prismaArgs, env) {
  return spawnSync(process.execPath, [cliPath, ...prismaArgs], {
    cwd: apiDir,
    env,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 60000,
  });
}

function flattenOutput(result) {
  return [result.stdout, result.stderr]
    .filter(Boolean)
    .join('\n')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');
}

function summarizePrismaStartFailure(result) {
  if (result.error?.message) {
    return result.error.message;
  }

  const output = [result.stdout, result.stderr].filter(Boolean).join('\n');
  const missingModule = output.match(/Cannot find module '([^']+)'/);
  if (missingModule) {
    return `Cannot find module '${missingModule[1]}'`;
  }

  const errorLine = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => /^(Error|TypeError|SyntaxError|ReferenceError):/.test(line));

  return errorLine ?? flattenOutput(result) ?? 'unknown error';
}

function validateSchemaWithPrisma(cliPath, databaseUrl) {
  if (!cliPath || !databaseUrl?.value || failures.length > 0) {
    return;
  }

  const env = { ...process.env, DATABASE_URL: databaseUrl.value };
  const result = runPrisma(cliPath, ['validate', '--schema', schemaPath], env);

  if (result.status !== 0) {
    failures.push(`prisma validate failed: ${flattenOutput(result) || result.error?.message || 'unknown error'}`);
    return;
  }

  ok.push('prisma validate passed for apps/api/src/database/prisma/schema.prisma.');
}

function report() {
  console.log('LifeNest Prisma dev readiness');
  for (const line of ok) {
    console.log(`OK   - ${line}`);
  }

  for (const line of skipped) {
    console.log(`SKIP - ${line}`);
  }

  for (const line of failures) {
    console.log(`FAIL - ${line}`);
  }

  const uniqueHints = [...new Set(hints)];
  if (uniqueHints.length > 0) {
    console.log('Next steps');
    for (const hint of uniqueHints) {
      console.log(`- ${hint}`);
    }
  }
}

const schemaState = inspectSchemaSource();
const databaseUrl = findDatabaseUrl();
validateDatabaseUrl(databaseUrl);
const prismaCli = inspectPrismaCli();
const client = inspectClientPackage(prismaCli);
inspectGeneratedClient(client, schemaState?.modelNames ?? []);
inspectMigrationArtifacts(schemaState?.provider ?? 'postgresql');
inspectSeedReadiness();
validateSchemaWithPrisma(prismaCli?.cliPath, databaseUrl);
report();

if (failures.length > 0) {
  process.exitCode = 1;
}

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const passed = [];

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing Phase 1 acceptance file: ${relativePath}`);
    return '';
  }

  return readFileSync(absolutePath, 'utf8');
}

function group(name, callback) {
  const before = failures.length;
  callback(name);
  if (failures.length === before) {
    passed.push(name);
  }
}

function requireToken(groupName, relativePath, content, token, message) {
  if (!content.includes(token)) {
    failures.push(`[${groupName}] ${relativePath}: ${message || `expected token "${token}"`}`);
  }
}

function requireOneOf(groupName, relativePath, content, tokens, message) {
  if (!tokens.some((token) => content.includes(token))) {
    failures.push(
      `[${groupName}] ${relativePath}: ${message || `expected one of ${tokens.map((token) => `"${token}"`).join(', ')}`}`,
    );
  }
}

function requireMatch(groupName, relativePath, content, pattern, message) {
  if (!pattern.test(content)) {
    failures.push(`[${groupName}] ${relativePath}: ${message}`);
  }
}

function requireNoMatch(groupName, relativePath, content, pattern, message) {
  if (pattern.test(content)) {
    failures.push(`[${groupName}] ${relativePath}: ${message}`);
  }
}

group('M1 Prisma foundation', (name) => {
  const schemaPath = 'apps/api/src/database/prisma/schema.prisma';
  const schema = read(schemaPath);

  for (const token of [
    'enum UserRole',
    'user',
    'enum PaymentProvider',
    'korapay',
    'paystack',
    'model ConsentGrant',
    'model SensitiveHealthRecord',
    'model PaymentWebhookReceipt',
    'model PaymentReconciliationReport',
    'model CoinWallet',
    '@relation("TipsSent"',
    '@relation("TipsReceived"',
    '@db.Decimal(20, 2)',
  ]) {
    requireToken(name, schemaPath, schema, token);
  }

  requireNoMatch(name, schemaPath, schema, /\bADMIN\b|\bPAYSTACK\b|\bKORAPAY\b/, 'runtime enum values must stay lowercase');
});

group('M2 Auth and permissions', (name) => {
  const appModulePath = 'apps/api/src/app.module.ts';
  const authServicePath = 'apps/api/src/modules/auth/auth.service.ts';
  const authControllerPath = 'apps/api/src/modules/auth/auth.controller.ts';
  const jwtStrategyPath = 'apps/api/src/modules/auth/jwt.strategy.ts';
  const walletControllerPath = 'apps/api/src/modules/wallet/controllers/wallet.controller.ts';
  const appModule = read(appModulePath);
  const authService = read(authServicePath);
  const authController = read(authControllerPath);
  const jwtStrategy = read(jwtStrategyPath);
  const walletController = read(walletControllerPath);

  for (const token of ['GlobalAuthGuard', 'RolesGuard', 'ConsentGuard', 'APP_GUARD']) {
    requireToken(name, appModulePath, appModule, token, `expected global guard token "${token}"`);
  }

  requireNoMatch(name, authServicePath, authService, /usersByEmail|refreshSessions|otpChallenges\s*=\s*new Map/, 'auth must not use in-memory auth/session/OTP maps');
  requireToken(name, authServicePath, authService, 'private readonly prisma: PrismaService', 'auth must use PrismaService');
  requireToken(name, authServicePath, authService, "role: 'user'", 'public registration must force normal user role');
  requireToken(name, authServicePath, authService, 'sid: session.id', 'JWT payload must include sid');
  requireToken(name, authServicePath, authService, 'did: normalizedDeviceId', 'JWT payload must include did');
  requireToken(name, authServicePath, authService, 'rotatedTo: response.session.id', 'refresh rotation must persist rotatedTo');
  requireOneOf(
    name,
    jwtStrategyPath,
    jwtStrategy,
    ['session.revokedAt', 'isRefreshSessionActiveForUser'],
    'JWT strategy must reject revoked sessions',
  );
  requireOneOf(
    name,
    jwtStrategyPath,
    jwtStrategy,
    ['deviceSession.revokedAt', 'isDeviceSessionActive'],
    'JWT strategy must validate device sessions',
  );
  requireToken(name, authControllerPath, authController, '@Public()', 'auth public routes must be explicit');
  requireToken(name, authControllerPath, authController, 'assertCanManageUser', 'session endpoints must enforce owner/admin scope');
  requireToken(name, walletControllerPath, walletController, '@UseGuards(ResourceOwnerGuard)', 'wallet routes must enforce resource ownership');
});

group('M3 API bootstrap', (name) => {
  const mainPath = 'apps/api/src/main.ts';
  const healthPath = 'apps/api/src/modules/health/health.controller.ts';
  const main = read(mainPath);
  const health = read(healthPath);

  for (const token of [
    "app.setGlobalPrefix('api')",
    'rawBody: true',
    'resolveCorsOrigins',
    'RequestIdMiddleware',
    'AllExceptionsFilter',
    'app.enableShutdownHooks()',
  ]) {
    requireToken(name, mainPath, main, token);
  }

  requireToken(name, healthPath, health, "@Get('health')", 'GET /api/health must exist');
  requireToken(name, healthPath, health, "@Get('ready')", 'GET /api/ready must exist');
  requireToken(name, healthPath, health, '@Public()', 'health/readiness must be public');
});

group('M4 Redis and queues', (name) => {
  const redisPath = 'apps/api/src/modules/redis/queue-registry.service.ts';
  const contractPath = 'apps/api/src/modules/redis/queue-contracts.ts';
  const processorPath = 'apps/api/src/modules/redis/queue-processors.ts';
  const workerPath = 'apps/api/src/modules/redis/worker-entrypoint.ts';
  const appModulePath = 'apps/api/src/app.module.ts';
  const dockerfilePath = 'infrastructure/docker/api.Dockerfile';
  const composePath = 'docker-compose.yml';
  const rootPackagePath = 'package.json';
  const redis = read(redisPath);
  const contracts = read(contractPath);
  const processors = read(processorPath);
  const worker = read(workerPath);
  const appModule = read(appModulePath);
  const dockerfile = read(dockerfilePath);
  const compose = read(composePath);
  const rootPackage = read(rootPackagePath);

  for (const token of [
    'bullmq',
    'BULLMQ_PREFIX',
  ]) {
    requireToken(name, redisPath, redis, token);
  }

  for (const token of [
    'replay-processing',
    'media-transcoding',
    'push-notifications',
    'moderation-events',
    'BULLMQ_QUEUE_CONCURRENCY',
    'LIFENEST_QUEUE_CONTRACTS',
    'validateQueuePayload',
    'queueJobId',
    'QueueProcessorResult',
    'deadLetterQueueName',
    'queueIdempotency',
    'queueMetricsSurface',
  ]) {
    requireToken(name, contractPath, contracts, token, `expected queue contract token "${token}"`);
  }

  requireToken(name, processorPath, processors, 'LIFENEST_QUEUE_PROCESSORS', 'all queues must have a bounded processor');
  requireToken(name, processorPath, processors, 'validated_placeholder', 'Phase 1 processors must remain bounded placeholders');
  requireToken(name, processorPath, processors, 'payloadValidation', 'processors must return typed payload validation results');
  requireToken(name, processorPath, processors, 'deadLetter', 'processors must return DLQ descriptors');
  requireToken(name, redisPath, redis, 'describeRuntimeSurfaces', 'queue registry must expose Phase 1.5 runtime surfaces');
  requireToken(name, workerPath, worker, 'createLifeNestWorkerRuntime', 'worker runtime must be source-defined');
  requireToken(name, workerPath, worker, 'new Worker(', 'BullMQ worker instances must be created');
  requireToken(name, workerPath, worker, 'new QueueEvents(', 'worker must subscribe to queue events');
  requireToken(name, workerPath, worker, 'startWorkerReadinessServer', 'worker must expose readiness endpoints');
  requireToken(name, workerPath, worker, "'/readyz'", 'worker readiness endpoint must exist');
  requireToken(name, dockerfilePath, dockerfile, 'FROM runtime AS worker', 'Dockerfile must include worker target');
  requireToken(name, dockerfilePath, dockerfile, 'dist/modules/redis/worker-entrypoint.js', 'worker image must run the queue worker entrypoint');
  requireToken(name, composePath, compose, 'target: worker', 'Compose worker must build the worker target');
  requireToken(name, composePath, compose, 'http://localhost:3001/readyz', 'Compose worker must probe readiness');
  requireToken(name, rootPackagePath, rootPackage, '"worker:bullmq"', 'root package must expose the BullMQ worker command');
  requireToken(name, appModulePath, appModule, 'RedisModule', 'RedisModule must be imported by AppModule');
  requireNoMatch(name, redisPath, redis, /@nestjs\/bull|from ['"]bull['"]/, 'legacy Bull packages must not be used');
  requireNoMatch(name, composePath, compose, /LifeNest (API|worker) placeholder|mode:'placeholder'|mode:"placeholder"/, 'Compose must no longer use placeholder API/worker processes');
});

group('M5 PHI and consent', (name) => {
  const consentPath = 'apps/api/src/modules/privacy/consent.service.ts';
  const encryptionPath = 'apps/api/src/modules/privacy/encryption.service.ts';
  const guardPath = 'apps/api/src/common/guards/consent.guard.ts';
  const privacyModulePath = 'apps/api/src/modules/privacy/privacy.module.ts';
  const appModulePath = 'apps/api/src/app.module.ts';
  const consent = read(consentPath);
  const encryption = read(encryptionPath);
  const guard = read(guardPath);
  const privacyModule = read(privacyModulePath);
  const appModule = read(appModulePath);

  requireToken(name, consentPath, consent, 'this.prisma.consentGrant.upsert', 'consent grants must be Prisma-backed');
  requireToken(name, encryptionPath, encryption, 'aes-256-gcm', 'PHI encryption must use authenticated encryption');
  requireToken(name, guardPath, guard, 'REQUIRED_CONSENT_SCOPES_KEY', 'consent guard must read consent metadata');
  requireToken(name, privacyModulePath, privacyModule, 'PhiRecordService', 'privacy module must export PHI service');
  requireToken(name, appModulePath, appModule, 'PrivacyModule', 'PrivacyModule must be imported by AppModule');
});

group('M6 contracts and mobile alignment', (name) => {
  const routesPath = 'packages/contracts/src/routes.ts';
  const websocketPath = 'packages/contracts/src/websocket-events.ts';
  const providersPath = 'apps/mobile/lib/core/providers/lifenest_providers.dart';
  const clientPath = 'apps/mobile/lib/core/network/lifenest_websocket_client.dart';
  const nginxPath = 'infrastructure/nginx/lifenest.local.conf';
  const routes = read(routesPath);
  const websocket = read(websocketPath);
  const providers = read(providersPath);
  const client = read(clientPath);
  const nginx = read(nginxPath);

  requireToken(name, routesPath, routes, "API_BASE_PATH = '/api'", 'contracts must define /api prefix');
  requireToken(name, providersPath, providers, "restBaseUri: Uri.parse('http://$host:$restPort/api')", 'mobile base URL must include /api');
  requireToken(name, websocketPath, websocket, "SOCKET_IO_PATH = '/socket.io/'", 'contracts must define Socket.IO path');
  requireToken(name, clientPath, client, "static const socketIoPath = '/socket.io/'", 'mobile realtime client must use Socket.IO path');
  requireToken(name, clientPath, client, 'package:socket_io_client/socket_io_client.dart', 'mobile realtime client must use Socket.IO client');
  requireToken(name, nginxPath, nginx, 'location /api/', 'nginx must proxy /api/');
  requireToken(name, nginxPath, nginx, 'location /socket.io/', 'nginx must proxy Socket.IO');
});

group('M7 Wallet and payment persistence', (name) => {
  const walletPath = 'apps/api/src/modules/wallet/wallet.service.ts';
  const paymentPath = 'apps/api/src/modules/payments/payment.service.ts';
  const paymentControllerPath = 'apps/api/src/modules/payments/payments.controller.ts';
  const wallet = read(walletPath);
  const payment = read(paymentPath);
  const paymentController = read(paymentControllerPath);

  for (const token of [
    'persistLedgerEntry',
    'persistPayout',
    'platformPercentage: 40',
    'recipientPercentage: 60',
    'assertStoresCannotReceiveTips',
  ]) {
    requireToken(name, walletPath, wallet, token);
  }
  requireOneOf(name, walletPath, wallet, [
    'this.prisma.ledgerEntry.upsert',
    'client.ledgerEntry.upsert',
  ], 'ledger entries must persist through Prisma or a transaction client');
  requireOneOf(name, walletPath, wallet, [
    'this.prisma.payout.upsert',
    'client.payout.upsert',
  ], 'payouts must persist through Prisma or a transaction client');

  for (const token of [
    'persistPaymentTransaction',
    'persistWebhookReceipt',
    'this.prisma.paymentWebhookReceipt.upsert',
    'persistReconciliationReport',
    'PAYSTACK_WEBHOOK_SECRET',
    'KORAPAY_WEBHOOK_SECRET',
  ]) {
    requireToken(name, paymentPath, payment, token);
  }
  requireOneOf(name, paymentPath, payment, [
    'this.prisma.paymentTransaction.upsert',
    'client.paymentTransaction.upsert',
  ], 'payment transactions must persist through Prisma or a transaction client');
  requireOneOf(name, paymentPath, payment, [
    'this.prisma.paymentReconciliationReport.upsert',
    'client.paymentReconciliationReport.upsert',
  ], 'payment reconciliation reports must persist through Prisma or a transaction client');

  requireToken(name, paymentControllerPath, paymentController, 'ForbiddenException', 'invalid webhook signatures must return 403');
  requireToken(name, paymentControllerPath, paymentController, 'rawPayload: request.rawBody', 'webhook processing must receive raw body');
});

if (failures.length > 0) {
  console.error('LifeNest Phase 1 acceptance check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log(`LifeNest Phase 1 acceptance check passed. Verified ${passed.length} groups: ${passed.join(', ')}.`);

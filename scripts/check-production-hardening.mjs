import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const passed = [];

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing required hardening file: ${relativePath}`);
    return '';
  }

  return readFileSync(absolutePath, 'utf8');
}

function requireToken(group, relativePath, content, token, message) {
  if (!content.includes(token)) {
    failures.push(`[${group}] ${relativePath}: ${message || `expected token "${token}"`}`);
  }
}

function requireMatch(group, relativePath, content, pattern, message) {
  if (!pattern.test(content)) {
    failures.push(`[${group}] ${relativePath}: ${message}`);
  }
}

function requireNoMatch(group, relativePath, content, pattern, message) {
  if (pattern.test(content)) {
    failures.push(`[${group}] ${relativePath}: ${message}`);
  }
}

function requireDecoratedRoute(group, relativePath, content, routeDecorator, tokens, message) {
  const routeIndex = content.indexOf(routeDecorator);
  if (routeIndex === -1) {
    failures.push(`[${group}] ${relativePath}: missing route decorator ${routeDecorator}`);
    return;
  }

  const previousRouteIndex = Math.max(
    content.lastIndexOf('@Get(', routeIndex - 1),
    content.lastIndexOf('@Post(', routeIndex - 1),
    content.lastIndexOf('@Patch(', routeIndex - 1),
    content.lastIndexOf('@Delete(', routeIndex - 1),
  );
  const decoratorWindow = content.slice(Math.max(0, previousRouteIndex), routeIndex);

  for (const token of tokens) {
    if (!decoratorWindow.includes(token)) {
      failures.push(`[${group}] ${relativePath}: ${message || `${routeDecorator} is missing ${token}`}`);
    }
  }
}

function group(name, callback) {
  const before = failures.length;
  callback(name);
  if (failures.length === before) {
    passed.push(name);
  }
}

group('auth public registration boundary', (name) => {
  const controllerPath = 'apps/api/src/modules/auth/auth.controller.ts';
  const servicePath = 'apps/api/src/modules/auth/auth.service.ts';
  const contractPath = 'packages/contracts/src/dto.ts';
  const controller = read(controllerPath);
  const service = read(servicePath);
  const contracts = read(contractPath);

  requireToken(name, controllerPath, controller, 'RegisterDto', 'public register must use RegisterDto');
  requireNoMatch(
    name,
    controllerPath,
    controller,
    /register\([^)]*role\??:/,
    'public register must not accept a role parameter',
  );
  requireNoMatch(
    name,
    servicePath,
    service,
    /RegisterInput[\s\S]*role\??:\s*AuthRole/,
    'RegisterInput must not expose role assignment',
  );
  requireMatch(name, servicePath, service, /role:\s*['"]user['"]/, 'registration must force the user role');
  requireNoMatch(
    name,
    contractPath,
    contracts,
    /interface RegisterUserDto[\s\S]*role\??:\s*UserRole/,
    'shared register DTO must not expose privileged role assignment',
  );
});

group('sensitive observability guard coverage', (name) => {
  for (const relativePath of [
    'apps/api/src/modules/audit/audit.controller.ts',
    'apps/api/src/modules/security/security.controller.ts',
  ]) {
    const content = read(relativePath);
    requireToken(name, relativePath, content, 'UseGuards(JwtAuthGuard, RolesGuard)', 'expected JWT and roles guard');
    requireToken(name, relativePath, content, "@Roles('admin', 'moderator')", 'expected admin/moderator role scope');
  }
});

group('payment observability guard coverage', (name) => {
  const controllerPath = 'apps/api/src/modules/payments/payments.controller.ts';
  const controller = read(controllerPath);
  const guardTokens = ['UseGuards(JwtAuthGuard, RolesGuard)', "@Roles('admin', 'moderator')"];

  for (const routeDecorator of [
    "@Get('transactions')",
    "@Get('webhook-receipts')",
    "@Get('webhook-receipts/summary')",
    "@Get('webhook-receipts/idempotency/:provider/:eventId')",
    "@Post('reconciliation-reports')",
    "@Get('reconciliation-reports')",
    "@Get('reconciliation-reports/:reportId')",
  ]) {
    requireDecoratedRoute(
      name,
      controllerPath,
      controller,
      routeDecorator,
      guardTokens,
      'payment observability and reconciliation routes must be admin/moderator scoped',
    );
  }

  requireMatch(
    name,
    controllerPath,
    controller,
    /@Public\(\)[\s\S]*@Post\('webhooks\/:provider'\)/,
    'payment provider webhooks must remain explicitly public and signature-checked by the service',
  );
  requireToken(
    name,
    controllerPath,
    controller,
    '@CurrentUser() currentUser',
    'payment member routes must receive the authenticated user',
  );
  requireToken(
    name,
    controllerPath,
    controller,
    'userId: currentUser.id',
    'payment intents must stamp ownership from the authenticated user instead of trusting request metadata',
  );
  requireToken(
    name,
    controllerPath,
    controller,
    'assertCanAccessTransaction',
    'payment transaction detail must enforce owner/admin access',
  );
  requireToken(
    name,
    controllerPath,
    controller,
    'canManageSecurity(currentUser?.role)',
    'payment transaction detail must retain admin/moderator access',
  );
});

group('search hardening', (name) => {
  const controllerPath = 'apps/api/src/modules/search/search.controller.ts';
  const servicePath = 'apps/api/src/modules/search/search.service.ts';
  const controller = read(controllerPath);
  const service = read(servicePath);

  requireMatch(
    name,
    controllerPath,
    controller,
    /@UseGuards\(JwtAuthGuard,\s*RolesGuard\)[\s\S]*@Roles\('admin',\s*'moderator'\)[\s\S]*@Post\('index'\)/,
    'indexing must be admin/moderator guarded',
  );
  for (const token of [
    'MAX_SEARCH_QUERY_LENGTH',
    'MAX_SEARCH_RESULTS',
    'MAX_SEMANTIC_VECTOR_DIMENSIONS',
    'MAX_GEO_RADIUS_KM',
    'slice(0, limit)',
    'clampWeight',
    'resolveResultLimit',
    'normalizeQuery',
  ]) {
    requireToken(name, servicePath, service, token, `expected search guardrail token "${token}"`);
  }
});

group('queue transition hardening', (name) => {
  const queuePath = 'apps/api/src/queues/replay-processing.queue.ts';
  const topologyPath = 'infrastructure/bullmq/topology.yml';
  const docsPath = 'infrastructure/bullmq/README.md';
  const queue = read(queuePath);
  const topology = read(topologyPath);
  const docs = read(docsPath);

  for (const token of [
    'MAX_REPLAY_ATTEMPTS',
    'allowedTransitions',
    'terminalStatuses',
    'idempotencyKey',
    'deadLetter',
    'assertTransition',
    'replayIdempotencyKey',
  ]) {
    requireToken(name, queuePath, queue, token, `expected replay queue hardening token "${token}"`);
  }

  for (const token of ['attempts:', 'backoff:', 'remove_on_complete:', 'remove_on_fail:', 'dead_letter_pattern:']) {
    requireToken(name, topologyPath, topology, token, `expected topology policy token "${token}"`);
  }

  for (const token of ['QueueProcessorResult', 'dead_letter_name:', 'jobs_validated_total', 'payload_validation_failed']) {
    requireToken(name, topologyPath, topology, token, `expected Phase 1.5 queue surface token "${token}"`);
  }

  for (const token of ['payload schema', 'idempotency key', 'dead-letter behavior', 'queued -> processing -> ready|failed']) {
    requireToken(name, docsPath, docs, token, `expected queue contract doc token "${token}"`);
  }

  for (const token of ['QueueProcessorResult', '{queue}.dead', 'queueMetricsSurface()', 'describeRuntimeSurfaces()']) {
    requireToken(name, docsPath, docs, token, `expected Phase 1.5 queue docs token "${token}"`);
  }
});

group('media storage policy', (name) => {
  const storagePath = 'apps/api/src/modules/storage/storage.service.ts';
  const providersPath = 'apps/api/src/modules/storage/storage.providers.ts';
  const mediaPath = 'apps/api/src/modules/media/media.service.ts';
  const envPath = '.env.example';
  const docsPath = 'docs/MEDIA_STORAGE_HARDENING.md';
  const storage = `${read(storagePath)}\n${read(providersPath)}`;
  const media = read(mediaPath);
  const env = read(envPath);
  const docs = read(docsPath);

  for (const token of [
    'MediaUploadPolicy',
    'uploadPolicy()',
    'createUploadIntent',
    'signedUrlTtlSeconds',
    'scanStatus',
    'moderationStatus',
    'privateBucket',
    'publicBucket',
    'StorageProvider',
    'providerInterface()',
    'R2StorageProvider',
    'S3StorageProvider',
    'LocalStorageProvider',
    'requestUploadUrl',
    'completeUpload',
    'getDownloadUrl',
    'writesObjects: true',
  ]) {
    requireToken(name, storagePath, storage, token, `expected storage policy token "${token}"`);
  }

  for (const token of ['media-transcoding', 'idempotencyKey', 'scanStatus', 'moderationStatus', 'outputManifest', 'transcodingPolicy']) {
    requireToken(name, mediaPath, media, token, `expected media queue token "${token}"`);
  }

  for (const token of [
    'OBJECT_STORAGE_PROVIDER',
    'OBJECT_STORAGE_PRIVATE_BUCKET',
    'OBJECT_STORAGE_PUBLIC_BUCKET',
    'OBJECT_STORAGE_SIGNED_URL_TTL_SECONDS',
    'MEDIA_MAX_UPLOAD_BYTES',
    'MEDIA_ALLOWED_MIME_TYPES',
    'OPENSEARCH_NODE',
    'BULLMQ_PREFIX',
    'PAYSTACK_WEBHOOK_SECRET',
    'KORAPAY_WEBHOOK_SECRET',
  ]) {
    requireToken(name, envPath, env, token, `expected env example token "${token}"`);
  }

  requireToken(name, docsPath, docs, 'Release-Blocking Gaps', 'expected media release-blocker section');
  requireToken(name, docsPath, docs, 'Provider Implementation', 'expected storage provider implementation docs');
  requireToken(name, docsPath, docs, 'writesObjects: true', 'expected real-storage provider assertion');
});

group('deployment and contract drift documentation', (name) => {
  const kubePath = 'infrastructure/kubernetes/api-deployment.yaml';
  const workerKubePath = 'infrastructure/kubernetes/worker-deployment.yaml';
  const dockerfilePath = 'infrastructure/docker/api.Dockerfile';
  const composePath = 'docker-compose.yml';
  const hardeningPath = 'docs/PRODUCTION_HARDENING.md';
  const matrixPath = 'docs/ROUTE_PRIVACY_MATRIX.md';
  const providersPath = 'apps/mobile/lib/core/providers/lifenest_providers.dart';
  const websocketClientPath = 'apps/mobile/lib/core/network/lifenest_websocket_client.dart';
  const routeContractsPath = 'packages/contracts/src/routes.ts';
  const websocketContractsPath = 'packages/contracts/src/websocket-events.ts';
  const kube = read(kubePath);
  const workerKube = read(workerKubePath);
  const dockerfile = read(dockerfilePath);
  const compose = read(composePath);
  const hardening = read(hardeningPath);
  const matrix = read(matrixPath);
  const providers = read(providersPath);
  const websocketClient = read(websocketClientPath);
  const routeContracts = read(routeContractsPath);
  const websocketContracts = read(websocketContractsPath);

  for (const token of ['readinessProbe:', 'livenessProbe:', 'DATABASE_URL', 'REDIS_URL', 'OPENSEARCH_NODE', 'BULLMQ_PREFIX', '/api/ready', '/api/health']) {
    requireToken(name, kubePath, kube, token, `expected Kubernetes readiness/env token "${token}"`);
  }
  requireNoMatch(name, kubePath, kube, /:latest\b|\/healthz/, 'API deployment must not use :latest or old /healthz probes');

  for (const token of ['lifenest-worker:phase1', 'WORKER_HEALTH_PORT', '/readyz', '/healthz', 'REDIS_URL', 'BULLMQ_PREFIX']) {
    requireToken(name, workerKubePath, workerKube, token, `expected worker deployment token "${token}"`);
  }

  for (const token of ['FROM runtime AS api', 'FROM runtime AS worker', 'USER node', 'dist/main.js', 'dist/modules/redis/worker-entrypoint.js']) {
    requireToken(name, dockerfilePath, dockerfile, token, `expected Dockerfile token "${token}"`);
  }

  for (const token of ['target: api', 'target: worker', 'http://localhost:3000/api/health', 'http://localhost:3001/readyz']) {
    requireToken(name, composePath, compose, token, `expected Compose runtime token "${token}"`);
  }
  requireNoMatch(name, composePath, compose, /LifeNest (API|worker) placeholder|mode:'placeholder'|mode:"placeholder"/, 'Compose must use real API/worker image targets, not placeholder node commands');

  requireToken(name, routeContractsPath, routeContracts, "API_BASE_PATH = '/api'", 'shared REST base path must be /api');
  requireToken(name, routeContractsPath, routeContracts, 'API_DEV_LOCAL_BASE_URL', 'shared dev-local REST base URL must be documented');
  requireToken(name, providersPath, providers, 'LifeNestServiceConfig.fromEnvironment', 'mobile production bootstrap must resolve service config from environment');
  requireToken(name, websocketContractsPath, websocketContracts, "SOCKET_IO_PATH = '/socket.io/'", 'shared realtime path must be Socket.IO /socket.io/');
  requireToken(name, websocketContractsPath, websocketContracts, "SOCKET_IO_TRANSPORTS = ['websocket']", 'shared realtime transport must prefer websocket');
  requireToken(name, providersPath, providers, "restBaseUri: Uri.parse('http://$host:$restPort/api')", 'mobile local REST base must include /api');
  requireToken(name, providersPath, providers, 'realtimePath: LifeNestWebSocketClient.socketIoPath', 'mobile local realtime path must use the Socket.IO path constant');
  requireNoMatch(name, providersPath, providers, /restBaseUri:\s*Uri\.parse\('http:\/\/\$host:\$restPort'\)/, 'mobile local REST base must not target the API origin without /api');
  requireNoMatch(name, providersPath, providers, /ws:\/\/\$host:\$realtimePort\/ws/, 'mobile local realtime must not use the raw /ws path');
  requireToken(name, websocketClientPath, websocketClient, "static const socketIoPath = '/socket.io/'", 'mobile realtime client must expose the Socket.IO path');
  requireToken(name, websocketClientPath, websocketClient, 'package:socket_io_client/socket_io_client.dart', 'mobile realtime client must use a Socket.IO client');
  requireToken(name, websocketClientPath, websocketClient, '.setPath(socketPath)', 'mobile realtime client must pass the Socket.IO path option');
  requireToken(name, websocketClientPath, websocketClient, '.setTransports(transports)', 'mobile realtime client must pass Socket.IO transport options');

  for (const token of [
    'Realtime protocol',
    'Env contract',
    'Provider-backed upload/download URL creation is wired',
    'Route classification allowlist',
  ]) {
    requireToken(name, hardeningPath, hardening, token, `expected hardening register token "${token}"`);
  }

  for (const token of ['Public bootstrap', 'Member-owned', 'Moderator/admin', 'Worker/provider', 'DTO Redaction Rule']) {
    requireToken(name, matrixPath, matrix, token, `expected route privacy matrix token "${token}"`);
  }
});

if (failures.length > 0) {
  console.error('LifeNest production hardening check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest production hardening check passed.');
console.log(`Verified ${passed.length} hardening groups: ${passed.join(', ')}.`);

#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const staleQueuedToken = ['queued', 'placeholder'].join('_');
const failures = [];
const passed = [];

const scanRoots = ['apps', 'packages', 'scripts', 'docs', 'infrastructure'];
const scanExtensions = new Set([
  '.cjs',
  '.css',
  '.dart',
  '.js',
  '.json',
  '.jsx',
  '.md',
  '.mjs',
  '.prisma',
  '.ps1',
  '.ts',
  '.tsx',
  '.txt',
  '.yaml',
  '.yml',
]);
const skippedDirectories = new Set([
  '.git',
  '.tmp',
  'artifacts',
  'build',
  'coverage',
  'dist',
  'logs',
  'node_modules',
]);

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing required Stage 3 file: ${relativePath}`);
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

function walkFiles(relativeDirectory) {
  const absoluteDirectory = resolve(root, relativeDirectory);
  if (!existsSync(absoluteDirectory)) {
    return [];
  }

  const files = [];
  for (const entry of readdirSync(absoluteDirectory)) {
    if (skippedDirectories.has(entry)) {
      continue;
    }

    const relativePath = join(relativeDirectory, entry);
    const absolutePath = resolve(root, relativePath);
    const stats = statSync(absolutePath);
    if (stats.isDirectory()) {
      files.push(...walkFiles(relativePath));
      continue;
    }

    if (stats.isFile() && scanExtensions.has(extname(entry).toLowerCase())) {
      files.push(relativePath.replaceAll('\\', '/'));
    }
  }

  return files;
}

function extractQueueProcessorEntry(content, queueName) {
  const propertyPattern = new RegExp(`\\n\\s*'${escapeRegex(queueName)}'\\s*:`);
  const match = propertyPattern.exec(content);
  if (!match) {
    return '';
  }

  const start = match.index;
  const rest = content.slice(start + match[0].length);
  const nextProperty = /\n\s*'[a-z0-9-]+'\s*:/.exec(rest);
  const end = nextProperty ? start + match[0].length + nextProperty.index : content.indexOf('\n};', start);

  return content.slice(start, end === -1 ? undefined : end);
}

function extractUiRouteEntry(content, screenId) {
  const propertyPattern = new RegExp(`LifeNestUiRoute\\(\\s*screenId:\\s*'${escapeRegex(screenId)}'`);
  const match = propertyPattern.exec(content);
  if (!match) {
    return '';
  }

  const start = match.index;
  const rest = content.slice(start + match[0].length);
  const nextRoute = /,\s*\n\s*LifeNestUiRoute\(/.exec(rest);
  const end = nextRoute ? start + match[0].length + nextRoute.index : content.indexOf('\n  ];', start);

  return content.slice(start, end === -1 ? undefined : end);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isBoundedPlaceholderEntry(entry, queueName) {
  return new RegExp(
    `'${escapeRegex(queueName)}'\\s*:\\s*createPlaceholderProcessor\\(\\s*'${escapeRegex(queueName)}'`,
  ).test(entry);
}

group('stale queued placeholder scan', (name) => {
  const files = scanRoots.flatMap(walkFiles);
  const matches = [];

  for (const relativePath of files) {
    const content = readFileSync(resolve(root, relativePath), 'utf8');
    if (content.includes(staleQueuedToken)) {
      matches.push(relativePath);
    }
  }

  if (matches.length > 0) {
    failures.push(
      `[${name}] stale queued placeholder token found in source/docs: ${matches.join(', ')}`,
    );
  }
});

group('media upload docs current source contract', (name) => {
  const nestReelPath = 'docs/nestreel/media-upload-readiness.md';
  const storagePath = 'docs/MEDIA_STORAGE_HARDENING.md';
  const nestReel = read(nestReelPath);
  const storage = read(storagePath);

  for (const [relativePath, content] of [
    [nestReelPath, nestReel],
    [storagePath, storage],
  ]) {
    requireNoMatch(
      name,
      relativePath,
      content,
      /media-transcoding[^.\n|]*placeholder|placeholder[^.\n|]*media-transcoding/i,
      'transcoding docs must describe the deterministic worker, not old fallback wording',
    );
    requireNoMatch(
      name,
      relativePath,
      content,
      /does not create an `?outputManifest`?|provider_not_configured|UnconfiguredObjectStorageProvider/i,
      'media docs contain stale pre-provider or pre-manifest wording',
    );
  }

  for (const token of [
    'StorageAsset',
    'requestUploadUrl',
    'completeUpload',
    'getDownloadUrl',
    'LocalStorageProvider',
    'R2StorageProvider',
    'S3StorageProvider',
    "resultType: 'queued'",
    "processorMode: 'deterministic-local-media-pipeline'",
    'local media pipeline manifest',
    'manifestPersisted: true',
    'objectsWritten: true',
    'check:stage3:source',
  ]) {
    requireToken(name, nestReelPath, nestReel, token, `expected current media readiness token "${token}"`);
  }

  for (const token of [
    'Stage 5 deterministic local media pipeline with playback denial gates',
    'StorageAsset',
    'local media pipeline manifest',
    'Download/playback denial',
    "processorMode: 'deterministic-local-media-pipeline'",
  ]) {
    requireToken(name, storagePath, storage, token, `expected current storage hardening token "${token}"`);
  }
});

group('notification and moderation processor boundary', (name) => {
  const processorPath = 'apps/api/src/modules/redis/queue-processors.ts';
  const processors = read(processorPath);
  const boundaryQueues = [
    {
      queueName: 'push-notifications',
      noteTokens: ['Delivery skeleton', 'validates payloads', 'provider adapter', 'wired'],
      forbiddenEntryPatterns: [
        /PushNotificationWorker|PushService|sendPushNotification|sendNotification/,
        /local-push-notification-worker|pushed:\s*true|delivered:\s*true/,
      ],
    },
    {
      queueName: 'moderation-events',
      noteTokens: ['Moderation skeleton', 'validates payloads', 'model/provider execution', 'wired'],
      forbiddenEntryPatterns: [
        /reviewed:\s*true|escalated:\s*true/,
        /status:\s*['"](reviewed|escalated)['"]/,
      ],
    },
  ];

  requireToken(
    name,
    processorPath,
    processors,
    'function createPlaceholderProcessor',
    'bounded placeholder helper must stay explicit while any delivery processor is validation-only',
  );
  requireToken(
    name,
    processorPath,
    processors,
    'validateQueuePayload(queueName, payload)',
    'bounded placeholder helper must validate payloads before returning',
  );
  requireToken(
    name,
    processorPath,
    processors,
    "'validated_placeholder'",
    'bounded placeholder helper must return the validation-only processor status',
  );

  for (const queue of boundaryQueues) {
    const entry = extractQueueProcessorEntry(processors, queue.queueName);
    if (!entry) {
      failures.push(`[${name}] ${processorPath}: missing processor entry for ${queue.queueName}`);
      continue;
    }

    for (const pattern of queue.forbiddenEntryPatterns) {
      requireNoMatch(
        name,
        processorPath,
        entry,
        pattern,
        `${queue.queueName} must not claim production delivery/review through a local placeholder processor`,
      );
    }

    if (isBoundedPlaceholderEntry(entry, queue.queueName)) {
      for (const token of queue.noteTokens) {
        requireToken(
          name,
          processorPath,
          entry,
          token,
          `${queue.queueName} placeholder must be explicitly bounded with "${token}"`,
        );
      }
      requireNoMatch(
        name,
        processorPath,
        entry,
        /'completed'/,
        `${queue.queueName} validation-only placeholder must not return completed status`,
      );
    } else {
      requireNoMatch(
        name,
        processorPath,
        entry,
        /placeholder|skeleton|stub|mock|validated_placeholder/i,
        `${queue.queueName} production processor must not retain placeholder language`,
      );
    }
  }
});

group('stage 5 healthcare and media launch exposure', (name) => {
  const medicinePath = 'apps/api/src/modules/ai/medicine-recognition.service.ts';
  const contractLifecyclePath = 'packages/contracts/src/clinical-lifecycle.ts';
  const apiLifecyclePath = 'apps/api/src/modules/consultations/clinical-lifecycle.ts';
  const contractDtoPath = 'packages/contracts/src/dto.ts';
  const routeRegistryPath = 'apps/mobile/lib/core/navigation/lifenest_route_registry.dart';
  const routeDispatcherPath = 'apps/mobile/lib/core/navigation/lifenest_route_dispatcher.dart';
  const healthcareShellPath = 'apps/mobile/lib/features/wave5/ui/healthcare_shells.dart';
  const adminDashboardPath = 'apps/admin/src/pages/index.tsx';
  const adminModerationPath = 'apps/admin/src/pages/moderation/index.tsx';
  const gateDocPath = 'docs/STAGE3_SENSITIVE_HEALTHCARE_REVIEW_GATES.md';
  const boardPath = 'docs/FINAL_LAUNCH_READINESS_BOARD.md';
  const medicine = read(medicinePath);
  const contractLifecycle = read(contractLifecyclePath);
  const apiLifecycle = read(apiLifecyclePath);
  const contractDto = read(contractDtoPath);
  const routeRegistry = read(routeRegistryPath);
  const routeDispatcher = read(routeDispatcherPath);
  const healthcareShell = read(healthcareShellPath);
  const adminDashboard = read(adminDashboardPath);
  const adminModeration = read(adminModerationPath);
  const gateDoc = read(gateDocPath);
  const board = read(boardPath);

  for (const token of [
    'identityOnly: true',
    'dosageAdviceAllowed: false',
    'prescriptionAdviceAllowed: false',
    'treatmentAdviceAllowed: false',
    "dosageReviewGate: 'licensed_clinician_review_required'",
    'suggestedMg: null',
  ]) {
    requireToken(name, medicinePath, medicine, token, `medicine recognition must remain identity-only with "${token}"`);
  }

  const lifecycleTokens = [
    'PRESCRIPTION_LIFECYCLE_STATUSES',
    'LAB_TEST_ORDER_LIFECYCLE_STATUSES',
    'CRISIS_HANDOFF_STATUSES',
    'GUARDIAN_ACCESS_STATUSES',
    'MEDIA_PIPELINE_STATUSES',
    "'clinician_review'",
    "'released_to_patient'",
    "'abnormal_escalated'",
    "'handoff_created'",
    "'acknowledged'",
    "'quarantined'",
    "'manifest_ready'",
  ];
  for (const token of lifecycleTokens) {
    requireToken(name, contractLifecyclePath, contractLifecycle, token, `contracts lifecycle must expose "${token}"`);
  }
  for (const token of lifecycleTokens.slice(0, 5)) {
    requireToken(name, apiLifecyclePath, apiLifecycle, token, `API lifecycle must share "${token}"`);
  }

  for (const token of [
    'PrescriptionLifecycleDto',
    'LabTestOrderLifecycleDto',
    'CrisisHandoffDto',
    'GuardianAccessDto',
    'MediaPipelineLifecycleDto',
    'PrescriptionLifecycleStatus',
    'LabTestOrderLifecycleStatus',
    'CrisisHandoffStatus',
    'GuardianAccessStatus',
    'MediaPipelineStatus',
  ]) {
    requireToken(name, contractDtoPath, contractDto, token, `contracts DTOs must expose "${token}"`);
  }

  for (const screenId of ['S020', 'S060', 'S061', 'S062', 'S063', 'S064', 'S065', 'S066', 'S067', 'S071', 'S079']) {
    const routeEntry = extractUiRouteEntry(routeRegistry, screenId);
    if (!routeEntry) {
      failures.push(`[${name}] ${routeRegistryPath}: missing route ${screenId}`);
      continue;
    }
    requireMatch(
      name,
      routeRegistryPath,
      routeEntry,
      /status:\s*LifeNestUiRouteStatus\.scaffolded/,
      `${screenId} must be scaffolded for launch exposure`,
    );
    requireNoMatch(
      name,
      routeRegistryPath,
      routeEntry,
      /reviewGates:/,
      `${screenId} must not be forced into review-gated placeholder routing`,
    );
  }

  for (const token of [
    'Wave5HealthcareShell',
    'LiveConsultationBookingScreen',
    'HealthcareProviderMarketplaceScreen',
    'ConsultationRoomScreen',
    'HospitalDirectoryScreen',
    'ProfessionalReviewTriageScreen',
    'GuardianAccessContractShell',
  ]) {
    requireToken(name, routeDispatcherPath, routeDispatcher, token, `dispatcher must expose "${token}"`);
  }

  for (const token of [
    'Clinical lifecycle contracts active',
    'Prescription Lifecycle',
    'Tests and Labs',
    'Minor-care guardian access',
  ]) {
    requireToken(name, healthcareShellPath, healthcareShell, token, `mobile healthcare shell must expose "${token}"`);
  }

  for (const token of [
    'Clinician Review Queue',
    'Crisis Handoff Queue',
    'Media Quarantine',
    '/moderation?status=medical_escalated',
    '/moderation?status=crisis_escalated',
  ]) {
    requireToken(name, adminDashboardPath, adminDashboard, token, `admin dashboard must expose "${token}"`);
  }
  for (const token of [
    'statusFilterFromQuery',
    'router.replace',
    'medical_escalated',
    'crisis_escalated',
  ]) {
    requireToken(name, adminModerationPath, adminModeration, token, `admin moderation must support "${token}"`);
  }

  for (const token of [
    'Stage 5 shared lifecycle constants',
    'PRESCRIPTION_LIFECYCLE_STATUSES',
    'LAB_TEST_ORDER_LIFECYCLE_STATUSES',
    'CRISIS_HANDOFF_STATUSES',
    'GUARDIAN_ACCESS_STATUSES',
    'MEDIA_PIPELINE_STATUSES',
  ]) {
    requireToken(name, gateDocPath, gateDoc, token, `sensitive healthcare gate report must document "${token}"`);
  }

  for (const token of [
    'Stage 5 healthcare/media exposure',
    'Clinician Review Queue',
    'Crisis Handoff Queue',
    'Media Quarantine',
    'Guardian access',
  ]) {
    requireToken(name, boardPath, board, token, `final launch board must document "${token}"`);
  }
});

if (process.argv.includes('--help')) {
  console.log(
    `
Usage: node scripts/check-stage3-launch-readiness.mjs

Runs the source-only Stage 3 launch readiness gate. It scans source/docs for the
stale queued placeholder token, verifies current media readiness documentation,
enforces the notification/moderation queue processor placeholder boundary, and
checks sensitive healthcare launch-gate source/doc tokens.
`.trim(),
  );
  process.exit(0);
}

const unknownArgs = process.argv.slice(2).filter((arg) => arg !== '--help');
if (unknownArgs.length > 0) {
  console.error(`Unknown argument: ${unknownArgs[0]}`);
  process.exit(1);
}

if (failures.length > 0) {
  console.error('LifeNest Stage 3 launch readiness source gate failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest Stage 3 launch readiness source gate passed.');
console.log(`Verified ${passed.length} Stage 3 groups: ${passed.join(', ')}.`);

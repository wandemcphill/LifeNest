import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const passedGroups = [];
const fileCache = new Map();

function read(relativePath) {
  if (fileCache.has(relativePath)) {
    return fileCache.get(relativePath);
  }

  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing required source file: ${relativePath}`);
    fileCache.set(relativePath, null);
    return null;
  }

  const content = readFileSync(absolutePath, 'utf8');
  fileCache.set(relativePath, content);
  return content;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function routePattern(method, routePath) {
  if (routePath === '') {
    return new RegExp(`@${method}\\(\\s*(?:["'\`]\\s*["'\`])?\\s*\\)`);
  }

  return new RegExp(`@${method}\\(\\s*["'\`]${escapeRegExp(routePath)}["'\`]\\s*\\)`);
}

function fail(group, relativePath, message) {
  failures.push(`[${group}] ${relativePath}: ${message}`);
}

function requireMatch(group, relativePath, content, pattern, message) {
  if (content === null) {
    return;
  }

  if (!pattern.test(content)) {
    fail(group, relativePath, message);
  }
}

function requireToken(group, relativePath, content, token, message) {
  if (content === null) {
    return;
  }

  if (!content.includes(token)) {
    fail(group, relativePath, message || `expected token "${token}"`);
  }
}

function requireRoute(group, relativePath, content, method, routePath, message) {
  requireMatch(
    group,
    relativePath,
    content,
    routePattern(method, routePath),
    message || `expected @${method}('${routePath}') route`,
  );
}

function requireTokens(group, relativePath, content, tokens, messagePrefix) {
  for (const token of tokens) {
    requireToken(
      group,
      relativePath,
      content,
      token,
      `${messagePrefix || 'expected workflow token'} "${token}"`,
    );
  }
}

function requireOneOf(group, relativePath, content, alternatives, message) {
  if (content === null) {
    return;
  }

  const found = alternatives.some((alternative) => {
    if (alternative instanceof RegExp) {
      return alternative.test(content);
    }

    return content.includes(alternative);
  });

  if (!found) {
    fail(group, relativePath, message);
  }
}

function requireGroup(group, callback) {
  const before = failures.length;
  callback(group);

  if (failures.length === before) {
    passedGroups.push(group);
  }
}

requireGroup('auth session routes', (group) => {
  const controllerPath = 'apps/api/src/modules/auth/auth.controller.ts';
  const servicePath = 'apps/api/src/modules/auth/auth.service.ts';
  const controller = read(controllerPath);
  const service = read(servicePath);

  requireRoute(group, controllerPath, controller, 'Post', 'register');
  requireRoute(group, controllerPath, controller, 'Post', 'login');
  requireRoute(group, controllerPath, controller, 'Post', 'refresh');
  requireRoute(group, controllerPath, controller, 'Post', 'logout');
  requireRoute(group, controllerPath, controller, 'Get', 'users/:userId/sessions');
  requireRoute(group, controllerPath, controller, 'Post', 'users/:userId/sessions/revoke');
  requireTokens(group, controllerPath, controller, [
    'listDeviceSessions(userId)',
    'revokeDeviceSessions(userId, deviceId)',
  ], 'expected auth controller to call');

  requireMatch(
    group,
    servicePath,
    service,
    /private readonly prisma: PrismaService/,
    'expected Prisma-backed auth persistence',
  );
  requireMatch(
    group,
    servicePath,
    service,
    /async refresh\([\s\S]*this\.prisma\.refreshToken\.update[\s\S]*rotatedTo/,
    'expected refresh token rotation to persist old-session revocation and rotatedTo',
  );
  requireTokens(group, servicePath, service, [
    'listDeviceSessions(userId: string)',
    'revokeDeviceSessions(userId: string, deviceId?: string)',
    'toPublicSession(session)',
    'accessToken',
    'refreshToken',
    'tokenHash',
    'sid: session.id',
    'did: normalizedDeviceId',
    'this.prisma.otpChallenge',
  ], 'expected auth service session helper');
  requireOneOf(
    group,
    servicePath,
    service,
    [
      'this.prisma.deviceSession.upsert',
      'client.deviceSession.upsert',
    ],
    'expected auth service session helper to upsert device sessions',
  );
});

requireGroup('store tip rejection', (group) => {
  const walletPath = 'apps/api/src/modules/wallet/wallet.service.ts';
  const paymentPath = 'apps/api/src/modules/payments/payment.service.ts';
  const wallet = read(walletPath);
  const payment = read(paymentPath);

  for (const [relativePath, content] of [
    [walletPath, wallet],
    [paymentPath, payment],
  ]) {
    requireToken(
      group,
      relativePath,
      content,
      'assertStoresCannotReceiveTips',
      'expected store tip guard helper',
    );
    requireMatch(
      group,
      relativePath,
      content,
      /purpose\s*===\s*['"]tip['"][\s\S]*recipientType\s*===\s*['"]store['"][\s\S]*recipientType\s*===\s*['"]storefront['"]/,
      'expected tips to be rejected for store and storefront recipients',
    );
    requireMatch(
      group,
      relativePath,
      content,
      /Stores cannot receive tips/,
      'expected clear store tip rejection message',
    );
  }

  requireMatch(
    group,
    paymentPath,
    payment,
    /initializeTransaction[\s\S]*this\.assertStoresCannotReceiveTips\(request\.purpose,\s*request\.recipientType\)/,
    'expected payment initialization to reject store tips before provider calls',
  );
  requireMatch(
    group,
    walletPath,
    wallet,
    /settlePayment[\s\S]*this\.assertStoresCannotReceiveTips\(input\.purpose,\s*input\.recipientType\)/,
    'expected wallet settlement to reject store tips before ledger writes',
  );
});

requireGroup('payment wallet settlement bridge', (group) => {
  const modulePath = 'apps/api/src/modules/payments/payments.module.ts';
  const servicePath = 'apps/api/src/modules/payments/payment.service.ts';
  const walletControllerPath = 'apps/api/src/modules/wallet/controllers/wallet.controller.ts';
  const walletPath = 'apps/api/src/modules/wallet/wallet.service.ts';
  const module = read(modulePath);
  const service = read(servicePath);
  const walletController = read(walletControllerPath);
  const wallet = read(walletPath);

  requireTokens(group, modulePath, module, [
    "import { WalletModule } from '../wallet/wallet.module'",
  ], 'expected payment module to bridge');
  requireMatch(
    group,
    modulePath,
    module,
    /imports:\s*\[[^\]]*\bWalletModule\b[^\]]*\]/,
    'expected payment module to bridge WalletModule in Nest imports',
  );
  requireMatch(
    group,
    servicePath,
    service,
    /constructor\([\s\S]*private readonly wallet\??:\s*WalletService/,
    'expected payment service to receive WalletService',
  );
  requireMatch(
    group,
    servicePath,
    service,
    /processWebhook[\s\S]*settlePaidTransaction\(transaction\)/,
    'expected webhook processing to settle paid transactions',
  );
  requireMatch(
    group,
    servicePath,
    service,
    /private async settlePaidTransaction[\s\S]*this\.wallet\.settlePayment\(\{[\s\S]*amount:\s*transaction\.amount[\s\S]*recipientId:\s*transaction\.recipientId[\s\S]*reference:\s*transaction\.reference[\s\S]*paymentProvider:\s*transaction\.provider[\s\S]*paymentPurpose:\s*transaction\.purpose/,
    'expected paid payment settlement to call wallet.settlePayment with payment metadata',
  );
  requireMatch(
    group,
    servicePath,
    service,
    /isSettlementPurpose[\s\S]*\['order',\s*'consultation',\s*'subscription',\s*'room_rental',\s*'tip'\]/,
    'expected settlement purposes to cover order, consultation, subscription, room rental, and tips',
  );
  requireTokens(group, walletControllerPath, walletController, [
    "@Post('settlements')",
    "@Post('settlements/subscriptions')",
    "@Post('settlements/room-rentals')",
  ], 'expected wallet settlement route');
  requireTokens(group, walletPath, wallet, [
    'recordSplitSettlement(input: WalletSettlementInput)',
    'settleSubscription',
    'settleRoomRental',
    'platformPercentage: 40',
    'recipientPercentage: 60',
    'verifyLedgerIntegrity()',
  ], 'expected wallet settlement/ledger helper');
});

requireGroup('room recording to replay flow', (group) => {
  const roomsModulePath = 'apps/api/src/modules/rooms/rooms.module.ts';
  const roomsControllerPath = 'apps/api/src/modules/rooms/controllers/rooms.controller.ts';
  const roomsServicePath = 'apps/api/src/modules/rooms/room.service.ts';
  const replayServicePath = 'apps/api/src/modules/replays/replay.service.ts';
  const replayControllerPath = 'apps/api/src/modules/replays/replays.controller.ts';
  const queuePath = 'apps/api/src/queues/replay-processing.queue.ts';
  const roomsModule = read(roomsModulePath);
  const roomsController = read(roomsControllerPath);
  const roomsService = read(roomsServicePath);
  const replayService = read(replayServicePath);
  const replayController = read(replayControllerPath);
  const queue = read(queuePath);

  requireToken(
    group,
    roomsModulePath,
    roomsModule,
    "import { ReplaysModule } from '../replays/replays.module'",
    'expected room module replay bridge import',
  );
  requireMatch(
    group,
    roomsModulePath,
    roomsModule,
    /imports:\s*\[[\s\S]*\bReplaysModule\b[\s\S]*\]/,
    'expected room module replay bridge in Nest imports',
  );
  for (const [method, routePath] of [
    ['Post', ':id/recordings/start'],
    ['Post', ':id/recordings/stop'],
    ['Get', ':id/replays'],
    ['Post', ':id/replays'],
    ['Post', ':id/replays/:replayId/process'],
    ['Post', ':id/replays/:replayId/archive'],
  ]) {
    requireRoute(group, roomsControllerPath, roomsController, method, routePath);
  }
  requireMatch(
    group,
    roomsControllerPath,
    roomsController,
    /this\.rooms\.startRecording\(\s*id\s*,[\s\S]*body/,
    'expected room controller to call startRecording with request body',
  );
  requireMatch(
    group,
    roomsControllerPath,
    roomsController,
    /this\.rooms\.stopRecording\(\s*id\s*,[\s\S]*body/,
    'expected room controller to call stopRecording with request body',
  );
  requireTokens(group, roomsControllerPath, roomsController, [
    'this.replays.saveReplay',
  ], 'expected room controller replay call');
  requireOneOf(
    group,
    roomsControllerPath,
    roomsController,
    [
      'this.replays.processReplay(replayId, id)',
      /this\.replays\.processReplay\(replayId,\s*id,\s*\{[\s\S]*trustedRoomAccess:\s*true/,
    ],
    'expected room controller replay process call',
  );
  requireOneOf(
    group,
    roomsControllerPath,
    roomsController,
    [
      'this.replays.archiveReplay(replayId, id)',
      /this\.replays\.archiveReplay\(replayId,\s*id,\s*\{[\s\S]*trustedRoomAccess:\s*true/,
    ],
    'expected room controller replay archive call',
  );
  requireMatch(
    group,
    roomsServicePath,
    roomsService,
    /startRecording[\s\S]*ROOM_REALTIME_EVENTS\.RECORDING_STARTED[\s\S]*activeRecordingId/,
    'expected startRecording to emit recording started and track active recording',
  );
  requireMatch(
    group,
    roomsServicePath,
    roomsService,
    /stopRecording[\s\S]*this\.replays(?:\?)?\.saveReplay\(\{[\s\S]*recordingId:\s*recording\.id[\s\S]*sourceType:\s*['"]local_recording['"][\s\S]*recording\.replayId\s*=\s*replay\?\.id[\s\S]*recording\.replayJobId\s*=\s*replay\?\.jobId/,
    'expected stopRecording to create a replay and attach replay/job ids to the recording',
  );
  requireTokens(group, replayServicePath, replayService, [
    'addReplayJob(replayId',
    "status: 'queued'",
    "replay.status = 'ready'",
    'REPLAY_READY_EVENT',
  ], 'expected replay queue-to-ready workflow token');
  requireTokens(group, replayControllerPath, replayController, [
    "@Post(':id/process')",
    "@Post(':id/worker-process')",
    "@Get('jobs')",
  ], 'expected replay processing route');
  requireTokens(group, queuePath, queue, [
    'addReplayJob(replayId',
    'startReplayJob(jobId',
    'completeReplayJob(jobId',
    'REPLAY_EVENTS.READY',
  ], 'expected replay queue lifecycle helper');
});

requireGroup('support anonymity', (group) => {
  const controllerPath = 'apps/api/src/modules/support-groups/controllers/support.controller.ts';
  const servicePath = 'apps/api/src/modules/support-groups/support-group.service.ts';
  const contractsPath = 'packages/contracts/src/websocket-events.ts';
  const controller = read(controllerPath);
  const service = read(servicePath);
  const contracts = read(contractsPath);

  for (const [method, routePath] of [
    ['Get', ''],
    ['Post', ''],
    ['Post', ':id/join'],
    ['Post', ':id/leave'],
    ['Post', ':id/threads'],
    ['Post', ':id/anonymous-messages'],
  ]) {
    requireRoute(group, controllerPath, controller, method, routePath);
  }
  requireTokens(group, servicePath, service, [
    "ANONYMOUS_MESSAGE: 'support:anonymous-message'",
    'threadOnly: true',
    'participantNamesHidden: true',
    'anonymousAliases: true',
    'allowAnonymousParticipation: true',
    'anonymousByDefault: true',
    'createAnonymousMessage(groupId: string',
    'displayName: participant.alias',
    'nameHidden: true',
  ], 'expected support anonymity token');
  requireMatch(
    group,
    servicePath,
    service,
    /anonymous && sourceUserId[\s\S]*anonymous-vively-/,
    'expected support participants with source ids to receive anonymous public ids',
  );
  requireToken(
    group,
    contractsPath,
    contracts,
    "anonymousMessage: 'support:anonymous-message'",
    'expected support anonymous websocket event contract',
  );
});

requireGroup('recommendation endpoints', (group) => {
  const controllerPath = 'apps/api/src/modules/recommendations/recommendations.controller.ts';
  const servicePath = 'apps/api/src/modules/recommendations/recommendation.service.ts';
  const analyticsPath = 'apps/api/src/modules/analytics/analytics.service.ts';
  const controller = read(controllerPath);
  const service = read(servicePath);
  const analytics = read(analyticsPath);

  for (const routePath of [
    'districts',
    'feed',
    'active',
    'replays',
    'rooms',
    'districts/:district/feed',
    'districts/:district/active',
    'districts/:district/replays',
    'districts/:district/rooms',
  ]) {
    requireRoute(group, controllerPath, controller, 'Get', routePath);
  }
  requireTokens(group, servicePath, service, [
    'AnalyticsService',
    'getRecommendationFeed',
    'getDistrictFeed',
    'getRecommendedRooms',
    'getReplayRecommendations',
    'getActiveRecommendations',
    'getRecommendationRankingInputs',
    "'vively'",
    "'thrivemen'",
    "'nextgen'",
    "'medsphere'",
    "'herbalnest'",
    "'fitcircle'",
  ], 'expected recommendation service token');
  requireMatch(
    group,
    servicePath,
    service,
    /rankCandidates[\s\S]*filter\([\s\S]*candidate\.type === type[\s\S]*candidate\.district === normalizedContext\.district[\s\S]*sort\(\(left,\s*right\) => right\.score - left\.score/,
    'expected ranked recommendations to filter by type/district and sort by score',
  );
  requireTokens(group, analyticsPath, analytics, [
    'activeRooms',
    'activeReplays',
    'creatorQuality',
    'userSignals',
    'recommendation_clicked',
  ], 'expected analytics ranking input token');
});

requireGroup('moderation report and guardrail helpers', (group) => {
  const controllerPath = 'apps/api/src/modules/moderation/moderation.controller.ts';
  const servicePath = 'apps/api/src/modules/moderation/moderation.service.ts';
  const controller = read(controllerPath);
  const service = read(servicePath);

  requireRoute(group, controllerPath, controller, 'Post', 'analyze');
  requireRoute(group, controllerPath, controller, 'Post', 'medical-misinformation');
  requireRoute(group, controllerPath, controller, 'Get', 'cases');
  requireRoute(group, controllerPath, controller, 'Post', 'cases/:id/status');
  requireTokens(group, servicePath, service, [
    'ModerationReportInput',
    'ModerationReportSummary',
    'SupportGroupSafetyAssessment',
    'SafeMedicalOutputGuardrail',
    'ingestReport(input: ModerationReportInput = {})',
    'createModerationCase(input: ModerationCaseCreateInput = {})',
    'assessSupportGroupSafety(input: string | SupportGroupSafetyInput)',
    "assessMedicalOutput(content = '')",
    "guardMedicalOutput(content = '')",
    'buildSupportGroupSafety(input: SupportGroupSafetyInput = {})',
    'support_group_identity_exposure',
    'medical_output_directive',
    'replacementGuidance',
  ], 'expected moderation helper');
  requireMatch(
    group,
    servicePath,
    service,
    /participantDisplayName:\s*participantNamesHidden\s*\?\s*['"]Anonymous LifeNest['"]/,
    'expected support guardrail to preserve anonymous display names',
  );
  requireMatch(
    group,
    servicePath,
    service,
    /blockedFromAutoSend\s*=\s*emergencyDetected \|\| highRiskMedicalOutput \|\| misinformationDetected/,
    'expected medical guardrail to block emergency, directive, and misinformation output',
  );
});

requireGroup('medical verification endpoints', (group) => {
  const medicalModulePath = 'apps/api/src/modules/medical/medical.module.ts';
  const medicalControllerPath = 'apps/api/src/modules/medical/medical.controller.ts';
  const verificationControllerPath = 'apps/api/src/modules/verification/verification.controller.ts';
  const hospitalPath = 'apps/api/src/modules/hospital-directory/hospital-directory.service.ts';
  const labPath = 'apps/api/src/modules/lab-directory/lab-directory.service.ts';
  const pharmacyPath = 'apps/api/src/modules/pharmacy-verification/pharmacy-verification.service.ts';
  const professionalPath = 'apps/api/src/modules/professionals/professional.service.ts';
  const medicalModule = read(medicalModulePath);
  const medicalController = read(medicalControllerPath);
  const verificationController = read(verificationControllerPath);
  const hospital = read(hospitalPath);
  const lab = read(labPath);
  const pharmacy = read(pharmacyPath);
  const professional = read(professionalPath);

  requireTokens(group, medicalModulePath, medicalModule, [
    'HospitalDirectoryService',
    'LabDirectoryService',
    'PharmacyVerificationService',
    'ProfessionalService',
  ], 'expected medical module provider');
  for (const [method, routePath] of [
    ['Get', 'hospitals'],
    ['Get', 'hospitals/services'],
    ['Post', 'hospitals'],
    ['Get', 'hospitals/:id'],
    ['Post', 'hospitals/:id/review'],
    ['Post', 'hospitals/:id/approve'],
    ['Post', 'hospitals/:id/reject'],
    ['Post', 'hospitals/:id/suspend'],
    ['Get', 'laboratories'],
    ['Get', 'laboratories/tests'],
    ['Post', 'laboratories'],
    ['Get', 'laboratories/:id'],
    ['Post', 'laboratories/:id/review'],
    ['Post', 'laboratories/:id/approve'],
    ['Post', 'laboratories/:id/reject'],
    ['Post', 'laboratories/:id/suspend'],
    ['Get', 'pharmacies/verifications'],
    ['Post', 'pharmacies/verifications'],
    ['Get', 'pharmacies/verifications/:id'],
    ['Post', 'pharmacies/verifications/:id/review'],
    ['Post', 'pharmacies/verifications/:id/approve'],
    ['Post', 'pharmacies/verifications/:id/reject'],
    ['Post', 'pharmacies/verifications/:id/suspend'],
    ['Post', 'pharmacies/verifications/:id/resubmit'],
    ['Get', 'professionals'],
    ['Post', 'professionals/:role'],
    ['Get', 'professionals/:id'],
    ['Post', 'professionals/:id/review'],
    ['Post', 'professionals/:id/approve'],
    ['Post', 'professionals/:id/reject'],
    ['Post', 'professionals/:id/suspend'],
    ['Post', 'professionals/:id/resubmit'],
    ['Get', 'professionals/:id/availability'],
    ['Post', 'professionals/:id/availability'],
    ['Post', 'professionals/:id/availability/replace'],
    ['Post', 'professionals/:id/availability/:windowId/remove'],
    ['Get', 'professionals/:id/availability/slots'],
  ]) {
    requireRoute(group, medicalControllerPath, medicalController, method, routePath);
  }
  for (const [method, routePath] of [
    ['Post', ''],
    ['Get', ''],
    ['Get', 'transitions/:status'],
    ['Get', ':id'],
    ['Post', ':id/review'],
    ['Post', ':id/approve'],
    ['Post', ':id/reject'],
    ['Post', ':id/suspend'],
    ['Post', ':id/resubmit'],
    ['Post', 'professionals/license'],
    ['Post', 'hospitals/registration'],
  ]) {
    requireRoute(group, verificationControllerPath, verificationController, method, routePath);
  }
  for (const [relativePath, content, label] of [
    [hospitalPath, hospital, 'hospital'],
    [labPath, lab, 'lab'],
    [pharmacyPath, pharmacy, 'pharmacy'],
    [professionalPath, professional, 'professional'],
  ]) {
    requireTokens(group, relativePath, content, [
      'submitted',
      'in_review',
      'approved',
      'rejected',
      'suspended',
      'transition',
      'verificationStatus',
    ], `expected ${label} verification lifecycle token`);
  }
});

requireGroup('mobile repository files', (group) => {
  const walletPath = 'apps/mobile/lib/features/wallet/data/wallet_repository.dart';
  const searchPath = 'apps/mobile/lib/features/search/data/search_repository.dart';
  const liveRoomPath = 'apps/mobile/lib/features/live/data/live_room_repository.dart';
  const supportPath = 'apps/mobile/lib/features/live/data/support_group_repository.dart';
  const replayPath = 'apps/mobile/lib/features/live/data/replay_repository.dart';
  const providersPath = 'apps/mobile/lib/core/providers/lifenest_providers.dart';
  const contractsPath = 'apps/mobile/lib/core/network/lifenest_api_contracts.dart';
  const websocketPath = 'apps/mobile/lib/core/network/lifenest_websocket_client.dart';
  const wallet = read(walletPath);
  const search = read(searchPath);
  const liveRoom = read(liveRoomPath);
  const support = read(supportPath);
  const replay = read(replayPath);
  const providers = read(providersPath);
  const contracts = read(contractsPath);
  const websocket = read(websocketPath);

  requireTokens(group, walletPath, wallet, [
    'class WalletRepository',
    'Future<WalletBalance> getWallet',
    'Future<WalletSettlementResult> settlePayment',
    'Future<WalletPayoutRequestResult> requestPayout',
    'Future<WalletLedgerIntegrityReport> verifyLedgerIntegrity',
  ], 'expected wallet repository API');
  requireTokens(group, searchPath, search, [
    'class SearchRepository',
    'Future<SearchResponse> search',
    'Future<SearchResponse> rankedSearch',
    'Future<SearchIndexResult> indexDocument',
    'Future<SearchIndexingPolicy> getIndexingPolicy',
  ], 'expected search repository API');
  requireTokens(group, liveRoomPath, liveRoom, [
    'class LiveRoomRepository',
    'Future<List<LiveRoom>> listRooms',
    'Future<LiveRoomJoinResult> joinRoom',
    'Future<LiveRoomRequestResult> requestStage',
    'Future<List<ReplayRecord>> listRoomReplays',
    'Future<ReplayRecord> saveRoomReplay',
    'Future<ReplayRecord> processRoomReplay',
  ], 'expected live room repository API');
  requireTokens(group, supportPath, support, [
    'class SupportGroupRepository',
    'Future<List<SupportGroup>> listSupportGroups',
    'Future<SupportGroupJoinResult> joinSupportGroup',
    'Future<SupportThreadMessageResult> createThreadMessage',
    'participantNamesHidden',
    'anonymousAliases',
    'nameHidden',
  ], 'expected support group repository API');
  requireTokens(group, replayPath, replay, [
    'class ReplayRepository',
    'Future<List<ReplayRecord>> listReplays',
    'Future<ReplayRecord> saveReplay',
    'Future<ReplayRecord> processReplay',
    'Future<ReplayRecord> workerProcessReplay',
    'Future<List<ReplayJob>> listReplayJobs',
  ], 'expected replay repository API');
  requireTokens(group, providersPath, providers, [
    'LifeNestProvider<WalletRepository>',
    'LifeNestProvider<SearchRepository>',
    'LifeNestProvider<LiveRoomRepository>',
    'LifeNestProvider<SupportGroupRepository>',
    'LifeNestProvider<ReplayRepository>',
  ], 'expected mobile provider registration');
  requireTokens(group, contractsPath, contracts, [
    "static const rooms = '/rooms'",
    "static const supportGroups = '/support-groups'",
    "static const replays = '/replays'",
    "static const wallets = '/wallets'",
    'roomReplays(String roomId)',
    'roomReplayProcess(String roomId, String replayId)',
    'supportGroupThreads(String groupId)',
    'replayWorkerProcess(String replayId)',
    'walletPayoutTransitions(String payoutId)',
    "static const anonymousMessage = 'support:anonymous-message'",
    "static const replayReady = 'replay:ready'",
  ], 'expected mobile API contract');
  requireTokens(group, websocketPath, websocket, [
    'class LifeNestWebSocketClient',
    'sendAnonymousSupportMessage',
    'LifeNestWebSocketEvents.anonymousMessage',
    'LifeNestWebSocketEvents.reactionBurst',
    'isContractEvent',
  ], 'expected mobile websocket helper');
});

if (failures.length > 0) {
  console.error('LifeNest feature workflow smoke check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest feature workflow smoke check passed.');
console.log(`Verified ${passedGroups.length} workflow groups: ${passedGroups.join(', ')}.`);

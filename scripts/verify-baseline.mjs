import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing file: ${relativePath}`);
    return '';
  }

  return readFileSync(absolutePath, 'utf8');
}

function requireIncludes(relativePath, content, token) {
  if (!content.includes(token)) {
    failures.push(`${relativePath}: expected token "${token}"`);
  }
}

function requirePattern(relativePath, content, pattern, message) {
  if (!pattern.test(content)) {
    failures.push(`${relativePath}: ${message}`);
  }
}

const appModule = read('apps/api/src/app.module.ts');
for (const moduleName of [
  'AuthModule',
  'UsersModule',
  'RoomsModule',
  'SupportGroupsModule',
  'LiveKitModule',
  'ReplaysModule',
  'WalletModule',
  'PaymentsModule',
  'ConsultationsModule',
  'MedicalModule',
  'VerificationModule',
  'StorefrontsModule',
  'SearchModule',
  'RecommendationsModule',
  'ModerationModule',
  'AnalyticsModule',
]) {
  requireIncludes('apps/api/src/app.module.ts', appModule, moduleName);
}

const contracts = read('packages/contracts/src/enums.ts');
for (const token of [
  "'vively'",
  "'korapay'",
  "'paystack'",
  "'thread_room'",
  "'thread_only'",
  "'tip'",
  "'creator_settlement'",
  "'critical'",
]) {
  requireIncludes('packages/contracts/src/enums.ts', contracts, token);
}

const schema = read('apps/api/src/database/prisma/schema.prisma');
for (const modelName of [
  'model User',
  'model RefreshToken',
  'model Room',
  'model SupportParticipant',
  'model Wallet',
  'model LedgerEntry',
  'model Tip',
  'model PaymentTransaction',
  'model Consultation',
  'model MedicalEntity',
  'model Storefront',
  'model Product',
  'model Order',
  'model ModerationCase',
  'model AnalyticsEvent',
  'model SearchDocument',
]) {
  requireIncludes('apps/api/src/database/prisma/schema.prisma', schema, modelName);
}

// The settlement split is now resolved per category by CommissionPolicyService
// (default 40/60, behaviour-preserving). Guard the new architecture: the wallet
// must route through the policy, and the policy's default must still be 40%.
const wallet = read('apps/api/src/modules/wallet/wallet.service.ts');
requireIncludes(
  'apps/api/src/modules/wallet/wallet.service.ts',
  wallet,
  'commissionPolicy.resolve',
);
requireIncludes(
  'apps/api/src/modules/wallet/wallet.service.ts',
  wallet,
  'Stores cannot receive tips',
);
const commissionPolicy = read('apps/api/src/modules/commission-policy/commission-policy.service.ts');
requirePattern(
  'apps/api/src/modules/commission-policy/commission-policy.service.ts',
  commissionPolicy,
  /kind:\s*'percent',\s*pct:\s*40/,
  'expected commission-policy default of 40% (behaviour-preserving)',
);

const support = read('apps/api/src/modules/support-groups/support-group.service.ts');
requireIncludes('apps/api/src/modules/support-groups/support-group.service.ts', support, 'participantNamesHidden: true');
requireIncludes('apps/api/src/modules/support-groups/support-group.service.ts', support, 'threadOnly: true');
requireIncludes('apps/api/src/modules/support-groups/support-group.service.ts', support, 'Anonymous Vively');

const mobileRegistry = read('packages/design-system/lib/districts/district_registry.dart');
for (const district of ['Vively', 'ThriveMen', 'NextGen', 'MedSphere', 'HerbalNest', 'FitCircle']) {
  requireIncludes('packages/design-system/lib/districts/district_registry.dart', mobileRegistry, district);
}

const navigation = read('apps/mobile/lib/core/navigation/lifenest_navigation_shell.dart');
for (const navItem of ['Home', 'Districts', 'Feed', 'Rooms', 'Profile']) {
  requireIncludes('apps/mobile/lib/core/navigation/lifenest_navigation_shell.dart', navigation, navItem);
}

const apiClient = read('apps/mobile/lib/core/network/api_client.dart');
requireIncludes('apps/mobile/lib/core/network/api_client.dart', apiClient, 'Future<ApiResponse>');
requireIncludes('apps/mobile/lib/core/network/api_client.dart', apiClient, 'authorizationHeader');

if (failures.length > 0) {
  console.error('LifeNest baseline verification failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest baseline verification passed.');

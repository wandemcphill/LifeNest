import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

const files = {
  apiMain: 'apps/api/src/main.ts',
  contractsRoutes: 'packages/contracts/src/routes.ts',
  contractsWebsocket: 'packages/contracts/src/websocket-events.ts',
  mobileContracts: 'apps/mobile/lib/core/network/lifenest_api_contracts.dart',
  mobileProviders: 'apps/mobile/lib/core/providers/lifenest_providers.dart',
  mobileWebsocketClient: 'apps/mobile/lib/core/network/lifenest_websocket_client.dart',
  nginx: 'infrastructure/nginx/lifenest.local.conf',
};

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing source file: ${relativePath}`);
    return '';
  }

  return readFileSync(absolutePath, 'utf8');
}

function requireMatch(relativePath, content, pattern, message) {
  if (!pattern.test(content)) {
    failures.push(`${relativePath}: ${message}`);
  }
}

function requireNoMatch(relativePath, content, pattern, message) {
  if (pattern.test(content)) {
    failures.push(`${relativePath}: ${message}`);
  }
}

function extractTsApiRoutes(content) {
  const match = content.match(/export const API_ROUTES = \{([\s\S]*?)\} as const;/);
  if (!match) {
    failures.push(`${files.contractsRoutes}: could not find API_ROUTES catalog.`);
    return new Map();
  }

  return new Map(
    [...match[1].matchAll(/^\s*([a-zA-Z]\w*):\s*'([^']+)',/gm)].map((entry) => [
      entry[1],
      entry[2],
    ]),
  );
}

function extractDartApiRoutes(content) {
  const match = content.match(/class LifeNestApiRoutes \{([\s\S]*?)\n\}/);
  if (!match) {
    failures.push(`${files.mobileContracts}: could not find LifeNestApiRoutes catalog.`);
    return new Map();
  }

  return new Map(
    [...match[1].matchAll(/^\s*static const ([a-zA-Z]\w*) = '([^']+)';/gm)].map((entry) => [
      entry[1],
      entry[2],
    ]),
  );
}

function compareRouteCatalogs(tsRoutes, dartRoutes) {
  for (const [key, route] of tsRoutes) {
    if (!dartRoutes.has(key)) {
      failures.push(`${files.mobileContracts}: missing LifeNestApiRoutes.${key} for shared route ${route}.`);
      continue;
    }

    const dartRoute = dartRoutes.get(key);
    if (dartRoute !== route) {
      failures.push(
        `${files.mobileContracts}: LifeNestApiRoutes.${key} is ${dartRoute}, expected ${route} from packages/contracts.`,
      );
    }
  }

  for (const [key, route] of dartRoutes) {
    if (!tsRoutes.has(key)) {
      failures.push(`${files.mobileContracts}: extra LifeNestApiRoutes.${key} = ${route} is not in packages/contracts.`);
    }
  }

  for (const [key, route] of [...tsRoutes, ...dartRoutes]) {
    if (!route.startsWith('/')) {
      failures.push(`Route ${key} must start with "/"; found ${route}.`);
    }
    if (route === '/api' || route.startsWith('/api/')) {
      failures.push(`Route ${key} must be relative to API_BASE_PATH and must not duplicate /api; found ${route}.`);
    }
  }
}

const apiMain = read(files.apiMain);
const contractsRoutes = read(files.contractsRoutes);
const contractsWebsocket = read(files.contractsWebsocket);
const mobileContracts = read(files.mobileContracts);
const mobileProviders = read(files.mobileProviders);
const mobileWebsocketClient = read(files.mobileWebsocketClient);
const nginx = read(files.nginx);

requireMatch(files.apiMain, apiMain, /app\.setGlobalPrefix\(['"]api['"]\)/, 'Nest must serve REST routes under /api.');
requireMatch(files.contractsRoutes, contractsRoutes, /API_BASE_PATH\s*=\s*['"]\/api['"]/, 'shared REST base path must be /api.');
requireMatch(files.contractsRoutes, contractsRoutes, /\$\{API_DEV_LOCAL_ORIGIN\}\$\{API_BASE_PATH\}/, 'shared dev-local REST base URL must compose origin + API_BASE_PATH.');
requireMatch(files.mobileProviders, mobileProviders, /LifeNestServiceConfig\.fromEnvironment/, 'mobile default runtime must resolve service config from build environment.');
requireMatch(files.mobileProviders, mobileProviders, /restBaseUri:\s*Uri\.parse\('http:\/\/\$host:\$restPort\/api'\)/, 'mobile local REST base must include /api.');
requireNoMatch(files.mobileProviders, mobileProviders, /restBaseUri:\s*Uri\.parse\('http:\/\/\$host:\$restPort'\)/, 'mobile local REST base must not point at the bare API origin.');

const tsRoutes = extractTsApiRoutes(contractsRoutes);
const dartRoutes = extractDartApiRoutes(mobileContracts);
compareRouteCatalogs(tsRoutes, dartRoutes);

const nestedEndpointChecks = [
  {
    name: 'healthVault.snapshot',
    contractsPattern: /snapshot:\s*API_ROUTES\.healthVault/,
    mobilePattern: /static const healthVaultSnapshot = LifeNestApiRoutes\.healthVault;/,
  },
  {
    name: 'healthVault.savedReels',
    contractsPattern:
      /savedReels:\s*`\$\{API_ROUTES\.healthVault\}\/saved-reels`/,
    mobilePattern: /static const healthVaultSavedReels\s*=/,
  },
  {
    name: 'healthVault.savedReel',
    contractsPattern:
      /savedReel:\s*`\$\{API_ROUTES\.healthVault\}\/saved-reels\/:id`/,
    mobilePattern: /static String healthVaultSavedReel\(String id\)/,
  },
  {
    name: 'healthVault.aiExplanations',
    contractsPattern:
      /aiExplanations:\s*`\$\{API_ROUTES\.healthVault\}\/ai-explanations`/,
    mobilePattern: /static const healthVaultAiExplanations\s*=/,
  },
  {
    name: 'healthVault.reports',
    contractsPattern:
      /reports:\s*`\$\{API_ROUTES\.healthVault\}\/reports`/,
    mobilePattern: /static const healthVaultReports\s*=/,
  },
  {
    name: 'healthVault.milestones',
    contractsPattern:
      /milestones:\s*`\$\{API_ROUTES\.healthVault\}\/milestones`/,
    mobilePattern: /static const healthVaultMilestones\s*=/,
  },
  {
    name: 'protectedTransactions.disputeEvidence',
    contractsPattern:
      /disputeEvidence:\s*`\$\{API_ROUTES\.protectedTransactions\}\/disputes\/:disputeId\/evidence`/,
    mobilePattern: /static String protectedTransactionDisputeEvidence\(String disputeId\)/,
  },
  {
    name: 'visitSafety.sessionLogs',
    contractsPattern:
      /sessionLogs:\s*`\$\{API_ROUTES\.visitSafety\}\/sessions\/:id\/logs`/,
    mobilePattern: /static String visitSafetySessionLogs\(String id\)/,
  },
];

const serverOnlyNestedEndpointChecks = [
  {
    name: 'protectedTransactions.disputeTransition',
    contractsPattern:
      /disputeTransition:\s*`\$\{API_ROUTES\.protectedTransactions\}\/disputes\/:disputeId\/transitions`/,
  },
  {
    name: 'protectedTransactions.runTimeouts',
    contractsPattern:
      /runTimeouts:\s*`\$\{API_ROUTES\.protectedTransactions\}\/timeouts\/run`/,
  },
  {
    name: 'protectedTransactions.reconciliation',
    contractsPattern:
      /reconciliation:\s*`\$\{API_ROUTES\.protectedTransactions\}\/reconciliation-reports`/,
  },
];

for (const check of nestedEndpointChecks) {
  requireMatch(
    files.contractsRoutes,
    contractsRoutes,
    check.contractsPattern,
    `missing shared nested endpoint ${check.name}.`,
  );
  requireMatch(
    files.mobileContracts,
    mobileContracts,
    check.mobilePattern,
    `missing mobile endpoint helper for shared nested endpoint ${check.name}.`,
  );
}

for (const check of serverOnlyNestedEndpointChecks) {
  requireMatch(
    files.contractsRoutes,
    contractsRoutes,
    check.contractsPattern,
    `missing server-only nested endpoint ${check.name}.`,
  );
}

requireNoMatch(
  files.contractsRoutes,
  contractsRoutes,
  /healthVault:[\s\S]*records:\s*`\$\{API_ROUTES\.healthVault\}\/records`/,
  'Health Vault contracts must not advertise the old unimplemented /records route.',
);
requireNoMatch(
  files.mobileContracts,
  mobileContracts,
  /healthVaultRecords/,
  'mobile Health Vault contracts must not advertise the old unimplemented records route.',
);

requireMatch(files.contractsWebsocket, contractsWebsocket, /SOCKET_IO_PATH\s*=\s*['"]\/socket\.io\/['"]/, 'shared Socket.IO path must be /socket.io/.');
requireMatch(files.contractsWebsocket, contractsWebsocket, /SOCKET_IO_TRANSPORTS\s*=\s*\[['"]websocket['"]\]/, 'shared Socket.IO transports must prefer websocket.');
requireMatch(files.mobileWebsocketClient, mobileWebsocketClient, /static const socketIoPath = '\/socket\.io\/';/, 'mobile realtime client must expose /socket.io/.');
requireMatch(files.mobileWebsocketClient, mobileWebsocketClient, /static const socketIoTransports = <String>\['websocket'\];/, 'mobile realtime client must expose websocket transport parity.');
requireMatch(files.mobileWebsocketClient, mobileWebsocketClient, /\.setPath\(socketPath\)/, 'mobile realtime client must pass the Socket.IO path option.');
requireMatch(files.mobileWebsocketClient, mobileWebsocketClient, /\.setTransports\(transports\)/, 'mobile realtime client must pass Socket.IO transport options.');
requireMatch(files.mobileProviders, mobileProviders, /realtimePath:\s*LifeNestWebSocketClient\.socketIoPath/, 'mobile providers must pass the shared Socket.IO path constant.');
requireNoMatch(files.mobileProviders, mobileProviders, /ws:\/\/\$host:\$realtimePort\/ws/, 'mobile realtime config must not use the old raw /ws path.');
requireMatch(files.nginx, nginx, /location\s+\/socket\.io\//, 'nginx must proxy Socket.IO traffic at /socket.io/.');

if (failures.length > 0) {
  console.error('LifeNest mobile/API contract parity check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest mobile/API contract parity check passed.');
console.log(
  `Verified ${tsRoutes.size} REST route constants, ${nestedEndpointChecks.length} shared nested endpoints, ` +
    `${serverOnlyNestedEndpointChecks.length} server-only nested endpoints, plus /api and /socket.io source parity.`,
);

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const apiDir = resolve(root, 'apps/api');

let typeScriptHookRegistered = false;
let moduleStubsRegistered = false;

export function loadPaymentsRuntime() {
  registerTypeScriptHook();
  const requireFromApi = createRequire(resolve(apiDir, 'package.json'));

  return {
    PaymentService: requireFromApi(
      './src/modules/payments/payment.service.ts',
    ).PaymentService,
    PaystackProvider: requireFromApi(
      './src/modules/payments/providers/paystack.provider.ts',
    ).PaystackProvider,
    KorapayProvider: requireFromApi(
      './src/modules/payments/providers/korapay.provider.ts',
    ).KorapayProvider,
  };
}

function registerTypeScriptHook() {
  if (typeScriptHookRegistered) {
    return;
  }

  const requireFromRoot = createRequire(resolve(root, 'package.json'));
  registerModuleStubs(requireFromRoot);
  const typescript = loadTypeScriptCompiler(requireFromRoot);
  const previousLoader = requireFromRoot.extensions['.ts'];

  requireFromRoot.extensions['.ts'] = function loadTypeScript(module, filename) {
    if (!filename.startsWith(apiDir)) {
      if (previousLoader) {
        return previousLoader(module, filename);
      }
      throw new Error(`No TypeScript loader registered for ${filename}`);
    }

    const source = readFileSync(filename, 'utf8');
    const output = typescript.transpileModule(source, {
      fileName: filename,
      compilerOptions: {
        module: typescript.ModuleKind.CommonJS,
        target: typescript.ScriptTarget.ES2022,
        moduleResolution: typescript.ModuleResolutionKind.NodeJs,
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
        esModuleInterop: true,
        skipLibCheck: true,
      },
    });
    module._compile(output.outputText, filename);
  };

  typeScriptHookRegistered = true;
}

function loadTypeScriptCompiler(defaultRequire) {
  const candidates = [
    root,
    apiDir,
    resolve(root, '../LifeNestOmegaMerged'),
    resolve(root, '../LifeNestOmegaMerged/apps/api'),
  ];

  for (const candidate of candidates) {
    try {
      return createRequire(resolve(candidate, 'package.json'))('typescript');
    } catch {
      // Keep looking for the shared workspace dependency installation.
    }
  }

  return defaultRequire('typescript');
}

function registerModuleStubs(requireFromRoot) {
  if (moduleStubsRegistered) {
    return;
  }

  const Module = requireFromRoot('module');
  const originalLoad = Module._load;
  const nestCommonStub = {
    BadRequestException: class BadRequestException extends Error {},
    Body: () => () => undefined,
    Controller: () => () => undefined,
    Global: () => () => undefined,
    ForbiddenException: class ForbiddenException extends Error {},
    Get: () => () => undefined,
    Headers: () => () => undefined,
    Injectable: () => () => undefined,
    Module: () => () => undefined,
    Optional: () => () => undefined,
    Param: () => () => undefined,
    Post: () => () => undefined,
    Query: () => () => undefined,
    Req: () => () => undefined,
    UnauthorizedException: class UnauthorizedException extends Error {},
    UseGuards: () => () => undefined,
  };

  Module._load = function loadWithPaymentsStubs(request, parent, isMain) {
    if (request === '@nestjs/common') {
      return nestCommonStub;
    }

    if (request.includes('current-user.decorator')) {
      return { CurrentUser: () => () => undefined };
    }

    if (request.includes('roles') && !request.includes('node_modules')) {
      return { canManageSecurity: () => true };
    }

    if (request.includes('jwt-auth.guard')) {
      return { JwtAuthGuard: class JwtAuthGuard {} };
    }

    if (request.includes('roles.decorator')) {
      return { Roles: () => () => undefined };
    }

    if (request.includes('roles.guard')) {
      return { RolesGuard: class RolesGuard {} };
    }

    if (request.includes('public.decorator')) {
      return { Public: () => () => undefined };
    }

    if (request.includes('runtime-logger')) {
      return {
        compactCorrelation: (value) => value,
        logRuntimeEvent: () => undefined,
      };
    }

    if (request.includes('audit.service')) {
      return { AuditService: class AuditService {} };
    }

    if (request.includes('operational-outbox.service')) {
      return { OperationalOutboxService: class OperationalOutboxService {} };
    }

    if (request === '../realtime' || request.endsWith('/realtime') || request.includes('modules/realtime')) {
      return { RealtimeEventService: class RealtimeEventService {} };
    }

    if (request.includes('prisma.service')) {
      return { PrismaService: class PrismaService {} };
    }

    if (request.includes('wallet.service')) {
      return {
        WalletService: class WalletService {},
      };
    }

    return originalLoad(request, parent, isMain);
  };

  moduleStubsRegistered = true;
}

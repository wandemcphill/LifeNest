type NestCommonOverrides = Record<string, unknown>;

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;

class TestHttpException extends Error {
  constructor(
    private readonly response: unknown = 'Error',
    private readonly status = 500,
  ) {
    super(typeof response === 'string' ? response : JSON.stringify(response));
  }

  getResponse() {
    return this.response;
  }

  getStatus() {
    return this.status;
  }
}

function httpException(name: string, defaultResponse: string, status: number) {
  return class TestNamedHttpException extends TestHttpException {
    constructor(response?: unknown) {
      super(response ?? defaultResponse, status);
      this.name = name;
    }
  };
}

class TestConsoleLogger {
  constructor(_context?: string) {}

  debug(..._: unknown[]): void {}
  error(..._: unknown[]): void {}
  fatal(..._: unknown[]): void {}
  log(..._: unknown[]): void {}
  setContext(_context: string): void {}
  verbose(..._: unknown[]): void {}
  warn(..._: unknown[]): void {}
}

const HttpStatus = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  PAYMENT_REQUIRED: 402,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  GONE: 410,
  PAYLOAD_TOO_LARGE: 413,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
};

const Scope = {
  DEFAULT: 0,
  TRANSIENT: 1,
  REQUEST: 2,
};

const baseNestCommonStub = {
  applyDecorators: (...decorators: Array<(...args: unknown[]) => unknown>) =>
    (...args: unknown[]) => {
      for (const decorator of decorators) {
        if (typeof decorator === 'function') {
          decorator(...args);
        }
      }
      return undefined;
    },
  Body: decoratorFactory,
  Controller: decoratorFactory,
  ConsoleLogger: TestConsoleLogger,
  createParamDecorator: () => decoratorFactory,
  Delete: decoratorFactory,
  Get: decoratorFactory,
  Global: decoratorFactory,
  Headers: decoratorFactory,
  HttpCode: decoratorFactory,
  HttpException: TestHttpException,
  HttpStatus,
  Inject: decoratorFactory,
  Injectable: decoratorFactory,
  Logger: TestConsoleLogger,
  MessageBody: decoratorFactory,
  Module: decoratorFactory,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  ParseUUIDPipe: class TestParseUUIDPipe {},
  Patch: decoratorFactory,
  Post: decoratorFactory,
  Put: decoratorFactory,
  Query: decoratorFactory,
  Req: decoratorFactory,
  Res: decoratorFactory,
  Scope,
  SetMetadata: decoratorFactory,
  UnauthorizedException: httpException('UnauthorizedException', 'Unauthorized', 401),
  BadRequestException: httpException('BadRequestException', 'Bad Request', 400),
  ForbiddenException: httpException('ForbiddenException', 'Forbidden', 403),
  NotFoundException: httpException('NotFoundException', 'Not Found', 404),
  ConflictException: httpException('ConflictException', 'Conflict', 409),
  UnprocessableEntityException: httpException(
    'UnprocessableEntityException',
    'Unprocessable Entity',
    422,
  ),
  ServiceUnavailableException: httpException(
    'ServiceUnavailableException',
    'Service Unavailable',
    503,
  ),
  UseFilters: decoratorFactory,
  UseGuards: decoratorFactory,
  UseInterceptors: decoratorFactory,
  UsePipes: decoratorFactory,
  Version: decoratorFactory,
  mixin: <T>(cls: T): T => cls,
};

function fallbackExport() {
  return Object.assign(function nestCommonFallbackExport(..._args: unknown[]) {
    return noopDecorator;
  }, Scope);
}

export function createNestCommonStub(overrides: NestCommonOverrides = {}) {
  return new Proxy(
    {
      ...baseNestCommonStub,
      ...overrides,
    } as Record<string, unknown>,
    {
      get(target, prop: string | symbol) {
        if (typeof prop === 'symbol') {
          return undefined;
        }

        if (prop in target) {
          return target[prop];
        }

        return fallbackExport();
      },
    },
  );
}

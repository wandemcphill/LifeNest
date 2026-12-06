import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestForbiddenException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ForbiddenException';
  }
}
class TestBadRequestException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'BadRequestException';
  }
}
class TestNotFoundException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'NotFoundException';
  }
}

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  BadRequestException: TestBadRequestException,
  Body: decoratorFactory,
  Controller: decoratorFactory,
  ForbiddenException: TestForbiddenException,
  Get: decoratorFactory,
  Headers: decoratorFactory,
  Injectable: decoratorFactory,
  Logger: class Logger {
    log() {}
    warn() {}
    error() {}
    debug() {}
  },
  Module: decoratorFactory,
  NotFoundException: TestNotFoundException,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Post: decoratorFactory,
  Query: decoratorFactory,
  Req: decoratorFactory,
  SetMetadata: decoratorFactory,
  UseGuards: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
  mixin: (cls: unknown) => cls,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  if (request === '@nestjs/passport') {
    return {
      AuthGuard: () =>
        class AuthGuard {
          canActivate() {
            return true;
          }
        },
      PassportStrategy: class PassportStrategy {},
    };
  }
  if (request.includes('jwt-auth.guard')) {
    return {
      JwtAuthGuard: class JwtAuthGuard {
        canActivate() {
          return true;
        }
      },
    };
  }
  if (request === '@nestjs/core' || request.endsWith('@nestjs/core')) {
    return {
      Reflector: class Reflector {
        getAllAndOverride() {
          return undefined;
        }
      },
    };
  }
  if (request.includes('operational-outbox.service')) {
    return { OperationalOutboxService: class OperationalOutboxService {} };
  }
  if (request === '../realtime' || request.endsWith('/realtime')) {
    return { RealtimeEventService: class RealtimeEventService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { canAdministerPlatform } = require('../src/common/auth/roles') as typeof import(
  '../src/common/auth/roles'
);
const { PaymentsController } = require('../src/modules/payments/payments.controller') as typeof import(
  '../src/modules/payments/payments.controller'
);
const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);
const { RolesGuard } = require('../src/modules/auth/guards/roles.guard') as typeof import(
  '../src/modules/auth/guards/roles.guard'
);

function user(id: string, role: 'user' | 'creator' | 'doctor' | 'pharmacist' | 'moderator' | 'admin') {
  return { id, email: `${id}@example.com`, role, verified: true };
}

test('only platform admin role passes refund RolesGuard requirement', () => {
  const guard = new RolesGuard({
    getAllAndOverride: () => ['admin'],
  } as any);

  const deniedRoles = ['user', 'creator', 'doctor', 'pharmacist', 'moderator'] as const;
  for (const role of deniedRoles) {
    assert.equal(
      guard.canActivate({
        switchToHttp: () => ({ getRequest: () => ({ user: user(role, role) }) }),
        getHandler: () => undefined,
        getClass: () => undefined,
      } as any),
      false,
      `${role} must be denied`,
    );
  }

  assert.equal(
    guard.canActivate({
      switchToHttp: () => ({ getRequest: () => ({ user: user('admin-1', 'admin') }) }),
      getHandler: () => undefined,
      getClass: () => undefined,
    } as any),
    true,
  );
  assert.equal(canAdministerPlatform(undefined), false);
  assert.equal(canAdministerPlatform('moderator'), false);
  assert.equal(canAdministerPlatform('admin'), true);
});

test('refund controller rejects non-admins and ignores body requestedByUserId', async () => {
  const payments = new PaymentService();
  payments.initializePayment({
    provider: 'paystack',
    amount: 2000,
    currency: 'NGN',
    reference: 'LN-AUTHZ-REFUND',
    purpose: 'order',
  });
  // Mark paid via internal status path used by webhooks.
  await (payments as any).applyWebhookStatus('LN-AUTHZ-REFUND', 'paid');
  (payments as any).paystackProvider.createRefund = async () => ({
    status: true,
    data: { id: 1, status: 'pending' },
  });

  const controller = new PaymentsController(payments);

  await assert.rejects(
    () =>
      controller.initiateRefund(
        {
          paymentReference: 'LN-AUTHZ-REFUND',
          idempotencyKey: 'authz-1',
        } as any,
        user('user-1', 'user'),
      ),
    TestForbiddenException,
  );

  await assert.rejects(
    () =>
      controller.initiateRefund(
        {
          paymentReference: 'LN-AUTHZ-REFUND',
          idempotencyKey: 'authz-2',
        } as any,
        user('mod-1', 'moderator'),
      ),
    TestForbiddenException,
  );

  await assert.rejects(
    () =>
      controller.initiateRefund(
        {
          paymentReference: '',
          idempotencyKey: 'authz-3',
        } as any,
        user('admin-1', 'admin'),
      ),
    TestBadRequestException,
  );

  const created = await controller.initiateRefund(
    {
      paymentReference: 'LN-AUTHZ-REFUND',
      idempotencyKey: 'authz-ok',
      amount: 500,
      metadata: { requestedByUserId: 'attacker', api_key: 'should-not-leak' },
    } as any,
    user('admin-1', 'admin'),
  );
  assert.equal(created.requestedByUserId, 'admin-1');
  assert.notEqual(created.requestedByUserId, 'attacker');

  await assert.rejects(
    () => controller.listUnresolvedRefunds(user('user-2', 'user')),
    TestForbiddenException,
  );
  await assert.rejects(
    () => controller.reconcileRefund(created.refundReference, undefined, user('creator-1', 'creator')),
    TestForbiddenException,
  );
  const unresolved = await controller.listUnresolvedRefunds(user('admin-1', 'admin'));
  assert.ok(Array.isArray(unresolved.refunds));
  assert.ok(Array.isArray(unresolved.reconciliationCases));
});

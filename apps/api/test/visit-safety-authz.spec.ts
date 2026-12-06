import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestBadRequestException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'BadRequestException';
  }
}
class TestForbiddenException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ForbiddenException';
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
  Injectable: decoratorFactory,
  NotFoundException: TestNotFoundException,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Post: decoratorFactory,
  Query: decoratorFactory,
  SetMetadata: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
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
  return originalLoad(request, parent, isMain);
};

const { VisitSafetyService } = require('../src/modules/visit-safety/visit-safety.service') as typeof import(
  '../src/modules/visit-safety/visit-safety.service'
);
const { VisitSafetyController } = require('../src/modules/visit-safety/visit-safety.controller') as typeof import(
  '../src/modules/visit-safety/visit-safety.controller'
);

function user(id: string, role = 'user') {
  return { id, email: `${id}@example.com`, role, verified: true };
}

test('strangers cannot distinguish missing visit sessions from unauthorized ones', () => {
  const service = new VisitSafetyService();
  const session = service.createSession({
    participantId: 'patient-1',
    providerId: 'pro-1',
  });

  assert.throws(() => service.getSession(session.id, 'stranger'), TestNotFoundException);
  assert.throws(() => service.getSession('missing-session', 'stranger'), TestNotFoundException);
  assert.throws(
    () => service.checkIn(session.id, { actorId: 'stranger', latitude: 6.5, longitude: 3.3 }),
    TestNotFoundException,
  );
  assert.throws(
    () => service.checkIn('missing-session', { actorId: 'stranger', latitude: 6.5, longitude: 3.3 }),
    TestNotFoundException,
  );
});

test('listSessions fails closed without an actor and does not leak foreign sessions', () => {
  const service = new VisitSafetyService();
  service.createSession({ participantId: 'patient-1', providerId: 'pro-1' });
  service.createSession({ participantId: 'patient-2', providerId: 'pro-2' });

  assert.equal(service.listSessions().length, 0);
  assert.equal(service.listSessions(undefined, '   ').length, 0);
  assert.equal(service.listSessions(undefined, 'patient-1').length, 1);
  assert.equal(service.listSessions(undefined, 'stranger').length, 0);
  assert.equal(service.listSessions(undefined, 'admin-1', 'admin').length, 2);
});

test('controller rejects body actor spoofing and requires a signed-in participant', () => {
  const service = new VisitSafetyService();
  const controller = new VisitSafetyController(service);
  const session = service.createSession({
    participantId: 'patient-1',
    providerId: 'pro-1',
  });

  assert.throws(
    () => controller.createSession({ participantId: 'patient-1' }, undefined),
    TestForbiddenException,
  );
  assert.throws(
    () =>
      controller.checkIn(
        session.id,
        { actorId: 'patient-1', latitude: 6.5, longitude: 3.3 },
        user('stranger') as any,
      ),
    TestNotFoundException,
  );
  assert.throws(
    () =>
      controller.checkIn(
        session.id,
        { actorId: 'patient-1', latitude: 6.5, longitude: 3.3 },
        undefined,
      ),
    TestForbiddenException,
  );

  const checkedIn = controller.checkIn(
    session.id,
    { latitude: 6.5, longitude: 3.3 },
    user('patient-1') as any,
  ) as any;
  assert.equal(checkedIn.session.status, 'checked_in');
  assert.equal(controller.getSession(session.id, user('patient-1') as any).id, session.id);
  assert.throws(
    () => controller.getSession(session.id, user('stranger') as any),
    TestNotFoundException,
  );
});

test('check-in without actorId fails closed at the service boundary', () => {
  const service = new VisitSafetyService();
  const session = service.createSession({
    participantId: 'patient-1',
    providerId: 'pro-1',
  });
  assert.throws(
    () => service.checkIn(session.id, { latitude: 6.5, longitude: 3.3 }),
    TestBadRequestException,
  );
  assert.equal(service.getSession(session.id, 'patient-1').status, 'scheduled');
});

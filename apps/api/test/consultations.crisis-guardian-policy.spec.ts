import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestForbiddenException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ForbiddenException';
  }
}

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  Body: decoratorFactory,
  Controller: decoratorFactory,
  ForbiddenException: TestForbiddenException,
  Get: decoratorFactory,
  Injectable: decoratorFactory,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Post: decoratorFactory,
  Query: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }

  return originalLoad(request, parent, isMain);
};

const { ConsultationService } = require('../src/modules/consultations/consultation.service') as typeof import(
  '../src/modules/consultations/consultation.service'
);
const { ConsultationsController } = require('../src/modules/consultations/consultations.controller') as typeof import(
  '../src/modules/consultations/consultations.controller'
);

class MemoryClinicalPersistence {
  readonly crisisHandoffs = new Map<string, any>();
  readonly timelineEvents = new Map<string, any>();
  readonly auditEvents = new Map<string, any>();
  readonly bundleWrites: any[] = [];

  async persistClinicalContinuityBundle(bundle: any) {
    this.bundleWrites.push(this.clone(bundle));
    for (const handoff of bundle.crisisHandoffs || []) {
      this.crisisHandoffs.set(handoff.id, this.clone(handoff));
    }
    for (const event of bundle.timelineEvents || []) {
      this.timelineEvents.set(event.id, this.clone(event));
    }
    for (const event of bundle.auditEvents || []) {
      this.auditEvents.set(event.id, this.clone(event));
    }
    return { persisted: true };
  }

  async loadConsultationContinuityState() {
    return {
      consultations: [],
      slotHolds: [],
      prescriptions: [],
      labTestOrders: [],
      clinicalIntakes: [],
      clinicalNotes: [],
      clinicalAttachments: [],
      clinicalAccessEvents: [],
      emergencyAccessGrants: [],
      dataGovernanceRequests: [],
      attachmentAccessGrants: [],
      crisisHandoffs: Array.from(this.crisisHandoffs.values()).map((item) =>
        this.clone(item),
      ),
      timelineEvents: Array.from(this.timelineEvents.values()).map((item) =>
        this.clone(item),
      ),
    };
  }

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
  }
}

test('unlinked minor is blocked from sensitive consultation booking', async () => {
  const controller = new ConsultationsController(new ConsultationService());

  await assert.rejects(
    () =>
      controller.book(
        {
          professionalId: 'provider-minor',
          scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        },
        {
          id: 'minor-unlinked',
          email: 'minor@example.test',
          role: 'user',
          verified: true,
          isMinor: true,
        },
      ),
    /Minor healthcare actions require an active guardian linkage/,
  );
});

test('guardian access is active-scope bounded to dependents only', async () => {
  const service = new ConsultationService();
  const controller = new ConsultationsController(service);
  const guardian = {
    id: 'guardian-1',
    email: 'guardian@example.test',
    role: 'user' as const,
    verified: true,
    guardianAccessStatus: 'active',
    dependentIds: ['minor-linked'],
  };

  const booking = await controller.book(
    {
      patientId: 'minor-linked',
      professionalId: 'provider-guardian',
      scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    },
    guardian,
  );

  assert.equal(booking.patientId, 'minor-linked');
  assert.equal(controller.list('minor-linked', undefined, guardian).length, 1);
  await assert.rejects(
    () =>
      controller.book(
        {
          patientId: 'unrelated-minor',
          professionalId: 'provider-guardian',
          scheduledFor: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        },
        guardian,
      ),
    /Guardian access is limited/,
  );
  assert.throws(
    () =>
      controller.list('minor-linked', undefined, {
        ...guardian,
        guardianAccessStatus: 'revoked',
      }),
    /Guardian access is limited/,
  );
});

test('clinical intake crisis signals create handoff, audit timeline, and lifecycle transitions', async () => {
  const persistence = new MemoryClinicalPersistence();
  const service = new ConsultationService(undefined, persistence as any);
  const booking = service.bookConsultation({
    patientId: 'patient-crisis',
    professionalId: 'provider-crisis',
    scheduledFor: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });

  const intake = await service.recordClinicalIntakeDurable(booking.id, {
    symptomSummary: 'I might harm myself tonight',
    triageMetadata: { crisisFlag: true },
    actorId: 'patient-crisis',
    actorRole: 'patient',
    idempotencyKey: 'crisis-intake-once',
  });
  const handoff = service.listCrisisHandoffs('patient-crisis', booking.id)[0];

  assert.equal(intake.patientId, 'patient-crisis');
  assert.equal(handoff.status, 'handoff_created');
  assert.equal(handoff.severity, 'review_required');
  assert.ok(
    handoff.detectedSignals.some(
      (signal) => signal.type === 'self_harm_language',
    ),
  );
  assert.deepEqual(
    ((handoff.handoffMetadata as any).lifecycle || []).map(
      (item: any) => item.status,
    ),
    ['detected', 'review_required', 'handoff_created'],
  );

  const assigned = await service.updateCrisisHandoffStatusDurable(handoff.id, {
    status: 'assigned',
    assignedToId: 'responder-crisis',
    actorId: 'provider-crisis',
    actorRole: 'doctor',
    idempotencyKey: 'assign-once',
  });
  const acknowledged = await service.updateCrisisHandoffStatusDurable(handoff.id, {
    status: 'acknowledged',
    actorId: 'responder-crisis',
    actorRole: 'doctor',
    idempotencyKey: 'ack-once',
  });
  const resolved = await service.updateCrisisHandoffStatusDurable(handoff.id, {
    status: 'resolved',
    actorId: 'responder-crisis',
    actorRole: 'doctor',
    resolutionNotes: 'Clinician completed handoff review.',
    idempotencyKey: 'resolve-once',
  });

  assert.equal(assigned.assignedToId, 'responder-crisis');
  assert.ok(assigned.assignedAt);
  assert.ok(acknowledged.acknowledgedAt);
  assert.equal(resolved.status, 'resolved');
  assert.ok(resolved.resolvedAt);
  assert.match(
    (handoff.handoffMetadata as any).nonDiagnosticCopy,
    /does not diagnose, prescribe, or generate emergency instructions/i,
  );
  assert.ok(
    service
      .listClinicalTimeline(booking.id)
      .some((event: any) => event.eventType === 'crisis_handoff_created'),
  );
  assert.ok(
    persistence.bundleWrites.some(
      (bundle) =>
        bundle.crisisHandoffs?.length === 1 &&
        bundle.timelineEvents?.some(
          (event: any) => event.eventType === 'crisis_handoff_created',
        ) &&
        bundle.auditEvents?.some(
          (event: any) => event.action === 'crisis_handoff_created',
        ),
    ),
  );
});

import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestBadRequestException extends Error {}
class TestForbiddenException extends Error {}
class TestNotFoundException extends Error {}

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

const { ConsultationService } = require('../src/modules/consultations/consultation.service') as typeof import(
  '../src/modules/consultations/consultation.service'
);
const { ConsultationsController } = require('../src/modules/consultations/consultations.controller') as typeof import(
  '../src/modules/consultations/consultations.controller'
);

const scheduledFor = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
const endsAt = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();

function professionalsWithPrice(amount: number) {
  return {
    getProfessional() {
      return {
        marketplaceProfile: {
          serviceOfferings: [
            {
              id: 'svc-priced',
              active: true,
              pricing: [{ unit: 'consultation', amount, currency: 'NGN' }],
            },
          ],
          pricing: [{ unit: 'consultation', amount, currency: 'NGN' }],
        },
      };
    },
    isProfessionalAvailable() {
      return {
        available: true,
        professionalId: 'pro-1',
        startsAt: scheduledFor,
        endsAt,
        durationMinutes: 30,
        windowId: 'window-priced',
      };
    },
  };
}

function user(id: string, role = 'user') {
  return { id, email: `${id}@example.com`, role, verified: true };
}

const careCircleStub = {
  async assertAppointmentPermission() {
    throw new TestForbiddenException('no care circle permission');
  },
};

test('consultation reads and lifecycle stay with the patient or professional', async () => {
  const consultations = new ConsultationService(professionalsWithPrice(15000) as any);
  const controller = new ConsultationsController(consultations, careCircleStub as any);
  const booking = await consultations.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'pro-1',
    scheduledFor,
  });
  const patient = user('patient-1');
  const professional = user('pro-1', 'doctor');
  const stranger = user('stranger');

  assert.equal(booking.amount, 15000);
  assert.equal(booking.currency, 'NGN');
  assert.equal((await controller.list(undefined, patient as any)).length, 1);
  assert.equal(controller.get(booking.id, patient as any).id, booking.id);
  assert.equal((await controller.list(undefined, professional as any))[0].id, booking.id);
  await assert.rejects(() => controller.list(undefined, undefined), TestForbiddenException);
  assert.equal((await controller.list(undefined, stranger as any)).length, 0);
  await assert.rejects(() => controller.list('patient-1', user('moderator-1', 'moderator') as any), TestForbiddenException);
  assert.equal((await controller.list('patient-1', user('admin-1', 'admin') as any)).length, 1);
  assert.throws(() => controller.get(booking.id, user('moderator-1', 'moderator') as any), TestForbiddenException);
  assert.equal(controller.get(booking.id, user('admin-1', 'admin') as any).id, booking.id);
  assert.throws(() => controller.get(booking.id, stranger as any), TestForbiddenException);
  await assert.rejects(() => controller.confirm(booking.id, stranger as any), TestForbiddenException);
  await assert.rejects(() => controller.cancel(booking.id, 'no', stranger as any), TestForbiddenException);
  assert.throws(() => controller.start(booking.id, stranger as any), TestForbiddenException);
  assert.throws(() => controller.start(booking.id, patient as any), TestForbiddenException);
  assert.throws(() => controller.markPaid(booking.id), TestForbiddenException);
  assert.equal(consultations.getConsultation(booking.id)?.paymentStatus, 'pending');

  const confirmed = await controller.confirm(booking.id, patient as any);
  assert.equal(confirmed.status, 'confirmed');
  const live = controller.start(booking.id, professional as any);
  assert.equal(live.status, 'live');
});

test('a client amount of zero does not replace the professional offering price', async () => {
  const consultations = new ConsultationService(professionalsWithPrice(15000) as any);

  await assert.rejects(
    () =>
      consultations.bookConsultation({
        patientId: 'patient-1',
        professionalId: 'pro-1',
        scheduledFor,
        amount: 0,
        currency: 'NGN',
      }),
    TestBadRequestException,
  );

  const booked = await consultations.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'pro-1',
    scheduledFor,
  });
  assert.equal(booked.amount, 15000);
});

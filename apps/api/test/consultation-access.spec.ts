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
  assert.equal((await controller.get(booking.id, patient as any)).id, booking.id);
  assert.equal((await controller.list(undefined, professional as any))[0].id, booking.id);
  await assert.rejects(() => controller.list(undefined, undefined), TestForbiddenException);
  assert.equal((await controller.list(undefined, stranger as any)).length, 0);
  await assert.rejects(() => controller.list('patient-1', user('moderator-1', 'moderator') as any), TestForbiddenException);
  assert.equal((await controller.list('patient-1', user('admin-1', 'admin') as any)).length, 1);
  await assert.rejects(() => controller.get(booking.id, user('moderator-1', 'moderator') as any), TestNotFoundException);
  assert.equal((await controller.get(booking.id, user('admin-1', 'admin') as any)).id, booking.id);
  await assert.rejects(() => controller.get(booking.id, stranger as any), TestNotFoundException);
  await assert.rejects(() => controller.get('missing-booking', stranger as any), TestNotFoundException);
  await assert.rejects(() => controller.confirm(booking.id, stranger as any), TestNotFoundException);
  await assert.rejects(() => controller.cancel(booking.id, 'no', stranger as any), TestNotFoundException);
  await assert.rejects(() => controller.start(booking.id, stranger as any), TestNotFoundException);
  await assert.rejects(() => controller.start(booking.id, patient as any), TestForbiddenException);
  assert.throws(() => controller.markPaid(booking.id), TestForbiddenException);
  assert.equal(consultations.getConsultation(booking.id)?.paymentStatus, 'pending');

  const confirmed = await controller.confirm(booking.id, patient as any);
  assert.equal(confirmed.status, 'confirmed');
  const live = await controller.start(booking.id, professional as any);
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

test('appointment-granted caregivers can manage schedule only and receive redacted holds', async () => {
  const consultations = new ConsultationService({
    getProfessional() {
      return {
        marketplaceProfile: {
          allowUnscheduledBookings: false,
          serviceOfferings: [
            {
              id: 'svc-priced',
              active: true,
              pricing: [{ unit: 'consultation', amount: 15000, currency: 'NGN' }],
            },
          ],
          pricing: [{ unit: 'consultation', amount: 15000, currency: 'NGN' }],
        },
      };
    },
    isProfessionalAvailable(_professionalId: string, startsAt: string, durationMinutes = 30) {
      const start = new Date(startsAt);
      return {
        available: true,
        professionalId: 'pro-1',
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + durationMinutes * 60 * 1000).toISOString(),
        durationMinutes,
        windowId: 'window-priced',
      };
    },
  } as any);
  const careCircle = {
    async assertAppointmentPermission(patientId: string, actorId: string) {
      if (patientId === 'patient-1' && actorId === 'caregiver-1') return;
      throw new TestForbiddenException('no care circle permission');
    },
  };
  const controller = new ConsultationsController(consultations, careCircle as any);
  const caregiver = user('caregiver-1');
  const later = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();
  const rescheduledFor = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();

  const hold = await controller.createSlotHold({
    patientId: 'patient-1',
    professionalId: 'pro-1',
    scheduledFor,
    mode: 'in_person',
    deliveryType: 'home_visit',
    homeVisitAddress: { address: '12 Admiralty Way', country: 'Nigeria' },
    protectedCheckout: { paymentReference: 'pay-secret', protectedTransactionId: 'txn-secret' },
  }, caregiver as any) as any;
  assert.equal(hold.status, 'held');
  assert.equal(hold.patientId, 'patient-1');
  assert.equal(hold.homeVisitAddress, undefined);
  assert.equal(hold.protectedCheckout, undefined);
  const listedHolds = await controller.listSlotHolds('patient-1', caregiver as any) as any[];
  assert.equal(listedHolds[0].homeVisitAddress, undefined);
  assert.equal(listedHolds[0].protectedCheckout, undefined);
  await assert.rejects(
    () => controller.listSlotHolds('patient-1', user('stranger') as any),
    TestForbiddenException,
  );
  const released = await controller.releaseSlotHold(hold.id, 'caregiver released', caregiver as any) as any;
  assert.equal(released.status, 'released');
  assert.equal(released.homeVisitAddress, undefined);

  const booking = await controller.book({
    patientId: 'patient-1',
    professionalId: 'pro-1',
    scheduledFor: later,
    reason: 'chest pain details',
    protectedCheckout: { paymentReference: 'pay-secret' },
  }, caregiver as any) as any;
  assert.equal(booking.status, 'booked');
  assert.equal(booking.reason, undefined);
  assert.equal(booking.protectedCheckout, undefined);
  assert.equal(booking.paymentStatus, undefined);
  assert.equal(booking.amount, undefined);
  assert.equal(booking.homeVisitAddress, undefined);
  assert.equal(consultations.getConsultation(booking.id)?.reason, 'chest pain details');
  assert.equal(consultations.getConsultation(booking.id)?.paymentStatus, 'pending');

  const confirmed = await controller.confirm(booking.id, caregiver as any) as any;
  assert.equal(confirmed.status, 'confirmed');
  assert.equal(confirmed.paymentStatus, undefined);
  assert.equal(confirmed.reason, undefined);
  await assert.rejects(
    () => controller.start(booking.id, caregiver as any),
    TestForbiddenException,
  );
  const moved = await controller.reschedule(booking.id, rescheduledFor, caregiver as any) as any;
  assert.equal(moved.status, 'booked');
  assert.equal(moved.scheduledFor, new Date(rescheduledFor).toISOString());
  assert.equal(moved.reason, undefined);
  assert.equal(moved.amount, undefined);
  const cancelled = await controller.cancel(booking.id, 'family changed plans', caregiver as any) as any;
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.cancelledReason, undefined);
  assert.equal(consultations.getConsultation(booking.id)?.cancelledReason, 'family changed plans');
  const viewed = await controller.get(booking.id, caregiver as any) as any;
  assert.equal(viewed.status, 'cancelled');
  assert.equal(viewed.reason, undefined);
  assert.equal(viewed.paymentStatus, undefined);
  await assert.rejects(
    () => controller.cancel(booking.id, 'no', user('stranger') as any),
    TestNotFoundException,
  );
  await assert.rejects(
    () => controller.get('missing-booking', user('stranger') as any),
    TestNotFoundException,
  );
});

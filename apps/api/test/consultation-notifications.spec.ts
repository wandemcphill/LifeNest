import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestBadRequestException extends Error {}
const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  BadRequestException: TestBadRequestException,
  Injectable: decoratorFactory,
  Optional: decoratorFactory,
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

type ConsultationStage = 'booked' | 'accepted' | 'declined' | 'starting' | 'completed';

function recordingNotifications() {
  const events: Array<{ userId: string; stage: ConsultationStage; payload: Record<string, unknown> }> = [];
  return {
    events,
    async createConsultationNotification(
      userId: string,
      stage: ConsultationStage,
      payload: Record<string, unknown> = {},
    ) {
      events.push({ userId, stage, payload });
      return { id: `notif-${events.length}`, userId, type: `consultation_${stage}` };
    },
  };
}

function openDirectory(startsAt: string) {
  const start = new Date(startsAt);
  return {
    getProfessional() {
      return {
        marketplaceProfile: {
          allowUnscheduledBookings: true,
          serviceOfferings: [
            {
              id: 'svc-1',
              active: true,
              pricing: [{ unit: 'consultation', amount: 15000, currency: 'NGN' }],
            },
          ],
          pricing: [{ unit: 'consultation', amount: 15000, currency: 'NGN' }],
        },
      };
    },
    isProfessionalAvailable(_professionalId: string, requested: string, durationMinutes = 30) {
      const begin = new Date(requested);
      return {
        available: true,
        professionalId: 'pro-1',
        startsAt: begin.toISOString(),
        endsAt: new Date(begin.getTime() + durationMinutes * 60 * 1000).toISOString(),
        durationMinutes,
        windowId: 'window-1',
      };
    },
    listAvailabilitySlots() {
      return Object.freeze([
        {
          startsAt: start.toISOString(),
          endsAt: new Date(start.getTime() + 30 * 60 * 1000).toISOString(),
          durationMinutes: 30,
        },
      ]);
    },
  };
}

test('consultation lifecycle enqueues durable inbox notifications for patient and professional', async () => {
  const scheduledFor = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const notifications = recordingNotifications();
  const consultations = new ConsultationService(
    openDirectory(scheduledFor) as any,
    undefined,
    undefined,
    undefined,
    notifications as any,
  );

  const booked = await consultations.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'pro-1',
    scheduledFor,
  });
  assert.equal(booked.status, 'booked');
  assert.deepEqual(
    notifications.events.map((event) => `${event.userId}:${event.stage}`).sort(),
    ['patient-1:booked', 'pro-1:booked'],
  );
  assert.ok(notifications.events.every((event) => event.payload.consultationId === booked.id));

  notifications.events.length = 0;
  const confirmed = await consultations.confirmConsultation(booked.id);
  assert.equal(confirmed.status, 'confirmed');
  assert.deepEqual(
    notifications.events.map((event) => `${event.userId}:${event.stage}`).sort(),
    ['patient-1:accepted', 'pro-1:accepted'],
  );

  notifications.events.length = 0;
  const live = await consultations.startConsultation(booked.id);
  assert.equal(live.status, 'live');
  assert.deepEqual(
    notifications.events.map((event) => `${event.userId}:${event.stage}`).sort(),
    ['patient-1:starting', 'pro-1:starting'],
  );

  notifications.events.length = 0;
  const completed = await consultations.completeConsultation(booked.id);
  assert.equal(completed.status, 'completed');
  assert.deepEqual(
    notifications.events.map((event) => `${event.userId}:${event.stage}`).sort(),
    ['patient-1:completed', 'pro-1:completed'],
  );
});

test('consultation cancel maps to declined notifications and missing notifier stays fail-open', async () => {
  const scheduledFor = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
  const notifications = recordingNotifications();
  const withNotifier = new ConsultationService(
    openDirectory(scheduledFor) as any,
    undefined,
    undefined,
    undefined,
    notifications as any,
  );
  const booked = await withNotifier.bookConsultation({
    patientId: 'patient-2',
    professionalId: 'pro-2',
    scheduledFor,
  });
  notifications.events.length = 0;
  const cancelled = await withNotifier.cancelConsultation(booked.id, 'changed plans');
  assert.equal(cancelled.status, 'cancelled');
  assert.deepEqual(
    notifications.events.map((event) => `${event.userId}:${event.stage}`).sort(),
    ['patient-2:declined', 'pro-2:declined'],
  );

  const withoutNotifier = new ConsultationService(openDirectory(scheduledFor) as any);
  const stillBooked = await withoutNotifier.bookConsultation({
    patientId: 'patient-3',
    professionalId: 'pro-3',
    scheduledFor: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
  });
  assert.equal(stillBooked.status, 'booked');
});

test('consultation notification enqueue failures do not block lifecycle transitions', async () => {
  const scheduledFor = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();
  const notifications = {
    async createConsultationNotification() {
      throw new Error('durable inbox unavailable');
    },
  };
  const consultations = new ConsultationService(
    openDirectory(scheduledFor) as any,
    undefined,
    undefined,
    undefined,
    notifications as any,
  );
  const booked = await consultations.bookConsultation({
    patientId: 'patient-4',
    professionalId: 'pro-4',
    scheduledFor,
  });
  assert.equal(booked.status, 'booked');
  const confirmed = await consultations.confirmConsultation(booked.id);
  assert.equal(confirmed.status, 'confirmed');
});

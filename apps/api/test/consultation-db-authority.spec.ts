import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestStub = {
  Injectable: () => () => undefined,
  Optional: () => () => undefined,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
moduleWithLoad._load = function loadWithNestStub(request, parent, isMain) {
  if (request === '@nestjs/common') return nestStub;
  return originalLoad(request, parent, isMain);
};

const { ConsultationService } = require('../src/modules/consultations/consultation.service') as
  typeof import('../src/modules/consultations/consultation.service');

class RecordingPersistence {
  readonly consultations = new Map<string, any>();
  failNext = false;
  skipNext = false;

  async persistConsultationBooking(booking: any) {
    if (this.skipNext) {
      this.skipNext = false;
      return { persisted: false, skippedReason: 'forced_skip' };
    }
    if (this.failNext) {
      this.failNext = false;
      throw new Error('forced_persist_failure');
    }
    this.consultations.set(booking.id, { ...booking });
    return { persisted: true };
  }

  async persistSlotHold(hold: any) {
    return { persisted: true };
  }

  async listConsultationBookings({ patientId }: { patientId?: string } = {}) {
    return [...this.consultations.values()].filter(
      (row) => !patientId || row.patientId === patientId,
    );
  }

  async findActiveConsultationConflict(input: {
    professionalId: string;
    startsAt: string;
    endsAt: string;
    excludeConsultationId?: string;
  }) {
    const start = new Date(input.startsAt).getTime();
    const end = new Date(input.endsAt).getTime();
    return [...this.consultations.values()].find((booking) => {
      if (booking.id === input.excludeConsultationId) return false;
      if (booking.professionalId !== input.professionalId) return false;
      if (booking.status === 'cancelled' || booking.status === 'completed') return false;
      const bookingStart = new Date(booking.scheduledFor).getTime();
      const bookingEnd = new Date(booking.endsAt).getTime();
      return start < bookingEnd && end > bookingStart;
    });
  }
}

test('booking row exists in persistence before bookConsultation resolves', async () => {
  const persistence = new RecordingPersistence();
  const service = new ConsultationService(undefined, persistence as any);
  const booking = await service.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T10:00:00.000Z',
    durationMinutes: 30,
    mode: 'video',
  });
  assert.equal(persistence.consultations.has(booking.id), true);
  assert.equal(persistence.consultations.get(booking.id).patientId, 'patient-1');
});

test('persist failure returns error and leaves no orphan success booking', async () => {
  const persistence = new RecordingPersistence();
  persistence.failNext = true;
  const service = new ConsultationService(undefined, persistence as any);
  await assert.rejects(
    () =>
      service.bookConsultation({
        patientId: 'patient-1',
        professionalId: 'professional-1',
        scheduledFor: '2026-12-10T11:00:00.000Z',
        durationMinutes: 30,
      }),
    /forced_persist_failure/,
  );
  assert.equal(service.listConsultations('patient-1').length, 0);
  assert.equal(persistence.consultations.size, 0);
});

test('persist skip fails the booking request without orphan map success', async () => {
  const persistence = new RecordingPersistence();
  persistence.skipNext = true;
  const service = new ConsultationService(undefined, persistence as any);
  await assert.rejects(
    () =>
      service.bookConsultation({
        patientId: 'patient-1',
        professionalId: 'professional-1',
        scheduledFor: '2026-12-10T12:00:00.000Z',
        durationMinutes: 30,
      }),
    /forced_skip/,
  );
  assert.equal(service.listConsultations('patient-1').length, 0);
});

test('authoritative list and conflict detection use durable consultation rows', async () => {
  const persistence = new RecordingPersistence();
  const writer = new ConsultationService(undefined, persistence as any);
  const booking = await writer.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T13:00:00.000Z',
    durationMinutes: 30,
  });

  // Simulate another API instance that only has the durable store.
  const reader = new ConsultationService(undefined, persistence as any);
  const listed = await reader.listConsultationsAuthoritative('patient-1');
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, booking.id);

  const conflict = await reader.checkAvailabilityAuthoritative({
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T13:00:00.000Z',
    durationMinutes: 30,
  });
  assert.equal(conflict.available, false);
  assert.equal(conflict.reason, 'consultation_already_booked');
});

test('hydration failure is surfaced instead of silently emptying maps', async () => {
  const persistence = {
    async loadConsultationContinuityState() {
      throw new Error('hydration_boom');
    },
  };
  const service = new ConsultationService(undefined, persistence as any);
  await assert.rejects(() => service.onModuleInit(), /hydration_boom/);
});

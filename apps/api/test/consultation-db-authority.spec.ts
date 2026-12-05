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
  readonly holds = new Map<string, any>();
  failNext = false;
  skipNext = false;
  failHoldNext = false;
  persistDelayMs = 0;

  async persistConsultationBooking(booking: any) {
    if (this.persistDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.persistDelayMs));
    }
    if (this.skipNext) {
      this.skipNext = false;
      return { persisted: false, skippedReason: 'forced_skip' };
    }
    if (this.failNext) {
      this.failNext = false;
      throw new Error('forced_persist_failure');
    }
    const existing = [...this.consultations.values()].find(
      (row) =>
        row.professionalId === booking.professionalId &&
        row.scheduledFor === booking.scheduledFor &&
        row.status !== 'cancelled' &&
        row.status !== 'completed' &&
        row.status !== 'no_show',
    );
    if (existing && existing.id !== booking.id) {
      const error = new Error('consultation_active_slot_unique_violation');
      (error as any).code = 'P2002';
      throw error;
    }
    this.consultations.set(booking.id, { ...booking });
    return { persisted: true };
  }

  async persistSlotHold(hold: any) {
    if (this.failHoldNext) {
      this.failHoldNext = false;
      throw new Error('forced_hold_persist_failure');
    }
    this.holds.set(hold.id, { ...hold });
    return { persisted: true };
  }

  async listConsultationBookings({
    patientId,
    professionalId,
  }: { patientId?: string; professionalId?: string } = {}) {
    return [...this.consultations.values()].filter((row) => {
      if (patientId && row.patientId !== patientId) return false;
      if (professionalId && row.professionalId !== professionalId) return false;
      return true;
    });
  }

  async findConsultationBooking(id: string) {
    const row = this.consultations.get(id);
    return row ? { ...row } : undefined;
  }

  async findSlotHold(id: string) {
    const row = this.holds.get(id);
    return row ? { ...row } : undefined;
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

  async findActiveSlotHoldConflict(input: {
    professionalId: string;
    startsAt: string;
    endsAt: string;
    excludeHoldId?: string;
  }) {
    const start = new Date(input.startsAt).getTime();
    const end = new Date(input.endsAt).getTime();
    const now = Date.now();
    return [...this.holds.values()].find((hold) => {
      if (hold.id === input.excludeHoldId) return false;
      if (hold.professionalId !== input.professionalId) return false;
      if (hold.status !== 'held') return false;
      if (new Date(hold.expiresAt).getTime() <= now) return false;
      const holdStart = new Date(hold.startsAt).getTime();
      const holdEnd = new Date(hold.endsAt).getTime();
      return start < holdEnd && end > holdStart;
    });
  }
}

function openDirectory(startsAt = '2026-12-10T13:00:00.000Z') {
  const end = new Date(new Date(startsAt).getTime() + 30 * 60 * 1000).toISOString();
  return {
    listAvailabilitySlots() {
      return Object.freeze([
        Object.freeze({
          startsAt,
          endsAt: end,
          status: 'available',
          mode: 'video',
          professionalId: 'professional-1',
        }),
      ]);
    },
    isProfessionalAvailable(professionalId: string, requestedStart: string, durationMinutes = 30) {
      const start = new Date(requestedStart);
      return {
        available: true,
        professionalId,
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + durationMinutes * 60 * 1000).toISOString(),
        durationMinutes,
        windowId: 'window-1',
      };
    },
    getProfessional() {
      return { marketplaceProfile: { allowUnscheduledBookings: false } };
    },
  };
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

test('lifecycle and payment updates restore the previous booking when persist fails', async () => {
  const persistence = new RecordingPersistence();
  const service = new ConsultationService(undefined, persistence as any);
  const booking = await service.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T14:00:00.000Z',
    durationMinutes: 30,
  });

  persistence.failNext = true;
  await assert.rejects(() => service.confirmConsultation(booking.id), /forced_persist_failure/);
  assert.equal(service.getConsultation(booking.id)?.status, 'booked');
  assert.equal(service.listConsultations('patient-1').length, 1);

  persistence.failNext = true;
  await assert.rejects(
    () => service.rescheduleConsultation(booking.id, '2026-12-10T16:00:00.000Z'),
    /forced_persist_failure/,
  );
  assert.equal(service.getConsultation(booking.id)?.scheduledFor, booking.scheduledFor);
  assert.equal(service.getConsultation(booking.id)?.status, 'booked');

  persistence.failNext = true;
  await assert.rejects(() => service.startConsultation(booking.id), /forced_persist_failure/);
  assert.equal(service.getConsultation(booking.id)?.status, 'booked');

  persistence.failNext = true;
  await assert.rejects(() => service.markConsultationPaid(booking.id), /forced_persist_failure/);
  assert.equal(service.getConsultation(booking.id)?.paymentStatus, 'pending');

  persistence.failNext = true;
  await assert.rejects(
    () => service.attachProtectedCheckoutMetadata(booking.id, { paymentReference: 'pay-1' }),
    /forced_persist_failure/,
  );
  assert.equal(service.getConsultation(booking.id)?.protectedCheckout, undefined);

  const started = await service.startConsultation(booking.id);
  assert.equal(started.status, 'live');
  persistence.failNext = true;
  await assert.rejects(() => service.completeConsultation(booking.id), /forced_persist_failure/);
  assert.equal(service.getConsultation(booking.id)?.status, 'live');

  persistence.failNext = true;
  await assert.rejects(() => service.cancelConsultation(booking.id, 'changed plans'), /forced_persist_failure/);
  assert.equal(service.getConsultation(booking.id)?.status, 'live');
  assert.equal(service.getConsultation(booking.id)?.cancelledReason, undefined);
});

test('hold release and expiry restore the previous hold when persist fails', async () => {
  const persistence = new RecordingPersistence();
  const service = new ConsultationService(undefined, persistence as any);
  const hold = await service.createSlotHold({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T15:00:00.000Z',
    durationMinutes: 30,
  });

  persistence.failHoldNext = true;
  await assert.rejects(
    () => service.releaseSlotHold(hold.id, 'patient changed plans'),
    /forced_hold_persist_failure/,
  );
  assert.equal(service.getSlotHold(hold.id).status, 'held');
  assert.equal(persistence.holds.get(hold.id).status, 'held');
  assert.equal(persistence.holds.get(hold.id).releaseReason, undefined);

  const released = await service.releaseSlotHold(hold.id, 'patient changed plans');
  assert.equal(released.status, 'released');
  assert.equal(released.releaseReason, 'patient changed plans');
  assert.equal(persistence.holds.get(hold.id).releaseReason, 'patient changed plans');

  const expiring = await service.createSlotHold({
    patientId: 'patient-2',
    professionalId: 'professional-2',
    scheduledFor: '2026-12-11T15:00:00.000Z',
    durationMinutes: 30,
    expiresInMinutes: 1,
  });
  const holds = (service as any).slotHolds as Map<string, any>;
  const current = holds.get(expiring.id);
  holds.set(expiring.id, {
    ...current,
    expiresAt: new Date(Date.now() - 1000).toISOString(),
  });
  persistence.failHoldNext = true;
  await assert.rejects(() => service.listSlotHolds('patient-2'), /forced_hold_persist_failure/);
  assert.equal(service.getSlotHold(expiring.id).status, 'held');

  const expired = await service.listSlotHolds('patient-2');
  assert.equal(expired[0].status, 'expired');
  assert.equal(persistence.holds.get(expiring.id).status, 'expired');
});

test('actor list and get-by-id read bookings stored only in the durable map', async () => {
  const persistence = new RecordingPersistence();
  const writer = new ConsultationService(undefined, persistence as any);
  const booking = await writer.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T17:00:00.000Z',
    durationMinutes: 30,
  });
  const reader = new ConsultationService(undefined, persistence as any);

  const asPatient = await reader.listConsultationsForActor('patient-1');
  const asProfessional = await reader.listConsultationsForActor('professional-1');
  const loaded = await reader.getConsultationAuthoritative(booking.id);

  assert.equal(asPatient.length, 1);
  assert.equal(asPatient[0].id, booking.id);
  assert.equal(asProfessional.length, 1);
  assert.equal(asProfessional[0].id, booking.id);
  assert.equal(loaded?.id, booking.id);
  assert.equal(reader.getConsultation(booking.id)?.patientId, 'patient-1');
});

test('availability and conflict checks see active holds that exist only in the durable store', async () => {
  const startsAt = '2026-12-10T18:00:00.000Z';
  const persistence = new RecordingPersistence();
  const writer = new ConsultationService(openDirectory(startsAt) as any, persistence as any);
  const hold = await writer.createSlotHold({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    scheduledFor: startsAt,
    durationMinutes: 30,
  });
  const reader = new ConsultationService(openDirectory(startsAt) as any, persistence as any);

  const decision = await reader.checkAvailability({
    professionalId: 'professional-1',
    scheduledFor: startsAt,
    durationMinutes: 30,
  });
  assert.equal(decision.available, false);
  assert.equal(decision.reason, 'consultation_slot_held');

  const availability = await reader.listAvailability({
    professionalId: 'professional-1',
    durationMinutes: 30,
  });
  assert.equal(availability.slots[0].status, 'booked');
  assert.equal(availability.slots[0].reason, 'consultation_slot_held');
  assert.equal(availability.slots[0].conflictingHoldId, hold.id);
  assert.equal(availability.acceptsUnscheduledBookings, false);

  await assert.rejects(
    () =>
      reader.bookConsultation({
        patientId: 'patient-2',
        professionalId: 'professional-1',
        scheduledFor: startsAt,
        durationMinutes: 30,
      }),
    /consultation_slot_held/,
  );
});

test('an unpublished professional schedule is not treated as open', async () => {
  const persistence = new RecordingPersistence();
  const service = new ConsultationService(
    {
      isProfessionalAvailable() {
        return {
          available: false,
          professionalId: 'professional-1',
          startsAt: '2026-12-10T19:00:00.000Z',
          endsAt: '2026-12-10T19:30:00.000Z',
          reason: 'professional_schedule_unpublished',
        };
      },
      listAvailabilitySlots() {
        return Object.freeze([]);
      },
      getProfessional() {
        return { marketplaceProfile: { allowUnscheduledBookings: false } };
      },
    } as any,
    persistence as any,
  );
  const decision = await service.checkAvailability({
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T19:00:00.000Z',
    durationMinutes: 30,
  });
  assert.equal(decision.available, false);
  assert.equal(decision.reason, 'professional_schedule_unpublished');
  const availability = await service.listAvailability({ professionalId: 'professional-1' });
  assert.equal(availability.acceptsUnscheduledBookings, false);
  assert.equal(availability.slots.length, 0);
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

test('concurrent booking attempts for one professional slot leave a single durable winner', async () => {
  const persistence = new RecordingPersistence();
  persistence.persistDelayMs = 40;
  const left = new ConsultationService(undefined, persistence as any);
  const right = new ConsultationService(undefined, persistence as any);
  const slot = '2026-12-10T20:00:00.000Z';

  const [a, b] = await Promise.allSettled([
    left.bookConsultation({
      patientId: 'patient-1',
      professionalId: 'professional-1',
      scheduledFor: slot,
      durationMinutes: 30,
    }),
    right.bookConsultation({
      patientId: 'patient-2',
      professionalId: 'professional-1',
      scheduledFor: slot,
      durationMinutes: 30,
    }),
  ]);

  const fulfilled = [a, b].filter((result) => result.status === 'fulfilled');
  const rejected = [a, b].filter((result) => result.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(persistence.consultations.size, 1);
  assert.match(String((rejected[0] as PromiseRejectedResult).reason), /consultation_already_booked|consultation_active_slot_unique_violation/);
});

test('cancellation releases the slot for a later booking at the same start time', async () => {
  const persistence = new RecordingPersistence();
  const service = new ConsultationService(undefined, persistence as any);
  const first = await service.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T21:00:00.000Z',
    durationMinutes: 30,
  });

  await service.cancelConsultation(first.id, 'schedule conflict');
  assert.equal(service.getConsultation(first.id)?.status, 'cancelled');

  const second = await service.bookConsultation({
    patientId: 'patient-2',
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T21:00:00.000Z',
    durationMinutes: 30,
  });
  assert.equal(second.status, 'booked');
  assert.equal(persistence.consultations.size, 2);
});

test('reschedule rejects a slot that is already held by another active booking', async () => {
  const persistence = new RecordingPersistence();
  const service = new ConsultationService(undefined, persistence as any);
  const original = await service.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T22:00:00.000Z',
    durationMinutes: 30,
  });
  await service.bookConsultation({
    patientId: 'patient-2',
    professionalId: 'professional-1',
    scheduledFor: '2026-12-10T22:30:00.000Z',
    durationMinutes: 30,
  });

  await assert.rejects(
    () => service.rescheduleConsultation(original.id, '2026-12-10T22:30:00.000Z'),
    /consultation_already_booked/,
  );
  assert.equal(service.getConsultation(original.id)?.scheduledFor, original.scheduledFor);
});

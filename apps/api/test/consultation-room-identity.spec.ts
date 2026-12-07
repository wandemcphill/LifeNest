import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const decoratorFactory = () => () => undefined;
const nestCommonStub = {
  BadRequestException: class BadRequestException extends Error {},
  Injectable: decoratorFactory,
  Optional: decoratorFactory,
  Inject: decoratorFactory,
  forwardRef: (handle: () => unknown) => handle,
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

test('video booking creates one healthcare room and retries keep that id', async () => {
  const created: string[] = [];
  const rooms = {
    async createRoom() {
      const id = `room-${created.length + 1}`;
      created.push(id);
      return { id };
    },
  };
  const service = new ConsultationService(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    rooms,
  );
  const booked = await service.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    mode: 'video',
    scheduledFor: '2026-12-20T09:00:00.000Z',
  });

  assert.equal(booked.roomId, 'room-1');
  assert.equal(created.length, 1);

  const again = await service.ensureConsultationMediaRoom(booked.id);
  assert.equal(again.roomId, 'room-1');
  assert.equal(created.length, 1);
});

test('in-person booking does not create a media room', async () => {
  let calls = 0;
  const rooms = {
    async createRoom() {
      calls += 1;
      return { id: 'room-should-not-exist' };
    },
  };
  const service = new ConsultationService(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    rooms,
  );
  const booked = await service.bookConsultation({
    patientId: 'patient-1',
    professionalId: 'professional-1',
    mode: 'in_person',
    deliveryType: 'facility',
    scheduledFor: '2026-12-20T11:00:00.000Z',
  });

  assert.equal(booked.roomId, undefined);
  assert.equal(calls, 0);
});

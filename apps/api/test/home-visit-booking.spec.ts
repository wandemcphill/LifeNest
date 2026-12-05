import assert from "node:assert/strict";
import Module = require("node:module");
import test from "node:test";

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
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
  if (request === "@nestjs/common") return nestCommonStub;
  return originalLoad(request, parent, isMain);
};

const { ConsultationService } = require("../src/modules/consultations/consultation.service") as
  typeof import("../src/modules/consultations/consultation.service");

test("home visits require an address and in-person delivery", async () => {
  const service = new ConsultationService();
  const scheduledFor = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  await assert.rejects(
    () => service.bookConsultation({
      patientId: "patient-home-1",
      professionalId: "provider-home-1",
      scheduledFor,
      mode: "in_person",
      deliveryType: "home_visit",
    }),
    /complete home-visit address and country are required/i,
  );

  await assert.rejects(
    () => service.bookConsultation({
      patientId: "patient-home-1",
      professionalId: "provider-home-1",
      scheduledFor,
      mode: "video",
      deliveryType: "home_visit",
      homeVisitAddress: { address: "12 Example Street, Ikeja, Lagos", country: "Nigeria" },
    }),
    /home visits must use in-person delivery mode/i,
  );

  const booking = await service.bookConsultation({
    patientId: "patient-home-1",
    professionalId: "provider-home-1",
    scheduledFor,
    mode: "in_person",
    deliveryType: "home_visit",
    homeVisitAddress: { address: "12 Example Street, Ikeja, Lagos", country: "Nigeria" },
  });

  assert.equal(booking.deliveryType, "home_visit");
  assert.equal(booking.mode, "in_person");
  assert.equal(booking.homeVisitAddress?.address, "12 Example Street, Ikeja, Lagos");
});

test("home-visit slot holds require an address before reserving availability", async () => {
  const service = new ConsultationService();
  const scheduledFor = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  await assert.rejects(
    () => service.createSlotHold({
      patientId: "patient-home-2",
      professionalId: "provider-home-2",
      scheduledFor,
      mode: "in_person",
      deliveryType: "home_visit",
    }),
    /complete home-visit address and country are required/i,
  );

  const hold = await service.createSlotHold({
    patientId: "patient-home-2",
    professionalId: "provider-home-2",
    scheduledFor,
    mode: "in_person",
    deliveryType: "home_visit",
    homeVisitAddress: { address: "4 Sample Close, Yaba, Lagos", country: "Nigeria" },
  });
  assert.equal(hold.deliveryType, "home_visit");
  assert.equal(hold.homeVisitAddress?.address, "4 Sample Close, Yaba, Lagos");
});

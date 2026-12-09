import assert from "node:assert/strict";
import test from "node:test";
import { ConsultationService } from "../src/modules/consultations/consultation.service";
import { PharmacyVerificationService } from "../src/modules/pharmacy-verification/pharmacy-verification.service";
import { VerificationService } from "../src/modules/verification/verification.service";

test("consultation holds and bookings reject missing and demo parties", async () => {
  const service = new ConsultationService();
  const scheduledFor = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  await assert.rejects(() => service.createSlotHold({}), /professionalId is required/);
  await assert.rejects(
    () =>
      service.createSlotHold({
        professionalId: "professional:demo",
        patientId: "patient-1",
        scheduledFor,
      }),
    /professionalId must be a real identifier/,
  );
  await assert.rejects(
    () =>
      service.createSlotHold({
        professionalId: "pro-1",
        patientId: "patient:demo",
        scheduledFor,
      }),
    /patientId must be a real identifier/,
  );
  await assert.rejects(
    () => service.bookConsultation({ professionalId: "pro-1", scheduledFor }),
    /patientId is required/,
  );

  const hold = await service.createSlotHold({
    professionalId: "pro-1",
    patientId: "patient-1",
    scheduledFor,
  });
  assert.equal(hold.professionalId, "pro-1");
  assert.equal(hold.patientId, "patient-1");

  const booking = await service.bookConsultation({ holdId: hold.id });
  assert.equal(booking.professionalId, "pro-1");
  assert.equal(booking.patientId, "patient-1");
  assert.notEqual(booking.professionalId, "professional:demo");
  assert.notEqual(booking.patientId, "patient:demo");
});

test("pharmacy, verification, and credential intake reject demo subjects", () => {
  const pharmacies = new PharmacyVerificationService();
  assert.throws(() => pharmacies.submitPharmacy({}), /pharmacyId is required/);
  assert.throws(
    () => pharmacies.submitPharmacy({ pharmacyId: "pharmacy:demo" }),
    /pharmacyId must be a real identifier/,
  );

  const verification = new VerificationService();
  assert.throws(
    () => verification.submitVerification({ subjectType: "professional" }),
    /subjectId is required/,
  );
  assert.throws(
    () =>
      verification.submitVerification({
        subjectId: "professional:demo",
        subjectType: "professional",
      }),
    /subjectId must be a real identifier/,
  );
  assert.throws(
    () =>
      verification.createCredentialUploadIntent({
        sha256: "abc123",
        mimeType: "application/pdf",
      }),
    /ownerId is required/,
  );

  const submitted = pharmacies.submitPharmacy({ pharmacyId: "pharmacy-1" });
  assert.equal(submitted.pharmacyId, "pharmacy-1");
  assert.equal(submitted.status, "submitted");
  assert.equal(submitted.discoveryEligible, false);
});

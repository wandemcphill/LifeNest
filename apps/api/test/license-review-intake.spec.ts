import assert from "node:assert/strict";
import test from "node:test";
import { VerificationService } from "../src/modules/verification/verification.service";

test("license and hospital intake stays submitted and rejects missing or demo ids", () => {
  const service = new VerificationService();

  assert.throws(
    () => service.verifyProfessionalLicense({}),
    /professionalId is required/,
  );
  assert.throws(
    () =>
      service.verifyProfessionalLicense({
        professionalId: "professional:demo",
        licenseNumber: "LIC-1",
      }),
    /professionalId must be a real identifier/,
  );
  assert.throws(
    () =>
      service.verifyProfessionalLicense({
        professionalId: "pro-1",
        licenseNumber: "unprovided",
      }),
    /licenseNumber must be a real identifier/,
  );

  const professional = service.verifyProfessionalLicense({
    professionalId: "pro-1",
    licenseNumber: "LIC-9",
    submittedBy: "admin-1",
  });
  assert.equal(professional.verified, false);
  assert.equal(professional.status, "submitted");
  assert.equal(professional.subjectId, "pro-1");
  assert.equal(professional.subjectType, "professional");
  assert.equal(professional.credentialType, "professional_license");

  assert.throws(
    () => service.verifyHospital({ hospitalId: "hosp-1" }),
    /registrationNumber is required/,
  );
  assert.throws(
    () =>
      service.verifyHospital({
        hospitalId: "hospital:demo",
        registrationNumber: "REG-1",
      }),
    /hospitalId must be a real identifier/,
  );

  const hospital = service.verifyHospital({
    hospitalId: "hosp-1",
    registrationNumber: "REG-4",
    submittedBy: "admin-1",
  });
  assert.equal(hospital.verified, false);
  assert.equal(hospital.status, "submitted");
  assert.equal(hospital.subjectId, "hosp-1");
  assert.equal(hospital.subjectType, "hospital");
  assert.equal(hospital.credentialType, "facility_registration");
});

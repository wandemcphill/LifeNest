-- Re-assert partial unique indexes Prisma 5.22 cannot model.
-- These statements are idempotent. Do not drop either index.
CREATE UNIQUE INDEX IF NOT EXISTS "Consultation_professional_active_slot_key"
ON "Consultation" ("professionalId", "scheduledAt")
WHERE "status" NOT IN ('cancelled', 'completed', 'no_show');

CREATE UNIQUE INDEX IF NOT EXISTS "PrescriptionDispenseReservation_active_prescription_key"
ON "PrescriptionDispenseReservation" ("prescriptionId")
WHERE "status" = 'reserved';

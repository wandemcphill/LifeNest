-- Partial unique index so two active consultations cannot claim the same
-- professional start instant. Cancelled/completed/no_show rows remain free.
-- Review before production apply; do not run against prod without approval.
CREATE UNIQUE INDEX IF NOT EXISTS "Consultation_professional_active_slot_key"
ON "Consultation" ("professionalId", "scheduledAt")
WHERE "status" NOT IN ('cancelled', 'completed', 'no_show');

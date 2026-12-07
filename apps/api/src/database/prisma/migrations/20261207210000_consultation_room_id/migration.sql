-- Video consultations store the healthcare room created at booking time.
ALTER TABLE "Consultation" ADD COLUMN "roomId" TEXT;

CREATE INDEX "Consultation_roomId_idx" ON "Consultation"("roomId");

ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

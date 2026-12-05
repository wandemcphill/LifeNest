-- Prescription dispensing is reserved at checkout and finalized only on fulfilment.
CREATE TABLE "PrescriptionDispenseReservation" (
  "id" TEXT NOT NULL,
  "prescriptionId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "pharmacyId" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "pharmacistId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'reserved',
  "reservedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dispensedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "metadata" JSONB,
  CONSTRAINT "PrescriptionDispenseReservation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PrescriptionDispenseReservation_orderId_key" ON "PrescriptionDispenseReservation"("orderId");
CREATE UNIQUE INDEX "PrescriptionDispenseReservation_active_prescription_key" ON "PrescriptionDispenseReservation"("prescriptionId") WHERE "status" = 'reserved';
CREATE INDEX "PrescriptionDispenseReservation_prescriptionId_status_idx" ON "PrescriptionDispenseReservation"("prescriptionId", "status");
CREATE INDEX "PrescriptionDispenseReservation_pharmacyId_status_reservedAt_idx" ON "PrescriptionDispenseReservation"("pharmacyId", "status", "reservedAt");
CREATE INDEX "PrescriptionDispenseReservation_patientId_status_idx" ON "PrescriptionDispenseReservation"("patientId", "status");
ALTER TABLE "PrescriptionDispenseReservation" ADD CONSTRAINT "PrescriptionDispenseReservation_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionDispenseReservation" ADD CONSTRAINT "PrescriptionDispenseReservation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PrescriptionDispenseReservation" ADD CONSTRAINT "PrescriptionDispenseReservation_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "Storefront"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionDispenseReservation" ADD CONSTRAINT "PrescriptionDispenseReservation_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrescriptionDispenseReservation" ADD CONSTRAINT "PrescriptionDispenseReservation_pharmacistId_fkey" FOREIGN KEY ("pharmacistId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

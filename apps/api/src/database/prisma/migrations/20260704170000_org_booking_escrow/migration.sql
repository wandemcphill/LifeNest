-- Link org bookings to the escrow / protected-transactions rails. Booking status
-- is reconciled FROM the escrow record (no new money path). Columns are nullable
-- so existing bookings are unaffected.

ALTER TABLE "OrgBooking" ADD COLUMN "protectedTransactionId" TEXT;
ALTER TABLE "OrgBooking" ADD COLUMN "protectedReference" TEXT;
ALTER TABLE "OrgBooking" ADD COLUMN "escrowFeeAmount" INTEGER;

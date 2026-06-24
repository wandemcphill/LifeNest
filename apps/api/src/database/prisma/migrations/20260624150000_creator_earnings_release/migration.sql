-- R5: Creator earnings release saga.
-- CreatorEarningsEntry rows are created with status='pending' and a holdUntil. The
-- release job advances each due entry to a creator wallet credit and status
-- 'released'. Exactly-once crediting is guaranteed by the wallet durable store's
-- businessKey idempotency keyed on releaseReference; the status CAS
-- (pending -> releasing -> released) makes a single worker claim each entry, and a
-- lease (releaseLeaseOwner/releaseLeaseUntil) lets a later sweep re-drive a claim
-- abandoned by a crashed worker without ever double-crediting.

ALTER TABLE "CreatorEarningsEntry" ADD COLUMN "releaseReference" TEXT;
ALTER TABLE "CreatorEarningsEntry" ADD COLUMN "releaseLedgerEntryId" TEXT;
ALTER TABLE "CreatorEarningsEntry" ADD COLUMN "releaseLeaseOwner" TEXT;
ALTER TABLE "CreatorEarningsEntry" ADD COLUMN "releaseLeaseUntil" TIMESTAMP(3);
ALTER TABLE "CreatorEarningsEntry" ADD COLUMN "releasedAt" TIMESTAMP(3);
ALTER TABLE "CreatorEarningsEntry" ADD COLUMN "releaseAttempts" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "CreatorEarningsEntry_releaseReference_key" ON "CreatorEarningsEntry"("releaseReference");

CREATE INDEX "CreatorEarningsEntry_status_releaseLeaseUntil_idx" ON "CreatorEarningsEntry"("status", "releaseLeaseUntil");

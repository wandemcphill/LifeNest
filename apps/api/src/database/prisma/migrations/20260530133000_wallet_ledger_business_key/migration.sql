ALTER TABLE "LedgerEntry" ADD COLUMN "businessKey" TEXT;

CREATE UNIQUE INDEX "LedgerEntry_businessKey_key" ON "LedgerEntry"("businessKey");

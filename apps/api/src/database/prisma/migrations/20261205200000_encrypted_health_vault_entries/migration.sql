-- Health Vault payloads are encrypted before they reach this table.
CREATE TABLE "HealthVaultEntry" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "entryType" TEXT NOT NULL,
  "sourceId" TEXT,
  "encryptedData" BYTEA NOT NULL,
  "dataKeyId" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "expiresAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "HealthVaultEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "HealthVaultEntry_ownerId_entryType_deletedAt_updatedAt_idx" ON "HealthVaultEntry"("ownerId", "entryType", "deletedAt", "updatedAt");
CREATE INDEX "HealthVaultEntry_expiresAt_idx" ON "HealthVaultEntry"("expiresAt");
ALTER TABLE "HealthVaultEntry" ADD CONSTRAINT "HealthVaultEntry_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

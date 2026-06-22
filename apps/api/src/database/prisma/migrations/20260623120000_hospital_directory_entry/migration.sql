-- Durable hospital directory with registration/verification lifecycle.
CREATE TABLE "HospitalDirectoryEntry" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "services" TEXT[],
    "verificationStatus" TEXT NOT NULL DEFAULT 'submitted',
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HospitalDirectoryEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "HospitalDirectoryEntry_verificationStatus_createdAt_idx" ON "HospitalDirectoryEntry"("verificationStatus", "createdAt");

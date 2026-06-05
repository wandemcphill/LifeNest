CREATE TABLE "StorageAsset" (
    "id" TEXT NOT NULL,
    "assetType" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'private',
    "sha256" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER,
    "filename" TEXT,
    "status" TEXT NOT NULL DEFAULT 'uploaded',
    "scanStatus" TEXT NOT NULL DEFAULT 'required',
    "moderationStatus" TEXT NOT NULL DEFAULT 'pending',
    "metadata" JSONB,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StorageAsset_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StorageAsset_bucket_objectKey_key" ON "StorageAsset"("bucket", "objectKey");
CREATE INDEX "StorageAsset_ownerId_assetType_createdAt_idx" ON "StorageAsset"("ownerId", "assetType", "createdAt");
CREATE INDEX "StorageAsset_sha256_idx" ON "StorageAsset"("sha256");
CREATE INDEX "StorageAsset_status_updatedAt_idx" ON "StorageAsset"("status", "updatedAt");
CREATE INDEX "StorageAsset_scanStatus_moderationStatus_idx" ON "StorageAsset"("scanStatus", "moderationStatus");

ALTER TABLE "NestReel"
  ADD COLUMN "mediaAssetId" TEXT,
  ADD COLUMN "mediaManifestObjectKey" TEXT,
  ADD COLUMN "mediaPipelineStatus" TEXT,
  ADD COLUMN "mediaScanStatus" TEXT,
  ADD COLUMN "mediaModerationStatus" TEXT,
  ADD COLUMN "mediaManifestReady" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "mediaObjectsWritten" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "mediaPublishedAt" TIMESTAMP(3);

CREATE INDEX "NestReel_mediaAssetId_idx" ON "NestReel"("mediaAssetId");

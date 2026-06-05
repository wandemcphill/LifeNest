CREATE TABLE "InAppNotification" (
    "id" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "metadata" JSONB,
    "channels" JSONB NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "tags" JSONB NOT NULL,
    "safetyCritical" BOOLEAN NOT NULL DEFAULT false,
    "pacing" JSONB NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'unread',
    "status" TEXT NOT NULL DEFAULT 'queued',
    "scheduledFor" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InAppNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InAppNotification_dedupeKey_key" ON "InAppNotification"("dedupeKey");
CREATE INDEX "InAppNotification_userId_state_createdAt_idx" ON "InAppNotification"("userId", "state", "createdAt");
CREATE INDEX "InAppNotification_userId_readAt_idx" ON "InAppNotification"("userId", "readAt");
CREATE INDEX "InAppNotification_type_createdAt_idx" ON "InAppNotification"("type", "createdAt");
CREATE INDEX "InAppNotification_state_updatedAt_idx" ON "InAppNotification"("state", "updatedAt");

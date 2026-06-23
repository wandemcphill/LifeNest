-- CreateTable
CREATE TABLE "UserDevice" (
    "id"          TEXT         NOT NULL,
    "userId"      TEXT         NOT NULL,
    "deviceToken" TEXT         NOT NULL,
    "platform"    TEXT         NOT NULL,
    "appVersion"  TEXT,
    "lastSeenAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"   TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserDevice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserDevice_deviceToken_key" ON "UserDevice"("deviceToken");

-- CreateIndex
CREATE INDEX "UserDevice_userId_idx" ON "UserDevice"("userId");

-- CreateIndex
CREATE INDEX "UserDevice_userId_platform_idx" ON "UserDevice"("userId", "platform");

-- Trust-centric authentication, continuity, and recovery primitives.

CREATE TYPE "AccountTrustState" AS ENUM (
  'continuity_active',
  'suspicious_restricted',
  'recovery_locked',
  'disabled'
);

CREATE TYPE "DeviceTrustState" AS ENUM (
  'new_device',
  'trusted',
  'downgraded',
  'suspicious',
  'revoked'
);

CREATE TYPE "SecurityEventSeverity" AS ENUM (
  'low',
  'medium',
  'high',
  'critical'
);

ALTER TABLE "User"
  ADD COLUMN "pinHash" TEXT,
  ADD COLUMN "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN "continuityScore" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "trustState" "AccountTrustState" NOT NULL DEFAULT 'continuity_active';

ALTER TABLE "RefreshToken"
  ADD COLUMN "trusted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "biometricEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "suspiciousScore" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "pinVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "lastUsedAt" TIMESTAMP(3);

CREATE INDEX "RefreshToken_userId_deviceId_idx" ON "RefreshToken"("userId", "deviceId");

ALTER TABLE "DeviceSession"
  ADD COLUMN "installId" TEXT,
  ADD COLUMN "deviceFingerprint" TEXT,
  ADD COLUMN "ipRegion" TEXT,
  ADD COLUMN "os" TEXT,
  ADD COLUMN "appVersion" TEXT,
  ADD COLUMN "trusted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "biometricEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "trustState" "DeviceTrustState" NOT NULL DEFAULT 'new_device',
  ADD COLUMN "suspiciousScore" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "DeviceSession_userId_installId_idx" ON "DeviceSession"("userId", "installId");
CREATE INDEX "DeviceSession_userId_trustState_idx" ON "DeviceSession"("userId", "trustState");

CREATE TABLE "TrustedDevice" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "installId" TEXT NOT NULL,
  "deviceId" TEXT,
  "deviceFingerprint" TEXT,
  "os" TEXT,
  "appVersion" TEXT,
  "ipRegion" TEXT,
  "trusted" BOOLEAN NOT NULL DEFAULT true,
  "biometricEnabled" BOOLEAN NOT NULL DEFAULT false,
  "trustState" "DeviceTrustState" NOT NULL DEFAULT 'trusted',
  "suspiciousFlags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TrustedDevice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TrustedDevice_userId_installId_key" ON "TrustedDevice"("userId", "installId");
CREATE INDEX "TrustedDevice_userId_trustState_idx" ON "TrustedDevice"("userId", "trustState");
CREATE INDEX "TrustedDevice_deviceFingerprint_idx" ON "TrustedDevice"("deviceFingerprint");

ALTER TABLE "TrustedDevice"
  ADD CONSTRAINT "TrustedDevice_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RecoveryQuestion" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "answerHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RecoveryQuestion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RecoveryQuestion_userId_idx" ON "RecoveryQuestion"("userId");

ALTER TABLE "RecoveryQuestion"
  ADD CONSTRAINT "RecoveryQuestion_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LoginAttempt" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "ipAddress" TEXT,
  "ipRegion" TEXT,
  "deviceId" TEXT,
  "email" TEXT,
  "success" BOOLEAN NOT NULL,
  "failureReason" TEXT,
  "suspiciousScore" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LoginAttempt_email_idx" ON "LoginAttempt"("email");
CREATE INDEX "LoginAttempt_userId_createdAt_idx" ON "LoginAttempt"("userId", "createdAt");
CREATE INDEX "LoginAttempt_deviceId_idx" ON "LoginAttempt"("deviceId");
CREATE INDEX "LoginAttempt_ipAddress_idx" ON "LoginAttempt"("ipAddress");

ALTER TABLE "LoginAttempt"
  ADD CONSTRAINT "LoginAttempt_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "SecurityEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "eventType" TEXT NOT NULL,
  "severity" "SecurityEventSeverity" NOT NULL DEFAULT 'low',
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SecurityEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SecurityEvent_userId_createdAt_idx" ON "SecurityEvent"("userId", "createdAt");
CREATE INDEX "SecurityEvent_eventType_idx" ON "SecurityEvent"("eventType");
CREATE INDEX "SecurityEvent_severity_idx" ON "SecurityEvent"("severity");

ALTER TABLE "SecurityEvent"
  ADD CONSTRAINT "SecurityEvent_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

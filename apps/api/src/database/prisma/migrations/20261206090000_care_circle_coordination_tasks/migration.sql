CREATE TYPE "CareCircleTaskStatus" AS ENUM ('open', 'in_progress', 'completed', 'cancelled');

CREATE TABLE "CareCircleTask" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" "CareCircleTaskStatus" NOT NULL DEFAULT 'open',
  "dueAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CareCircleTask_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CareCircleTask_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CareCircleTask_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "CareCircleTask_patientId_status_dueAt_idx"
  ON "CareCircleTask"("patientId", "status", "dueAt");
CREATE INDEX "CareCircleTask_createdById_createdAt_idx"
  ON "CareCircleTask"("createdById", "createdAt");

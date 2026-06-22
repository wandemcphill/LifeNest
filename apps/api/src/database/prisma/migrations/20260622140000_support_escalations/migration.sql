-- Operational support escalations queue.
CREATE TABLE "SupportEscalation" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'general',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "status" TEXT NOT NULL DEFAULT 'open',
    "requesterId" TEXT,
    "assignedTo" TEXT,
    "detail" TEXT,
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "SupportEscalation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SupportEscalation_status_priority_createdAt_idx" ON "SupportEscalation"("status", "priority", "createdAt");
CREATE INDEX "SupportEscalation_assignedTo_idx" ON "SupportEscalation"("assignedTo");

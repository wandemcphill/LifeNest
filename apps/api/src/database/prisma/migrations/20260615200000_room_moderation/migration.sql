-- Phase 10: durable room moderation (bans, kicks, mutes, deafens).

CREATE TYPE "RoomModerationActionType" AS ENUM ('ban', 'unban', 'kick', 'mute', 'unmute', 'deafen', 'undeafen');

CREATE TABLE "RoomModerationAction" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "action" "RoomModerationActionType" NOT NULL,
    "performedBy" TEXT NOT NULL,
    "reason" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomModerationAction_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RoomModerationAction_roomId_targetUserId_idx" ON "RoomModerationAction"("roomId", "targetUserId");
CREATE INDEX "RoomModerationAction_roomId_action_active_idx" ON "RoomModerationAction"("roomId", "action", "active");

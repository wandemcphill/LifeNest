ALTER TYPE "HealthcareRoomModerationReportStatus"
  ADD VALUE IF NOT EXISTS 'triaged' BEFORE 'in_review';

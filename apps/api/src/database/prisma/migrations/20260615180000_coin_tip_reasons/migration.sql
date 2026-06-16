-- Phase 6: universal tipping with coins. Additive CoinReason enum values for
-- coin-denominated tips (sender debit / recipient + platform credit).

ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'tip_sent';
ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'tip_received';

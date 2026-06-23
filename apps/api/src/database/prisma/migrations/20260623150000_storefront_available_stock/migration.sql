-- Storefront inventory authority (ISSUE 1): add a persisted `availableStock`
-- column so inventory reservation can be performed DB-authoritatively with a
-- conditional UPDATE guard (availableStock >= qty), preventing oversell across
-- concurrent reservations / multiple API instances. Backfilled to the existing
-- invariant availableStock = stock - reservedStock.

ALTER TABLE "Product"
  ADD COLUMN "availableStock" INTEGER NOT NULL DEFAULT 0;

UPDATE "Product"
  SET "availableStock" = GREATEST("stock" - "reservedStock", 0);

CREATE INDEX "Product_storefrontId_availableStock_idx"
  ON "Product"("storefrontId", "availableStock");

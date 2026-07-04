-- Institution inventory as an append-only MOVEMENT LEDGER. onHand = sum of
-- movement deltas (offline/concurrent edits merge naturally). Movements are
-- idempotent per (itemId, reference) for offline-safe replay.

CREATE TYPE "InventoryMovementKind" AS ENUM (
  'restock', 'sale', 'dispense', 'adjustment', 'expiry', 'transfer'
);

CREATE TABLE "InventoryItem" (
  "id"                   TEXT NOT NULL,
  "organizationId"       TEXT NOT NULL,
  "branchId"             TEXT,
  "name"                 TEXT NOT NULL,
  "sku"                  TEXT,
  "unitPriceNgn"         INTEGER NOT NULL DEFAULT 0,
  "prescriptionRequired" BOOLEAN NOT NULL DEFAULT false,
  "lowStockThreshold"    INTEGER NOT NULL DEFAULT 5,
  "expiresAt"            TIMESTAMP(3),
  "createdAt"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"            TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "InventoryItem_organizationId_idx" ON "InventoryItem"("organizationId");

CREATE TABLE "InventoryMovement" (
  "id"             TEXT NOT NULL,
  "itemId"         TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "kind"           "InventoryMovementKind" NOT NULL,
  "quantityDelta"  INTEGER NOT NULL,
  "reference"      TEXT NOT NULL,
  "balanceAfter"   INTEGER NOT NULL,
  "actorId"        TEXT,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InventoryMovement_itemId_reference_key" ON "InventoryMovement"("itemId", "reference");
CREATE INDEX "InventoryMovement_itemId_idx" ON "InventoryMovement"("itemId");
CREATE INDEX "InventoryMovement_organizationId_idx" ON "InventoryMovement"("organizationId");

ALTER TABLE "InventoryMovement"
  ADD CONSTRAINT "InventoryMovement_itemId_fkey"
  FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

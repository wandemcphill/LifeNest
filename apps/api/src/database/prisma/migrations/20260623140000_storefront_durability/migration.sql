-- Storefront durability (CONFIRMED BLOCKER 1): reshape the storefront-domain
-- tables to match StorefrontService's durable projection
-- (PrismaStorefrontDurableStore.*ToRow()) and add the cart table.
--
-- These tables had no application writers (the service was in-memory only), so
-- there is no production data to preserve: the old shapes are dropped and the
-- service-faithful shapes are created. Key identity columns are FK-free TEXT
-- (matching the SlotHold pattern) so synthetic/demo identities persist without
-- User foreign keys; nested order/cart structures live in JSONB.

DROP TABLE IF EXISTS "OrderItem" CASCADE;
DROP TABLE IF EXISTS "Order" CASCADE;
DROP TABLE IF EXISTS "StoreRating" CASCADE;
DROP TABLE IF EXISTS "StoreFollower" CASCADE;
DROP TABLE IF EXISTS "Product" CASCADE;
DROP TABLE IF EXISTS "Storefront" CASCADE;

-- Enums previously only used by the dropped tables are no longer referenced.
DROP TYPE IF EXISTS "OrderStatus";
DROP TYPE IF EXISTS "StoreRatingType";

CREATE TABLE "Storefront" (
  "id"                 TEXT NOT NULL,
  "ownerId"            TEXT NOT NULL,
  "name"               TEXT NOT NULL,
  "type"               TEXT NOT NULL DEFAULT 'pharmacy',
  "verified"           BOOLEAN NOT NULL DEFAULT false,
  "followerCount"      INTEGER NOT NULL DEFAULT 0,
  "ratingAverage"      DECIMAL(4,2) NOT NULL DEFAULT 0,
  "ratingCount"        INTEGER NOT NULL DEFAULT 0,
  "storeRatingAverage" DECIMAL(4,2) NOT NULL DEFAULT 0,
  "storeRatingCount"   INTEGER NOT NULL DEFAULT 0,
  "ownerRatingAverage" DECIMAL(4,2) NOT NULL DEFAULT 0,
  "ownerRatingCount"   INTEGER NOT NULL DEFAULT 0,
  "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"          TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Storefront_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Storefront_ownerId_idx" ON "Storefront"("ownerId");

CREATE TABLE "Product" (
  "id"                         TEXT NOT NULL,
  "storefrontId"               TEXT NOT NULL,
  "name"                       TEXT NOT NULL,
  "description"                TEXT,
  "price"                      DECIMAL(20,2) NOT NULL,
  "currency"                   TEXT NOT NULL DEFAULT 'NGN',
  "stock"                      INTEGER NOT NULL DEFAULT 0,
  "reservedStock"              INTEGER NOT NULL DEFAULT 0,
  "lowStockThreshold"          INTEGER NOT NULL DEFAULT 5,
  "active"                     BOOLEAN NOT NULL DEFAULT true,
  "approvalStatus"             TEXT NOT NULL DEFAULT 'pending',
  "approvedForSale"            BOOLEAN NOT NULL DEFAULT false,
  "approvalRequestedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approvedAt"                 TIMESTAMP(3),
  "approvedBy"                 TEXT,
  "rejectedAt"                 TIMESTAMP(3),
  "rejectedBy"                 TEXT,
  "rejectionReason"            TEXT,
  "requiresNafdacVerification" BOOLEAN NOT NULL DEFAULT false,
  "aiRecognitionEnabled"       BOOLEAN NOT NULL DEFAULT false,
  "ratingAverage"              DECIMAL(4,2) NOT NULL DEFAULT 0,
  "ratingCount"                INTEGER NOT NULL DEFAULT 0,
  "createdAt"                  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"                  TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Product_storefrontId_idx" ON "Product"("storefrontId");

CREATE TABLE "StoreFollower" (
  "id"           TEXT NOT NULL,
  "storefrontId" TEXT NOT NULL,
  "userId"       TEXT NOT NULL,
  "followedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoreFollower_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StoreFollower_storefrontId_userId_key" ON "StoreFollower"("storefrontId", "userId");
CREATE INDEX "StoreFollower_userId_idx" ON "StoreFollower"("userId");

CREATE TABLE "StoreRating" (
  "id"           TEXT NOT NULL,
  "storefrontId" TEXT NOT NULL,
  "targetType"   TEXT NOT NULL,
  "targetId"     TEXT NOT NULL,
  "userId"       TEXT NOT NULL,
  "score"        DECIMAL(4,2) NOT NULL,
  "comment"      TEXT,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoreRating_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StoreRating_targetType_targetId_userId_key" ON "StoreRating"("targetType", "targetId", "userId");
CREATE INDEX "StoreRating_storefrontId_targetType_idx" ON "StoreRating"("storefrontId", "targetType");

CREATE TABLE "Order" (
  "id"                         TEXT NOT NULL,
  "storefrontId"               TEXT NOT NULL,
  "customerId"                 TEXT NOT NULL,
  "status"                     TEXT NOT NULL DEFAULT 'pending_payment',
  "subtotalAmount"             DECIMAL(20,2) NOT NULL,
  "logisticsFee"               DECIMAL(20,2) NOT NULL DEFAULT 0,
  "totalAmount"                DECIMAL(20,2) NOT NULL,
  "currency"                   TEXT NOT NULL DEFAULT 'NGN',
  "paymentPurpose"             TEXT NOT NULL DEFAULT 'order',
  "recipientType"              TEXT NOT NULL DEFAULT 'store',
  "inventoryReservationStatus" TEXT NOT NULL DEFAULT 'reserved',
  "logistics"                  JSONB NOT NULL,
  "settlement"                 JSONB NOT NULL,
  "protectedCheckout"          JSONB,
  "createdAt"                  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"                  TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Order_storefrontId_idx" ON "Order"("storefrontId");
CREATE INDEX "Order_customerId_idx" ON "Order"("customerId");

CREATE TABLE "OrderItem" (
  "id"        TEXT NOT NULL,
  "orderId"   TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity"  INTEGER NOT NULL,
  "unitPrice" DECIMAL(20,2) NOT NULL,
  "lineTotal" DECIMAL(20,2) NOT NULL,
  CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");

ALTER TABLE "OrderItem"
  ADD CONSTRAINT "OrderItem_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "StorefrontCart" (
  "id"             TEXT NOT NULL,
  "storefrontId"   TEXT NOT NULL,
  "customerId"     TEXT NOT NULL,
  "items"          JSONB NOT NULL,
  "subtotalAmount" DECIMAL(20,2) NOT NULL,
  "currency"       TEXT NOT NULL DEFAULT 'NGN',
  "updatedAt"      TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontCart_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StorefrontCart_storefrontId_customerId_key" ON "StorefrontCart"("storefrontId", "customerId");

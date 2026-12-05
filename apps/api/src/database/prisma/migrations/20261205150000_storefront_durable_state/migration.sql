-- Additive storefront persistence foundation. Existing storefront, product and order rows are preserved.
ALTER TABLE "Storefront" ADD COLUMN "metadata" JSONB;
ALTER TABLE "Product" ADD COLUMN "reservedStock" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Product" ADD COLUMN "metadata" JSONB;
ALTER TABLE "Order" ADD COLUMN "metadata" JSONB;

CREATE TABLE "StorefrontCart" (
  "id" TEXT NOT NULL,
  "storefrontId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "items" JSONB NOT NULL,
  "subtotal" DECIMAL(20,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StorefrontCart_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StorefrontCart_storefrontId_customerId_key" ON "StorefrontCart"("storefrontId", "customerId");
CREATE INDEX "StorefrontCart_customerId_updatedAt_idx" ON "StorefrontCart"("customerId", "updatedAt");
ALTER TABLE "StorefrontCart" ADD CONSTRAINT "StorefrontCart_storefrontId_fkey" FOREIGN KEY ("storefrontId") REFERENCES "Storefront"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StorefrontCart" ADD CONSTRAINT "StorefrontCart_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

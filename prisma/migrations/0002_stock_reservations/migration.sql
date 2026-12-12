CREATE TYPE "StockReservationStatus" AS ENUM ('ACTIVE', 'FULFILLED', 'EXPIRED', 'CANCELLED');

CREATE TABLE "StockReservation" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "enquiryId" TEXT,
    "orderId" TEXT,
    "quantity" DECIMAL(12,4) NOT NULL,
    "status" "StockReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "releasedAt" TIMESTAMP(3),
    "releaseReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockReservation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StockReservation_id_supplierId_key" ON "StockReservation"("id", "supplierId");
CREATE INDEX "StockReservation_supplierId_status_expiresAt_idx" ON "StockReservation"("supplierId", "status", "expiresAt");
CREATE INDEX "StockReservation_supplierId_customerId_idx" ON "StockReservation"("supplierId", "customerId");
CREATE INDEX "StockReservation_supplierId_orderId_idx" ON "StockReservation"("supplierId", "orderId");
CREATE INDEX "StockReservation_supplierId_enquiryId_idx" ON "StockReservation"("supplierId", "enquiryId");

ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_supplierId_fkey"
FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_inventoryId_supplierId_fkey"
FOREIGN KEY ("inventoryId", "supplierId") REFERENCES "Inventory"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_variantId_supplierId_fkey"
FOREIGN KEY ("variantId", "supplierId") REFERENCES "ProductVariant"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_customerId_supplierId_fkey"
FOREIGN KEY ("customerId", "supplierId") REFERENCES "BakeryCustomer"("id", "supplierId") ON DELETE CASCADE ON UPDATE CASCADE;

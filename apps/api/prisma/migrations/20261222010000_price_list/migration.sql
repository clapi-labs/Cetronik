-- Lista de precios del taller. No se llena aquí: cada negocio recibe la lista inicial (domain/priceList.ts) la primera
-- vez que la abre, y desde ahí la cambia el dueño en el portal.
ALTER TABLE "Tenant" ADD COLUMN "priceListLoaded" BOOLEAN NOT NULL DEFAULT false;
-- CreateTable
CREATE TABLE "PriceItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "depositPct" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PriceItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PriceItem_tenantId_sortOrder_idx" ON "PriceItem"("tenantId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "PriceItem_tenantId_device_service_key" ON "PriceItem"("tenantId", "device", "service");

-- AddForeignKey
ALTER TABLE "PriceItem" ADD CONSTRAINT "PriceItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

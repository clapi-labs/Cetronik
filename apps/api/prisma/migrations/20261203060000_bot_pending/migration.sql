-- La conversación por pasos se reemplaza por acciones pendientes de confirmar.
DROP TABLE "BotSession";

-- CreateTable
CREATE TABLE "BotPending" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "code" TEXT,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BotPending_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BotPending_tenantId_chatId_createdAt_idx" ON "BotPending"("tenantId", "chatId", "createdAt");

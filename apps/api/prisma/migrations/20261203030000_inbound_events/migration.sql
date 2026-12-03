CREATE TABLE "InboundEvent" (
    "id" TEXT NOT NULL,
    "channel" "MessageChannel" NOT NULL,
    "externalId" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InboundEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InboundEvent_channel_externalId_key" ON "InboundEvent"("channel", "externalId");
CREATE INDEX "InboundEvent_receivedAt_idx" ON "InboundEvent"("receivedAt");

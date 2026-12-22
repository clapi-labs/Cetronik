-- Chats como en WhatsApp: archivos, respuestas a un mensaje, reacciones, no leídos y el id del mensaje en WhatsApp.
ALTER TABLE "Conversation" ADD COLUMN "unread" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Message" ADD COLUMN "kind" TEXT,
ADD COLUMN "fileName" TEXT,
ADD COLUMN "externalId" TEXT,
ADD COLUMN "mediaRef" TEXT,
ADD COLUMN "mediaAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "replyToId" TEXT,
ADD COLUMN "reactionIn" TEXT,
ADD COLUMN "reactionOut" TEXT,
ADD COLUMN "reactionOutPending" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Message_externalId_idx" ON "Message"("externalId");
CREATE INDEX "Message_replyToId_idx" ON "Message"("replyToId");
CREATE INDEX "Message_mediaRef_idx" ON "Message"("mediaRef");

ALTER TABLE "Message" ADD CONSTRAINT "Message_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "MessageMedia" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "thumb" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageMedia_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MessageMedia_messageId_key" ON "MessageMedia"("messageId");

ALTER TABLE "MessageMedia" ADD CONSTRAINT "MessageMedia_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

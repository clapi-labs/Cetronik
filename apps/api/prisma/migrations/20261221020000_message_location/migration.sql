-- Ubicación del local enviada desde Chats: WhatsApp la muestra como mapa con nombre y dirección.
ALTER TABLE "Message" ADD COLUMN "location" JSONB;

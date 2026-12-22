-- Telegram sale del proyecto (2026-12-21): sin bot, sin resumen de la mañana y sin avisos por Telegram.
-- Se borran los chats autorizados, las acciones del bot por confirmar y los álbumes. Las fotos que llegaron por el bot
-- se conservan (siguen diciendo source = 'TELEGRAM').

ALTER TABLE "Tenant" DROP COLUMN "telegramChatIds",
DROP COLUMN "lastDigestDay";

DROP TABLE "BotPending";

DROP INDEX "Attachment_groupId_idx";
ALTER TABLE "Attachment" DROP COLUMN "groupId";

-- Los eventos de Telegram ya recibidos solo servían para descartar repetidos. Ningún mensaje se guardó por Telegram.
DELETE FROM "InboundEvent" WHERE "channel" = 'TELEGRAM';
ALTER TYPE "MessageChannel" RENAME TO "MessageChannel_old";
CREATE TYPE "MessageChannel" AS ENUM ('WHATSAPP');
ALTER TABLE "Message" ALTER COLUMN "channel" TYPE "MessageChannel" USING ("channel"::text::"MessageChannel");
ALTER TABLE "InboundEvent" ALTER COLUMN "channel" TYPE "MessageChannel" USING ("channel"::text::"MessageChannel");
DROP TYPE "MessageChannel_old";

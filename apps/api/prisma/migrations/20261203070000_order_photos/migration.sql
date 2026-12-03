-- Las fotos pasan de una URL a guardarse en la base (bytea). Las filas anteriores solo tenían una URL sin contenido.
DELETE FROM "Attachment";
ALTER TABLE "Attachment" DROP COLUMN "url";
ALTER TABLE "Attachment" ADD COLUMN "mimeType" TEXT NOT NULL,
ADD COLUMN "sizeBytes" INTEGER NOT NULL,
ADD COLUMN "sha256" TEXT NOT NULL,
ADD COLUMN "data" BYTEA NOT NULL,
ADD COLUMN "caption" TEXT,
ADD COLUMN "source" TEXT NOT NULL;

CREATE UNIQUE INDEX "Attachment_orderId_sha256_key" ON "Attachment"("orderId", "sha256");
CREATE INDEX "Attachment_orderId_createdAt_idx" ON "Attachment"("orderId", "createdAt");

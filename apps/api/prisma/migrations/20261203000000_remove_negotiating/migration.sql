-- Antes de quitar los valores, cualquier fila que los use vuelve a su equivalente vigente.
UPDATE "Order" SET status='QUOTE_SENT' WHERE status::text='NEGOTIATING';
UPDATE "OrderEvent" SET "fromStatus"='QUOTE_SENT' WHERE "fromStatus"::text='NEGOTIATING';
UPDATE "OrderEvent" SET "toStatus"='QUOTE_SENT' WHERE "toStatus"::text='NEGOTIATING';
UPDATE "Quote" SET status='SENT' WHERE status::text='COUNTERED';

-- El índice parcial depende del tipo: se suelta y se recrea igual al terminar.
DROP INDEX "Order_active_code_key";

-- AlterEnum
BEGIN;
CREATE TYPE "OrderStatus_new" AS ENUM ('RECEIVED', 'QUOTE_SENT', 'IN_REPAIR', 'RETURN_READY', 'READY', 'DELIVERED', 'RECYCLED');
ALTER TABLE "public"."Order" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Order" ALTER COLUMN "status" TYPE "OrderStatus_new" USING ("status"::text::"OrderStatus_new");
ALTER TABLE "OrderEvent" ALTER COLUMN "fromStatus" TYPE "OrderStatus_new" USING ("fromStatus"::text::"OrderStatus_new");
ALTER TABLE "OrderEvent" ALTER COLUMN "toStatus" TYPE "OrderStatus_new" USING ("toStatus"::text::"OrderStatus_new");
ALTER TYPE "OrderStatus" RENAME TO "OrderStatus_old";
ALTER TYPE "OrderStatus_new" RENAME TO "OrderStatus";
DROP TYPE "public"."OrderStatus_old";
ALTER TABLE "Order" ALTER COLUMN "status" SET DEFAULT 'RECEIVED';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "QuoteStatus_new" AS ENUM ('SENT', 'APPROVED', 'REJECTED', 'SUPERSEDED');
ALTER TABLE "public"."Quote" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Quote" ALTER COLUMN "status" TYPE "QuoteStatus_new" USING ("status"::text::"QuoteStatus_new");
ALTER TYPE "QuoteStatus" RENAME TO "QuoteStatus_old";
ALTER TYPE "QuoteStatus_new" RENAME TO "QuoteStatus";
DROP TYPE "public"."QuoteStatus_old";
ALTER TABLE "Quote" ALTER COLUMN "status" SET DEFAULT 'SENT';
COMMIT;

CREATE UNIQUE INDEX "Order_active_code_key"
  ON "Order" ("tenantId", "code")
  WHERE "status" NOT IN ('DELIVERED', 'RECYCLED');

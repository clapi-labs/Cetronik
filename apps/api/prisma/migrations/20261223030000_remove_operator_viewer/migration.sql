-- Se quitan los roles Operador y Solo lectura: quedan Dueño y Desarrollador.
-- Quien tuviera uno de esos roles queda desactivado, para no pasar a ver más de lo que veía.
UPDATE "User" SET "active" = false WHERE "role"::text IN ('OPERATOR', 'VIEWER');
CREATE TYPE "UserRole_new" AS ENUM ('OWNER', 'DEV');
ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "role" TYPE "UserRole_new" USING (CASE WHEN "role"::text = 'DEV' THEN 'DEV' ELSE 'OWNER' END)::"UserRole_new";
DROP TYPE "UserRole";
ALTER TYPE "UserRole_new" RENAME TO "UserRole";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'OWNER';

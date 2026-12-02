-- Urgencia: día límite en que el cliente necesita el equipo.
ALTER TABLE "Order" ADD COLUMN "neededBy" DATE;

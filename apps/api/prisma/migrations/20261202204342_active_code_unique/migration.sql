-- Un código de orden solo puede estar en uso por un equipo activo a la vez
-- (los entregados y reciclados liberan su código).
CREATE UNIQUE INDEX "Order_active_code_key"
  ON "Order" ("tenantId", "code")
  WHERE "status" NOT IN ('DELIVERED', 'RECYCLED');

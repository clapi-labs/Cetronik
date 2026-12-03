-- Índices para las consultas por equipo y por fecha (solo agrega índices; no toca datos).
CREATE INDEX "Order_customerId_idx" ON "Order"("customerId");
CREATE INDEX "Order_tenantId_receivedAt_idx" ON "Order"("tenantId", "receivedAt");
CREATE INDEX "Payment_orderId_idx" ON "Payment"("orderId");
CREATE INDEX "Payment_paidAt_idx" ON "Payment"("paidAt");
CREATE INDEX "OrderEvent_orderId_at_idx" ON "OrderEvent"("orderId", "at");
CREATE INDEX "Message_orderId_idx" ON "Message"("orderId");
CREATE INDEX "Reminder_orderId_kind_idx" ON "Reminder"("orderId", "kind");

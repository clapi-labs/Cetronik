-- Recordatorio diario de «ya está listo para recoger» durante la primera semana.
-- Reemplaza al de 30 días en los equipos nuevos; los que ya tenían el de 30 días lo conservan.
ALTER TYPE "ReminderKind" ADD VALUE 'PICKUP_DAILY' BEFORE 'PICKUP_30D';

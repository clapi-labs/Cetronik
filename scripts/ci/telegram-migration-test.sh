#!/usr/bin/env bash
# Prueba la migración que retira Telegram sobre una base CON datos, como la de producción. Aplicar las migraciones en una
# base vacía no lo cubre: una conversión de tipos o un borrado de más solo se nota cuando hay filas.
#   DATABASE_URL  servidor donde crear la base de prueba (usuario con CREATEDB). La base se crea y se borra aquí.
set -Eeuo pipefail
: "${DATABASE_URL:?Falta DATABASE_URL}"
cd "$(dirname "$0")/../../apps/api/prisma/migrations"

target=20261221030000_remove_telegram
[ -f "$target/migration.sql" ] || { echo "No existe $target" >&2; exit 2; }
scratch="cetronik_telegram_test_$$"
base="${DATABASE_URL%%\?*}"
url="${base%/*}/$scratch"
sql() { psql "$url" -v ON_ERROR_STOP=1 -qAt "$@"; }
cleanup() { psql "$DATABASE_URL" -qAt -c "DROP DATABASE IF EXISTS \"$scratch\"" > /dev/null; }
trap cleanup EXIT
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qAt -c "CREATE DATABASE \"$scratch\""

# 1. La base como estaba antes de retirar Telegram.
for dir in */; do
  [[ "${dir%/}" < "$target" ]] && sql -1 -f "$dir/migration.sql"
done

# 2. Datos con y sin Telegram.
sql -1 <<'SQL'
INSERT INTO "Tenant"(id, name, "telegramChatIds", "lastDigestDay") VALUES ('t', 'Taller', '{111,222}', '2026-12-20');
INSERT INTO "Customer"(id, "tenantId", "fullName", phone) VALUES ('c', 't', 'Cliente', '+573000000000');
INSERT INTO "Order"(id, "tenantId", code, "customerId", "deviceType", fault) VALUES ('o', 't', 'A-01', 'c', 'Lavadora', 'No enciende');
INSERT INTO "Attachment"(id, "orderId", "mimeType", "sizeBytes", sha256, data, source, "groupId") VALUES
  ('f-telegram', 'o', 'image/png', 4, 'a', '\x89504e47', 'TELEGRAM', 'album'),
  ('f-portal', 'o', 'image/png', 4, 'b', '\x89504e48', 'PORTAL', NULL);
INSERT INTO "BotPending"(id, "tenantId", "chatId", "batchId", kind) VALUES ('p', 't', '111', 'b', 'READY');
INSERT INTO "InboundEvent"(id, channel, "externalId") VALUES ('e-telegram', 'TELEGRAM', '1'), ('e-whatsapp', 'WHATSAPP', '1');
INSERT INTO "Conversation"(id, "tenantId", "customerId", phone) VALUES ('v', 't', 'c', '+573000000000');
INSERT INTO "Message"(id, "orderId", "conversationId", channel, direction, body) VALUES ('m', 'o', 'v', 'WHATSAPP', 'OUT', 'Ya está listo');
SQL

# 3. La migración que retira Telegram y las que siguen.
for dir in */; do
  [[ "${dir%/}" < "$target" ]] || sql -1 -f "$dir/migration.sql"
done

# 4. Lo del bot se fue y lo del negocio sigue intacto.
fail=0
expect() { # descripción, esperado, consulta
  local got
  got="$(sql -c "$3")"
  if [ "$got" = "$2" ]; then echo "ok   $1"; else echo "FALLA $1: se esperaba «$2» y dio «$got»"; fail=1; fi
}
expect "las fotos se conservan, también las de Telegram" "f-portal:PORTAL:89504e48,f-telegram:TELEGRAM:89504e47" \
  "SELECT string_agg(id || ':' || source || ':' || encode(data, 'hex'), ',' ORDER BY id) FROM \"Attachment\""
expect "el mensaje de WhatsApp se conserva" "WHATSAPP:Ya está listo" "SELECT channel || ':' || body FROM \"Message\""
expect "solo se borran los eventos de Telegram" "e-whatsapp" "SELECT string_agg(id, ',') FROM \"InboundEvent\""
expect "el negocio, el cliente, el equipo y el chat siguen" "1,1,1,1" \
  "SELECT (SELECT count(*) FROM \"Tenant\") || ',' || (SELECT count(*) FROM \"Customer\") || ',' || (SELECT count(*) FROM \"Order\") || ',' || (SELECT count(*) FROM \"Conversation\")"
expect "WhatsApp es el único canal" "WHATSAPP" "SELECT string_agg(v::text, ',') FROM unnest(enum_range(NULL::\"MessageChannel\")) v"
expect "no quedan tablas ni columnas del bot" "0" \
  "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND (table_name LIKE 'Bot%' OR column_name IN ('telegramChatIds', 'lastDigestDay', 'groupId'))"
exit "$fail"

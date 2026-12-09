#!/usr/bin/env bash
# Prueba de restauración (#17): descifra un respaldo, lo restaura en una base VACÍA y comprueba que las tablas y las
# fotos (Attachment.data) volvieron completas. Un respaldo que nunca se restauró es una suposición, no un respaldo.
#
#   uso:  restore-test.sh <respaldo.dump.enc>
#   ADMIN_DATABASE_URL     servidor donde crear la base de prueba (usuario con CREATEDB; NO la base real)
#   BACKUP_PASSPHRASE_FILE clave de cifrado
#   SOURCE_DATABASE_URL    opcional: base original. Si se da, las cifras de la restauración se comparan con ella
#                          (úsalo cuando el respaldo es de hoy); si no, solo se comprueba que haya datos legibles.
#   KEEP_RESTORED=1        no borra la base de prueba al terminar (para revisarla a mano)
#   TELEGRAM_BOT_TOKEN + ALERT_TELEGRAM_CHAT_ID   opcional: aviso si la prueba falla
set -Eeuo pipefail

file="${1:?Uso: restore-test.sh <respaldo.dump.enc>}"
: "${ADMIN_DATABASE_URL:?Falta ADMIN_DATABASE_URL}"
: "${BACKUP_PASSPHRASE_FILE:?Falta BACKUP_PASSPHRASE_FILE}"
[ -f "$file" ] || { echo "No existe $file" >&2; exit 2; }
[ ! -f "$file.sha256" ] || (cd "$(dirname "$file")" && sha256sum -c "$(basename "$file").sha256") || { echo "El respaldo no coincide con su suma de verificación" >&2; exit 3; }

alert() {
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${ALERT_TELEGRAM_CHAT_ID:-}" ]; then
    curl -fsS --max-time 15 -o /dev/null "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${ALERT_TELEGRAM_CHAT_ID}" --data-urlencode "text=$1" || true
  fi
}
scratch="cetronik_restore_test_$(date -u +%Y%m%d%H%M%S)_$$"
tmp="$(mktemp -d)"
# Misma URL del servidor, otra base de datos (se reemplaza solo el nombre de la base, que va tras el último «/»).
with_db() { local base="${ADMIN_DATABASE_URL%%\?*}" q=""; [[ "$ADMIN_DATABASE_URL" == *\?* ]] && q="?${ADMIN_DATABASE_URL#*\?}"; echo "${base%/*}/$1$q"; }
scratch_url="$(with_db "$scratch")"
cleanup() {
  rm -rf "$tmp"
  [ "${KEEP_RESTORED:-0}" = "1" ] || psql "$ADMIN_DATABASE_URL" -qAt -c "DROP DATABASE IF EXISTS \"$scratch\"" > /dev/null 2>&1 || true
}
on_error() { alert "🔴 Cetronik: la PRUEBA DE RESTAURACIÓN del respaldo falló ($(date -u +%F\ %H:%MZ)). Los respaldos podrían no servir."; }
trap cleanup EXIT
trap on_error ERR

openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass "file:$BACKUP_PASSPHRASE_FILE" -in "$file" -out "$tmp/db.dump"
psql "$ADMIN_DATABASE_URL" -v ON_ERROR_STOP=1 -qAt -c "CREATE DATABASE \"$scratch\""
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$scratch_url" "$tmp/db.dump"

# Resumen comparable de lo que importa: filas por tabla y una huella de las fotos (conteo, bytes y hash de cada una).
summary() {
  psql "$1" -v ON_ERROR_STOP=1 -qAt -F '|' <<'SQL'
SELECT 'Tenant', count(*) FROM "Tenant";
SELECT 'User', count(*) FROM "User";
SELECT 'Customer', count(*) FROM "Customer";
SELECT 'Order', count(*) FROM "Order";
SELECT 'Quote', count(*) FROM "Quote";
SELECT 'Payment', count(*), coalesce(sum(amount), 0) FROM "Payment";
SELECT 'Expense', count(*), coalesce(sum(amount), 0) FROM "Expense";
SELECT 'Reminder', count(*) FROM "Reminder";
SELECT 'Message', count(*) FROM "Message";
SELECT 'Attachment', count(*), coalesce(sum(octet_length(data)), 0), coalesce(md5(string_agg(md5(data), '' ORDER BY id)), '') FROM "Attachment";
SQL
}
summary "$scratch_url" > "$tmp/restored.txt"
echo "Restaurado en la base de prueba «$scratch»:"; sed 's/^/  /' "$tmp/restored.txt"

# Las fotos no pueden volver vacías ni cortadas.
bad="$(psql "$scratch_url" -qAt -c "SELECT count(*) FROM \"Attachment\" WHERE data IS NULL OR octet_length(data) = 0 OR octet_length(data) <> \"sizeBytes\"")"
[ "$bad" = "0" ] || { echo "Hay $bad foto(s) vacías o con un tamaño distinto al guardado" >&2; exit 4; }
[ "$(grep -c '' "$tmp/restored.txt")" -ge 10 ] || { echo "Faltan tablas en la restauración" >&2; exit 5; }

if [ -n "${SOURCE_DATABASE_URL:-}" ]; then
  summary "$SOURCE_DATABASE_URL" > "$tmp/source.txt"
  diff -u "$tmp/source.txt" "$tmp/restored.txt" || { echo "La restauración NO coincide con la base original" >&2; exit 6; }
  echo "La restauración coincide con la base original (tablas y fotos)."
fi
echo "OK: el respaldo se restauró en una base limpia y los datos están completos."

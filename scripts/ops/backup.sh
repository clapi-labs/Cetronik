#!/usr/bin/env bash
# Respaldo cifrado de la base de datos de Cetronik (#17). Pensado para correr una vez al día (cron o systemd timer).
#
#   DATABASE_URL            base a respaldar (usa un usuario de solo lectura: cetronik_readonly)
#   BACKUP_DIR              carpeta donde quedan los respaldos (fuera del disco de la base, idealmente otro volumen)
#   BACKUP_PASSPHRASE_FILE  archivo con la clave de cifrado (permisos 600). Guárdala TAMBIÉN fuera del servidor:
#                           sin ella los respaldos no se pueden abrir.
#   KEEP_DAILY=7 KEEP_WEEKLY=4   retención (diarios y semanales, los domingos)
#   BACKUP_SYNC_CMD         opcional: copia fuera del servidor, p. ej.  rclone copy "$BACKUP_DIR" remoto:cetronik-respaldos
#   BACKUP_PING_URL         opcional: se llama al terminar bien (healthchecks.io o similar). Si el ping no llega a tiempo,
#                           ese servicio avisa: así también se detecta que el respaldo ni siquiera corrió.
#   TELEGRAM_BOT_TOKEN + ALERT_TELEGRAM_CHAT_ID   opcional: aviso inmediato si el respaldo falla
#
# El archivo queda como cetronik-AAAAMMDDTHHMMSSZ.dump.enc (+ .sha256). Para restaurar: scripts/ops/restore-test.sh
set -Eeuo pipefail

: "${DATABASE_URL:?Falta DATABASE_URL}"
: "${BACKUP_DIR:?Falta BACKUP_DIR}"
: "${BACKUP_PASSPHRASE_FILE:?Falta BACKUP_PASSPHRASE_FILE}"
KEEP_DAILY="${KEEP_DAILY:-7}"
KEEP_WEEKLY="${KEEP_WEEKLY:-4}"
[ -s "$BACKUP_PASSPHRASE_FILE" ] || { echo "La clave de cifrado no existe o está vacía: $BACKUP_PASSPHRASE_FILE" >&2; exit 2; }

alert() {
  # Sin datos del negocio: solo qué pasó. El token nunca se imprime.
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${ALERT_TELEGRAM_CHAT_ID:-}" ]; then
    # La URL (con el token) entra por la entrada estándar y no como argumento: así no aparece en `ps`.
    printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$TELEGRAM_BOT_TOKEN" |
      curl -fsS --max-time 15 -o /dev/null -K - \
        --data-urlencode "chat_id=${ALERT_TELEGRAM_CHAT_ID}" --data-urlencode "text=$1" || true
  fi
}
tmp="$(mktemp -d)"
cleanup() { rm -rf "$tmp"; }
on_error() { alert "🔴 Cetronik: el respaldo de la base de datos FALLÓ ($(date -u +%F\ %H:%MZ)). Revisa el log del respaldo."; }
trap cleanup EXIT
trap on_error ERR

umask 077
mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/weekly"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
name="cetronik-$stamp.dump.enc"

# Formato «custom»: comprimido y restaurable por partes. Sin dueños ni permisos: se restaura con cualquier usuario.
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$tmp/db.dump"
# El archivo debe poder leerse antes de darlo por bueno.
pg_restore --list "$tmp/db.dump" > /dev/null
[ "$(stat -c %s "$tmp/db.dump" 2> /dev/null || wc -c < "$tmp/db.dump")" -gt 1024 ] || { echo "El respaldo salió demasiado pequeño" >&2; exit 3; }

openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass "file:$BACKUP_PASSPHRASE_FILE" -in "$tmp/db.dump" -out "$tmp/$name"
# Comprobación: lo cifrado se puede descifrar y es idéntico, byte a byte, al respaldo original.
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass "file:$BACKUP_PASSPHRASE_FILE" -in "$tmp/$name" -out "$tmp/verify.dump"
cmp -s "$tmp/db.dump" "$tmp/verify.dump" || { echo "El respaldo cifrado no coincide con el original" >&2; exit 5; }
rm -f "$tmp/verify.dump" "$tmp/db.dump"

mv "$tmp/$name" "$BACKUP_DIR/daily/$name"
(cd "$BACKUP_DIR/daily" && sha256sum "$name" > "$name.sha256")
# Los domingos se guarda además una copia semanal.
if [ "$(date -u +%u)" = "7" ]; then
  cp "$BACKUP_DIR/daily/$name" "$BACKUP_DIR/daily/$name.sha256" "$BACKUP_DIR/weekly/"
fi

# Retención: se conservan los últimos N de cada tipo.
prune() { # carpeta, cuántos
  { ls -1 "$1"/cetronik-*.dump.enc 2> /dev/null || true; } | sort -r | tail -n +"$(($2 + 1))" | while read -r f; do rm -f "$f" "$f.sha256"; done
}
prune "$BACKUP_DIR/daily" "$KEEP_DAILY"
prune "$BACKUP_DIR/weekly" "$KEEP_WEEKLY"

date -u +%FT%TZ > "$BACKUP_DIR/LAST_OK"
if [ -n "${BACKUP_SYNC_CMD:-}" ]; then
  # Copia fuera del servidor. Si falla, el respaldo local sirve pero el aviso debe llegar.
  bash -c "$BACKUP_SYNC_CMD" || { alert "🟠 Cetronik: el respaldo se hizo pero NO se pudo copiar fuera del servidor."; exit 4; }
fi
[ -z "${BACKUP_PING_URL:-}" ] || curl -fsS --max-time 15 -o /dev/null "$BACKUP_PING_URL" || true
echo "Respaldo listo: $BACKUP_DIR/daily/$name ($(du -h "$BACKUP_DIR/daily/$name" | cut -f1))"

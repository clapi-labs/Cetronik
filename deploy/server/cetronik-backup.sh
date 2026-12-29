#!/usr/bin/env bash
# Respaldo diario cifrado y prueba semanal de restauración en producción (docs/ops/BACKUPS.md, #17).
# El servidor no tiene pg_dump: scripts/ops/backup.sh y restore-test.sh corren dentro de un contenedor postgres:16
# conectado a la red interna de la aplicación. Se instala en /usr/local/sbin/cetronik-backup (deploy/server/setup-backups.sh).
#
#   cetronik-backup backup          respaldo cifrado (lo programa el cron de cada día)
#   cetronik-backup restore-test    restaura el último respaldo en una base desechable y compara con la real (cron semanal)
#
# Configuración en /etc/cetronik/: clave-respaldo (clave de cifrado), pgpass (contraseñas; permisos 600) y,
# opcional, respaldo.env con BACKUP_PING_URL (aviso externo si el respaldo no corre).
set -Eeuo pipefail

APP=/opt/cetronik
DIR=/var/respaldos/cetronik
KEY=/etc/cetronik/clave-respaldo
PGPASS=/etc/cetronik/pgpass
NET=cetronik-prod_internal
IMAGE=postgres:16

[ -s "$KEY" ] && [ -s "$PGPASS" ] || { echo "Faltan $KEY o $PGPASS (deploy/server/setup-backups.sh)" >&2; exit 2; }
[ -f /etc/cetronik/respaldo.env ] && { set -a; . /etc/cetronik/respaldo.env; set +a; }
install -d -m 700 "$DIR"

docker_run() { # variables -e ... y luego «script argumentos»
  docker run --rm --network "$NET" \
    -v "$APP/scripts/ops:/ops:ro" -v "$DIR:/backups" -v "$KEY:/run/clave:ro" -v "$PGPASS:/run/pgpass:ro" \
    -e PGPASSFILE=/run/pgpass -e BACKUP_PASSPHRASE_FILE=/run/clave -e BACKUP_DIR=/backups -e BACKUP_PING_URL="${BACKUP_PING_URL:-}" \
    "$@"
}

case "${1:-}" in
  backup)
    docker_run -e DATABASE_URL='postgresql://cetronik_readonly@db:5432/cetronik?sslmode=require' \
      "$IMAGE" bash /ops/backup.sh
    ;;
  restore-test)
    latest="$(ls -1 "$DIR"/daily/cetronik-*.dump.enc 2> /dev/null | sort -r | head -n1 || true)"
    [ -n "$latest" ] || { echo "No hay respaldos que probar" >&2; exit 3; }
    docker_run -e ADMIN_DATABASE_URL='postgresql://cetronik_owner@db:5432/cetronik?sslmode=require' \
      -e SOURCE_DATABASE_URL='postgresql://cetronik_readonly@db:5432/cetronik?sslmode=require' \
      "$IMAGE" bash /ops/restore-test.sh "/backups/daily/$(basename "$latest")"
    ;;
  *)
    echo "Uso: cetronik-backup backup | restore-test" >&2; exit 64
    ;;
esac

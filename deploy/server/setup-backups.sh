#!/usr/bin/env bash
# Instala los respaldos de producción: comando, clave de cifrado, contraseñas y cron. Se corre como root, UNA vez
# (es idempotente y NO cambia una clave que ya exista):
#   sudo bash deploy/server/setup-backups.sh
# Requisitos: los roles de docs/ops/db-roles.sql ya aplicados, y la contraseña de cetronik_readonly en /etc/cetronik/pgpass
# (el comando de db-roles la deja allí al aplicarse con docs/ops/DEPLOY.md, paso 6, o créala a mano).
set -Eeuo pipefail
[ "$(id -u)" = 0 ] || { echo "Corre esto como root" >&2; exit 1; }
here="$(cd "$(dirname "$0")" && pwd)"

install -d -m 700 /etc/cetronik /var/respaldos/cetronik
install -m 755 -o root -g root "$here/cetronik-backup.sh" /usr/local/sbin/cetronik-backup

if [ ! -s /etc/cetronik/clave-respaldo ]; then
  head -c 32 /dev/urandom | base64 > /etc/cetronik/clave-respaldo
  echo "Se creó la clave de cifrado. GUÁRDALA FUERA DEL SERVIDOR (gestor de contraseñas): sin ella los respaldos no se abren."
fi
chmod 600 /etc/cetronik/clave-respaldo

[ -s /etc/cetronik/pgpass ] || { echo "Falta /etc/cetronik/pgpass con la contraseña de cetronik_readonly" >&2; exit 2; }
# Para la prueba de restauración también hace falta el dueño (cualquier base: crea una desechable).
if ! grep -q ':cetronik_owner:' /etc/cetronik/pgpass; then
  owner_pw="$(sed -n 's/^POSTGRES_PASSWORD=//p' /opt/cetronik/.env.prod)"
  printf 'db:5432:*:cetronik_owner:%s\n' "$owner_pw" >> /etc/cetronik/pgpass
fi
chmod 600 /etc/cetronik/pgpass

# 02:00 hora de Colombia = 07:00 UTC, respaldo diario. Lunes 08:00 UTC, prueba de restauración.
cat > /etc/cron.d/cetronik-respaldos <<'CRON'
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
0 7 * * *  root  cetronik-backup backup >> /var/log/cetronik-respaldo.log 2>&1
0 8 * * 1  root  cetronik-backup restore-test >> /var/log/cetronik-respaldo.log 2>&1
CRON
chmod 644 /etc/cron.d/cetronik-respaldos
echo "Listo. Prueba ahora:  cetronik-backup backup && cetronik-backup restore-test"

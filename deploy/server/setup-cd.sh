#!/usr/bin/env bash
# Prepara el servidor para el despliegue continuo. Se corre UNA vez como root, desde una copia del repositorio:
#   sudo bash deploy/server/setup-cd.sh "ssh-ed25519 AAAA… github-cd"      (la llave PÚBLICA del CD)
# Es idempotente. Crea el usuario «deploy» (sin contraseña, sin sudo), instala el comando forzado y autoriza la llave
# para que solo pueda ejecutarlo. No toca .env.prod más que para darle el dueño correcto.
set -Eeuo pipefail
[ "$(id -u)" = 0 ] || { echo "Corre esto como root" >&2; exit 1; }
pubkey="${1:?Falta la llave pública del CD (entre comillas)}"
[[ "$pubkey" =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ .*)?$ ]] || { echo "La llave debe ser ssh-ed25519" >&2; exit 1; }
here="$(cd "$(dirname "$0")" && pwd)"

id deploy >/dev/null 2>&1 || adduser --disabled-password --gecos "Despliegue continuo (GitHub Actions)" deploy
usermod -aG docker deploy

install -m 755 -o root -g root "$here/cetronik-deploy.sh" /usr/local/sbin/cetronik-deploy

install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
printf 'restrict,command="/usr/local/sbin/cetronik-deploy" %s\n' "$pubkey" > /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys

# El usuario deploy es el dueño de la carpeta de la aplicación y de .env.prod (permisos 600).
chown -R deploy:deploy /opt/cetronik
[ -f /opt/cetronik/.env.prod ] && chmod 600 /opt/cetronik/.env.prod
install -d -m 700 -o deploy -g deploy /var/backups/cetronik
echo "Listo. Huella del servidor para GitHub (DEPLOY_KNOWN_HOSTS):  ssh-keyscan -t ed25519 <dominio>"

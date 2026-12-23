#!/usr/bin/env bash
# Deja el servidor listo para que GitHub publique solo (una vez, como root). También sirve para actualizar cetronik-deploy.
#
#   uso:  install-deploy.sh 'ssh-ed25519 AAAA… github-actions'
#
# Crea el usuario «despliegue», sin contraseña ni terminal: su llave SOLO puede ejecutar cetronik-deploy. Aun así, quien
# tenga esa llave decide qué código corre en producción: vive únicamente en los secretos de GitHub.
set -Eeuo pipefail
key="${1:-}"
[ "$(id -u)" = 0 ] || { echo "Hay que correrlo como root" >&2; exit 2; }
[[ "$key" =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ [A-Za-z0-9@._-]+)?$ ]] || { echo "Uso: install-deploy.sh '<llave pública ssh-ed25519>'" >&2; exit 2; }
for tool in docker flock sudo visudo tar; do command -v "$tool" > /dev/null || { echo "Falta $tool en el servidor" >&2; exit 3; }; done

install -o root -g root -m 755 "$(dirname "$0")/deploy.sh" /usr/local/sbin/cetronik-deploy
id despliegue > /dev/null 2>&1 || useradd --create-home --shell /bin/sh despliegue

rule="$(mktemp)"
echo 'despliegue ALL=(root) NOPASSWD: /usr/local/sbin/cetronik-deploy' > "$rule"
visudo -cqf "$rule"
install -o root -g root -m 440 "$rule" /etc/sudoers.d/cetronik-deploy
rm -f "$rule"

# El archivo es de root: ni siquiera el usuario «despliegue» puede cambiar qué ejecuta su llave.
home="$(getent passwd despliegue | cut -d: -f6)"
install -d -o root -g root -m 755 "$home/.ssh"
printf 'restrict,command="sudo -n /usr/local/sbin/cetronik-deploy \\"$SSH_ORIGINAL_COMMAND\\"" %s\n' "$key" > "$home/.ssh/authorized_keys"
chmod 644 "$home/.ssh/authorized_keys"
echo "Listo: GitHub ya puede publicar en este servidor."

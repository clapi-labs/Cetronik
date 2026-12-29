#!/usr/bin/env bash
# Comando forzado de la llave de despliegue (CD). Se instala UNA vez como root en /usr/local/sbin/cetronik-deploy
# (deploy/server/setup-cd.sh) y lo ejecuta el usuario «deploy». Vive fuera de /opt/cetronik a propósito: el pipeline
# puede enviar archivos de configuración, pero no puede cambiar este script, que es su puerta de entrada.
#
# La llave de GitHub solo puede pedir dos cosas (SSH_ORIGINAL_COMMAND):
#   sync           recibe por stdin un tar.gz con docker-compose.prod.yml, deploy/Caddyfile, scripts/ops y docs/ops/db-roles.sql
#   deploy <tag>   recibe en la primera línea de stdin un token de solo lectura de GHCR; baja las imágenes <tag>,
#                  respalda la base, migra, arranca, comprueba la salud y, si algo falla, vuelve a la versión anterior.
set -Eeuo pipefail

APP=/opt/cetronik
BACKUPS=/var/backups/cetronik
cd "$APP"
compose() { docker compose -f docker-compose.prod.yml --env-file .env.prod "$@"; }

read -r -a req <<< "${SSH_ORIGINAL_COMMAND:-}"
action="${req[0]:-}"

case "$action" in
  sync)
    # Solo estos nombres se extraen; cualquier otro archivo del tar se ignora.
    tar -xz -C "$APP" --no-same-owner --no-same-permissions \
      docker-compose.prod.yml deploy/Caddyfile scripts/ops docs/ops/db-roles.sql
    echo "sync ok"
    ;;

  deploy)
    tag="${req[1]:-}"
    [[ "$tag" =~ ^[0-9a-f]{7,40}$ ]] || { echo "Etiqueta inválida" >&2; exit 2; }
    exec 9>/var/lock/cetronik-deploy.lock
    flock -n 9 || { echo "Ya hay un despliegue en curso" >&2; exit 3; }

    read -r token
    [ -n "$token" ] || { echo "Falta el token de GHCR" >&2; exit 2; }
    printf '%s\n' "$token" | docker login ghcr.io -u cetronik-deploy --password-stdin >/dev/null
    trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT

    previous="$(sed -n 's/^IMAGE_TAG=//p' .env.prod | tail -n1)"
    echo "Versión actual: ${previous:-ninguna} → nueva: $tag"

    echo "== Bajando imágenes"
    IMAGE_TAG="$tag" compose pull api migrate web

    # Respaldo previo a migrar (un volcado simple; NO reemplaza los respaldos programados de docs/ops/BACKUPS.md).
    if compose ps --status running --services 2>/dev/null | grep -qx db; then
      echo "== Respaldo previo"
      umask 077
      mkdir -p "$BACKUPS"
      out="$BACKUPS/previo-${previous:-x}-$(date -u +%Y%m%dT%H%M%SZ).dump"
      compose exec -T db pg_dump -U cetronik_owner -d cetronik --format=custom --no-owner > "$out"
      [ -s "$out" ] || { echo "El respaldo previo quedó vacío: no se despliega" >&2; rm -f "$out"; exit 4; }
      ls -1t "$BACKUPS"/previo-*.dump | tail -n +11 | xargs -r rm -f
    fi

    wait_healthy() {
      for _ in $(seq 1 40); do
        migrate="$(compose ps -a migrate --format '{{.State}} {{.ExitCode}}' 2>/dev/null || true)"
        api="$(compose ps api --format '{{.Health}}' 2>/dev/null || true)"
        web="$(compose ps web --format '{{.Health}}' 2>/dev/null || true)"
        [ "$migrate" = "exited 0" ] && [ "$api" = "healthy" ] && [ "$web" = "healthy" ] && return 0
        sleep 5
      done
      return 1
    }

    echo "== Levantando $tag"
    IMAGE_TAG="$tag" compose up -d --remove-orphans
    if wait_healthy; then
      sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$tag/" .env.prod
      # Limpieza: de las imágenes de Cetronik solo se conservan la nueva y la anterior (para volver atrás).
      docker images --format '{{.Repository}}:{{.Tag}}' | grep -E "^${REGISTRY}/cetronik-" | grep -vE ":(${tag}|${previous:-sin-version-anterior})$" | xargs -r docker rmi >/dev/null 2>&1 || true
      docker image prune -f >/dev/null 2>&1 || true
      echo "Desplegado $tag"
    else
      echo "🔴 $tag no quedó sano. Estado:" >&2
      IMAGE_TAG="$tag" compose ps -a >&2 || true
      IMAGE_TAG="$tag" compose logs --since 5m --tail 40 api migrate >&2 || true
      if [ -n "$previous" ] && [ "$previous" != "$tag" ]; then
        echo "== Volviendo a $previous (si la migración nueva ya se aplicó, el código anterior corre sobre el esquema nuevo; ver docs/ops/DEPLOY.md)" >&2
        IMAGE_TAG="$previous" compose up -d --remove-orphans || true
      fi
      exit 1
    fi
    ;;

  *)
    echo "Comando no permitido" >&2
    exit 126
    ;;
esac

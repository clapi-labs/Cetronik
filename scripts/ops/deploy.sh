#!/usr/bin/env bash
# Publica una versión de Cetronik en ESTE servidor. Lo llama GitHub Actions por SSH (.github/workflows/deploy.yml) cuando
# main pasa el CI; lo instala scripts/ops/install-deploy.sh en /usr/local/sbin/cetronik-deploy. Corre como root.
#
#   uso:  git archive --format=tar.gz <commit> | cetronik-deploy <commit de 40 caracteres>
#
# Orden: compila (la versión actual sigue atendiendo) → respalda la base → migra → cambia los contenedores → comprueba.
# Si algo falla antes de migrar, no se tocó nada. Si falla después, vuelve solo a la versión anterior, salvo que una
# migración nueva haya borrado tablas o columnas: el código viejo no sirve sobre ese esquema y hay que decidir a mano.
set -Eeuo pipefail

sha="${1:-}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "Uso: cetronik-deploy <commit de 40 caracteres> < codigo.tar.gz" >&2; exit 2; }
APP="${CETRONIK_DIR:-/opt/cetronik}"
BACKUPS="${CETRONIK_BACKUPS:-/var/backups/cetronik}"
LOG="${CETRONIK_LOG:-/var/log/cetronik-deploy.log}"
previous="$APP.anterior"
tag="${sha:0:12}"

# Si GitHub se desconecta a mitad de camino, el despliegue termina igual (y queda en el log).
trap '' HUP PIPE
umask 077
touch "$LOG"
exec > >(tee -a --output-error=warn "$LOG") 2>&1
say() { echo "[$(date -u +%H:%M:%S)] $*"; }

[ -f "$APP/.env.prod" ] || { say "No existe $APP/.env.prod"; exit 2; }
exec 9> "$APP.lock"
flock -w 1500 9 || { say "Hay otro despliegue en curso"; exit 3; }

compose() { # carpeta, argumentos…
  local dir="$1"; shift
  env -u IMAGE_TAG docker compose -f "$dir/docker-compose.prod.yml" --env-file "$dir/.env.prod" "$@"
}
healthy() { # carpeta: la API (con la base) responde a través del portal, y Caddy está arriba
  local dir="$1"
  for _ in $(seq 1 45); do
    if compose "$dir" exec -T web node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" < /dev/null > /dev/null 2>&1 \
      && [ -n "$(compose "$dir" ps -q --status running caddy)" ]; then return 0; fi
    sleep 2
  done
  return 1
}

next="$(mktemp -d "$APP.nueva.XXXXXX")"
phase=prepare
destructive=""
backup=""
on_exit() {
  local code=$?
  trap - EXIT
  set +e
  if [ "$code" -ne 0 ]; then
    say "FALLÓ ($phase)."
    if [ "$phase" = prepare ]; then
      say "No se tocó nada: sigue la versión anterior."
    elif [ -n "$destructive" ]; then
      say "NO se vuelve atrás solo: estas migraciones borran datos y el código anterior no funciona sin ellos:"
      echo "$destructive"
      say "Corrige y publica de nuevo, o restaura $backup (docs/ops/DEPLOY.md, «Si un despliegue falla»)."
    elif [ "$phase" = migrate ]; then
      say "Falló la migración: los contenedores no se tocaron y sigue la versión anterior. Respaldo: $backup"
    else
      say "Volviendo a la versión anterior…"
      if [ -d "$previous" ] && [ ! -d "$next" ]; then
        mv "$APP" "$APP.fallida.$$" && mv "$previous" "$APP" && rm -rf "$APP.fallida.$$"
      fi
      # --no-deps: no repite las migraciones ni toca la base.
      compose "$APP" up -d --no-build --no-deps --force-recreate api web caddy < /dev/null
      if healthy "$APP"; then say "La versión anterior está funcionando."; else say "LA VERSIÓN ANTERIOR TAMPOCO RESPONDE: revisar ya."; fi
    fi
  fi
  rm -rf "$next"
  exit "$code"
}
trap on_exit EXIT

say "Publicando $sha"
tar -xzf - --no-same-owner -C "$next"
# umask 077 protege el log y los respaldos; el código debe poder leerlo Caddy dentro de su contenedor.
chmod -R u=rwX,go=rX "$next"
for f in docker-compose.prod.yml deploy/Caddyfile apps/api/prisma/migrations; do [ -e "$next/$f" ] || { say "El paquete no trae $f"; exit 2; }; done
cp -p "$APP/.env.prod" "$next/.env.prod"
old_tag="$(sed -n 's/^IMAGE_TAG=//p' "$APP/.env.prod" | tail -n 1)"
sed -i '/^IMAGE_TAG=/d' "$next/.env.prod"
[ -z "$(tail -c 1 "$next/.env.prod")" ] || echo >> "$next/.env.prod"
echo "IMAGE_TAG=$tag" >> "$next/.env.prod"
compose "$next" config -q
docker run --rm -e SITE_ADDRESS=localhost -v "$next/deploy/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2 caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile < /dev/null > /dev/null 2>&1 \
  || { say "El Caddyfile nuevo no es válido"; exit 4; }

# De a una: el servidor es pequeño y compilar todo a la vez le quitaría memoria al servicio que está atendiendo.
for service in migrate api web; do say "Compilando $service…"; compose "$next" build --quiet "$service" < /dev/null; done

for dir in "$next"/apps/api/prisma/migrations/*/; do
  name="$(basename "$dir")"
  [ -d "$APP/apps/api/prisma/migrations/$name" ] && continue
  say "Migración nueva: $name"
  destructive+="$(grep -HniE 'DROP[[:space:]]+(TABLE|COLUMN|SCHEMA|TYPE)|TRUNCATE|DELETE[[:space:]]+FROM' "$dir/migration.sql" | sed "s#^$next/##" || true)"
done

mkdir -p "$BACKUPS"
backup="$BACKUPS/cetronik-$(date -u +%Y%m%dT%H%M%SZ)-antes-de-$tag.dump"
say "Respaldando la base…"
compose "$APP" exec -T db pg_dump -U cetronik_owner -d cetronik --format=custom --no-owner --no-privileges < /dev/null > "$backup"
compose "$APP" exec -T db pg_restore --list < "$backup" > /dev/null
say "Respaldo: $backup ($(du -h "$backup" | cut -f1))"
# Los datos de un cliente anonimizado deben salir de los respaldos en ≤ 4 semanas (docs/PRIVACIDAD.md).
find "$BACKUPS" -maxdepth 1 -name 'cetronik-*-antes-de-*.dump' -mtime +27 -delete

phase=migrate
say "Aplicando migraciones…"
compose "$next" run --rm --no-deps -T migrate < /dev/null

phase=switch
caddy_changed=0
cmp -s "$APP/deploy/Caddyfile" "$next/deploy/Caddyfile" || caddy_changed=1
rm -rf "$previous"
mv "$APP" "$previous"
mv "$next" "$APP"
say "Cambiando a la versión nueva…"
compose "$APP" up -d --no-build < /dev/null
[ "$caddy_changed" = 0 ] || compose "$APP" up -d --no-build --no-deps --force-recreate caddy < /dev/null
healthy "$APP" || { say "La versión nueva no responde"; compose "$APP" logs --tail 40 api web < /dev/null; exit 5; }

phase=finished
# Quedan la versión actual y la anterior; las demás imágenes de Cetronik se borran.
docker images --format '{{.Repository}}:{{.Tag}}' | { grep -E '^cetronik-(api|web|migrate):' || true; } | while read -r image; do
  case "${image#*:}" in "$tag" | "$old_tag") ;; *) docker image rm "$image" < /dev/null > /dev/null 2>&1 || true ;; esac
done
docker builder prune -f --filter until=168h > /dev/null 2>&1 || true
say "LISTO: $sha está en producción."

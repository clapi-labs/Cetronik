# Despliegue a producción (#18)

Un solo servidor con Docker y Docker Compose. El stack completo (base con TLS, migraciones, API, portal y Caddy) se probó levantándolo, iniciando sesión, exportando un PDF y verificando que los logs no llevan datos personales. **No se pudo probar** sin un dominio público y los tokens reales: el certificado HTTPS automático, el registro del webhook de WhatsApp (paso 7) ni la aplicación de `db-roles.sql` en este stack (paso 6): revísalos en el entorno de pruebas antes de usarlos en el real.

```
Internet ──443──▶ Caddy ──┬── /webhooks/*  ──▶ api:4010   (red interna)
                          └── todo lo demás ──▶ web:3000 ──/api/*──▶ api:4010
                                                                         │
                                                              db:5432 (red interna, TLS)
```

**Solo Caddy publica puertos** (80 y 443). La base y la API no tienen puerto publicado; de la API solo se reenvía `/webhooks/*`, que se autentica con firma o secret token. La API y el portal corren como usuario sin privilegios y todos los servicios tienen comprobación de salud.

## Qué hay en el repositorio

| Archivo | Para qué |
|---|---|
| `apps/api/Dockerfile` | Dos destinos: `api` (el servicio, solo dependencias de producción) y `migrate` (aplica `prisma migrate deploy` y termina) |
| `apps/web/Dockerfile` | El portal (Next.js en modo `standalone`). `API_URL` se fija al compilar |
| `docker-compose.prod.yml` | db + migrate + api + web + caddy, con red interna, TLS hacia la base y espera ordenada (la API no arranca si la migración falla) |
| `deploy/Caddyfile` | HTTPS automático, enrutamiento y logs sin consulta ni cookies |
| `scripts/ops/` | Respaldos y prueba de restauración (`docs/ops/BACKUPS.md`), y publicación (`deploy.sh`, `install-deploy.sh`) |
| `.github/workflows/deploy.yml` | Publica `main` en el servidor cuando su CI queda en verde |

## Primer despliegue

1. **Servidor**: Linux con Docker 24+ y Compose v2, puertos 80 y 443 abiertos y **nada más** (firewall). Un dominio (p. ej. `app.…`) apuntando a su IP.
2. **Código**: `git clone … /opt/cetronik && cd /opt/cetronik` (la rama o etiqueta que se vaya a publicar).
3. **Variables**: crea `.env.prod` (permisos `600`, **nunca en el repositorio**; los valores salen del gestor de secretos, ver `docs/SECURITY_CONTROLS.md` §1):

   ```bash
   POSTGRES_PASSWORD=…                 # 24+ caracteres aleatorios
   DATABASE_URL_OWNER=postgresql://cetronik_owner:<POSTGRES_PASSWORD>@db:5432/cetronik?sslmode=require   # solo para migrar
   DATABASE_URL=postgresql://cetronik_owner:<POSTGRES_PASSWORD>@db:5432/cetronik?sslmode=require         # ver paso 6: pasa a cetronik_app
   SESSION_SECRET=…                    # node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   SITE_ADDRESS=app.tu-dominio.co      # Caddy saca y renueva el certificado HTTPS solo
   # WHATSAPP_APP_SECRET= WHATSAPP_VERIFY_TOKEN= WHATSAPP_ACCESS_TOKEN=   # cuando se conecte WhatsApp (issues #3-#5)
   IMAGE_TAG=2026-12-08                # etiqueta de las imágenes (ver «Actualizar»)
   ```

   La API se niega a arrancar si la contraseña de la base es la de desarrollo, tiene menos de 16 caracteres o la conexión no usa TLS (`apps/api/src/config.ts`).
4. **Levantar**: `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build`. Compose crea la base (con TLS), corre las migraciones y recién entonces arranca la API, el portal y Caddy.
5. **Usuario del negocio** (una vez). La clave se escribe sin que se vea y no queda en el historial de la terminal;
   `-e CETRONIK_PASSWORD` sin valor la pasa por nombre, así tampoco aparece en `ps`:
   ```bash
   read -rsp 'Clave del usuario del negocio: ' CETRONIK_PASSWORD; echo; export CETRONIK_PASSWORD
   docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T -e CETRONIK_PASSWORD api node dist/seed.js
   unset CETRONIK_PASSWORD
   ```
6. **Permisos mínimos en la base** (#9). Las tres claves, igual que arriba, por variables y no en el comando:
   ```bash
   read -rsp 'Clave de cetronik_owner: ' CETRONIK_OWNER_PW; echo
   read -rsp 'Clave de cetronik_app: ' CETRONIK_APP_PW; echo
   read -rsp 'Clave de cetronik_readonly: ' CETRONIK_RO_PW; echo
   export CETRONIK_OWNER_PW CETRONIK_APP_PW CETRONIK_RO_PW
   docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T \
     -e CETRONIK_OWNER_PW -e CETRONIK_APP_PW -e CETRONIK_RO_PW \
     db psql -U cetronik_owner -d cetronik -f - < docs/ops/db-roles.sql
   unset CETRONIK_OWNER_PW CETRONIK_APP_PW CETRONIK_RO_PW
   ```
   El script se detiene sin tocar nada si falta una clave o tiene menos de 16 caracteres. Después cambia `DATABASE_URL`
   en `.env.prod` por `postgresql://cetronik_app:<clave de cetronik_app>@db:5432/cetronik?sslmode=require` y reinicia
   la API: deja de tener permisos de DDL. (Probado en un Postgres 16 limpio: las claves, incluso con comillas, sirven
   para entrar por la red, y `cetronik_app` no puede crear tablas.)
7. **Webhook de WhatsApp** (una vez desplegado y con HTTPS funcionando): se registra en el panel de Meta con la URL `https://…/webhooks/whatsapp` y el token de verificación (issues #3-#5). Telegram ya no se usa (2026-12-21): no hay bot que registrar.
8. **Respaldos y monitoreo**: `docs/ops/BACKUPS.md` y `docs/ops/MONITOREO.md`. **No se considera en producción hasta que haya un respaldo restaurado con éxito.**

## Entorno de pruebas (separado del real)

El mismo archivo con otro nombre de proyecto levanta contenedores, red y **volúmenes distintos**:

```bash
docker compose -p cetronik-pruebas -f docker-compose.prod.yml --env-file .env.pruebas up -d --build
```

`.env.pruebas` lleva **otras** contraseñas, otro `SESSION_SECRET`, otro dominio (`pruebas.tu-dominio.co`) y, cuando haya WhatsApp, otro número de prueba (nunca el real). En el mismo servidor, publica los puertos en otro lado o usa otro servidor; nunca reutilices la base ni los tokens reales.

## Publicación automática: main es producción

Unir algo a `main` lo publica en `https://cetronik.clapi.solutions`, sin pasos a mano:

1. El push a `main` corre el **CI**. Si falla, no se publica nada.
2. Con el CI en verde arranca `.github/workflows/deploy.yml`, que comprueba que esa sea la última versión de `main` y le manda el código al servidor por SSH.
3. En el servidor, `cetronik-deploy` (`scripts/ops/deploy.sh`) compila las imágenes mientras la versión actual sigue atendiendo, **respalda la base**, aplica las migraciones, cambia los contenedores (unos segundos de corte) y comprueba que respondan.
4. GitHub comprueba el sitio público. Si algo falla, el workflow queda en rojo y GitHub avisa por correo.

Para volver a publicar la última versión de `main`: *Actions → Publicar en producción → Run workflow*. El detalle de cada despliegue queda en el servidor, en `/var/log/cetronik-deploy.log`.

**Ojo:** las migraciones que borran datos también se aplican solas al unir a `main`. La etiqueta `migracion-destructiva-ok` en el PR es la última oportunidad de frenarlas.

### Activarla (una vez)

1. En tu PC, crea una llave solo para esto: `ssh-keygen -t ed25519 -N '' -C github-actions -f cetronik-deploy-key`.
2. En el servidor, **como root**, con `scripts/ops/deploy.sh` e `install-deploy.sh` en la misma carpeta: `bash install-deploy.sh '<contenido de cetronik-deploy-key.pub>'`. Crea el usuario `despliegue`, cuya llave solo puede ejecutar `cetronik-deploy`.
3. En la carpeta del repositorio: `gh secret set DEPLOY_SSH_KEY < cetronik-deploy-key`. Después borra los dos archivos de tu PC.

El puerto 22 debe aceptar conexiones desde GitHub, cuyas IP cambian. Para retirar el acceso: `userdel -r despliegue && rm /etc/sudoers.d/cetronik-deploy`. `cetronik-deploy` no se actualiza solo: si cambia `deploy.sh`, repite el paso 2.

### Si un despliegue falla

- **Al compilar, respaldar o migrar:** los contenedores no se tocan y sigue la versión anterior.
  Si lo que falló fue una **migración**, Prisma la deja marcada y bloquea las siguientes (error `P3009`). Tras revisar qué alcanzó a hacer: `cd /opt/cetronik && docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm --no-deps migrate npx prisma migrate resolve --rolled-back <migración>`, y se une la corrección.
- **Al arrancar la versión nueva:** vuelve sola a la anterior (`/opt/cetronik.anterior` y sus imágenes).
- **Si además una migración nueva borró tablas o columnas:** no vuelve sola, porque el código anterior no funciona sin ellas. Lo normal es corregir y unir de nuevo; si no se puede esperar, restaura el respaldo que indica el log (`/var/backups/cetronik/`, sin cifrar, solo root):
  ```bash
  mv /opt/cetronik /opt/cetronik.fallida && mv /opt/cetronik.anterior /opt/cetronik && cd /opt/cetronik
  C="docker compose -f docker-compose.prod.yml --env-file .env.prod"
  $C stop api web
  $C exec -T db pg_restore -U cetronik_owner -d cetronik --clean --if-exists --no-owner --exit-on-error < /var/backups/cetronik/<respaldo>.dump
  $C up -d --no-build
  ```
  Se pierde lo ocurrido desde ese respaldo. Si la base usa `cetronik_app` (paso 6), vuelve a aplicar `db-roles.sql`.

Estos respaldos están en el mismo servidor y se borran a los 28 días: **no reemplazan** los diarios de `docs/ops/BACKUPS.md`.

## Actualizar a mano (si GitHub no está disponible)

```bash
# Desde un PC con el repositorio y acceso de root al servidor. Hace lo mismo que GitHub: respaldo, migraciones y comprobación.
sha=$(git rev-parse origin/main)
git archive --format=tar.gz "$sha" | ssh root@<servidor> cetronik-deploy "$sha"
```

El servicio `migrate` aplica `prisma migrate deploy` (solo migraciones nuevas, nunca borra la base). La API nueva no arranca si falla. Las migraciones son **solo hacia adelante**, y el CI bloquea las que borran datos salvo con la etiqueta `migracion-destructiva-ok`.

## Volver a la versión anterior (en minutos)

1. Lo normal: revierte el cambio en `main` (`git revert`, por PR) y se publica solo. Con urgencia, en el servidor y como root: `mv /opt/cetronik /opt/cetronik.fallida && mv /opt/cetronik.anterior /opt/cetronik && cd /opt/cetronik && docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --no-build` (sus imágenes siguen en el servidor).
2. **Si la versión nueva aplicó una migración**, el código anterior corre sobre el esquema nuevo. Esto funciona si la migración solo **agregó** columnas o tablas (el caso normal: así se escriben aquí). Si la migración cambió o quitó algo, el camino seguro es restaurar el respaldo hecho antes de actualizar (`docs/ops/BACKUPS.md`, «Recuperación real»): se pierde lo ocurrido desde ese respaldo.

## Operación del día a día

| Tarea | Comando (con `-f docker-compose.prod.yml --env-file .env.prod`) |
|---|---|
| Estado | `docker compose … ps` |
| Logs | `docker compose … logs -f --since 1h api` (también `web`, `caddy`, `db`) |
| Reiniciar la API | `docker compose … restart api` |
| Apagar todo (los datos se conservan en el volumen) | `docker compose … stop` |
| Cambiar la contraseña del dueño | desde el portal (*Cuenta*), o `exec -e CETRONIK_PASSWORD=… api node dist/seed.js --reset-password` |
| Rotar un secreto | `docs/SECURITY_CONTROLS.md` §1; luego `up -d` para recrear los contenedores con el valor nuevo |

## Pendiente que no se puede hacer desde el código

- Elegir el servidor y registrar el dominio; abrir solo 80/443 en el firewall.
- Cargar los secretos reales y registrar el webhook de WhatsApp en Meta (#3, #4, #5).
- Programar el cron de respaldos y de la prueba de restauración (`docs/ops/BACKUPS.md`) y dar de alta el monitor externo (`docs/ops/MONITOREO.md`).

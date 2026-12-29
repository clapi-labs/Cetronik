# Traspaso: estado de producción y qué sigue (29 de diciembre de 2026)

Para quien continúe el trabajo (persona o agente). Dice **qué está hecho y verificado, qué falta y qué no se debe hacer**.
Guías: `docs/ops/CD.md` (despliegue continuo), `docs/ops/DEPLOY.md` (manual), `docs/ops/BACKUPS.md` (respaldos), `docs/ops/MONITOREO.md`.

> Este repositorio es **público**: aquí no van la IP del servidor, identificadores de cuentas externas ni teléfonos. Quien
> continúe los pide a la dueña de la cuenta por un canal privado.

## 1. Estado

| Pieza | Estado | Verificado |
|---|---|---|
| Servidor (Hetzner, uno solo, sin staging) con Docker Compose y Caddy | Funcionando; HTTPS automático | Sí |
| CI (`ci.yml`) y CD (`cd.yml`) | Un push a `main` con CI verde se construye (GHCR) y se despliega solo | Sí, en producción |
| Versión en producción | La de `main`; `docker ps` muestra la etiqueta (7 primeros del commit) | Sí |
| Telegram | Retirado del código y del servidor (webhook borrado, variables quitadas) | Sí |
| WhatsApp | **Modo manual** (`WHATSAPP_MODE=manual`, el normal): el sistema prepara el aviso y una persona lo envía con «Por enviar» desde WhatsApp Business. No se usa la API de Meta | Sí |
| Variables de la API de WhatsApp en el servidor | **Quitadas**: `/webhooks/whatsapp` responde 404 | Sí |
| Roles mínimos de la base | Aplicados: la API usa `cetronik_app` (sin DDL ni `TRUNCATE`); `cetronik_readonly` para los respaldos | Sí |
| Respaldos cifrados diarios y prueba de restauración semanal | Instalados (`cetronik-backup` y cron); el primer respaldo se restauró en una base limpia con cifras iguales | Sí |
| Limpieza de imágenes de Docker en cada despliegue | Solo se conservan la versión nueva y la anterior | Se comprueba en el siguiente despliegue |
| Datos reales del negocio | **No hay todavía** | — |

Flujo de trabajo: se desarrolla en `dev` y se une a `main` con un pull request; el CI corre sobre ese PR y de nuevo al unir.

## 2. Qué falta, en orden de importancia

### Solo la dueña de la cuenta puede hacerlo
1. **Guardar la clave de cifrado de los respaldos fuera del servidor** (gestor de contraseñas). Está en `/etc/cetronik/clave-respaldo`. Sin ella los respaldos no se abren, y si solo existe en el servidor y este se pierde, se pierde todo.
2. **Copia de los respaldos fuera del servidor.** Hoy viven en el mismo disco. Opciones: respaldos de Hetzner del servidor (+20 % del precio; `backups = true` en OpenTofu) y/o un Storage Box o bucket con `BACKUP_SYNC_CMD` en `/etc/cetronik/respaldo.env`. Más un aviso externo (`BACKUP_PING_URL`) para saber si el respaldo no corrió.
3. **Respaldar el estado de OpenTofu** (`terraform.tfstate`): solo está en el equipo de quien creó el servidor.
4. **Meta:** la app y las plantillas de prueba ya no se usan. Revocar el token del usuario del sistema, borrar la app de pruebas y desvincular su número de prueba desde el panel. **No tocar el número real «Express Cali»: es de otro proyecto (Dispatch).**
5. **Telegram:** revocar el token del bot en BotFather.
6. **Historial público:** el commit `869cea2` (hoy ya corregido en el árbol) dejó en el historial la IP del servidor, el ID de la app de Meta y dos teléfonos. No son credenciales, pero uno es un número personal. Decidir si se acepta o se limpia el historial (implica reescribirlo y avisar a todos).

### Código y repositorio
7. **Retirar del código el modo `api` de WhatsApp** (envío por Meta, Chats, webhook, medios): ya no se usa. Va en un PR aparte, coordinado con quien trabaja en `dev`, porque toca mucho código y las tablas asociadas se quitan después con una migración revisada.
8. **Dependabot:** hay PRs de saltos mayores (TypeScript 7, Prisma 7, tipos de Node) que se revisan de uno en uno. Valorar pasar a actualizaciones mensuales y agrupadas (cada PR consume minutos de CI).
9. **Ramas viejas** de ViejoPipe (2 de diciembre) con commits sin fusionar: decidir si se aprovechan o se borran.
10. **Decisiones del negocio** que el repositorio público deja a la vista: la lista de precios real, el nombre del cliente en los documentos y la licencia.

## 3. Cómo verificar el servidor

Acceso: un usuario por persona (llave SSH propia, grupo `docker`, sin `sudo`). El CD entra con el usuario `deploy`, cuya llave solo puede ejecutar `/usr/local/sbin/cetronik-deploy`.

Solo lectura, en `/opt/cetronik`:
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod ps         # api, web, db «healthy»; caddy «Up»
docker compose -f docker-compose.prod.yml --env-file .env.prod logs --since 15m api
docker ps --format '{{.Names}}  {{.Image}}'                               # la etiqueta de cada imagen es el commit desplegado
curl -s -o /dev/null -w '%{http_code}\n' https://cetronik.clapi.solutions/login   # 200
```
`/opt/cetronik/.env.prod` (permiso 600, dueño `deploy`) **no se lee ni se imprime**: contiene los secretos. Los cambios en producción se hacen **por el CD o con confirmación de la dueña**, no a mano.

Respaldos (como root): `cetronik-backup backup`, `cetronik-backup restore-test`; registro en `/var/log/cetronik-respaldo.log`.

**Volver a una versión anterior:** *Actions → CD → Run workflow* con el commit de `main` deseado. La vuelta atrás no deshace migraciones: si hace falta, se restaura el volcado previo (`/var/backups/cetronik`) o un respaldo.

## 4. Lo que NO debes hacer

- Pegar tokens, llaves o contraseñas en chats, issues, PRs o commits.
- Hacer push directo a `main` o saltarse el CI.
- Usar el proyecto Hetzner de Dispatch ni la cuenta real de WhatsApp «Express Cali».
- Cambiar `deploy/server/cetronik-deploy.sh` sin reinstalarlo como root en el servidor: es la puerta de producción.
- Agregar atribución a IA en commits o PRs (el CI la rechaza).
- Dar `sudo` a quien solo despliega.

## 5. Mapa rápido

| Qué | Dónde |
|---|---|
| Workflows | `.github/workflows/ci.yml`, `.github/workflows/cd.yml` |
| Scripts del servidor | `deploy/server/` (`cetronik-deploy.sh`, `setup-cd.sh`, `cetronik-backup.sh`, `setup-backups.sh`) |
| Compose y Caddy | `docker-compose.prod.yml`, `deploy/Caddyfile` |
| Roles de la base | `docs/ops/db-roles.sql` |
| Textos al cliente | `apps/api/src/messages/templates.ts` |
| Cola «Por enviar» | `apps/api/src/services/outbox.ts`, `apps/api/src/routes/outbox.ts` |

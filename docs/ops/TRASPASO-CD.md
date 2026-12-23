# Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)

Documento para quien continúe el trabajo (persona o agente). Dice **qué quedó hecho, qué se verificó, qué no, y qué hay que hacer**.
Léelo completo antes de tocar nada. La guía de operación del CD está en `docs/ops/CD.md`; el despliegue manual, en `docs/ops/DEPLOY.md`.

> **Este repositorio es (o será) público.** Por eso aquí no van la IP, los identificadores de Meta (app, cuenta, número) ni teléfonos. Quien continúe los pide a la dueña de la cuenta por un canal privado; el *Phone number ID* y los demás salen también del panel de Meta (*WhatsApp → API Setup*).

> **Actualización (23/12):** el repositorio ya es público, el CI quedó en cuatro trabajos y los cambios van por un pull request de `dev` a `main`. Lo que este documento dice sobre facturación y sobre unir el PR #46 ya no aplica.

## 0. Resumen en cinco líneas

1. **Producción existe y funciona** en https://cetronik.clapi.solutions (Hetzner CX23, Docker Compose + Caddy). Corre una versión **vieja** (`e2c0e42`, 11 de diciembre), sin datos reales.
2. **El CD está escrito, el servidor está preparado y los secretos de GitHub están cargados**, pero **nunca ha corrido**: está en el PR #46 sin unir.
3. **El CI del PR #46 no pudo ejecutarse**: GitHub no inicia ningún trabajo por un problema de **facturación de la organización** (pagos fallidos o límite de gasto en 0). No es un error del código.
4. **WhatsApp**: recepción y plantillas listas; **el envío no está programado** (falta el código).
5. **No hay respaldos programados** ni roles mínimos en la base. No es producción real hasta resolverlo.

## 1. Estado de cada pieza

| Pieza | Estado | Verificado |
|---|---|---|
| Servidor Hetzner (proyecto Hetzner `cetronik`, IP fija; se obtiene con `dig +short cetronik.clapi.solutions`) | Funcionando, 4 contenedores sanos | Sí |
| HTTPS (Caddy, dominio `cetronik.clapi.solutions`) | Funcionando | Sí |
| CI solo hacia `main` (`ci.yml`) | Escrito | `actionlint` local; **no corrió en GitHub** |
| CD (`cd.yml`) | Escrito | `actionlint` local; **nunca corrió** |
| Usuario `deploy` + comando forzado en el servidor | Instalado | Sí: su llave no abre shell ni ejecuta comandos ajenos |
| Secretos de GitHub `DEPLOY_HOST`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` | Cargados (repositorio) | Sí (existen); la huella del host se comparó con la real |
| Imágenes en GHCR | **No existen aún** | — |
| Primer despliegue real | **Pendiente** | — |
| WhatsApp: webhook, token, plantillas | Hecho en la cuenta **de pruebas** de Meta | Sí (11 plantillas aprobadas; mensajes aceptados por Meta) |
| WhatsApp: recibir en la API | En `main` | Llegan eventos con firma válida; el servidor viejo los descartaba |
| WhatsApp: **enviar** desde la API | **No existe** | Los avisos quedan `QUEUED` y nadie los manda |
| Telegram | Retirado del proyecto | Webhook borrado, variables quitadas del `.env.prod` |
| Respaldos programados (#17) | **No hay** | — |
| Roles mínimos de la base (`docs/ops/db-roles.sql`) | **No aplicados** (la API usa `cetronik_owner`) | — |

## 2. Cómo funciona el CD (para entenderlo, no para rehacerlo)

`push a main` → CI (`ci.yml`) → si termina en verde → `cd.yml`: construye `api`, `migrate` y `web`, las publica en `ghcr.io/clapi-labs/cetronik-*:<7 primeros del commit>`, envía por SSH `docker-compose.prod.yml`, `deploy/Caddyfile`, `scripts/ops` y `docs/ops/db-roles.sql`, y ejecuta en el servidor `deploy <etiqueta>`: volcado previo de la base → baja imágenes → migra → arranca → espera salud → si falla, vuelve a la versión anterior. Al final, `curl` externo a `/login`.

Decisiones que **no hay que deshacer** sin hablarlo:
- **La llave del CD solo ejecuta `/usr/local/sbin/cetronik-deploy`** (`restrict,command=…`). Ese script es de `root`, vive fuera de `/opt/cetronik` y el pipeline no puede modificarlo. El código fuente está en `deploy/server/cetronik-deploy.sh`; **cambiarlo exige reinstalarlo como root en el servidor** (`deploy/server/setup-cd.sh`).
- **Los secretos de la aplicación (`/opt/cetronik/.env.prod`) no pasan por GitHub.** Solo GitHub guarda la llave de despliegue, el dominio y la huella del servidor.
- **No se usan entornos de GitHub** (no existen en repos privados del plan gratuito): los secretos son del repositorio.
- **El repositorio es público** (desde el 23/12): Actions no cobra minutos. No subir IP, identificadores ni teléfonos.
- El CD solo despliega commits de `main` con CI verde. **Nadie hace push directo a `main`**, todo por pull request.

## 3. Qué hacer, en orden

### Lo que necesita a la persona dueña de la cuenta (no se puede delegar)
1. **Arreglar la facturación de la organización** `clapi-labs` (*Settings → Billing and plans*): pago fallido o límite de gasto. Recomendado: método de pago válido y un límite pequeño (p. ej. 10 USD/mes). Sin esto **ningún** workflow arranca.
2. **Revocar el token del bot `@cetronik_taller_bot` en BotFather** (el bot ya no se usa).
3. Todo lo que implique **credenciales de Hetzner, Meta o el token de usuario del sistema** lo gestiona esa persona. No se pegan en chats ni en el repositorio.

### Lo que puede hacer quien continúe
1. **Volver a correr el CI del PR #46** cuando la facturación esté arreglada (*Re-run all jobs*). Si algún chequeo falla por el código, corregirlo en la misma rama `ci/cd-main`. El CI rechaza commits con atribución a IA (`Co-Authored-By`, «Generated with…», 🤖): no los incluyas.
2. **Unir el PR #46 a `main`** (cuando el CI esté verde y la dueña de la cuenta lo apruebe). Al unirlo ocurre el **primer despliegue real**. Antes, avisar: sube producción de `e2c0e42` a la versión actual y aplica la migración `remove_telegram` (borra datos del bot; no hay datos reales; el script hace un volcado previo en `/var/backups/cetronik`).
3. **Seguir ese primer despliegue** (*Actions → CD*) y comprobar en el servidor (§4). Puntos donde puede fallar:
   - **GHCR**: que el `GITHUB_TOKEN` del pipeline pueda bajar las imágenes. Se enlazaron al repositorio con la etiqueta `org.opencontainers.image.source`. Si dice `denied`/`unauthorized`, revisar en *Packages → cada imagen → Package settings → Manage Actions access* que el repositorio tenga acceso de lectura.
   - **La migración** `remove_telegram`.
   - **Variables nuevas** que pida el compose y no estén en `.env.prod` (se agregan a mano en el servidor **antes** de unir).
4. **Reducir el consumo de minutos** (estimado: 25–40 min por corrida del CI; el 22/12 hubo 16 corridas, casi todas de Dependabot):
   - `.github/dependabot.yml`: pasar a mensual y agrupar actualizaciones.
   - Revisar si el e2e y la matriz de Node 24 deben correr en cada PR o solo en `main`.
5. **Limpiar imágenes viejas de GHCR** (plan gratuito: 500 MB). Conservar las últimas 5–10 (una acción programada o regla de retención).
6. **Respaldos programados** (#17): `scripts/ops/backup.sh` + `docs/ops/BACKUPS.md`, con una **restauración probada**. Sin eso no se considera producción.
7. **Roles mínimos de la base** (`docs/ops/db-roles.sql`, paso 6 de `docs/ops/DEPLOY.md`): la API deja de tener permisos de DDL.
8. **Envío por WhatsApp** (el trabajo de código principal; ver §5).
9. **Opcional:** mover el código de OpenTofu del servidor a este repositorio (hoy está en el equipo de la dueña, `~/infra/cetronik`, con el estado local `terraform.tfstate`: **hay que respaldarlo fuera de la máquina**). Ver issue #32.

## 4. Cómo verificar el servidor

Acceso: usuario `felipe` (llave de quien lo recibió; grupo `docker`, sin `sudo`). Alias sugerido en `~/.ssh/config`:
```
Host cetronik-prod
    HostName cetronik.clapi.solutions
    User felipe
    IdentityFile ~/.ssh/cetronik_prod
```
Solo lectura, en `/opt/cetronik`:
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod ps        # api, web, db «healthy»; caddy «Up»; migrate «Exited (0)»
docker compose -f docker-compose.prod.yml --env-file .env.prod logs --since 15m api
docker ps --format '{{.Names}}  {{.Image}}'                               # la etiqueta de cada imagen es el commit desplegado
curl -s -o /dev/null -w '%{http_code}\n' https://cetronik.clapi.solutions/login   # 200
```
`/opt/cetronik/.env.prod` pertenece a `deploy` (permiso 600): **no se lee ni se imprime** (contiene los secretos). Los cambios en producción (desplegar, reiniciar, migrar) se hacen **por el CD o con confirmación de la dueña**, no a mano.

**Volver a una versión anterior:** *Actions → CD → Run workflow* con el commit de `main` deseado. La vuelta atrás **no deshace migraciones**; si hace falta, restaurar el volcado previo de `/var/backups/cetronik`.

## 5. WhatsApp: qué existe y qué falta

Existe (todo en la **cuenta de pruebas** de Meta, app *Cetronik* del portafolio *Clapi Labs*, en modo desarrollo):
- Webhook `https://cetronik.clapi.solutions/webhooks/whatsapp` verificado; la cuenta de pruebas está suscrita.
- Variables ya cargadas en el servidor: `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`. `Tenant.whatsappNumberId` está asignado.
- 11 plantillas `cetronik_*` **aprobadas** (UTILITY, idioma `es`): `recepcion`, `cotizacion`, `cotizacion_actualizada`, `recordatorio_cotizacion`, `devolucion_rechazada`, `devolucion_sin_reparacion`, `listo_para_recoger`, `listo_con_saldo`, `entrega`, `recogida_30_dias`, `ultimo_aviso_60_dias`. Las variables van en orden: `{{1}}` nombre, `{{2}}` equipo, `{{3}}` código y `{{4}}` monto o motivo donde aplica. Las de cotización tienen botones *Aprobar* y *Rechazar*. Los textos salen de `apps/api/src/messages/templates.ts`.
- Recepción en la API (`receiveWhatsApp`, `receiveWhatsAppStatus`).

Falta (código):
1. **Worker de envío**: tomar los `Message` en `QUEUED` cuyo `scheduledAt` ya venció, enviarlos con la plantilla que corresponda (`template` del mensaje → nombre de plantilla de Meta), leer `WHATSAPP_ACCESS_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID`, reintentar con espera y pasar a `FAILED` tras agotar reintentos. Los estados de entrega ya se actualizan por el webhook.
2. **Pasar las dos variables nuevas** al servicio `api` en `docker-compose.prod.yml` (`WHATSAPP_PHONE_NUMBER_ID`; `WHATSAPP_ACCESS_TOKEN` ya se pasa).
3. Respetar la **ventana de 24 h**: fuera de ella solo se pueden enviar plantillas aprobadas.

Cómo probar: el número de pruebas solo envía a los destinatarios de su lista (hoy: un solo celular de pruebas; agregar otros en el panel de Meta, *WhatsApp → API Setup*). La API de Graph acepta `POST /{PHONE_NUMBER_ID}/messages` con `type: "template"`.

**Antes de producción real** hace falta un **número propio del negocio** (decisión pendiente, P-50/P-52 en `docs/PREGUNTAS.md`), y entonces **recrear las 11 plantillas en esa cuenta** y publicar la app. El número real que ya existe en el portafolio («Express Cali») es de otro proyecto (Dispatch): **no se toca**.

## 6. Lo que NO debes hacer

- No pegar tokens, llaves ni contraseñas en chats, issues, PRs ni commits.
- No hacer push directo a `main` ni saltarse el CI.
- No usar ni modificar nada del proyecto Hetzner de Dispatch.
- No cambiar `deploy/server/cetronik-deploy.sh` sin reinstalarlo como root y sin avisar: es la puerta de producción.
- No agregar atribución a IA en commits ni PRs (el CI lo rechaza).
- No tocar la cuenta real de WhatsApp «Express Cali».

## 7. Mapa rápido

| Qué | Dónde |
|---|---|
| Workflows | `.github/workflows/ci.yml`, `.github/workflows/cd.yml` |
| Comando forzado y alta del servidor | `deploy/server/` |
| Compose de producción / Caddy | `docker-compose.prod.yml`, `deploy/Caddyfile` |
| Guías | `docs/ops/CD.md`, `docs/ops/DEPLOY.md`, `docs/ops/BACKUPS.md`, `docs/ops/MONITOREO.md` |
| Textos al cliente | `apps/api/src/messages/templates.ts` |
| Webhook de WhatsApp | `apps/api/src/webhooks/routes.ts`, `apps/api/src/services/inbound.ts` |
| Issues relacionados | #3, #4, #5 (WhatsApp, casi cumplidos), #17 (respaldos), #18 (despliegue), #32 (infraestructura como código) |

# Monitoreo y alertas (#23)

## Qué se vigila

| Señal | Cómo | Quién se entera |
|---|---|---|
| **Base de datos caída** | `GET /health` hace `SELECT 1` con tope de 2 s y responde **503** `{"ok":false}` si falla (200 `{"ok":true}` si responde). El vigilante de la API lo comprueba cada minuto y lo registra al segundo fallo seguido, y otra vez cuando vuelve | Logs de la API (nivel error) + el monitor externo de `/api/health` |
| **API caída** | Un monitor externo que llame a `https://<dominio>/api/health` cada minuto (UptimeRobot, Better Stack, healthchecks.io…). Desde dentro la API no puede avisar de que está caída | El monitor externo (correo) |
| **Respaldo fallido o no ejecutado** | Ver `docs/ops/BACKUPS.md` | Ping externo (`BACKUP_PING_URL`) |
| **Contenedores reiniciándose** | `docker compose ps` / `docker ps --filter health=unhealthy`; cada servicio tiene `HEALTHCHECK` | Quien administra |

Los avisos dicen **qué servicio falló**, nunca llevan datos de clientes. Telegram salió del proyecto (2026-12-21): ya no hay avisos por Telegram, así que quien administra se entera por el monitor externo y los logs.

### Configurarlo

1. Da de alta el monitor externo de `/api/health` (avisa por correo a quien administra).
2. Configura `BACKUP_PING_URL` para los respaldos (ver `docs/ops/BACKUPS.md`).

## Logs

- La API escribe JSON estructurado por stdout. **Nunca** incluye el texto de los mensajes ni teléfonos: el registro de peticiones solo lleva método, ruta **sin la consulta** (`?q=` puede ser un nombre o un celular), código y tiempo; no lleva cabeceras ni cookies. Los fallos de login guardan el usuario y la IP, no la contraseña.
- Caddy registra con el mismo criterio (sin consulta, sin `Cookie` ni `Authorization`).
- Verlos en producción: `docker compose -f docker-compose.prod.yml logs -f --since 1h api` (también `web`, `caddy`, `db`). Un error inesperado queda como `level 50` con el mensaje; el cliente solo ve «Error interno».
- Rotación: Docker guarda los logs sin límite por defecto. Pon en `/etc/docker/daemon.json`: `{"log-driver":"local","log-opts":{"max-size":"20m","max-file":"5"}}` y reinicia Docker.

## Prueba de que funciona

Apaga la base (`docker compose -f docker-compose.prod.yml stop db`): en ≤ 2 minutos aparece en los logs de la API 🔴 «la base de datos no responde» y `/api/health` da 503 (el monitor externo avisa). Vuelve a encenderla: aparece 🟢 «volvió a responder». Está cubierto por `apps/api/src/watchdog.test.ts`.

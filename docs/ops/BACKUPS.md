# Respaldos de la base de datos (#17)

Todo el negocio vive en una base Postgres: clientes, cotizaciones, pagos, el almacén (productos, ventas e inventario) y las fotos de los equipos (`Attachment.data`). Un respaldo que nunca se restauró es una suposición, así que este procedimiento incluye la restauración.

## Qué hay

| Pieza | Qué hace |
|---|---|
| `scripts/ops/backup.sh` | `pg_dump` en formato custom → lo valida → lo cifra con AES-256 → comprueba que se descifra idéntico → guarda con suma SHA-256 → aplica la retención → copia fuera del servidor (opcional) → avisa |
| `scripts/ops/restore-test.sh` | Descifra un respaldo, lo restaura en una base **vacía y desechable**, cuenta las filas de **todas** las tablas (la lista sale de la base: una tabla nueva entra sola), suma pagos, gastos, ventas del almacén y stock, y compara una huella de las fotos (conteo, bytes y hash de cada una). Con `SOURCE_DATABASE_URL` lo compara contra la base real |
| Job `backups` del CI | En cada PR crea una base con datos y una foto, respalda y restaura, y falla si no coinciden |

## Configuración (una vez)

1. **Clave de cifrado.** `head -c 32 /dev/urandom | base64 > /etc/cetronik/clave-respaldo && chmod 600 /etc/cetronik/clave-respaldo`.
   **Guarda una copia en el gestor de secretos, fuera del servidor.** Sin la clave, los respaldos no se pueden abrir, y si la clave solo está en el servidor que se perdió, tampoco.
2. **Usuario de lectura.** El respaldo usa `cetronik_readonly` (ver `docs/ops/db-roles.sql`), no el dueño de la base.
3. **Programarlo** a una hora tranquila (por ejemplo 02:00, hora de Colombia = 07:00 UTC):

   ```cron
   0 7 * * *  DATABASE_URL='postgresql://cetronik_readonly:…@db:5432/cetronik?sslmode=require' \
              BACKUP_DIR=/var/respaldos/cetronik BACKUP_PASSPHRASE_FILE=/etc/cetronik/clave-respaldo \
              BACKUP_SYNC_CMD='rclone copy /var/respaldos/cetronik remoto:cetronik-respaldos' \
              BACKUP_PING_URL='https://hc-ping.com/<uuid>' \
              TELEGRAM_BOT_TOKEN=… ALERT_TELEGRAM_CHAT_ID=… \
              /opt/cetronik/scripts/ops/backup.sh >> /var/log/cetronik-respaldo.log 2>&1
   ```

   Con el `docker-compose.prod.yml`, `pg_dump` puede correr en el contenedor de la base:
   `docker compose -f docker-compose.prod.yml exec -T db …`, o con el cliente `postgresql-client-16` instalado en el servidor apuntando a la red interna.

## Retención

7 respaldos diarios y 4 semanales (los domingos) por defecto (`KEEP_DAILY`, `KEEP_WEEKLY`). Con eso un respaldo no vive más de ~4 semanas: **los datos de un cliente anonimizado (#10, `docs/PRIVACIDAD.md`) desaparecen también de los respaldos en ese plazo.** Si se alarga la retención, hay que documentar el nuevo plazo en la política de privacidad.

## Quién recibe los avisos

- **Si el respaldo falla**: mensaje inmediato por Telegram a `ALERT_TELEGRAM_CHAT_ID` (la persona que administra, no Daniel). Lo mismo si el respaldo se hizo pero no pudo copiarse fuera del servidor.
- **Si el respaldo ni siquiera corre** (el cron se cayó, el servidor está apagado): un fallo no puede avisar de que no se ejecutó. Para eso está `BACKUP_PING_URL`: un servicio tipo healthchecks.io que avisa por correo o Telegram cuando **no llega** el ping esperado.
- **Base de datos caída y resumen de la mañana que no salió**: los avisa el vigilante de la API (ver `docs/ops/MONITOREO.md`).

## Restaurar

### Probar un respaldo (se hace cada semana, automatizado)

```bash
ADMIN_DATABASE_URL='postgresql://cetronik_owner:…@db:5432/cetronik?sslmode=require' \
SOURCE_DATABASE_URL='postgresql://cetronik_readonly:…@db:5432/cetronik?sslmode=require' \
BACKUP_PASSPHRASE_FILE=/etc/cetronik/clave-respaldo \
  scripts/ops/restore-test.sh /var/respaldos/cetronik/daily/cetronik-AAAAMMDDTHHMMSSZ.dump.enc
```

Crea una base `cetronik_restore_test_…`, restaura, compara y **la borra** (con `KEEP_RESTORED=1` se queda para revisarla). Programa esto semanalmente (cron o timer) con el mismo aviso por Telegram; debe terminar con `OK: el respaldo se restauró…`.

### Recuperación real (se perdió la base)

1. Detén la API y el portal: `docker compose -f docker-compose.prod.yml stop api web`.
2. Crea una base vacía (o recrea el volumen de la base) y restaura el respaldo más reciente:
   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass file:/etc/cetronik/clave-respaldo -in cetronik-….dump.enc -out /tmp/cetronik.dump
   pg_restore --no-owner --no-privileges --exit-on-error --dbname="$DATABASE_URL_OWNER" /tmp/cetronik.dump
   shred -u /tmp/cetronik.dump
   ```
3. Aplica los permisos: `psql -f docs/ops/db-roles.sql` (ver `docs/ops/db-roles.sql`).
4. Levanta de nuevo: `docker compose -f docker-compose.prod.yml up -d` (corre las migraciones pendientes).
5. Entra al portal y revisa Equipos y una foto. Se perdió, como mucho, lo ocurrido desde el último respaldo (hasta 24 h): avisa a Daniel de qué equipos revisar a mano.

## Lo que este procedimiento NO cubre

- **Pérdida entre dos respaldos** (hasta 24 h). Si el negocio no puede perder tanto, el siguiente paso es archivado continuo de WAL (`pg_basebackup` + `archive_command`) o los respaldos con restauración a un punto en el tiempo del proveedor de base administrada. Hoy no se justifica.
- **Los respaldos del proveedor** (si la base es administrada) son un complemento, no un reemplazo: están en la misma cuenta que la base.

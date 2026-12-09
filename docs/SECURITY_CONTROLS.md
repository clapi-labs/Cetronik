# Cetronik: secretos, accesos e infraestructura

Lista de controles de la issue #9, revisada el 2026-12-02. Complementa los riesgos R9, R10, R17, R21 y R22 de [THREAT_MODEL.md](THREAT_MODEL.md).

Estados: ✅ aplicado · 🟡 parcial · ⬜ pendiente. «Quién» indica si lo resuelve el código (PR) o lo debe hacer una persona con acceso de administrador.

## 1. Secretos

| Secreto | Dónde vive | Cómo se rota | Efecto de rotarlo |
|---|---|---|---|
| `SESSION_SECRET` | Variable de entorno de la API | Generar uno nuevo (`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`) y reiniciar la API | Todas las sesiones del portal se cierran |
| Contraseña del usuario `cetronik` | Hash scrypt en la tabla `User` | Desde el portal (*Cuenta*), o `npm run seed -- --reset-password` en el servidor | Se cierran las demás sesiones |
| Token del bot de Telegram | Gestor de secretos → variable de entorno (#1) | BotFather → `/revoke` y cargar el nuevo | El bot deja de responder hasta cargarlo |
| Secret token del webhook de Telegram | Variable de entorno (#8) | Generar uno nuevo y volver a llamar `setWebhook` | Ninguno si se hace en ese orden |
| Token de acceso de WhatsApp (usuario del sistema) | Gestor de secretos → variable de entorno (#3) | Meta Business → Usuarios del sistema → generar token nuevo y revocar el anterior | Los envíos fallan hasta cargarlo |
| App Secret de Meta (firma de webhooks) | Variable de entorno (#8) | Meta for Developers → restablecer App Secret | Los webhooks fallan la firma hasta cargarlo |
| Contraseñas de la base de datos | Gestor de secretos → `DATABASE_URL` | `ALTER ROLE … PASSWORD` (ver `docs/ops/db-roles.sql`) y reiniciar | La API se desconecta hasta reiniciarla |

| Control | Estado | Quién |
|---|---|---|
| `.env` en `.gitignore`; solo se versiona `.env.example`, sin valores | ✅ | — |
| Historial de git revisado (27 commits): sin tokens, claves privadas ni cadenas de conexión reales. Las únicas claves son de prueba (`clave-segura-123`, `cetronik-local-2026`) y las de desarrollo del `docker-compose.yml` | ✅ | — |
| Búsqueda de secretos en cada PR con gitleaks (`.github/workflows/ci.yml`), ya que GitHub no ofrece *secret scanning* en repos privados del plan gratuito. `.gitleaks.toml` excluye solo las claves ficticias de los archivos `*.test.ts` y de los scripts de `docs/` | ✅ con este PR | Código |
| La API se niega a arrancar en producción con la clave de desarrollo de la base, una clave de menos de 16 caracteres o una base remota sin TLS (`src/config.ts`) | ✅ con este PR | Código |
| `SESSION_SECRET` obligatorio de 32+ caracteres | ✅ | — |
| Elegir el gestor de secretos (recomendado: Bitwarden Secrets Manager o 1Password; o los *secrets* de la plataforma de despliegue) y dejar ahí todos los de la tabla | ⬜ | Equipo |
| Los secretos se comparten solo por el gestor, nunca por chat, correo, issues ni PR (#1 y #3 ya lo exigen) | ⬜ | Equipo |
| Rotar todos los secretos si sale alguien del equipo con acceso, y al menos una vez al año | ⬜ | Equipo |
| No registrar en logs headers ni cuerpos de los webhooks (#8). Cada petición se registra solo con método, ruta sin la consulta e IP (`app.ts`), y los webhooks rechazados solo con la IP, el chat o el número (`webhooks/routes.ts`) | ✅ | Código (fase 1–2) |

## 2. GitHub: organización `clapi-labs` y repositorio

Estado observado: plan **free**, repositorio **privado**, *forks* desactivados, **4 administradores** del repositorio (`ViejoPipe`, `Jdavidruanob`, `Firerob`, `clapisolutions-maker`), sin `.github/`, sin protección de rama.

| Control | Estado | Quién |
|---|---|---|
| Forks del repositorio privado desactivados | ✅ | — |
| CI en cada PR: tipos, 460+ pruebas contra Postgres, `npm audit` y gitleaks | ✅ con este PR | Código |
| Dependabot: PR semanales de npm (menores y parches agrupados) y mensuales de GitHub Actions (`.github/dependabot.yml`) | ✅ con este PR | Código |
| Activar las alertas de Dependabot: *Settings → Code security → Dependabot alerts* (o `gh api -X PUT repos/clapi-labs/Cetronik/vulnerability-alerts`) | ⬜ | Admin |
| **2FA obligatorio** para la organización: *Organization settings → Authentication security → Require two-factor authentication* | ⬜ | Dueño de la org |
| **Mínimo privilegio**: hoy los 4 son administradores. Dejar 1–2 admins y al resto con rol *Write* | ⬜ | Dueño de la org |
| Impedir que los miembros creen repositorios públicos (hoy está permitido): *Member privileges → Repository creation* | ⬜ | Dueño de la org |
| **Proteger `main`**: no está disponible con un repo privado en el plan gratuito. Opciones: pasar a GitHub Team (unos US$4 por usuario al mes) y exigir PR con 1 aprobación y CI verde, sin *force push*; o, mientras tanto, acordar no hacer push directo a `main` | ⬜ | Dueño de la org |
| Borrar automáticamente las ramas al fusionar el PR | ⬜ | Admin |
| Revisar cada trimestre los tokens personales, las GitHub Apps y las *deploy keys* con acceso a la organización | ⬜ | Dueño de la org |

## 3. Base de datos

| Control | Estado | Quién |
|---|---|---|
| En desarrollo, Postgres solo escucha en `127.0.0.1` (antes se publicaba en todas las interfaces con la clave `cetronik`) | ✅ con este PR | Código |
| La API escucha por defecto solo en `127.0.0.1` (`HOST`); antes lo hacía en `0.0.0.0` | ✅ con este PR | Código |
| Usuarios con permisos mínimos: `cetronik_owner` solo para migrar, `cetronik_app` con lectura y escritura sin DDL ni historial de migraciones, `cetronik_readonly` para reportes (`docs/ops/db-roles.sql`). Probado en una base nueva: la suite completa pasa conectada como `cetronik_app`, y `DROP`/`CREATE` y el acceso a `_prisma_migrations` quedan denegados | ✅ script, ⬜ aplicarlo | Código / quien despliegue |
| En producción la base no se publica a internet: red privada o *firewall* que solo deje entrar al servidor de la API | ⬜ | Quien despliegue (fase 5) |
| Conexión cifrada: `sslmode=verify-full` (o `require` si el proveedor no da la CA). La API lo exige para bases remotas | 🟡 | Quien despliegue |
| Cifrado en reposo del disco o volumen (los proveedores administrados lo traen) | ⬜ | Quien despliegue |

## 4. Backups

Implementado en `scripts/ops/` (guía en [ops/BACKUPS.md](ops/BACKUPS.md), despliegue en [ops/DEPLOY.md](ops/DEPLOY.md)): respaldo cifrado con AES-256 (`openssl`, no `age`), retención de 7 diarios y 4 semanales (más corta que la de la tabla: así los datos de un cliente anonimizado salen de los respaldos en ≤ 4 semanas), prueba de restauración automatizada en el CI y avisos por Telegram. **Falta lo que depende del servidor**: programarlo, guardar la clave fuera de él y elegir el destino externo. Requisitos originales:

| Control | Estado |
|---|---|
| Backup diario con `pg_dump -Fc` hecho con `cetronik_readonly`, más los backups automáticos del proveedor si la base es administrada. *Script listo (`backup.sh`); falta programarlo en el servidor* | 🟡 |
| Cifrado antes de salir del servidor (por ejemplo `age -r <clave pública>`). La clave privada vive fuera del servidor, en el gestor de secretos. *Cifrado AES-256 con clave en archivo y verificado byte a byte; falta guardar la clave en el gestor* | 🟡 |
| Guardado en otra cuenta o proveedor, con retención de 30 copias diarias y 12 mensuales. Las copias de clientes eliminados por solicitud (#10) vencen con esa retención. *La retención quedó en 7 + 4 (ver arriba); la copia externa la hace `BACKUP_SYNC_CMD`, falta elegir el destino* | 🟡 |
| **Prueba de restauración mensual** en una base desechable: restaurar, correr las migraciones y comparar el conteo de órdenes. Queda anotada con la fecha. *`restore-test.sh` compara todas las tablas, el dinero y las fotos; corre en cada CI y la guía la programa cada semana; falta programarla en el servidor* | 🟡 |
| Alerta si un backup falla o no se hace. *Aviso por Telegram si falla y `BACKUP_PING_URL` (healthchecks) si no corre; falta configurarlos* | 🟡 |

## 5. Dependencias

| Control | Estado |
|---|---|
| Dependencias de producción: el primer CI de este PR encontró 5 vulnerabilidades altas que salieron después de la revisión local. Se corrigieron: **zod 3 → 4.6.7** ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), sin parche en v3) | ✅ |
| Dentro de `prisma` 6, `effect` < 3.22.1 y `deepmerge-ts` < 8 ([GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw), [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx)), 4 avisos altos en `npm audit --omit=dev`. **Corrección: hasta el 2026-12-09 esta fila decía que estaban forzadas con `overrides` y que el audit daba 0, pero ese cambio (36ca6ee) se quedó en la rama `chore/secrets-infra` y nunca llegó a `dev`.** Con npm 11 los `overrides` tampoco se aplican: npm quita los paquetes en vez de reemplazarlos. Riesgo real bajo: los dos solo los usa el CLI de `prisma` para leer su propio archivo de configuración, que es local y confiable; la API no los carga. Se corrige pasando a prisma 7 (fila siguiente y #31) | 🟡 |
| Pasar a prisma ≥ 7.10.1, que trae `effect` y `deepmerge-ts` corregidas (fila anterior). Plan y riesgos (adaptador `pg`, pool sin tiempo límite por defecto, TLS con el certificado autofirmado de la base) en #31. Es una versión mayor con cambios incompatibles (`prisma.config.ts` y *driver adapters*), así que va en su propio PR | ⬜ |
| Dependencias de desarrollo: `vitest` 2 arrastraba avisos de `esbuild`, `tinypool` y `@vitest/mocker` (altos y críticos), solo del servidor de pruebas local. **Se pasó a vitest 5.1.2** (2026-12-09): `npm audit` ya no muestra ningún aviso de desarrollo, y los únicos que quedan son los de `prisma` de la fila anterior. Las 1021 pruebas pasan y la cobertura sigue sobre los umbrales (97 % de sentencias, 93 % de ramas) | ✅ |
| `npm audit` en CI, que falla con vulnerabilidades altas o críticas | ✅ con este PR |
| Actualizaciones semanales con Dependabot | ✅ con este PR |
| `package-lock.json` versionado e instalación con `npm ci` en CI | ✅ |

## Resumen de lo que requiere a una persona

1. **Dueño de la organización**: 2FA obligatorio, reducir administradores, bloquear repos públicos y decidir sobre GitHub Team para proteger `main`.
2. **Admin del repo**: activar las alertas de Dependabot y el borrado de ramas al fusionar.
3. **Equipo**: elegir el gestor de secretos y cargar ahí los tokens de #1 y #3.
4. **Fase 5 (despliegue)**: aplicar `db-roles.sql`, red privada y TLS para la base, backups cifrados con prueba de restauración.

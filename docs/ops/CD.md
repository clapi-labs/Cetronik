# Despliegue continuo (CD)

Cada commit que llega a `main` y pasa el CI se despliega solo en el servidor. Si el CI falla, no se despliega nada.

```
PR → main (CI completo) ── merge ──▶ push a main (CI) ── verde ──▶ CD
                                                                   ├─ construye api, migrate y web → GHCR (etiqueta = 7 primeros del commit)
                                                                   ├─ envía compose, Caddyfile y scripts por SSH
                                                                   └─ el servidor: respalda la base → baja imágenes → migra → arranca → comprueba salud
                                                                         └─ si no queda sano, vuelve a la versión anterior
```

- **CI** (`.github/workflows/ci.yml`): corre en pull requests hacia `main`, en cada push a `main` y cada lunes. No corre en `dev`.
- **CD** (`.github/workflows/cd.yml`): se dispara cuando termina el CI de un **push a `main`** con resultado correcto (no con el cron semanal ni con pull requests). También se puede lanzar a mano con un commit de `main` (volver a una versión anterior): *Actions → CD → Run workflow*.
- Un despliegue a la vez y en orden; nunca se cancela uno a medias.

## Cómo se protege el servidor

La llave SSH que guarda GitHub **solo puede ejecutar `/usr/local/sbin/cetronik-deploy`** (`restrict,command=…` en `authorized_keys` del usuario `deploy`, que no tiene contraseña ni `sudo`). Ese script, que el pipeline no puede modificar, acepta únicamente:

| Comando | Qué hace |
|---|---|
| `sync` | recibe un tar con `docker-compose.prod.yml`, `deploy/Caddyfile`, `scripts/ops` y `docs/ops/db-roles.sql` y extrae solo esos nombres |
| `deploy <etiqueta>` | valida la etiqueta (7–40 hex), toma un token de solo lectura de GHCR por la entrada estándar, baja las imágenes, hace un volcado previo de la base, levanta, espera salud y, si falla, vuelve a la versión anterior |

Los secretos de la aplicación (`.env.prod`) **nunca** pasan por GitHub: viven solo en el servidor. GitHub guarda únicamente la llave de despliegue, el nombre del servidor y su huella.

## Puesta en marcha (una vez)

1. **Llave de despliegue** (en tu equipo; la privada no sale de ahí salvo hacia el secreto de GitHub):
   `ssh-keygen -t ed25519 -N "" -C github-cd -f ~/.ssh/cetronik_cd`
2. **Servidor** (como root, con una copia del repo): `bash deploy/server/setup-cd.sh "$(cat ~/.ssh/cetronik_cd.pub)"`
3. **Secretos del repositorio** (*Settings → Secrets and variables → Actions* o `gh secret set`; los entornos de GitHub no están disponibles en repositorios privados del plan gratuito):
   - `DEPLOY_HOST`: el dominio del servidor (`cetronik.clapi.solutions`).
   - `DEPLOY_SSH_KEY`: el contenido de `~/.ssh/cetronik_cd` (privada).
   - `DEPLOY_KNOWN_HOSTS`: la salida de `ssh-keyscan -t ed25519 cetronik.clapi.solutions`.
4. Haz merge del PR que trae el CD a `main`. El primer despliegue ocurre solo al terminar su CI.

## Lo que el CD no hace (y hay que vigilar)

- **No sustituye los respaldos programados** (`docs/ops/BACKUPS.md`, sección «En producción»). El volcado previo queda en `/var/backups/cetronik` (últimos 10) y solo cubre el momento del despliegue.
- **La vuelta atrás no deshace migraciones.** Si la versión nueva aplicó una migración y luego falla la salud, el código anterior corre sobre el esquema nuevo. Las migraciones se escriben solo para añadir; el CI bloquea las que borran datos salvo con la etiqueta `migracion-destructiva-ok`. Si hay que deshacer de verdad, se restaura el volcado previo.
- **GitHub no permite aquí** exigir el CI en la rama ni aprobar despliegues (repositorio privado en plan gratuito). Lo que sí garantiza el CD es que **solo despliega commits con CI verde**. Conviene que nadie haga push directo a `main`: todo cambio por pull request.
- **Variables nuevas del servidor** (p. ej. un secreto nuevo) se agregan a mano en `/opt/cetronik/.env.prod` **antes** de mergear el cambio que las necesita.

## Operación

| Tarea | Cómo |
|---|---|
| Ver qué versión corre | `grep IMAGE_TAG /opt/cetronik/.env.prod` (o `docker compose … ps`) |
| Volver a una versión anterior | *Actions → CD → Run workflow* con el commit de `main` deseado |
| Ver el último despliegue | pestaña *Actions → CD*; el detalle de la salud y los logs sale en el paso «Desplegar» |
| Rotar la llave de despliegue | repetir pasos 1–3 (el paso 2 reemplaza la llave autorizada) |

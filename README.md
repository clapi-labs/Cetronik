# Cetronik

Gestión de reparaciones de electrodomésticos. Daniel maneja todo el flujo de los equipos desde el portal (registrar, cotizar, pasar las etapas y entregar), los clientes reciben avisos por WhatsApp y el dueño consulta todo en un portal pensado para celular. Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Correr en local

Requisitos: Node 22.12+ (o 24) y Docker.

```bash
docker compose up -d db
npm install
cp apps/api/.env.example apps/api/.env   # y completar SESSION_SECRET
npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
CETRONIK_PASSWORD="una-clave-larga" DEMO_PASSWORD="otra-clave-larga" npm run seed -w @cetronik/api -- --demo   # --demo es opcional
npm run dev -w @cetronik/api    # API en http://127.0.0.1:4010
npm run dev -w @cetronik/web    # Portal en http://localhost:3000
```

El usuario del portal es `cetronik`. Con `--demo` se crea además un negocio de demostración aparte (usuario `demo`, con su propia contraseña `DEMO_PASSWORD`) para ver el portal con datos sin mezclarlos con los reales; no se puede crear en producción. Las contraseñas deben tener 12 caracteres o más y no contener el usuario ni «cetronik». Volver a correr el seed no cambia contraseñas existentes: para eso, `--reset-password` (usuario `cetronik`) o `--reset-demo` (usuario `demo`).

La contraseña se cambia desde el portal (menú del negocio → *Cuenta*), donde también se puede cerrar la sesión en todos los dispositivos. Tras 5 intentos fallidos el usuario queda bloqueado unos minutos.

Pruebas: `npm test` (necesita la base de datos levantada).

## Portal: Chats y marca

- **Chats** (`/conversaciones`): seguimiento de los mensajes de WhatsApp. Filtros *Todos / Piden ayuda / Atiendes tú*; desde un chat se puede **intervenir**, escribir y **devolver al sistema**. Mientras el proveedor de WhatsApp no esté conectado, los avisos quedan «En cola» y las respuestas del portal solo se registran.
- **Marca**: predominan el azul (#0049AF), el negro y el gris de Cetronik; CLAPI firma como **CLAPI SOLUTIONS** (logotipo en la cabecera, el riel y el login).
- Datos de demostración: `DEMO_PASSWORD=... npm run seed -- --demo --reset-demo` (usuario `demo`; solo toca el negocio demo).

- **Recordatorios** (`/recordatorios`): se envían solos al chat del cliente en horario de atención (cotización sin respuesta, equipo sin retirar a los 30 y 60 días). La pantalla muestra lo que sale hoy y después, lo ya enviado y, aparte, lo que necesita a alguien: confirmar un reciclaje, un aviso retenido porque alguien atiende ese chat o uno que no se pudo enviar. Cada aviso se puede posponer o no enviar. La burbuja del menú cuenta solo lo que necesita a alguien.

- **Usuarios** (*Cuenta → Usuarios*, solo el dueño): cada persona entra con su usuario y rol (dueño, operador o solo lectura) y lo que hace queda a su nombre. El operador no ve la Contabilidad, los Gastos ni el cierre del Almacén.
- **Almacén** (`/almacen`): venta de productos de mostrador, con sus propias cuentas (aparte de las reparaciones). Se vende escaneando el código de barras (lector USB/Bluetooth o la cámara del celular), el inventario se descuenta solo y el *Cierre del mes* da ventas, costo de lo vendido y ganancia, en pantalla, Excel y PDF. Ver [docs/ALMACEN.md](docs/ALMACEN.md).

## Bot de Telegram

Daniel pasa las etapas escribiendo, por ejemplo, «A-11 la cotización es de 190000». **Registrar un equipo nuevo ya no se hace por aquí, sino en el portal** (*Equipos → Registrar equipo*, `POST /orders`, con hasta 3 fotos tomadas con la cámara del celular al registrar): si escribe `/nuevo` o pega la plantilla de antes, el bot le avisa y no registra nada. El bot siempre pide confirmación (sí/no) antes de hacer nada o avisarle al cliente; no tiene botones ni listados. Los comandos, la puesta en marcha y las medidas de seguridad están en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) y [docs/WEBHOOKS_SECURITY.md](docs/WEBHOOKS_SECURITY.md). También guarda las **fotos** del equipo (se envían con el código en el pie de foto y se ven y gestionan en el detalle del equipo del portal) y manda **cada mañana desde las 7:00** un resumen de urgentes y equipos por retirar. Variables: `TELEGRAM_BOT_TOKEN` (el que entrega @BotFather; es una contraseña) y `TELEGRAM_WEBHOOK_SECRET`.

## Pruebas

- `npm test` (API, ~1 020 pruebas contra la base local): reglas puras (códigos, celulares, horario, estados, recordatorios, urgencia, textos), flujos completos (ruta feliz, rechazo, sin reparación, sobrecosto, negociación, abonos, fines de semana, reciclaje, concurrencia), chats y HTTP (sesión, validaciones, aislamiento entre negocios).
- Las pruebas corren en paralelo contra la misma base y cada archivo usa su propio negocio, con chats e ids basados en la hora: la base local se puede reutilizar sin borrarla. En Windows con Docker Desktop puede salir, muy de vez en cuando, «Can't reach database server»: el reenvío de puertos de Docker rechaza alguna conexión en las ráfagas (Postgres ni la registra y en el CI no pasa, ver #27). Volver a correr basta.
- `python docs/e2e-check.py`: recorrido en el navegador, en celular y escritorio (login, búsqueda, urgencia, chats, gastos, contabilidad, cierre de sesión). Reinicia los datos demo.
- `python docs/responsive-check.py <carpeta>`: revisa 12 tamaños de pantalla (celulares, plegable, tablets) y guarda capturas.

## Revisión automática (CI)

Todo pull request hacia `dev` o `main`, cada push a esas ramas y una corrida semanal (lunes) ejecutan `.github/workflows/ci.yml`. No es rápido a propósito: prioriza proteger el proyecto.

| Chequeo | Qué verifica |
|---|---|
| Lint | ESLint con tipos: promesas sin esperar, conversiones inseguras, reglas de seguridad de Node, hooks de React; **cero advertencias** |
| API (Node 22 y 24) | migraciones desde cero en Postgres limpio, tipos, compilación y todas las pruebas, **con cobertura mínima** (hoy ~97 %; pisos: 95 % en líneas, sentencias y funciones, 92 % en ramas) |
| Portal | `next build` y tipos |
| Migraciones | que `schema.prisma` y las migraciones no se desalineen, y que una migración nueva no borre datos sin la etiqueta `migracion-destructiva-ok` |
| Navegador | `docs/e2e-check.py` (celular y escritorio) y `docs/responsive-check.py` (12 tamaños de pantalla) contra API y portal reales; guarda capturas |
| Secretos | gitleaks sobre todo el historial y que no haya `.env` versionado |
| SAST | Semgrep (OWASP, TypeScript, Node, React) |
| Dependencias | `npm audit` de producción (alta o crítica = fallo), firmas de paquetes y licencias permitidas (`scripts/check-licenses.mjs`) |
| Workflows | actionlint revisa los propios archivos del CI |
| Higiene | sin `.only`/`.skip` en pruebas, sin marcas de conflicto, sin archivos de más de 1 MB |
| Política de commits | ningún commit, título o descripción de PR con atribución a una IA |
| **CI completo** | resume todos los obligatorios |

Las acciones de GitHub están fijadas por hash y con permisos de solo lectura. Localmente: `npm run lint`, `npm test`, `npm run coverage -w @cetronik/api`.

**Limitación del plan de GitHub:** con el repositorio privado en una organización gratuita, GitHub no permite proteger ramas ni activar CodeQL. El CI avisa, pero no impide unir un PR en rojo; la disciplina es no unirlo hasta que **CI completo** esté verde. Con GitHub Team (o repo público) se activa en *Settings → Branches* exigiendo **CI completo**.

**Cómo se verificó el propio CI:** cada puerta se probó con una entrada mala (promesa sin esperar, cobertura bajo el piso, licencia no permitida, atribución a una IA, `.only`, migración con `DROP COLUMN`) para comprobar que falla. Los scripts `docs/e2e-check.py` y `docs/responsive-check.py` terminan con código de error si algo falla; y aceptan `BASE_URL` para apuntar a otro puerto.

**Advisories conocidos y aceptados:** `deepmerge-ts` y `effect` (alta) llegan por el CLI de Prisma (`migrate`/`generate`, solo desarrollo y despliegue); no corren en el servidor. Se revisan en cada actualización de Prisma.

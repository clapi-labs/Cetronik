# Cetronik: flujo y arquitectura

Sistema de gestión de reparaciones para el taller de Daniel Moncada. Daniel trabaja desde
**Telegram**; los clientes reciben avisos por **WhatsApp**; el dueño consulta todo en un
**portal web pensado primero para celular** (PWA instalable).

## Telegram y portal: quién hace qué

- **Precio al registrar**: el formulario trae un campo opcional «¿Cuánto se le cobra al cliente?» (`price` y `priceAccepted` en `POST /orders`). Se guarda como la cotización v1. Con «Ya aceptó» queda aprobada y el equipo pasa directo a reparación (con `finalPrice`); con «Falta su respuesta» queda en cotización enviada, con sus recordatorios, y se aprueba o rechaza después en *Qué sigue*. El aviso al cliente cambia: plantilla `reception_agreed` (confirma el valor) o `reception_quote` (pide aprobar o rechazar) en vez de `reception`. Ambas deben aprobarse en Meta antes de enviar por WhatsApp.
- **Celulares de cualquier país**: en el registro el celular lleva un selector de país (Colombia por defecto, más Venezuela, Ecuador, Perú, Panamá, Chile, Argentina, México, EE. UU., España y «Otro país»). La API (`normalizePhone`, `domain/phone.ts`) guarda todo en E.164: sin «+» ni «00» se toma como celular colombiano de 10 dígitos; con «+» o «00» vale cualquier país (8 a 15 dígitos); un «+57» sigue exigiendo un celular colombiano válido. Lo mismo para quien entrega el equipo y al editar el cliente.
- **Pensado para celular y tablet**: el registro de un equipo se llena casi tocando (tipo de equipo y fallas frecuentes con atajos, lo opcional recogido en filas), el botón de registrar siempre queda a la mano, los campos son de 16 px o más (iOS no hace zoom), los botones se tocan con el dedo (44 px) y los pesos se escriben con puntos de miles.
- **El portal** maneja **todo el flujo del equipo**, desde el detalle de cada equipo (panel «Qué sigue», que cambia según la etapa): registrar (*Equipos → Registrar equipo*, `POST /orders`, con fotos), **cotizar** con un solo valor, sin desglosar (`POST /orders/:id/quote`), registrar lo que **respondió el cliente** (`POST /orders/:id/quote/answer`: aprobó o rechazó), **saltarse la cotización** cuando la reparación ya estaba pagada (`POST /orders/:id/prepaid`: pasa directo a reparación, registra el pago y no avisa al cliente), **marcar listo**, **entregar** o **devolver sin reparar** con su motivo (`POST /orders/:id/status`) y el **abono** (`PATCH /orders/:id/deposit`). Cada acción queda en el historial con quién la hizo, y las que avisan al cliente piden confirmación antes. Los servicios son los mismos que usa el bot (`services/orders.ts`, `services/quotes.ts`).
- **Costos del equipo (repuestos)**: en el detalle de cada equipo, tarjeta «Costos del equipo» (`POST/PATCH/DELETE /orders/:id/costs`). Se pueden agregar en **cualquier etapa**, son **internos** (el cliente nunca los ve: no entran en avisos ni cotizaciones) y se guardan como gastos del negocio ligados al equipo (`Expense.orderId`, categoría «Repuestos»), así la contabilidad los resta sola. Con eso se ve la **ganancia real** del equipo (precio acordado − costos) y, en *Contabilidad → Ganancia por equipo*, la de todos los que terminaron en el periodo (los reparados sin ningún costo anotado se señalan, porque su ganancia puede estar inflada; lo devuelto sin reparar cuenta como pérdida si ya se había gastado algo). Cada cambio queda en el historial con quién lo hizo.
- **Telegram** (Daniel) deja de ser parte del flujo: el bot sigue en el código y puede pasar etapas, cotizar y recibir fotos, pero ya no registra equipos y no hace falta para operar.
- **Negociar no existe como opción del cliente.** Si por WhatsApp el cliente quiere negociar o escribe algo que el sistema no entiende, el chat se marca **«Necesita tu ayuda»** (contador en la pestaña Chats del portal) y los avisos automáticos de ese cliente quedan retenidos hasta que Daniel lo atienda, escriba y lo devuelva al sistema. Un recordatorio que seguía retenido o en cola cuando el equipo cambia de etapa (el cliente respondió, ya lo recogió) se descarta y no sale.

## Flujo

| Etapa | Estado | Daniel (Telegram) | Cliente (WhatsApp) |
|---|---|---|---|
| 1. Recepción | `RECEIVED` | Registra cliente (nombre y celular), equipo, falla, quién entrega y abono. Recibe el código de orden para escribirlo en la cinta. | Confirmación con el código |
| 2. Revisión / cotización | `QUOTE_SENT` | Envía la cotización. Si el cliente quiere negociar, Daniel lo atiende desde el portal (Chats) y, al acordar, vuelve a cotizar. | Cotización con Aprobar / Rechazar. Recordatorio diario por 5 días. |
| 3a. Reparación | `IN_REPAIR` | **Nada.** Pasa solo al aprobarse. | **Nada.** |
| 3b. Devolución | `RETURN_READY` | Registra el motivo (rechazo o sin solución). | Aviso de devolución |
| 4. Terminado | `READY` | Marca terminado. | "Tu equipo está listo" |
| 5. Entregado | `DELIVERED` | Marca entregado. | Aviso de entrega y agradecimiento |

Reglas transversales:

- **Código de orden** `A-00`, `A-01` … `A-99`, `B-00` … `Z-99`; luego vuelve a `A-00` saltando los que siguen en uso. Se muestra en el portal al registrar el equipo, para escribirlo en la cinta.
- **Un equipo = una orden = un código.** Si un cliente trae varios, se registran uno por uno.
- **Urgencia**: al registrar el equipo se puede indicar el día límite en que el cliente lo necesita ("para hoy", "para el viernes"). El portal lo marca (Vencido / Para hoy / Para mañana), pone esos equipos primero, los cuenta en la pestaña Equipos y permite filtrarlos con «Urgentes». Daniel recibe un **resumen cada mañana** (desde las 7:00, hora de Colombia, una sola vez por día; `services/digest.ts`, día reclamado en `Tenant.lastDigestDay`) con los urgentes y lo que espera retiro; si no hay nada, no manda nada. El cliente no recibe nada sobre esto.
- **Fotos del equipo**: se guardan en la base (`Attachment.data`, bytea). Daniel envía la foto por Telegram con el código en el pie (`A-11 pantalla rota`) y queda guardada de una vez; el portal las sube/lista/ve/borra con `/orders/:id/photos` y `/photos/:id` (sesión del mismo negocio). Solo JPG/PNG/WebP (por los bytes), máx. 5 MB y 3 por equipo (decisión de Daniel, 2026-12-11); la misma foto no se duplica. En un álbum de Telegram basta el código en la primera foto: las demás van al mismo equipo (`Attachment.groupId`). Los listados nunca cargan los bytes. En el portal, la pestaña Equipos muestra la miniatura y el conteo de fotos de cada equipo, y el detalle trae una galería con visor (ampliar, navegar, borrar con confirmación) y botón «Agregar» (el navegador reduce la foto a 1600 px antes de subirla).
- **Abono**: monto y si ya se recibió o no. Se puede cambiar en cualquier etapa desde Telegram.
- **La revisión no se cobra.**
- **Recordatorios de retiro** (a cliente y a Daniel), contados desde que el equipo queda terminado, sea reparado o devuelto sin reparar: **un recordatorio diario durante la primera semana** («ya está listo para recoger»: siete avisos, uno por día de atención, que se cancelan en cuanto lo recogen), y a los 60 días el aviso final de que, si no lo recoge en 24 horas, el equipo se va a reciclaje. Pasadas esas 24 horas el equipo aparece en el portal como «Confirmar reciclaje»: una persona lo recicla o le da 7 días más, porque reciclar no se puede deshacer.
- **Garantía**: se acuerda verbalmente en persona; el sistema no la gestiona.
- **Horario de avisos al cliente**: lunes a viernes, 9:30 a.m. a 6:00 p.m. (hora de Colombia). Fuera de horario se programan para la siguiente ventana.
- **Tono de WhatsApp**: formal, sin exceso de formalidad.

## Bot de Telegram (Daniel)

Código en `apps/api/src/bot/`. Es **solo para pasar las etapas de los equipos (y guardar sus fotos)**; registrar un equipo nuevo se hace en el portal: no muestra listados ni consultas (eso es el portal) y **no usa botones**. Solo atiende los chats de `Tenant.telegramChatIds`; llega por el webhook ya verificado (ver [WEBHOOKS_SECURITY.md](WEBHOOKS_SECURITY.md)) y usa los mismos servicios que el portal, así que las reglas de negocio no se duplican.

**Siempre con confirmación.** Daniel escribe lo que pasó, el bot responde con lo que va a hacer («nada cambia hasta que confirmes») y Daniel contesta **sí** o **no**. Solo con el «sí» se ejecuta y se programa el aviso de WhatsApp al cliente. Si lo escrito dice que algo todavía no ha pasado («no está listo», «no ha aprobado»), no cambia nada y lo dice; «no ha pagado» deja el abono pendiente. Si la ejecución falla por un problema del sistema, la acción vuelve a quedar pendiente. Las acciones sin confirmar caducan a los 30 minutos.

| Daniel escribe | Qué hace al confirmar |
|---|---|
| `/nuevo` (o pegar la plantilla de antes) | Ya no registra: el bot responde que el registro de equipos se hace **desde el portal** y no crea nada. En el portal, *Registrar equipo* pide nombre y apellido, celular, equipo, falla y la casilla de autorización de datos (Ley 1581); marca, modelo, accesorios, quién lo trae, abono y fecha límite son opcionales, y se pueden tomar hasta 3 fotos del equipo (cámara del celular o galería) en el mismo formulario; se suben justo después de crear el equipo. Sin la autorización no registra, salvo que ese cliente (mismo nombre y celular) ya la haya dado antes. |
| `A-11 la cotización es de 190000` | Envía la cotización (al cliente le llega solo el total). También `mano de obra 120 mil repuestos 70 mil`. |
| `A-11 el cliente aprobó` / `rechazó` | Registra la respuesta del cliente: aprobar pasa a reparación; rechazar deja el equipo para devolver. |
| `A-11 listo` · `A-11 entregado` | Reparado (listo para retirar) · entregado (cobra el saldo y lo muestra antes de confirmar). |
| `A-11 devolver sin reparar, motivo…` | Devolución sin reparar con su motivo. |
| `A-11 abono 50 mil recibido` (o `pendiente`) | Fija el abono (no suma). |
| `A-11 lo necesita para el viernes` · `A-11 quitar fecha límite` | Pone o quita la urgencia. |
| `sí` · `no` · `sí A-11` · `no A-11` · `/cancelar` | Confirma o descarta. Sin código: todo lo del último mensaje. Con código: solo ese equipo. |

Se puede mandar **una instrucción por línea** (hasta 10 por mensaje) para atender varios equipos a la vez, y varios códigos en una misma línea si la acción no lleva datos (`A-11 y A-12 listos`). Las acciones que no corresponden a la etapa (por ejemplo entregar algo que no está listo) se rechazan **antes** de pedir la confirmación. Lo pendiente se guarda en `BotPending` (sobrevive a reinicios, ordenado como Daniel lo escribió) y una confirmación repetida se ejecuta una sola vez. Si Telegram falla al enviar, la acción ya hecha no se repite.

Para ponerlo a andar: crear el bot con @BotFather, poner `TELEGRAM_BOT_TOKEN` y `TELEGRAM_WEBHOOK_SECRET` en `apps/api/.env`, agregar el chat de Daniel a `telegramChatIds` y registrar el webhook con `npm run telegram:webhook -w @cetronik/api -- https://tu-dominio/webhooks/telegram` (necesita dominio HTTPS, issue #5). Sin dominio, en desarrollo: `npm run telegram:poll -w @cetronik/api` recoge los mensajes con getUpdates y los reenvía al webhook local, por los mismos controles.

## Arquitectura

```
Telegram (Daniel) ──► Bot (grammY) ──┐
                                     ▼
Portal web (Next.js, PWA) ─► API (Fastify) ─► PostgreSQL
                                     │
WhatsApp (clientes) ◄─► Proveedor ◄──┤
                                     ▼
                        Cola de trabajos (pg-boss, sobre Postgres)
                        envíos, recordatorios, reintentos
```

- `apps/api`: API, bot de Telegram y trabajos programados (TypeScript).
- `apps/web`: portal (Next.js), mobile-first e instalable como PWA. Hecho: login, equipos con búsqueda y filtros por etapa, detalle, contabilidad y gastos. Es de consulta: Daniel opera desde Telegram.
- El proveedor de WhatsApp queda detrás de una interfaz, para cambiar entre API oficial de Meta y otra opción sin tocar la lógica.
- `apps/api/src/domain`: reglas de negocio puras (códigos, estados, horarios, recordatorios) con pruebas.

## Panel contable (portal)

Ingresos (abonos y saldos), gastos, utilidad, equipos reparados por tipo, devoluciones, tiempos por etapa y equipos pendientes de retiro. Filtros por día, semana y mes.

## Usuarios y roles (portal)

Cada persona entra con su propio usuario y lo que hace en el portal queda a su nombre (historial del equipo, ventas,
anulaciones y movimientos del inventario). Tres roles:

| Rol | Puede |
|---|---|
| Dueño | Todo, incluidos la Contabilidad, los Gastos, el cierre del Almacén y los usuarios |
| Operador | El día a día: equipos, chats, recordatorios, fotos, vender y el inventario. No ve el dinero del negocio |
| Solo lectura | Ve lo mismo que el operador, sin cambiar nada (solo su contraseña y sus sesiones) |

Los permisos se deciden en un solo lugar, `apps/api/src/auth/roles.ts`, por el patrón de la ruta y antes de cada
endpoint; el rol se lee de la base en cada petición, así que cambiarlo o desactivar a alguien aplica al instante (y
desactivar cierra sus sesiones). El dueño administra los usuarios en *Cuenta → Usuarios*: nadie se cambia el rol ni
se desactiva a sí mismo, así que siempre queda un dueño activo. El usuario que ya existía (`cetronik`) quedó como dueño.

## Almacén: venta de productos (portal)

Línea de negocio aparte de las reparaciones: inventario con códigos de barras, venta con descuento automático del stock,
anulaciones y cierre del mes (ventas, costo de lo vendido y ganancia). Sus tablas (`Product`, `StockMovement`,
`ProductSale`, `ProductSaleItem`) y rutas (`/store/*`) no tocan órdenes, pagos ni gastos. Detalle en
[ALMACEN.md](ALMACEN.md).

## Fases

1. **Base (en curso; falta conectar WhatsApp):** dominio, modelo de datos, bot de Telegram (hecho: recepción, búsqueda, cotización, etapas, abono y fecha límite).
2. **WhatsApp:** avisos por etapa, cotización con aprobación y regateo, recordatorios.
   - **Recordatorios automáticos (hecho):** cada minuto, en horario de atención, el API envía los recordatorios vencidos (cotización sin respuesta, retiro a 30 y 60 días) por la cola de mensajes del chat del cliente; sin WhatsApp conectado quedan en cola. Varios vencidos del mismo equipo y tipo salen como un solo aviso; si el equipo ya cambió de etapa o venció el aviso final, el que sobra se cancela; si el chat está en manos de una persona, el aviso queda retenido. La pestaña *Recordatorios* muestra lo que sale y lo enviado, y en *Necesitan a alguien* solo lo que pide una persona: confirmar el reciclaje, un aviso retenido o uno que no se pudo enviar (`services/reminders.ts`).
3. **Portal móvil (hecho):** login, equipos, detalle e historial.
4. **Panel contable (hecho):** ingresos, gastos, utilidad, reparados por tipo.
5. **Pulido:** backups, reportes, despliegue.

# Cetronik: flujo y arquitectura

Sistema de gestión de reparaciones para el taller de Daniel Moncada. El taller trabaja desde un
**portal web pensado primero para celular** (PWA instalable) y los clientes reciben avisos y escriben por **WhatsApp**,
que se atiende en el mismo portal (Chats).

## El portal: quién hace qué

- **Precio al registrar**: el formulario trae un campo opcional «¿Cuánto se le cobra al cliente?» (`price` y `priceAccepted` en `POST /orders`). Se guarda como la cotización v1. Con «Ya aceptó» queda aprobada y el equipo pasa directo a reparación (con `finalPrice`); con «Falta su respuesta» queda en cotización enviada, con sus recordatorios, y se aprueba o rechaza después en *Qué sigue*. El aviso al cliente cambia: plantilla `reception_agreed` (confirma el valor) o `reception_quote` (pide aprobar o rechazar) en vez de `reception`. Ambas deben aprobarse en Meta antes de enviar por WhatsApp.
- **Lista de precios** (módulo **Precios** del menú principal, junto a Equipos y Chats, `/precios`; `GET/POST/PATCH/DELETE /price-list`, `POST /price-list/adjust`): lo que se cobra por cada arreglo, agrupado por equipo (`PriceItem`). Empieza con la lista de Cetronik (PDF de diciembre de 2026, `domain/priceList.ts`; sin televisores, que ya no se reciben), que se carga sola la primera vez que el negocio la abre (`Tenant.priceListLoaded`, una sola vez aunque la pidan dos pantallas a la vez). **Al registrar un equipo**, los botones de equipo salen de la lista y, al elegir uno, aparecen sus arreglos con el precio: tocar uno o varios llena el precio (la suma) y, si el arreglo pide abono (microondas 50 %), también el abono. El precio no queda fijo: se puede cambiar, y lo escrito a mano no lo pisa la lista (salvo al cambiar de equipo). **«Hay que revisarlo»** es para cuando no se sabe qué tiene: el precio queda vacío y se pone después en *Qué sigue*. Lo elegido queda escrito en la falla del equipo («Mantenimiento y limpieza. Hace ruido»). Todos ven la lista; **solo el dueño la cambia** (`OWNER_WRITES` en `auth/roles.ts`): un precio, un arreglo nuevo, quitar uno, o **subir o bajar un porcentaje** toda la lista o un equipo (redondeado a miles, con vista previa). Cambiar la lista no toca los equipos ya registrados. Las cajas de texto del registro traen una ✕ para borrar lo escrito, que pide confirmar («Borrar · No») por si se tocó sin querer (`components/Clearable.tsx`).
- **Celulares de cualquier país**: en el registro el celular lleva un selector de país (Colombia por defecto, más Venezuela, Ecuador, Perú, Panamá, Chile, Argentina, México, EE. UU., España y «Otro país»). La API (`normalizePhone`, `domain/phone.ts`) guarda todo en E.164: sin «+» ni «00» se toma como celular colombiano de 10 dígitos; con «+» o «00» vale cualquier país (8 a 15 dígitos); un «+57» sigue exigiendo un celular colombiano válido. Lo mismo para quien entrega el equipo y al editar el cliente.
- **Pensado para celular y tablet**: el registro de un equipo se llena casi tocando (tipo de equipo y fallas frecuentes con atajos, lo opcional recogido en filas), el botón de registrar siempre queda a la mano, los campos son de 16 px o más (iOS no hace zoom), los botones se tocan con el dedo (44 px) y los pesos se escriben con puntos de miles.
- **El portal** maneja **todo el flujo del equipo**, desde el detalle de cada equipo (panel «Qué sigue», que cambia según la etapa): registrar (*Equipos → Registrar equipo*, `POST /orders`, con fotos), **cotizar** con un solo valor, sin desglosar (`POST /orders/:id/quote`), registrar lo que **respondió el cliente** (`POST /orders/:id/quote/answer`: aprobó o rechazó), **saltarse la cotización** cuando la reparación ya estaba pagada (`POST /orders/:id/prepaid`: pasa directo a reparación, registra el pago y no avisa al cliente), **marcar listo**, **entregar** o **devolver sin reparar** con su motivo (`POST /orders/:id/status`; lo devuelto sin reparar no se cobra, aunque el precio ya estuviera aceptado) y el **abono** (`PATCH /orders/:id/deposit`). Cada acción queda en el historial con quién la hizo, y las que avisan al cliente piden confirmación antes. Las reglas viven en los servicios (`services/orders.ts`, `services/quotes.ts`). **Pensado para quien solo maneja celular o tableta:** «Qué sigue» va primero en la ficha y muestra únicamente el paso normal de la etapa (*Dar el precio* → *Sí aceptó / No aceptó* → *Ya está reparado* → *Entregar al cliente*); lo menos frecuente (cambiar el precio, ya pagó, devolver sin reparar) está en *Otras opciones*. Mientras el cliente no responde, la lista y la ficha muestran el precio dado como «por aceptar» (`pendingPrice` en `GET /orders`). **Botón verde WhatsApp = al tocarlo se le envía una plantilla al cliente; azul = no se le envía nada** (`btn wa`; el texto que lo acompaña es `NOTICE` en `OrderActions.tsx`).
- **Costos del equipo (repuestos)**: en el detalle de cada equipo, tarjeta «Costos del equipo» (`POST/PATCH/DELETE /orders/:id/costs`). Se pueden agregar en **cualquier etapa**, son **internos** (el cliente nunca los ve: no entran en avisos ni cotizaciones) y se guardan como gastos del negocio ligados al equipo (`Expense.orderId`, categoría «Repuestos»), así la contabilidad los resta sola. Con eso se ve la **ganancia real** del equipo (precio acordado − costos) y, en *Contabilidad → Ganancia por equipo*, la de todos los que terminaron en el periodo (los reparados sin ningún costo anotado se señalan, porque su ganancia puede estar inflada; lo devuelto sin reparar cuenta como pérdida si ya se había gastado algo). Cada cambio queda en el historial con quién lo hizo.
- **Telegram salió del proyecto** (2026-12-21): no hay bot, ni resumen de la mañana, ni avisos por Telegram. Todo el flujo del equipo se maneja desde el portal. Las fotos que llegaron por el bot se conservan y el portal las marca «Enviada por Telegram».
- **Si un cliente escribe por WhatsApp, el sistema no le contesta nada** (decisión del negocio, 2026-12-21; `services/inbound.ts`). Cualquier mensaje, también de alguien sin equipos, se guarda en Chats y pide ayuda; no cambia la etapa del equipo. Si responde «Aprobar» o «Rechazar» (`readQuoteAnswer`), queda anotado en la cotización (`APPROVED`/`REJECTED` con el equipo aún en `QUOTE_SENT`), se cancelan los recordatorios de respuesta y el chat se pinta de verde o rojo hasta que el equipo cambie de etapa. En *Qué sigue* se marca **Ya pagó** (registra el pago) o **Paga al recoger**; ambos pasan a reparación. Si rechazó, **Devolver sin reparar**. En modo manual nadie lee la respuesta, así que la ficha ofrece **No aceptó el precio**, que avisa como rechazo y no como equipo sin arreglo. Mientras tanto se pausan los recordatorios automáticos de ese cliente, hasta que alguien toque **Reanudar**.
- **Cómo salen los avisos (`WHATSAPP_MODE`, cambio del 2026-12-25).** Por defecto es `manual`: **el número del negocio sigue en la aplicación de WhatsApp Business**. El sistema prepara cada aviso y lo deja en **Por enviar** (`/por-enviar` y en la ficha del equipo; `GET /outbox`, `GET /outbox/count`, `POST /outbox/:id/{sent,restore,discard}`; `services/outbox.ts`). El botón verde abre el chat del cliente en **WhatsApp Business** (en Android con un enlace `intent://` dirigido a `com.whatsapp.w4b`; en iPhone y computador con `wa.me`, que no permite elegir la aplicación) con el texto escrito y **una persona toca enviar**; al tocarlo se da por enviado y se puede devolver («No lo envié»). El portal no ve las respuestas ni confirma la entrega, no hay botones «Aprobar»/«Rechazar» y las fotos se comparten aparte. Un recordatorio nuevo reemplaza al igual que nadie envió, y cuando vencen recordatorios sale una notificación al celular. Con `api` vuelve el envío automático por la API de Meta y el menú muestra Chats; todo lo que sigue sobre Chats, respuestas y plantillas aplica a ese modo.
- **Chats es el WhatsApp del negocio** (solo con `WHATSAPP_MODE=api`; el número se saca de la aplicación del celular). Hace lo de una conversación de WhatsApp: texto, emojis, fotos, videos, documentos, notas de voz (se graban ahí mismo), la ubicación del local (📎 → «Ubicación del local»: le llega como mapa; dirección y coordenadas en `domain/shop.ts`), responder a un mensaje, reaccionar, copiar, descargar, no leídos, chulitos y buscar chats. La lista trae los 300 más recientes, los que esperan respuesta o tienen algo sin leer, y los que se buscan o se abren desde un equipo (`GET /conversations?q=&tel=&id=`): ningún chat viejo queda inalcanzable. Si un celular es de varias personas, el chat es uno solo y muestra los equipos de todas. Todo mensaje es un `Message`; `kind` dice qué trae y el archivo va en `MessageMedia` (tope 16 MB, `services/messageMedia.ts`). Lo que manda el cliente se baja de Meta con `WHATSAPP_ACCESS_TOKEN` y se reintenta si falla. **WhatsApp solo deja escribir a mano hasta 24 horas después del último mensaje del cliente**: pasado ese tiempo el chat lo dice y no muestra el campo; las plantillas sí salen siempre. La API de WhatsApp no permite borrar ni editar un mensaje enviado, ni llamadas o grupos.
- **Fotos del equipo en el aviso de recibido**: si se registran con fotos, el aviso las lleva (`services/receptionPhotos.ts`). Como una plantilla admite una sola imagen, dos o tres fotos se juntan en una. El aviso espera 2 minutos a que suban y se actualiza mientras no haya salido.
- **Para quien construya el envío (#3-#5):** al enviar, guardar el id de WhatsApp en `Message.externalId` (sin él no funcionan los chulitos, las respuestas ni las reacciones del cliente); si el mensaje tiene `media`, mandar el archivo con `body` como texto (`kind = "voice"` va como nota de voz); con `kind = "location"` mandar un mensaje `type: "location"` con `latitude`, `longitude`, `name` y `address` de `Message.location` (el `body` no se manda: es lo que se ve en la bandeja); en los avisos de recibido con foto, usar la versión de la plantilla con imagen en el encabezado; `replyTo.externalId` va en `context`; y mandar las reacciones con `reactionOutPending`.
- **Negociar no existe como opción del cliente.** Escriba lo que escriba el cliente, el chat se marca **«Por responder»** (contador en la pestaña Chats del portal) y los avisos automáticos de ese cliente quedan retenidos hasta que alguien los reanude en ese chat. Un recordatorio que seguía retenido o en cola cuando el equipo cambia de etapa (el cliente respondió, ya lo recogió) se descarta y no sale.

## Flujo

| Etapa | Estado | Taller (portal) | Cliente (WhatsApp) |
|---|---|---|---|
| 1. Recepción | `RECEIVED` | Registra cliente (primero el celular; si ya está registrado no se pide el nombre), equipo, falla, quién entrega y abono. El portal muestra el código de orden para escribirlo en la cinta. | Confirmación con el código |
| 2. Revisión / cotización | `QUOTE_SENT` | Envía la cotización. Si el cliente quiere negociar, Daniel lo atiende desde el portal (Chats) y, al acordar, vuelve a cotizar. | Cotización con Aprobar / Rechazar. Recordatorio diario por 5 días. |
| 3a. Reparación | `IN_REPAIR` | **Nada.** Pasa solo al aprobarse. | **Nada.** |
| 3b. Devolución | `RETURN_READY` | Registra el motivo (rechazo o sin solución). | Aviso de devolución |
| 4. Terminado | `READY` | Marca terminado. | "Tu equipo está listo" |
| 5. Entregado | `DELIVERED` | Marca entregado. | Aviso de entrega y agradecimiento |

Reglas transversales:

- **Código de orden** `A-00`, `A-01` … `A-99`, `B-00` … `Z-99`; luego vuelve a `A-00` saltando los que siguen en uso. Se muestra en el portal al registrar el equipo, para escribirlo en la cinta.
- **Un equipo = una orden = un código.** Si un cliente trae varios, se registran uno por uno.
- **Urgencia**: al registrar el equipo se puede indicar el día límite en que el cliente lo necesita ("para hoy", "para el viernes"). El portal lo marca (Vencido / Para hoy / Para mañana), pone esos equipos primero, los cuenta en la pestaña Equipos y permite filtrarlos con «Urgentes». El cliente no recibe nada sobre esto.
- **Fotos del equipo**: se guardan en la base (`Attachment.data`, bytea). El portal las sube/lista/ve/borra con `/orders/:id/photos` y `/photos/:id` (sesión del mismo negocio). Solo JPG/PNG/WebP (por los bytes), máx. 5 MB y 3 por equipo (decisión de Daniel, 2026-12-11); la misma foto no se duplica. Los listados nunca cargan los bytes. En el portal, la pestaña Equipos muestra la miniatura y el conteo de fotos de cada equipo, y el detalle trae una galería con visor (ampliar, navegar, borrar con confirmación) y botón «Agregar» (el navegador reduce la foto a 1600 px antes de subirla).
- **Abono**: monto y si ya se recibió o no. Se puede cambiar en cualquier etapa desde el portal.
- **La revisión no se cobra.**
- **Recordatorios de retiro** (a cliente y a Daniel), contados desde que el equipo queda terminado, sea reparado o devuelto sin reparar: **un recordatorio diario durante la primera semana** («ya está listo para recoger»: siete avisos, uno por día de atención, que se cancelan en cuanto lo recogen), y a los 60 días el aviso final de que, si no lo recoge en 24 horas, el equipo se va a reciclaje. Pasadas esas 24 horas el equipo aparece en el portal como «Confirmar reciclaje»: una persona lo recicla o le da 7 días más, porque reciclar no se puede deshacer. No se deja reciclar mientras el aviso final siga por enviar ni antes de 24 horas de haber salido.
- **Garantía**: se acuerda verbalmente en persona; el sistema no la gestiona.
- **Horario de avisos al cliente**: lunes a viernes, 9:30 a.m. a 6:00 p.m. (hora de Colombia). Fuera de horario se programan para la siguiente ventana.
- **Tono de WhatsApp**: formal, sin exceso de formalidad.

## Arquitectura

```
Portal web (Next.js, PWA) ─► API (Fastify) ─► PostgreSQL
                                     │
WhatsApp (clientes) ◄─► Proveedor ◄──┤
                                     ▼
                        Cola de trabajos (pg-boss, sobre Postgres)
                        envíos, recordatorios, reintentos
```

- `apps/api`: API y trabajos programados (TypeScript).
- `apps/web`: portal (Next.js), mobile-first e instalable como PWA. Hecho: login, todo el flujo del equipo, chats, recordatorios, contabilidad, gastos y almacén.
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
| Desarrollador | Todo lo del dueño, más Salud del sistema y Costos. No se asigna desde el portal (se pone en la base) |

Los permisos se deciden en un solo lugar, `apps/api/src/auth/roles.ts`, por el patrón de la ruta y antes de cada
endpoint; el rol se lee de la base en cada petición, así que cambiarlo o desactivar a alguien aplica al instante (y
desactivar cierra sus sesiones). El dueño administra los usuarios en *Cuenta → Usuarios*: nadie
se desactiva a sí mismo, así que siempre queda un dueño activo. El usuario que ya existía (`cetronik`) quedó como dueño.

## Almacén: venta de productos (portal)

Línea de negocio aparte de las reparaciones: inventario con códigos de barras, venta con descuento automático del stock,
anulaciones y cierre del mes (ventas, costo de lo vendido y ganancia). Sus tablas (`Product`, `StockMovement`,
`ProductSale`, `ProductSaleItem`) y rutas (`/store/*`) no tocan órdenes, pagos ni gastos. Detalle en
[ALMACEN.md](ALMACEN.md).

## Notificaciones al dispositivo

`services/push.ts` envía por Web Push a las suscripciones (`PushSubscription`) cuya sesión sigue abierta y es del negocio. El service worker (`apps/web/public/sw.js`) no guarda nada en caché: solo muestra el aviso y abre la pantalla. Un fallo de envío nunca frena el mensaje o el registro que lo provocó.

## Fases

1. **Base (en curso; falta conectar WhatsApp):** dominio, modelo de datos y flujo del equipo (recepción, búsqueda, cotización, etapas, abono y fecha límite).
2. **WhatsApp:** avisos por etapa, cotización con aprobación y regateo, recordatorios.
   - **Recordatorios automáticos (hecho):** cada minuto, en horario de atención, el API envía los recordatorios vencidos (cotización sin respuesta, retiro a 30 y 60 días) por la cola de mensajes del chat del cliente; sin WhatsApp conectado quedan en cola. Varios vencidos del mismo equipo y tipo salen como un solo aviso; si el equipo ya cambió de etapa o venció el aviso final, el que sobra se cancela; si el chat está en manos de una persona, el aviso queda retenido. La pestaña *Recordatorios* muestra lo que sale y lo enviado, y en *Necesitan a alguien* solo lo que pide una persona: confirmar el reciclaje, un aviso retenido o uno que no se pudo enviar (`services/reminders.ts`).
3. **Portal móvil (hecho):** login, equipos, detalle e historial.
4. **Panel contable (hecho):** ingresos, gastos, utilidad, reparados por tipo.
5. **Pulido:** backups, reportes, despliegue.

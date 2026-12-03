# Cetronik: flujo y arquitectura

Sistema de gestión de reparaciones para el taller de Daniel Moncada. Daniel trabaja desde
**Telegram**; los clientes reciben avisos por **WhatsApp**; el dueño consulta todo en un
**portal web pensado primero para celular** (PWA instalable).

## Telegram y portal: quién hace qué

- **Telegram** (Daniel) se usa solo para **registrar equipos** y **pasar las etapas**.
- **Negociar no existe como opción del cliente.** Si por WhatsApp el cliente quiere negociar o escribe algo que el sistema no entiende, el chat se marca **«Necesita tu ayuda»** (contador en la pestaña Chats del portal) y los avisos automáticos de ese cliente quedan retenidos hasta que Daniel lo atienda, escriba y lo devuelva al sistema.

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

- **Código de orden** `A-00`, `A-01` … `A-99`, `B-00` … `Z-99`; luego vuelve a `A-00` saltando los que siguen en uso. Se envía a Daniel por Telegram al registrar el equipo.
- **Un equipo = una orden = un código.** Si un cliente trae varios, se registran uno por uno.
- **Urgencia**: al registrar el equipo se puede indicar el día límite en que el cliente lo necesita ("para hoy", "para el viernes"). El portal lo marca (Vencido / Para hoy / Para mañana), pone esos equipos primero, los cuenta en la pestaña Equipos y permite filtrarlos con «Urgentes». Pendiente al construir el bot: avisar a Daniel por Telegram al registrar un urgente y un resumen cada mañana. El cliente no recibe nada sobre esto.
- **Abono**: monto y si ya se recibió o no. Se puede cambiar en cualquier etapa desde Telegram.
- **La revisión no se cobra.**
- **Recordatorios de retiro** (a cliente y a Daniel), contados desde que el equipo queda terminado, sea reparado o devuelto sin reparar: a los 30 días, y a los 60 el aviso final de que, si no lo recoge en 24 horas, el equipo se va a reciclaje. Pasadas esas 24 horas el sistema lo marca como reciclado solo; Daniel no confirma nada.
- **Garantía**: se acuerda verbalmente en persona; el sistema no la gestiona.
- **Horario de avisos al cliente**: lunes a viernes, 9:30 a.m. a 6:00 p.m. (hora de Colombia). Fuera de horario se programan para la siguiente ventana.
- **Tono de WhatsApp**: formal, sin exceso de formalidad.

## Bot de Telegram (Daniel)

Código en `apps/api/src/bot/`. Solo atiende los chats de `Tenant.telegramChatIds`; llega por el webhook ya verificado (ver [WEBHOOKS_SECURITY.md](WEBHOOKS_SECURITY.md)) y usa los mismos servicios que el portal, así que las reglas de negocio no se duplican.

| Qué escribe o toca Daniel | Qué pasa |
|---|---|
| `/nuevo` | Asistente paso a paso: nombre completo, celular, equipo, marca, modelo, falla, accesorios, quién lo trae, abono (y si ya lo recibió), fecha límite, autorización de datos y confirmación. Al final entrega el código de orden. Sin la autorización de datos (Ley 1581) no registra. |
| `A-05` (o `/orden A-05`) | Ficha del equipo con los botones de lo que se puede hacer en su etapa. |
| Cotizar / Nueva cotización | Pide mano de obra y repuestos; al cliente queda programado solo el total. |
| Cliente aprobó / rechazó | Registra la respuesta del cliente cuando la dio por otro medio. |
| Reparado: listo · Devolver sin reparar · Entregado | Pasa la etapa. Entregar pide confirmación y muestra el saldo que se cobra. |
| Abono · Abono recibido · Fecha límite | Fija el monto (no suma), lo marca recibido o cambia/quita la urgencia. |
| `/equipos`, `/urgentes`, `/resumen` | Lista del taller con lo urgente primero, solo urgentes, y conteo por etapa. |
| `/cancelar`, `/ayuda` | Salir de lo que esté haciendo, ayuda. |

La conversación a medias se guarda en `BotSession` (sobrevive a reinicios) y caduca a los 30 minutos. Los botones llevan el paso al que pertenecen: uno viejo no empuja otro paso. Si Telegram falla al enviar, la acción ya hecha no se repite.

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

## Fases

1. **Base (en curso; falta conectar WhatsApp y el motor de recordatorios):** dominio, modelo de datos, bot de Telegram (hecho: recepción, búsqueda, cotización, etapas, abono y fecha límite).
2. **WhatsApp:** avisos por etapa, cotización con aprobación y regateo, recordatorios.
3. **Portal móvil (hecho):** login, equipos, detalle e historial.
4. **Panel contable (hecho):** ingresos, gastos, utilidad, reparados por tipo.
5. **Pulido:** backups, reportes, despliegue.

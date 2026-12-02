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

1. **Base (en curso; falta el bot de Telegram y el motor de recordatorios):** dominio, modelo de datos, bot de Telegram (recepción, búsqueda, etapas, abono).
2. **WhatsApp:** avisos por etapa, cotización con aprobación y regateo, recordatorios.
3. **Portal móvil (hecho):** login, equipos, detalle e historial.
4. **Panel contable (hecho):** ingresos, gastos, utilidad, reparados por tipo.
5. **Pulido:** backups, reportes, despliegue.

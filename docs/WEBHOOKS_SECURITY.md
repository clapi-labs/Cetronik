# Cetronik: seguridad del webhook de WhatsApp

Lista de requisitos de la issue #8. Cubre los riesgos R2, R3, R13 y R14 de [THREAT_MODEL.md](THREAT_MODEL.md).
Lo marcado ✅ ya está en `apps/api/src/webhooks/` con pruebas (`webhooks.test.ts`). Lo marcado ⬜ le toca a quien construya el envío por WhatsApp (fase 2).

El bot de Telegram salió del proyecto el 2026-12-21: la ruta `/webhooks/telegram` ya no existe (responde 404) y R1 y R6 ya no aplican.

## Cómo se conecta

`registerWebhooks(app, prisma, config, handlers)` (en `src/index.ts`) monta la ruta con todos los controles de abajo. La lógica solo implementa los `handlers`:

```ts
await registerWebhooks(app, prisma, loadWebhookConfig(), {
  whatsappMessage: async (msg, { tenantId }) => { /* respuestas de clientes */ },
  whatsappStatus: async (st, { tenantId }) => { /* sent / delivered / read / failed */ },
});
```

A un handler solo llegan eventos que ya pasaron la firma, la validación de forma, el negocio (por el número que recibió el mensaje) y la deduplicación. Si el handler lanza un error, el evento se olvida y se responde 500 para que el proveedor reintente.

## 1. Autenticidad del origen

| Requisito | Estado |
|---|---|
| **WhatsApp**: verificar `X-Hub-Signature-256` (HMAC-SHA256 con `WHATSAPP_APP_SECRET`) sobre el **cuerpo crudo**, antes de parsear el JSON; 401 si falla | ✅ |
| **WhatsApp**: el GET de verificación de Meta responde `hub.challenge` solo con el `WHATSAPP_VERIFY_TOKEN` correcto | ✅ |
| Sin secretos configurados, la ruta `/webhooks/whatsapp` **no existe**: nunca quedan abiertas por olvido | ✅ |
| La API no arranca con secretos cortos o con WhatsApp configurado a medias | ✅ |
| Servir los webhooks solo por HTTPS (#5). Si es posible, publicar solo `/webhooks/*` y no el resto de la API | ⬜ despliegue |

## 2. De qué negocio es cada evento

| Requisito | Estado |
|---|---|
| WhatsApp: el negocio se resuelve por `metadata.phone_number_id` (`Tenant.whatsappNumberId`). Un número desconocido se ignora y se registra | ✅ |
| Archivos de clientes: el token de Meta solo se manda a dominios de Meta, por HTTPS y sin seguir redirecciones; el tipo se decide por los bytes y todo lo que no sea foto, audio o video se entrega solo como descarga (`whatsappMedia.ts`, `messageMedia.ts`) | ✅ |

## 3. Respuestas de clientes a cotizaciones (R3)

| Requisito | Estado |
|---|---|
| `answerQuote(..., guard)`: lo que llega por WhatsApp **debe** pasar `{ quoteId, fromPhone, tenantId }` | ✅ |
| Un botón de una cotización ya reemplazada (v1 cuando la vigente es v2) se rechaza con `QuoteAnswerRejected` y no cambia nada | ✅ |
| Solo responde el celular del cliente o el de quien entregó el equipo; otro número se rechaza | ✅ |
| Una orden de otro negocio da «no encontrada» | ✅ |
| Una segunda respuesta a una cotización ya contestada no aplica | ✅ |
| El payload de los botones de la plantilla lleva el id de la cotización, por ejemplo `APPROVE:<quoteId>` o `REJECT:<quoteId>`, **nunca** solo el código de orden (R19) | ⬜ plantillas (#4) |
| Ante `QuoteAnswerRejected`, responder al cliente que esa cotización ya no está vigente y marcar el chat «Necesita tu ayuda» | ⬜ envío (fase 2) |
| El texto libre del cliente nunca cambia estados: solo los botones con payload válido. El resto pasa a Daniel por el portal | ✅ `services/inbound.ts`: nada de lo que escribe el cliente cambia el equipo |

## 4. Repeticiones y reenvíos (R13)

| Requisito | Estado |
|---|---|
| Tabla `InboundEvent` con índice único (`channel`, `externalId`). WhatsApp se deduplica por id de mensaje y por id+estado en los estados de entrega | ✅ |
| Si el handler falla, el evento se borra de `InboundEvent` y se responde 500, así el reintento del proveedor sí se procesa | ✅ |
| No se rechazan eventos por antigüedad. Meta reintenta hasta 7 días, así que cortar por edad perdería mensajes legítimos tras una caída. La firma más la deduplicación cubren el reenvío | ✅ (decisión) |
| Un trabajo periódico que borre de `InboundEvent` lo que tenga más de 30 días | ✅ `pruneInboundEvents`, al arrancar y cada 6 horas |
| Las operaciones de dinero (abono, precio) son idempotentes por sí mismas: «fijar el abono en X», no «sumar X» | ✅ `setDeposit` fija el monto; la entrega pide confirmación antes de cobrar el saldo |

## 5. Validación de entradas (R14)

| Requisito | Estado |
|---|---|
| Cuerpo máximo de 256 KB (413 si se pasa); JSON roto o con forma desconocida se ignora con 200 | ✅ |
| Validación con zod de lo que se usa: ids, `from` solo dígitos (8–15), textos de hasta 4096, payloads de botones de hasta 256, máximo 100 mensajes por entrega | ✅ |
| No construir SQL con texto del usuario: solo Prisma con parámetros | ✅ |
| No mostrar texto de clientes con `dangerouslySetInnerHTML` en el portal | ⬜ portal |

## 6. Límites de frecuencia

| Requisito | Estado |
|---|---|
| 300 solicitudes por minuto por IP en los POST de webhooks y 20 en la verificación GET. Con `TRUST_PROXY` (#7) se cuenta la IP real | ✅ |
| Límite de mensajes manuales del portal a clientes y alerta a Daniel (R11) | ⬜ |

## 7. Logs

| Requisito | Estado |
|---|---|
| Nunca se registran headers, firmas ni cuerpos de webhooks. Solo `ip` o `numberId` cuando algo se rechaza | ✅ |
| Alertar cuando haya muchas firmas inválidas en poco tiempo (posible ataque o secreto rotado sin actualizar) | ⬜ despliegue |

## Revisión del envío por WhatsApp (fase 2)

Al revisar el código que envía y recibe por WhatsApp, comprobar que:

- [ ] no hay otra ruta que reciba eventos fuera de `registerWebhooks`;
- [ ] todo `answerQuote` que venga de WhatsApp pasa `guard`;
- [ ] los botones de las plantillas llevan el id de la cotización;
- [ ] los handlers solo usan el `tenantId` del contexto (nunca uno que venga en el mensaje);
- [ ] ningún handler escribe el mensaje completo en el log;
- [ ] hay pruebas de cada caso con entradas inválidas.

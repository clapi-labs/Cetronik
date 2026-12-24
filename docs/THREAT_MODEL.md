# Cetronik: modelo de amenazas

Revisión del 2026-12-02 (issue #6), hecha sobre `docs/ARCHITECTURE.md`, `apps/api/prisma/schema.prisma` y el código de `apps/api` y `apps/web`. Se debe actualizar al cerrar cada fase (#11).

## Qué protegemos

| Activo | Por qué importa |
|---|---|
| Datos de clientes: nombre completo, celular, quién entrega el equipo y su celular | Son datos personales (Ley 1581, #10). Si se filtran, se pueden usar para estafas por WhatsApp haciéndose pasar por el taller. |
| Estado de las órdenes y cotizaciones | Una aprobación o un rechazo falsos cambian lo que se repara y lo que se cobra. Un reciclaje indebido destruye el equipo de un cliente. |
| Dinero: abonos, precio final, pagos y gastos | Manipularlos falsea la contabilidad y lo que se le cobra al cliente. |
| El número de WhatsApp del negocio | Si alguien lo usa, habla con los clientes en nombre de Cetronik. |
| Credenciales: usuario `cetronik`, `SESSION_SECRET`, token y secretos de WhatsApp, acceso a la base de datos | Con cualquiera de ellas se obtiene uno o varios de los activos anteriores. |

## Quién podría atacar

- **Alguien de internet** que encuentra el portal o las URL de los webhooks. Es el atacante más probable y no necesita saber nada del negocio.
- **Un cliente o alguien que conoce un cliente**: conoce un código de orden (va en la cinta del equipo) y puede escribir al WhatsApp del negocio.
- **Alguien con acceso a los dispositivos de Daniel o del dueño**: celular perdido, robo de la cuenta de WhatsApp o del chip.
- **Un empleado o exempleado** que conoce la contraseña única del portal.
- **Alguien con acceso a la infraestructura o al repositorio**: servidor, base de datos, backups o GitHub.

## Puntos de entrada

1. **Portal** (Next.js → `/api/*` → Fastify). Lo usan una o varias personas, cada una con su usuario y su rol (dueño o desarrollador), con una cookie de sesión firmada ligada a una sesión guardada en la base. *Implementado.*
2. **Webhook de Telegram**: ya no existe. El bot salió del proyecto (2026-12-21) y la ruta `/webhooks/telegram` responde 404.
3. **Webhook de WhatsApp**: respuestas de los clientes y botones Aprobar / Rechazar. *Pendiente (fase 2).*
4. **Trabajos programados.** Corren dentro del proceso de la API: recordatorios vencidos, reintento de archivos de WhatsApp, vigilante de la base (solo logs) y conservación de datos. El reciclaje se confirma desde el portal (autenticado por la sesión). *Parcial.*
5. **Base de datos, servidor, backups y repositorio.**

## Riesgos por prioridad

Prioridades: **Crítica** se resuelve antes de exponer el componente a internet; **Alta** antes de salir a producción; **Media** en la fase 5 o antes; **Baja** cuando haya oportunidad.

### Críticos

| # | Riesgo | Escenario | Mitigación | Estado |
|---|---|---|---|---|
| R1 | **Suplantar a Daniel con updates falsos de Telegram** | El webhook de Telegram es una URL pública. Si no se verifica su origen, cualquiera puede enviar un update con el `chat.id` de Daniel y registrar equipos, cambiar etapas y abonos o marcar equipos como entregados. La lista de chats autorizados no protege nada si el update no viene de Telegram. | Registrar el webhook con `secret_token` y rechazar todo request cuyo `X-Telegram-Bot-Api-Secret-Token` no coincida (comparación en tiempo constante). Usar una ruta difícil de adivinar. Ignorar y registrar los chats no autorizados. | Ya no aplica: el bot de Telegram salió del proyecto (2026-12-21) |
| R2 | **Aprobaciones o rechazos falsos de cotizaciones por WhatsApp** | Si no se verifica `X-Hub-Signature-256`, un POST falso aprueba una cotización (el equipo pasa a reparación y queda fijado el precio) o la rechaza. | Verificar el HMAC-SHA256 con el App Secret sobre el **cuerpo crudo**, antes de parsearlo. Responder 401 si falla. | Pendiente (#8) |
| R3 | **Botón viejo o respuesta de otro número que aprueba la cotización equivocada** | `answerQuote(orderId, …)` aplica la respuesta a la **última versión** de la cotización y no verifica quién responde. Si Daniel re-cotiza (v1 → v2) y el cliente pulsa «Aprobar» en el mensaje viejo, queda aprobada la v2 con un precio que el cliente nunca vio. Si el webhook resuelve la orden por el código escrito en el texto, otro número podría responder por una orden ajena. | Poner en el payload del botón el id (o versión) de la cotización y rechazar la respuesta si no es la vigente. Exigir que el número que responde sea el del cliente de la orden (o el de quien entregó) y que la orden sea del mismo tenant. Hacer `answerQuote` idempotente por id de mensaje de WhatsApp. | Pendiente (#8) |
| R4 | **Reciclar un equipo sin que el cliente haya recibido el aviso** | El reciclaje automático se programa 24 h después del aviso final. Si el aviso falla, queda «En cola» (el proveedor no está conectado o el chat está pausado) o sale fuera del horario de avisos, el equipo se recicla sin que el cliente lo supiera. Esto puede traer reclamos legales y pérdida de bienes de terceros. | El trabajo `AUTO_RECYCLE` solo procede si el mensaje final tiene estado `SENT`/`DELIVERED`, y cuenta las 24 h desde la entrega efectiva. Si no, reprograma y avisa a Daniel. Registrar la evidencia en `OrderEvent`. | Pendiente (fase 2) |

### Altos

| # | Riesgo | Escenario | Mitigación | Estado |
|---|---|---|---|---|
| R5 | **Robo de la sesión del portal sin forma de revocarla** | La sesión es un token HMAC sin estado, válido por 14 días. «Cerrar sesión» solo borra la cookie: una cookie copiada (celular prestado, malware) sigue funcionando hasta que vence. Tampoco existe cambio de contraseña, y la única forma de invalidar todo es rotar `SESSION_SECRET`. | Agregar una versión de sesión por usuario (`User.sessionVersion`, incluida en el token y verificada en cada request), que se incrementa al cerrar sesión «en todos los dispositivos» y al cambiar la contraseña. Agregar el cambio de contraseña con un mínimo de 12 caracteres. Considerar una expiración por inactividad. | Mitigado: versión de sesión y cambio de contraseña (#7); sesión deslizante que vence a los 14 días sin uso; cada token va ligado a una sesión en la base, así que «Cerrar sesión» la invalida en el servidor y en Cuenta se ve y se cierra cada dispositivo (#29). |
| R6 | **Cuenta de Telegram de Daniel comprometida** | Por robo del celular, duplicación del chip o sesión abierta en otro equipo, el atacante opera el bot como Daniel. | Verificación en dos pasos de Telegram con contraseña (no solo SMS). Revisar las sesiones activas. Que el bot avise al portal de cambios sensibles (abonos, entregas, precios). Permitir quitar el chat autorizado desde el portal. | Ya no aplica: el bot de Telegram salió del proyecto (2026-12-21) |
| R7 | **Usuario `demo` con la misma contraseña que el real** | `seed --demo` crea `demo` con la misma `CETRONIK_PASSWORD`. Si alguien recibe el acceso demo para ver el portal, también tiene el acceso real con el usuario `cetronik`. Además, volver a correr el seed resetea la contraseña real sin avisar. | Exigir una variable aparte (`DEMO_PASSWORD`) para el usuario demo y no crear el negocio demo en producción. Que el seed no sobrescriba una contraseña existente salvo con una bandera explícita. | Pendiente (#7) |
| R8 | **Límite de intentos de login inútil detrás del proxy** | El navegador llega a la API a través del rewrite de Next, así que la API ve siempre la IP del servidor de Next. El límite de 8 por minuto es entonces **global**: un atacante bloquea el login del dueño, y si más adelante se configura `trustProxy` sin cuidado, falsear `X-Forwarded-For` lo esquiva. | Configurar `trustProxy` solo para la IP del proxy y propagar la IP real del cliente. Además del límite por IP, agregar un bloqueo progresivo por usuario (con espera creciente, sin bloqueo permanente) y registrar los intentos fallidos. | Pendiente (#7) |
| R9 | **API y base de datos expuestas directamente** | `index.ts` escucha en `0.0.0.0` y `docker-compose.yml` publica Postgres en `5432` en todas las interfaces con la clave `cetronik`. Si el servidor de producción se arma igual, la API queda accesible sin pasar por Next y la base de datos queda abierta a internet. | En producción, la API escucha solo en la red interna o en `127.0.0.1`. Postgres no se publica, usa una contraseña fuerte, TLS y un usuario de aplicación con permisos mínimos (sin dueño del esquema; las migraciones se corren con otro usuario). | Pendiente (#9) |
| R10 | **Filtración de los secretos** | Los secretos de WhatsApp y `SESSION_SECRET` terminan en el repo, en issues, en chats o en logs. | `.env` ya está en `.gitignore` y no hay secretos en el historial (revisado el 2026-12-02). Mantenerlos en un gestor de secretos, activar *secret scanning* en GitHub, no registrar en logs headers ni bodies de los webhooks y tener un procedimiento de rotación. | Parcial (#9) |

### Medios

| # | Riesgo | Escenario | Mitigación | Estado |
|---|---|---|---|---|
| R11 | **Mensajes de phishing a clientes desde el portal** | Con la sesión del portal (R5) se puede escribir a cualquier cliente desde el número oficial («consigne aquí el saldo…»). | Mitigar R5. Registrar quién y cuándo envía cada mensaje `AGENT`. Considerar un límite de mensajes por hora y una alerta a Daniel cuando se envía un mensaje manual. | Parcial: R5 mitigado; cada mensaje escrito desde el portal guarda quién lo mandó (`Message.sentById`, se ve en el chat: «Taller · Daniel») y el usuario de solo lectura no puede escribir (#30). Falta el límite por hora y la alerta. |
| R12 | **Cambios de dinero o estado sin autor** | `OrderEvent` registra qué cambió, pero no quién lo cambió ni por qué canal (portal, WhatsApp o sistema). Ante una disputa por un abono no hay rastro confiable. | Agregar `actor` y `channel` a `OrderEvent` y registrar todo cambio de abono, precio, pagos y gastos (incluido el borrado de gastos, que hoy es definitivo). | Parcial (#30): cada persona entra con su usuario y lo que hace en el portal queda a su nombre (`OrderEvent.actorId`, quién vendió, anuló o movió el inventario). Falta el rastro de los gastos. |
| R13 | **Mensajes de webhook repetidos o reenviados** | WhatsApp reintenta las entregas, y un atacante con un mensaje válido podría reenviarlo. Un abono podría registrarse dos veces o una respuesta procesarse doble. | Guardar el id del update o mensaje con índice único y descartar los duplicados. Rechazar los updates con más de ~5 min de antigüedad. | Pendiente (#8) |
| R14 | **Datos sin validar desde los webhooks** | Montos, celulares, códigos y textos libres que vienen de WhatsApp. | Reusar las reglas de `domain/` (código, celular E.164, montos enteros ≥ 0 con tope) y zod en cada handler. Limitar el largo de los textos libres. React ya escapa al renderizar: no usar `dangerouslySetInnerHTML` con texto de clientes. | Pendiente (#8) |
| R15 | **CSRF y cabeceras del portal** | Hoy está mitigado en parte: la cookie es `SameSite=Lax` y la API solo procesa JSON (Fastify responde 415 a formularios `urlencoded`/`multipart`, y un cuerpo `text/plain` llega como texto y zod lo rechaza). No hay CSP ni HSTS. | Mantener la regla «solo JSON». Agregar una verificación de `Origin` en los métodos que modifican datos y CSP y `Strict-Transport-Security` en Next. Comprobar que la cookie sea `Secure` (depende de `NODE_ENV=production`; si se despliega sin esa variable, la cookie viaja sin `Secure`). | Parcial (#7) |
| R16 | **Fotos de recepción expuestas** | Las fotos (que pueden mostrar seriales, direcciones o personas) no deben quedar accesibles sin sesión ni desde otro negocio, ni servir de vehículo para contenido activo. | Los bytes viven en la base (sin URL pública). `GET /photos/:id` exige sesión y filtra por negocio (404 si es de otro). Formato validado por los bytes (JPG/PNG/WebP; SVG, HTML y PDF se rechazan), máx. 5 MB y 3 por equipo, `nosniff` + CSP `default-src 'none'`; `Cache-Control: private, no-cache` con ETag: el navegador la guarda pero la revalida siempre contra la sesión, así que tras cerrar sesión o borrarla no se vuelve a ver. Se borran al anonimizar al cliente. | Mitigado |
| R17 | **Backups sin cifrar o que no restauran** | Se pierde la base de datos o se filtra un dump. | Backups cifrados, fuera del servidor, con prueba de restauración periódica. | Pendiente (#9) |
| R18 | **Conservación indefinida de los datos personales** | Clientes con equipos entregados o reciclados hace años siguen con su nombre y celular guardados. | Definir el plazo de conservación y anonimizar después (#10). | Mitigado: trabajo automático (#19) |

### Bajos

| # | Riesgo | Mitigación |
|---|---|---|
| R19 | Los códigos de orden (`A-00`…`Z-99`) son fáciles de adivinar | No usar el código como prueba de identidad en ningún canal. En WhatsApp la identidad es el número del cliente (ver R3). |
| R20 | Logs con datos personales: el logger de Fastify registra las URL, incluida la búsqueda `?q=` con nombres o celulares | Redactar `q` en los logs y definir una retención de logs corta. |
| R21 | Dependencias vulnerables | `npm audit` sin hallazgos el 2026-12-02. Activar Dependabot y correr `npm audit` en CI. |
| R22 | La rama `main` no se puede proteger con el plan actual de GitHub | Pasar a GitHub Team o Pro, o acordar revisión obligatoria por PR. Activar 2FA obligatorio en la organización `clapi-labs`. |

## Lo que ya está bien

- Contraseña con scrypt y sal aleatoria, comparación en tiempo constante y hash ficticio para no revelar si un usuario existe.
- Sesión firmada con HMAC-SHA256 y verificada en tiempo constante. La cookie es `HttpOnly` y `SameSite=Lax`, y `SESSION_SECRET` exige al menos 32 caracteres.
- Todas las consultas del portal filtran por `tenantId` de la sesión, y hay pruebas de aislamiento entre negocios.
- Permisos por rol decididos en un solo lugar (`auth/roles.ts`), por el patrón de la ruta y antes de cada endpoint: el operador no llega a la contabilidad, los gastos, el cierre del Almacén ni los usuarios, y el de solo lectura no cambia nada. El rol se lee de la base en cada petición, así que un cambio de rol o una desactivación aplican al instante (#30).
- Las entradas del portal se validan con zod, con límites de largo y de montos.
- Cabeceras `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` y `Cache-Control: no-store` en la API.

## Notificaciones

- El aviso lleva el nombre del cliente y el comienzo de su mensaje, y se ve en la pantalla bloqueada del dispositivo que las activó. El contenido viaja cifrado hasta ese dispositivo.
- Solo se aceptan direcciones de los servicios de avisos de Google, Mozilla, Apple y Microsoft, para que nadie ponga al servidor a escribir a otra parte.
- La llave privada de firma está en la base (`Setting`); quien lea la base o un respaldo sin cifrar podría enviar avisos a los dispositivos suscritos.

## Siguientes pasos

1. **Antes de exponer los webhooks (fase 1 y 2):** R1, R2, R3, R13 y R14. Van en #8, y la revisión de código queda en #11.
2. **Antes de producción:** R4, R5, R7, R8, R9 y R10 (#7 y #9).
3. **Fase 5:** R11, R12, R15, R16, R17 y R18. Los bajos, cuando haya oportunidad.

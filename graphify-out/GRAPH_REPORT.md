# Graph Report - Cetronik  (2026-12-09)

## Corpus Check
- 159 files · ~131,470 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1137 nodes · 2651 edges · 90 communities (76 shown, 14 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 35 edges (avg confidence: 0.78)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0ec7696e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Pantallas del portal y Chats
- Reglas del negocio y plantillas
- Servicios, errores y datos de ejemplo
- API Fastify y pruebas HTTP
- Paquete de la API
- Configuración TypeScript del portal
- Paquete del portal
- Paquete raíz y herramientas de lint
- Arquitectura y reglas del negocio
- Configuración TypeScript de la API
- Esquema de base de datos
- Layout y marca del portal
- Prueba de extremo a extremo
- Chequeo de licencias (CI)
- Migración de conversaciones
- Migración: urgencia (neededBy)
- webhooks.test.ts
- Cetronik: seguridad de webhooks y del bot de Telegram
- Cetronik: protección de datos personales (Ley 1581 de 2012)
- proxy.ts
- pull_request_template.md
- Seguridad
- 20261203020000_session_version/migration.sql
- 20261203030000_inbound_events/migration.sql
- 20261203040000_customer_consent/migration.sql
- scenarios.test.ts
- 20261203070000_order_photos/migration.sql
- app.ts
- engine.test.ts
- app.test.ts
- 20261203050000_bot_sessions/migration.sql
- flows.test.ts
- 20261203060000_bot_pending/migration.sql
- LoginThrottle
- webhooks.test.ts
- telegram.ts
- webhook.test.ts
- 20261203080000_photo_album/migration.sql
- lib/format.ts
- conversaciones/page.tsx
- gastos/page.tsx
- types.ts
- hashPassword
- DailyChart.tsx
- Photos.tsx
- engine.test.ts
- src/config.ts
- webhook.test.ts
- flows.test.ts
- privacy.ts
- orders.ts
- orderStatus.ts
- webhooks.test.ts
- photos.ts
- Respaldos de la base de datos (#17)
- src/config.ts
- createOrder
- Reminders.tsx
- Despliegue a producción (#18)
- thumbs.test.ts
- ¿Hasta cuándo las fotos viven en Postgres? (#22)
- Cetronik: secretos, accesos e infraestructura
- restore-test.sh
- Monitoreo y alertas (#23)
- Cetronik: modelo de amenazas
- backup.sh
- Accesibilidad (#26)
- Riesgos por prioridad
- 20261208000000_login_attempts/migration.sql
- 20261208010000_photo_thumb/migration.sql
- template.ts
- urgency.ts
- intent.ts
- app/layout.tsx
- Almacén: inventario y venta de productos
- 20261209000000_store/migration.sql
- 20261209020000_user_roles/migration.sql
- 20261209010000_user_sessions/migration.sql
- 20261209030000_message_sender/migration.sql

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 64 edges
2. `createOrder()` - 39 edges
3. `hashPassword()` - 29 edges
4. `bogotaDay()` - 29 edges
5. `registerStoreRoutes()` - 25 edges
6. `@prisma/client` - 23 edges
7. `sendQuote()` - 23 edges
8. `money()` - 23 edges
9. `changeStatus()` - 21 edges
10. `answerQuote()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `Código de orden A-00 … Z-99` --references--> `normalizeCode()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Recordatorios diarios de cotización (5 días)` --references--> `isAwaitingQuoteAnswer()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Cetronik (gestión de reparaciones)` --references--> `normalizeColombianMobile()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/phone.ts
- `Código de orden A-00 … Z-99` --implements--> `nextAvailableCode()`  [EXTRACTED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Regateo de la cotización` --references--> `TRANSITIONS`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Programación de recordatorios** — quote_reminders_rule, pickup_reminders_rule, auto_recycle_rule, business_hours_rule [EXTRACTED 1.00]

## Communities (90 total, 14 thin omitted)

### Community 0 - "Pantallas del portal y Chats"
Cohesion: 0.14
Nodes (9): AppShell(), ClientMenu(), isActive(), NAV, NavItem, ApiError, MeContext, useCanEdit() (+1 more)

### Community 1 - "Reglas del negocio y plantillas"
Cohesion: 0.16
Nodes (20): login(), prisma, suffix, completeReminder(), countDueReminders(), dismissReminder(), LABEL, listOrderReminders() (+12 more)

### Community 2 - "Servicios, errores y datos de ejemplo"
Cohesion: 0.21
Nodes (5): lockFor(), LoginThrottle, prisma, suffix, user()

### Community 4 - "Paquete de la API"
Cohesion: 0.04
Nodes (44): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, sharp, zod (+36 more)

### Community 5 - "Configuración TypeScript del portal"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 6 - "Paquete del portal"
Cohesion: 0.07
Nodes (26): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+18 more)

### Community 7 - "Paquete raíz y herramientas de lint"
Cohesion: 0.07
Nodes (27): axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next, devDependencies (+19 more)

### Community 8 - "Arquitectura y reglas del negocio"
Cohesion: 0.19
Nodes (13): Panel contable, Identidad: Cetronik manda, CLAPI SOLUTIONS firma, Cetronik (gestión de reparaciones), Pestaña Chats (seguimiento de WhatsApp), Abono (monto y si fue recibido), PostgreSQL 16 (docker-compose), Cetronik: flujo y arquitectura, Cola de trabajos pg-boss (+5 more)

### Community 9 - "Configuración TypeScript de la API"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 10 - "Esquema de base de datos"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 11 - "Layout y marca del portal"
Cohesion: 0.07
Nodes (65): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+57 more)

### Community 12 - "Prueba de extremo a extremo"
Cohesion: 0.38
Nodes (6): axe_check(), Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, Revisa la pantalla tal como está ahora (con lo que haya abierto) y falla con el, reseed(), run(), step()

### Community 13 - "Chequeo de licencias (CI)"
Cohesion: 0.50
Nodes (4): ALLOWED, bad, lock, ok()

### Community 22 - "webhooks.test.ts"
Cohesion: 0.18
Nodes (12): clean(), firstTime(), forget(), pickPhoto(), RATE, registerWebhooks(), telegramUpdate, waMessage (+4 more)

### Community 23 - "Cetronik: seguridad de webhooks y del bot de Telegram"
Cohesion: 0.20
Nodes (10): 1. Autenticidad del origen, 2. Quién puede usar el bot, 3. Respuestas de clientes a cotizaciones (R3), 4. Repeticiones y reenvíos (R13), 5. Validación de entradas (R14), 6. Límites de frecuencia, 7. Logs, Cetronik: seguridad de webhooks y del bot de Telegram (+2 more)

### Community 24 - "Cetronik: protección de datos personales (Ley 1581 de 2012)"
Cohesion: 0.17
Nodes (11): 1. Qué datos se tratan y para qué, 2.1 Guion verbal para Daniel (en el local), 2.2 Primer mensaje de WhatsApp (refuerzo y prueba escrita), 2.3 Cartel en el local (aviso de privacidad), 2. Autorización del titular, 3. Política de tratamiento de datos (borrador), 4. Procedimiento para atender solicitudes, 5. Plazo de conservación (implementado) (+3 more)

### Community 25 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 26 - "pull_request_template.md"
Cohesion: 0.40
Nodes (4): Antes de unir, Cómo se probó, Qué cambia y por qué, Revisar con cuidado

### Community 27 - "Seguridad"
Cohesion: 0.40
Nodes (4): Cómo reportar un problema, Qué revisa el CI en cada pull request, Reglas del proyecto, Seguridad

### Community 32 - "scenarios.test.ts"
Cohesion: 0.18
Nodes (8): Ctx, prisma, S, Scenario, Setup, Stage, Step, suffix

### Community 34 - "app.ts"
Cohesion: 0.14
Nodes (26): buildApp(), fastify, FastifyRequest, SAFE_METHODS, Session, buildReport(), Report, reportFileName() (+18 more)

### Community 35 - "engine.test.ts"
Cohesion: 0.13
Nodes (27): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+19 more)

### Community 36 - "app.test.ts"
Cohesion: 0.09
Nodes (28): customer, prisma, SECRET, suffix, today, deviceLabel(), b64(), createSession() (+20 more)

### Community 38 - "flows.test.ts"
Cohesion: 0.11
Nodes (18): Doc, pdfText(), pesos(), reportToPdf(), trunc(), width(), summaryRows(), login() (+10 more)

### Community 40 - "LoginThrottle"
Cohesion: 0.13
Nodes (35): cannot(), CLOSED, Env, execute(), findOrder(), handleConfirmation(), handleInstructions(), handlePhoto() (+27 more)

### Community 41 - "webhooks.test.ts"
Cohesion: 0.18
Nodes (15): DomainError, NotFoundError, ConversationListItem, Db, queueCustomerNotice(), recordMessage(), RecordMessageInput, sendAgentMessage() (+7 more)

### Community 42 - "telegram.ts"
Cohesion: 0.33
Nodes (4): createTelegramApi(), Fetch, isBotToken(), setWebhook()

### Community 43 - "webhook.test.ts"
Cohesion: 0.17
Nodes (11): config, prisma, retentionTimer, shutdown(), watchdog, watchdogTimer, webhookConfig, loadWebhookConfig() (+3 more)

### Community 48 - "lib/format.ts"
Cohesion: 0.15
Nodes (26): EquipoPage(), QUOTE_STATUS, EquiposPage(), Filter, usePagedOrders(), ACCEPTED, Photos(), photoSrc() (+18 more)

### Community 49 - "conversaciones/page.tsx"
Cohesion: 0.18
Nodes (15): Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab(), messageTime(), nameOf(), sameDay() (+7 more)

### Community 50 - "gastos/page.tsx"
Cohesion: 0.28
Nodes (11): CierrePage(), ContabilidadPage(), PeriodPicker(), usePeriod(), addDays(), PAYMENT_LABEL, todayBogota(), Preset (+3 more)

### Community 51 - "types.ts"
Cohesion: 0.10
Nodes (26): Line, METHODS, VenderPage(), Filter, ProductosPage(), BarcodeDetectorCtor, BarcodeDetectorLike, CameraButton() (+18 more)

### Community 52 - "hashPassword"
Cohesion: 0.22
Nodes (5): Biz, customer, prisma, SECRET, suffix

### Community 53 - "DailyChart.tsx"
Cohesion: 0.26
Nodes (10): CATEGORIES, GastosPage(), DailyChart(), dayLabel(), niceCeil(), Point, dateOnly(), money() (+2 more)

### Community 54 - "Photos.tsx"
Cohesion: 0.14
Nodes (26): hashPassword(), passwordProblem(), scrypt, verifyPassword(), forbiddenReason(), OWNER_ONLY, ROLE_LABEL, SAFE_METHODS (+18 more)

### Community 55 - "engine.test.ts"
Cohesion: 0.11
Nodes (17): BotDeps, chat(), chatFor(), mk(), person(), prisma, suffix, newCtx() (+9 more)

### Community 56 - "src/config.ts"
Cohesion: 0.30
Nodes (14): BuiltMessage, cop, deliveredMessage(), device(), firstName(), hello(), MessageContext, pickupFinalMessage() (+6 more)

### Community 57 - "webhook.test.ts"
Cohesion: 0.29
Nodes (5): api, CHAT, prisma, sent, suffix

### Community 58 - "flows.test.ts"
Cohesion: 0.17
Nodes (7): ana, luis, made, notices(), prisma, suffix, templates()

### Community 59 - "privacy.ts"
Cohesion: 0.20
Nodes (13): retention(), anonymizeCustomer(), CLOSED, CONSENT_CHANNELS, ConsentChannel, customersDueForAnonymization(), Db, dueEverywhere() (+5 more)

### Community 60 - "orders.ts"
Cohesion: 0.24
Nodes (10): normalizeColombianMobile(), ChangeStatusOptions, clean(), CreateOrderInput, FIELD_LABEL, Tx, updateOrder(), UpdateOrderInput (+2 more)

### Community 61 - "orderStatus.ts"
Cohesion: 0.24
Nodes (7): bogotaHour(), dbIsUp(), Watchdog, brokenDb, hangingDb, prisma, suffix

### Community 62 - "webhooks.test.ts"
Cohesion: 0.17
Nodes (11): TelegramMessage, WhatsAppStatus, safeEqual(), signWhatsAppBody(), verifyTelegramSecret(), verifyWhatsAppSignature(), CHAT, prisma (+3 more)

### Community 63 - "photos.ts"
Cohesion: 0.11
Nodes (17): bot(), jpeg(), login(), prisma, suffix, tenant(), makeThumb(), shrinkIfLarge() (+9 more)

### Community 64 - "Respaldos de la base de datos (#17)"
Cohesion: 0.22
Nodes (9): Configuración (una vez), Lo que este procedimiento NO cubre, Probar un respaldo (se hace cada semana, automatizado), Quién recibe los avisos, Qué hay, Recuperación real (se perdió la base), Respaldos de la base de datos (#17), Restaurar (+1 more)

### Community 65 - "src/config.ts"
Cohesion: 0.36
Nodes (6): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET

### Community 66 - "createOrder"
Cohesion: 0.15
Nodes (23): @prisma/client, seed(), tenant(), demoData(), prisma, wantsDemo, paid(), cancelReminders() (+15 more)

### Community 67 - "Reminders.tsx"
Cohesion: 0.18
Nodes (14): RecordatoriosPage(), VIEWS, device(), firstName(), hint(), ReminderRow(), stateText(), TITLE (+6 more)

### Community 68 - "Despliegue a producción (#18)"
Cohesion: 0.25
Nodes (8): Actualizar (sin perder datos), Despliegue a producción (#18), Entorno de pruebas (separado del real), Operación del día a día, Pendiente que no se puede hacer desde el código, Primer despliegue, Qué hay en el repositorio, Volver a la versión anterior (en minutos)

### Community 69 - "thumbs.test.ts"
Cohesion: 0.18
Nodes (20): KIND_LABEL, ProductoPage(), VentasPage(), CuentaPage(), DeviceSession, ROLE_HELP, ROLES, UsuariosPage() (+12 more)

### Community 70 - "¿Hasta cuándo las fotos viven en Postgres? (#22)"
Cohesion: 0.29
Nodes (6): Cómo medirlo (a los 3 meses y luego cada 6), Estimación (supuestos), ¿Hasta cuándo las fotos viven en Postgres? (#22), Lo que ya se hizo para que crezca despacio, Plan de migración (cuando se cruce un umbral), Por qué quedarse

### Community 71 - "Cetronik: secretos, accesos e infraestructura"
Cohesion: 0.29
Nodes (7): 1. Secretos, 2. GitHub: organización `clapi-labs` y repositorio, 3. Base de datos, 4. Backups, 5. Dependencias, Cetronik: secretos, accesos e infraestructura, Resumen de lo que requiere a una persona

### Community 72 - "restore-test.sh"
Cohesion: 0.38
Nodes (4): alert(), on_error(), restore-test.sh script, summary()

### Community 73 - "Monitoreo y alertas (#23)"
Cohesion: 0.33
Nodes (5): Configurarlo, Logs, Monitoreo y alertas (#23), Prueba de que funciona, Qué se vigila

### Community 74 - "Cetronik: modelo de amenazas"
Cohesion: 0.33
Nodes (6): Cetronik: modelo de amenazas, Lo que ya está bien, Puntos de entrada, Quién podría atacar, Qué protegemos, Siguientes pasos

### Community 75 - "backup.sh"
Cohesion: 0.53
Nodes (4): alert(), on_error(), prune(), backup.sh script

### Community 76 - "Accesibilidad (#26)"
Cohesion: 0.40
Nodes (4): Accesibilidad (#26), Qué NO se puede automatizar (se hace a mano), Qué se revisa solo (en cada PR), Reglas para el código nuevo

### Community 78 - "Riesgos por prioridad"
Cohesion: 0.40
Nodes (5): Altos, Bajos, Críticos, Medios, Riesgos por prioridad

### Community 81 - "template.ts"
Cohesion: 0.23
Nodes (19): addDays(), cleanText(), isSkip(), norm(), parseDay(), parseMoney(), parseOrderCode(), parseYesNo() (+11 more)

### Community 82 - "urgency.ts"
Cohesion: 0.31
Nodes (11): register(), dayText(), dayNumber(), daysUntil(), isPressing(), Urgency, URGENCY_RANK, urgencyOf() (+3 more)

### Community 83 - "intent.ts"
Cohesion: 0.27
Nodes (11): amountAfter(), amounts(), Instruction, instructionLines(), Intent, LineResult, norm(), parseInstruction() (+3 more)

### Community 84 - "app/layout.tsx"
Cohesion: 0.28
Nodes (4): metadata, sora, viewport, BRAND

### Community 85 - "Almacén: inventario y venta de productos"
Cohesion: 0.22
Nodes (8): Almacén: inventario y venta de productos, API, Códigos de barras, Migración, Pendiente / decisiones, Qué hace, Reglas, Separado de las reparaciones

### Community 86 - "20261209000000_store/migration.sql"
Cohesion: 0.80
Nodes (4): "Product", "ProductSale", "ProductSaleItem", "StockMovement"

### Community 87 - "20261209020000_user_roles/migration.sql"
Cohesion: 0.70
Nodes (4): "OrderEvent", "ProductSale", "StockMovement", "User"

## Knowledge Gaps
- **360 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+355 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **14 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `flows.test.ts` to `Pantallas del portal y Chats`, `types.ts`?**
  _High betweenness centrality (0.184) - this node is a cross-community bridge._
- **Why does `ClientMenu()` connect `Pantallas del portal y Chats` to `thumbs.test.ts`, `flows.test.ts`?**
  _High betweenness centrality (0.151) - this node is a cross-community bridge._
- **Why does `api()` connect `thumbs.test.ts` to `Pantallas del portal y Chats`, `Reminders.tsx`, `lib/format.ts`, `conversaciones/page.tsx`, `types.ts`, `app/layout.tsx`, `DailyChart.tsx`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `buildApp()` (e.g. with `user()` and `err()`) actually correct?**
  _`buildApp()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _360 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pantallas del portal y Chats` be split into smaller, more focused modules?**
  _Cohesion score 0.13970588235294118 - nodes in this community are weakly interconnected._
- **Should `Paquete de la API` be split into smaller, more focused modules?**
  _Cohesion score 0.044444444444444446 - nodes in this community are weakly interconnected._
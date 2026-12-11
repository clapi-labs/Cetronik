# Graph Report - .  (2026-12-10)

## Corpus Check
- 174 files · ~142,859 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1255 nodes · 3066 edges · 88 communities (70 shown, 18 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 86 edges (avg confidence: 0.82)
- Token cost: 90,917 input · 0 output

## Community Hubs (Navigation)
- engine.ts
- scripts
- Crear equipos y cotizaciones
- routes/store.ts
- Servidor y sesiones
- app.ts
- services/reminders.ts
- productos/[id]/page.tsx
- compilerOptions
- devDependencies
- web/package.json
- AppShell.tsx
- lib/format.ts
- flows.test.ts
- Portal: equipos
- domain.test.ts
- rules.exhaustive.test.ts
- routes.ts
- Respaldos, despliegue y seguridad
- app.test.ts
- Pruebas de fotos y bot
- photos.test.ts
- ci.yml (workflow CI)
- Contraseñas y acceso
- types.ts
- docker-compose.prod.yml
- store.test.ts
- Formato y gráficas del portal
- Auditoría y decisiones de negocio
- Fotos de equipos
- watchdog.test.ts
- Arranque y webhooks
- contabilidad/page.tsx
- Estructura y sesión del portal
- README.md
- hashPassword
- Roles y usuarios
- Pasos del equipo
- Pruebas de flujos y avisos
- Pruebas de webhooks
- Despliegue en producción
- tsconfig de la API
- 20261202204334_init/migration.sql
- buildApp
- Escenarios de prueba
- README y dependencias
- Horario hábil y recordatorios
- Arquitectura de la API
- Pruebas e2e y accesibilidad
- Cliente de Telegram
- BACKUPS.md
- Layout y marca del portal
- Almacén (venta de productos de mostrador)
- restore-test.sh
- Prueba del webhook de Telegram
- Watchdog
- Seguridad del bot de Telegram
- Script de respaldo
- 20261209000000_store/migration.sql
- 20261209020000_user_roles/migration.sql
- tsconfig.build.json
- Gastos
- proxy.ts
- Revisión de licencias
- 20261202215736_conversations/migration.sql
- vitest.config.ts
- Dependabot
- 20261203010000_needed_by/migration.sql
- 20261203020000_session_version/migration.sql
- 20261203030000_inbound_events/migration.sql
- 20261203040000_customer_consent/migration.sql
- 20261203050000_bot_sessions/migration.sql
- 20261203060000_bot_pending/migration.sql
- 20261203070000_order_photos/migration.sql
- 20261203080000_photo_album/migration.sql
- 20261204000000_morning_digest/migration.sql
- 20261208000000_login_attempts/migration.sql
- 20261208010000_photo_thumb/migration.sql
- 20261209010000_user_sessions/migration.sql
- 20261209030000_message_sender/migration.sql
- Migración de avisos de recordatorio

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 68 edges
2. `createOrder()` - 41 edges
3. `bogotaDay()` - 31 edges
4. `hashPassword()` - 30 edges
5. `registerStoreRoutes()` - 26 edges
6. `@prisma/client` - 25 edges
7. `sendQuote()` - 25 edges
8. `answerQuote()` - 25 edges
9. `money()` - 24 edges
10. `changeStatus()` - 22 edges

## Surprising Connections (you probably didn't know these)
- `Almacén (venta de productos de mostrador)` --implements--> `registerStoreRoutes()`  [INFERRED]
  docs/ALMACEN.md → apps/api/src/routes/store.ts
- `EAN-13 interno con prefijo 2 (rango GS1 de tienda)` --implements--> `internalEan13()`  [INFERRED]
  docs/ALMACEN.md → apps/api/src/domain/barcode.ts
- `Vigilante de la API (base caída, resumen no enviado)` --implements--> `Watchdog`  [INFERRED]
  docs/ops/MONITOREO.md → apps/api/src/services/watchdog.ts
- `Celular compartido: anonimizar o consultar solo toca los mensajes de sus equipos` --references--> `anonymizeCustomer()`  [INFERRED]
  docs/PRIVACIDAD.md → apps/api/src/services/privacy.ts
- `Envío automático de recordatorios (cada minuto, en horario de atención)` --references--> `dispatchDueReminders()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/services/reminders.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Capas de defensa de los webhooks (firma, chat autorizado, deduplicación, guard, límites)** — docs_webhooks_security_telegram_secret_token, docs_webhooks_security_whatsapp_hmac, docs_webhooks_security_authorized_chats, docs_webhooks_security_inbound_event_dedup, docs_webhooks_security_quote_answer_guard, docs_webhooks_security_rate_limits [EXTRACTED 1.00]
- **Protecciones de los cambios de estado desde Telegram (confirmación, negación, bloqueo de fila, idempotencia)** — docs_architecture_bot_confirmation, docs_architecture_bot_negation_rule, audit_report_order_row_lock, docs_webhooks_security_idempotent_money [INFERRED 0.85]
- **Ciclo de vida de los datos personales (autorización, solicitudes, conservación, anonimización)** — docs_privacidad_consent_record, docs_privacidad_request_procedure, docs_privacidad_retention_24_months, docs_privacidad_shared_phone_chat [INFERRED 0.85]
- **Puertas de seguridad del CI (gitleaks, npm audit, licencias, Dependabot)** — readme_ci_pipeline, docs_security_controls_gitleaks, docs_security_controls_npm_audit_gate, scripts_check_licenses, docs_security_controls_dependabot [INFERRED 0.85]
- **Avisos de effect/deepmerge-ts vía prisma y su corrección** — readme_accepted_advisories, docs_security_controls_dependency_overrides, docs_security_controls_prisma7_upgrade [INFERRED 0.85]
- **Respaldos cifrados con roles mínimos y prueba de restauración** — docs_security_controls_encrypted_backups, docs_security_controls_restore_test, scripts_ops_backup, scripts_ops_restore_test, docs_security_controls_db_roles [EXTRACTED 1.00]
- **Ciclo de respaldo cifrado, retención, alerta y restauración verificada** — scripts_ops_backup, scripts_ops_restore_test, github_workflows_ci_backups, docs_ops_backups_encrypted_backup, docs_ops_backups_retention, docs_ops_backups_restore_test, docs_ops_backups_ping_url [EXTRACTED 1.00]
- **Stack de producción con arranque ordenado (db → migrate → api → web → caddy)** — docker_compose_prod_db, docker_compose_prod_migrate, docker_compose_prod_api, docker_compose_prod_web, docker_compose_prod_caddy, docker_compose_prod_internal_network [EXTRACTED 1.00]

## Communities (88 total, 18 thin omitted)

### Community 0 - "engine.ts"
Cohesion: 0.05
Nodes (84): BotDeps, cannot(), CLOSED, Env, findOrder(), handleConfirmation(), handleInstructions(), handlePhoto() (+76 more)

### Community 1 - "scripts"
Cohesion: 0.04
Nodes (46): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, sharp, zod (+38 more)

### Community 2 - "Crear equipos y cotizaciones"
Cohesion: 0.09
Nodes (36): @prisma/client, execute(), name(), register(), todayOf(), seed(), Biz, customer (+28 more)

### Community 3 - "routes/store.ts"
Cohesion: 0.11
Nodes (41): CODE128_TABLE, internalEan13(), normalizeProductCode(), buildStoreExport(), storeFileName(), idParam(), money, productBody (+33 more)

### Community 4 - "Servidor y sesiones"
Cohesion: 0.12
Nodes (34): buildApp(), fastify, FastifyRequest, SAFE_METHODS, tooManyAttempts(), SessionPayload, expiry(), extendSession() (+26 more)

### Community 5 - "app.ts"
Cohesion: 0.10
Nodes (25): label(), Doc, pdfText(), pesos(), reportToPdf(), trunc(), width(), summaryRows() (+17 more)

### Community 6 - "services/reminders.ts"
Cohesion: 0.12
Nodes (28): MessageContext, login(), prisma, suffix, tenant(), completeReminder(), ctxOf(), dismissReminder() (+20 more)

### Community 7 - "productos/[id]/page.tsx"
Cohesion: 0.11
Nodes (25): Done, Flash, Line, METHODS, PriceEdit(), Receipt(), VenderPage(), Filter (+17 more)

### Community 8 - "compilerOptions"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 9 - "devDependencies"
Cohesion: 0.07
Nodes (27): axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next, devDependencies (+19 more)

### Community 10 - "web/package.json"
Cohesion: 0.07
Nodes (26): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+18 more)

### Community 11 - "AppShell.tsx"
Cohesion: 0.19
Nodes (21): KIND_LABEL, ProductoPage(), VentasPage(), CuentaPage(), DeviceSession, ROLE_HELP, ROLES, UsuariosPage() (+13 more)

### Community 12 - "lib/format.ts"
Cohesion: 0.12
Nodes (23): GROUPS, RecordatoriosPage(), bogotaDay(), dayGroup(), KIND, MSG_STATUS, NEED, ReminderCard() (+15 more)

### Community 13 - "flows.test.ts"
Cohesion: 0.09
Nodes (20): BuiltMessage, ana, create(), device, FAR, luis, order(), prisma (+12 more)

### Community 14 - "Portal: equipos"
Cohesion: 0.14
Nodes (20): EquipoPage(), QUOTE_STATUS, EquiposPage(), Filter, nowText(), usePagedOrders(), ACCEPTED, Photos() (+12 more)

### Community 15 - "domain.test.ts"
Cohesion: 0.15
Nodes (23): allowedTransitions(), canTransition(), isActive(), isAwaitingPickup(), ORDER_STATUSES, OrderStatus, TRANSITIONS, paid() (+15 more)

### Community 16 - "rules.exhaustive.test.ts"
Cohesion: 0.22
Nodes (19): formatCode(), nextAvailableCode(), nextCode(), normalizeCode(), parseCode(), cop, deliveredMessage(), device() (+11 more)

### Community 17 - "routes.ts"
Cohesion: 0.16
Nodes (17): secret(), clean(), firstTime(), forget(), pickPhoto(), registerWebhooks(), telegramUpdate, waMessage (+9 more)

### Community 18 - "Respaldos, despliegue y seguridad"
Cohesion: 0.15
Nodes (17): Respaldo pg_dump cifrado con AES-256 y suma SHA-256, Recuperación real (pérdida de la base), Prueba de restauración semanal en base desechable, Secretos fuera de la línea del cron (~/.pgpass, .env con permisos 600), Primer despliegue (8 pasos), Volver a la versión anterior (IMAGE_TAG), Entorno de pruebas separado (cetronik-pruebas), Decisión: fotos en Postgres mientras < 10 GB fotos / < 20 GB base (+9 more)

### Community 19 - "app.test.ts"
Cohesion: 0.14
Nodes (15): customer, prisma, SECRET, suffix, today, deviceLabel(), b64(), createSession() (+7 more)

### Community 20 - "Pruebas de fotos y bot"
Cohesion: 0.14
Nodes (16): handleTelegramUpdate(), chat(), chatFor(), mk(), person(), prisma, suffix, newCtx() (+8 more)

### Community 21 - "photos.test.ts"
Cohesion: 0.13
Nodes (18): CLOSED, CONSENT_CHANNELS, ConsentChannel, customersDueForAnonymization(), Db, dueEverywhere(), recordConsent(), runRetention() (+10 more)

### Community 22 - "ci.yml (workflow CI)"
Cohesion: 0.20
Nodes (18): Migraciones solo hacia adelante y respaldo antes de actualizar, ci.yml (workflow CI), Job api (Node 22/24: migraciones, tipos, pruebas y cobertura), Job backups (crear, cifrar y restaurar en base limpia), CI completo (chequeo resumen), Job commits (política sin atribución a IA), Job deps (npm audit, firmas y licencias), Job e2e (Playwright: responsivo y recorrido completo) (+10 more)

### Community 23 - "Contraseñas y acceso"
Cohesion: 0.13
Nodes (14): hashPassword(), scrypt, verifyPassword(), login(), NUL, prisma, suffix, WEIRD (+6 more)

### Community 24 - "types.ts"
Cohesion: 0.18
Nodes (17): Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab(), messageTime(), nameOf(), sameDay() (+9 more)

### Community 25 - "docker-compose.prod.yml"
Cohesion: 0.14
Nodes (17): Recordatorios de retiro (30/60 días) y reciclaje, R10 Filtración de los secretos, R13 Mensajes de webhook repetidos o reenviados, R14 Datos sin validar desde el bot, R2 Aprobaciones o rechazos falsos por WhatsApp, R21 Dependencias vulnerables, R22 Rama main no protegible con el plan actual, R3 Botón viejo o número ajeno aprueba la cotización equivocada (+9 more)

### Community 26 - "store.test.ts"
Cohesion: 0.17
Nodes (17): barcodeModules(), barcodeSvg(), C128, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules(), EAN_G (+9 more)

### Community 27 - "Formato y gráficas del portal"
Cohesion: 0.19
Nodes (13): DailyChart(), dayLabel(), niceCeil(), Point, BADGE, UrgencyBadge(), cop, dayLabel() (+5 more)

### Community 28 - "Auditoría y decisiones de negocio"
Cohesion: 0.13
Nodes (16): AUDIT_REPORT.md (Informe de auditoría 2026-12-10), Bloqueo de la fila del equipo durante cada cambio, Pendiente: fallo único sin causa en export.test.ts, Pendiente: fotos enviadas como archivo por Telegram conservan metadatos (ubicación), Pendiente: 4 vulnerabilidades altas en la CLI de Prisma (solo desarrollo), Pendiente: el envío por WhatsApp debe tomar solo mensajes QUEUED, Ganancia por venta visible solo para el dueño, Cobro del saldo al devolver sin reparar (decisión de negocio por confirmar) (+8 more)

### Community 29 - "Fotos de equipos"
Cohesion: 0.21
Nodes (12): makeThumb(), shrinkIfLarge(), addPhoto(), deletePhoto(), detectImage(), getPhoto(), getPhotoThumb(), ImageMime (+4 more)

### Community 30 - "watchdog.test.ts"
Cohesion: 0.20
Nodes (11): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET, brokenDb, hangingDb (+3 more)

### Community 31 - "Arranque y webhooks"
Cohesion: 0.16
Nodes (12): config, prisma, remindersTimer, retention(), retentionTimer, shutdown(), watchdog, watchdogTimer (+4 more)

### Community 32 - "contabilidad/page.tsx"
Cohesion: 0.30
Nodes (10): CierrePage(), ContabilidadPage(), PeriodPicker(), usePeriod(), PAYMENT_LABEL, todayBogota(), Preset, presetRange() (+2 more)

### Community 33 - "Estructura y sesión del portal"
Cohesion: 0.18
Nodes (7): AppShell(), isActive(), NAV, NavItem, MeContext, useCanEdit(), Me

### Community 34 - "README.md"
Cohesion: 0.15
Nodes (11): Verificación de la auditoría (1055 pruebas, e2e, responsive, npm audit), Dependabot (npm semanal, Actions mensual), Endurecer la organización clapi-labs (2FA, menos admins), Búsqueda de secretos con gitleaks en CI, npm audit en CI (falla con alta o crítica), Actualización a vitest 5.1.2 (sin avisos de desarrollo), Política de commits sin atribución a IA, Limitación del plan gratuito de GitHub (sin protección de ramas ni CodeQL) (+3 more)

### Community 35 - "hashPassword"
Cohesion: 0.36
Nodes (11): passwordProblem(), revokeOtherSessions(), registerUserRoutes(), clean(), createUser(), listUsers(), NewUser, otherUserOrThrow() (+3 more)

### Community 36 - "Roles y usuarios"
Cohesion: 0.21
Nodes (11): forbiddenReason(), OWNER_ONLY, ROLE_LABEL, SAFE_METHODS, business(), Call, login(), member() (+3 more)

### Community 37 - "Pasos del equipo"
Cohesion: 0.21
Nodes (11): at(), AT, cls(), OrderSteps(), stateText, Step, STEP_STATUS, StepKey (+3 more)

### Community 38 - "Pruebas de flujos y avisos"
Cohesion: 0.17
Nodes (7): ana, luis, made, notices(), prisma, suffix, templates()

### Community 39 - "Pruebas de webhooks"
Cohesion: 0.17
Nodes (9): QuoteAnswerRejected, TelegramMessage, WhatsAppInbound, signWhatsAppBody(), CHAT, prisma, seen, suffix (+1 more)

### Community 40 - "Despliegue en producción"
Cohesion: 0.22
Nodes (11): RATE, Postgres de desarrollo en 127.0.0.1:5432, Servicio api (TRUST_PROXY 172.28.0.0/24), Servicio caddy (único con puertos 80/443, HTTPS automático), Servicio db (Postgres 16 con TLS autofirmado), Red interna 172.28.0.0/24, Servicio migrate (prisma migrate deploy, solo hacia adelante), Servicio web (portal Next.js) (+3 more)

### Community 41 - "tsconfig de la API"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 42 - "20261202204334_init/migration.sql"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 43 - "buildApp"
Cohesion: 0.21
Nodes (5): lockFor(), LoginThrottle, prisma, suffix, user()

### Community 44 - "Escenarios de prueba"
Cohesion: 0.18
Nodes (8): Ctx, prisma, S, Scenario, Setup, Stage, Step, suffix

### Community 45 - "README y dependencias"
Cohesion: 0.18
Nodes (11): «Cambiar contraseña» aplica el mismo bloqueo por intentos (429), Avisos de prisma 6 (effect, deepmerge-ts); overrides nunca llegaron a dev; zod 3 → 4, Migración a prisma ≥ 7.10.1 (#31), Advisories aceptados (deepmerge-ts, effect vía CLI de Prisma), Chats de WhatsApp en el portal (intervenir / devolver al sistema), Negocio demo (usuario demo, DEMO_PASSWORD), Bloqueo tras 5 intentos fallidos y política de contraseñas (12+ caracteres), Pruebas en paralelo con un negocio por archivo (+3 more)

### Community 46 - "Horario hábil y recordatorios"
Cohesion: 0.40
Nodes (7): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), PickupReminderKind, pickupReminders(), quoteReminderTimes()

### Community 47 - "Arquitectura de la API"
Cohesion: 0.25
Nodes (10): Aviso retenido vuelve a la cola al corregir el celular, Envío automático de recordatorios (cada minuto, en horario de atención), Horario de avisos: lunes a viernes 9:30–18:00 Colombia, API Fastify, Chat «Necesita tu ayuda» (avisos retenidos), Código de orden A-00 … Z-99, Cola de trabajos pg-boss sobre Postgres, Descarte de recordatorios obsoletos al cambiar de etapa (CANCELLED) (+2 more)

### Community 48 - "Pruebas e2e y accesibilidad"
Cohesion: 0.25
Nodes (9): Chequeo axe-core en el recorrido e2e (serio/crítico = fallo), Revisión manual con lector de pantalla (NVDA/TalkBack/VoiceOver), Meta WCAG 2.1 AA, axe_check(), Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, Revisa la pantalla tal como está ahora (con lo que haya abierto) y falla con el, reseed(), run() (+1 more)

### Community 49 - "Cliente de Telegram"
Cohesion: 0.33
Nodes (4): createTelegramApi(), Fetch, isBotToken(), setWebhook()

### Community 50 - "BACKUPS.md"
Cohesion: 0.27
Nodes (9): Resumen de la mañana por Telegram (desde las 7:00), Urgencia (día límite del equipo), BACKUP_PING_URL (aviso si el respaldo no corre), ALERT_TELEGRAM_CHAT_ID, Vigilante de la API (base caída, resumen no enviado), Monitor externo de /api/health, GET /health (SELECT 1, 503 si falla), Logs sin datos personales (ruta sin consulta, sin cabeceras) (+1 more)

### Community 51 - "Layout y marca del portal"
Cohesion: 0.28
Nodes (4): metadata, sora, viewport, BRAND

### Community 52 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.22
Nodes (8): Descuento condicionado del stock (stock >= pedido, CHECK stock >= 0), Costo y precio congelados por renglón vendido, Consecutivo de ventas sin huecos (V-0001, bloqueo por negocio), EAN-13 interno con prefijo 2 (rango GS1 de tienda), Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Costo promedio ponderado, Aislamiento por tenantId entre negocios

### Community 53 - "restore-test.sh"
Cohesion: 0.32
Nodes (5): Prueba de restauración automatizada, alert(), on_error(), restore-test.sh script, summary()

### Community 54 - "Prueba del webhook de Telegram"
Cohesion: 0.29
Nodes (5): api, CHAT, prisma, sent, suffix

### Community 56 - "Seguridad del bot de Telegram"
Cohesion: 0.33
Nodes (6): Confirmación sí/no antes de ejecutar (BotPending, caduca a 30 min), Regla de negación del bot («no está listo», «no ha pagado»), Bot de Telegram de Daniel (grammY), R1 Suplantar a Daniel con updates falsos de Telegram, Chats autorizados (Tenant.telegramChatIds), Secret token del webhook de Telegram (comparación en tiempo constante)

### Community 57 - "Script de respaldo"
Cohesion: 0.53
Nodes (4): alert(), on_error(), prune(), backup.sh script

### Community 58 - "20261209000000_store/migration.sql"
Cohesion: 0.80
Nodes (4): "Product", "ProductSale", "ProductSaleItem", "StockMovement"

### Community 59 - "20261209020000_user_roles/migration.sql"
Cohesion: 0.70
Nodes (4): "OrderEvent", "ProductSale", "StockMovement", "User"

### Community 60 - "tsconfig.build.json"
Cohesion: 0.40
Nodes (4): exclude, extends, src/**/*.test.ts, ./tsconfig.json

### Community 61 - "Gastos"
Cohesion: 0.50
Nodes (4): CATEGORIES, GastosPage(), dateOnly(), Expense

### Community 62 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 63 - "Revisión de licencias"
Cohesion: 0.50
Nodes (4): ALLOWED, bad, lock, ok()

## Knowledge Gaps
- **327 isolated node(s):** `Dependabot npm semanal (menores y parches agrupados)`, `SESSION_SECRET de 32+ caracteres`, `Tablas Product, StockMovement, ProductSale, ProductSaleItem`, `R5 Robo de sesión del portal sin revocación`, `R7 Usuario demo con la misma contraseña que el real` (+322 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `app.ts` to `lib/format.ts`, `productos/[id]/page.tsx`?**
  _High betweenness centrality (0.105) - this node is a cross-community bridge._
- **Why does `@prisma/client` connect `Crear equipos y cotizaciones` to `scripts`, `routes/store.ts`, `Servidor y sesiones`, `hashPassword`, `services/reminders.ts`, `domain.test.ts`, `Fotos de equipos`, `Arranque y webhooks`?**
  _High betweenness centrality (0.075) - this node is a cross-community bridge._
- **Why does `at()` connect `Pasos del equipo` to `engine.ts`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `buildApp()` (e.g. with `user()` and `err()`) actually correct?**
  _`buildApp()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 2 inferred relationships involving `registerStoreRoutes()` (e.g. with `withLow()` and `Almacén (venta de productos de mostrador)`) actually correct?**
  _`registerStoreRoutes()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Dependabot npm semanal (menores y parches agrupados)`, `SESSION_SECRET de 32+ caracteres`, `Tablas Product, StockMovement, ProductSale, ProductSaleItem` to the rest of the system?**
  _327 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `engine.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0503030303030303 - nodes in this community are weakly interconnected._
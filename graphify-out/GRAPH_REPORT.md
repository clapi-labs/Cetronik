# Graph Report - .  (2026-12-09)

## Corpus Check
- 170 files · ~132,876 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1172 nodes · 2823 edges · 83 communities (68 shown, 15 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 70 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- routes.ts
- scripts
- ARCHITECTURE.md
- store.test.ts
- routes/store.ts
- productos/[id]/page.tsx
- lib/format.ts
- engine.ts
- AppShell.tsx
- compilerOptions
- devDependencies
- web/package.json
- services/reminders.ts
- app.test.ts
- engine.ts
- engine.test.ts
- createOrder
- orders.ts
- hashPassword
- ci.yml (workflow CI)
- BACKUPS.md
- THREAT_MODEL.md
- app.ts
- photos.test.ts
- photos.test.ts
- xlsx.ts
- privacy.ts
- flows.test.ts
- rules.exhaustive.test.ts
- README.md
- engine.ts
- types.ts
- AppShell.tsx
- types.ts
- storeToPdf
- contabilidad/page.tsx
- domain.test.ts
- services/users.ts
- users.test.ts
- engine.ts
- compilerOptions
- 20261202204334_init/migration.sql
- buildApp
- scenarios.test.ts
- watchdog.test.ts
- DailyChart.tsx
- e2e-check.py
- Almacén (venta de productos de mostrador)
- telegram.ts
- docker-compose.prod.yml
- DEPLOY.md
- http.flows.test.ts
- index.ts
- storeReport.ts
- app/layout.tsx
- app.test.ts
- restore-test.sh
- 20261209000000_store/migration.sql
- 20261209020000_user_roles/migration.sql
- tsconfig.build.json
- proxy.ts
- 20261202215736_conversations/migration.sql
- vitest.config.ts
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

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 64 edges
2. `createOrder()` - 39 edges
3. `bogotaDay()` - 30 edges
4. `hashPassword()` - 29 edges
5. `registerStoreRoutes()` - 26 edges
6. `sendQuote()` - 23 edges
7. `answerQuote()` - 23 edges
8. `money()` - 23 edges
9. `@prisma/client` - 23 edges
10. `changeStatus()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `EAN-13 interno con prefijo 2 (rango GS1 de tienda)` --implements--> `internalEan13()`  [INFERRED]
  docs/ALMACEN.md → apps/api/src/domain/barcode.ts
- `Almacén (venta de productos de mostrador)` --implements--> `registerStoreRoutes()`  [INFERRED]
  docs/ALMACEN.md → apps/api/src/routes/store.ts
- `Vigilante de la API (base caída, resumen no enviado)` --implements--> `Watchdog`  [INFERRED]
  docs/ops/MONITOREO.md → apps/api/src/services/watchdog.ts
- `Secret token del webhook de Telegram (comparación en tiempo constante)` --implements--> `verifyTelegramSecret()`  [INFERRED]
  docs/WEBHOOKS_SECURITY.md → apps/api/src/webhooks/verify.ts
- `Firma X-Hub-Signature-256 sobre el cuerpo crudo` --implements--> `verifyWhatsAppSignature()`  [INFERRED]
  docs/WEBHOOKS_SECURITY.md → apps/api/src/webhooks/verify.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Puertas de seguridad del CI (gitleaks, npm audit, licencias, Dependabot)** — readme_ci_pipeline, docs_security_controls_gitleaks, docs_security_controls_npm_audit_gate, scripts_check_licenses, docs_security_controls_dependabot [INFERRED 0.85]
- **Avisos de effect/deepmerge-ts vía prisma y su corrección** — readme_accepted_advisories, docs_security_controls_dependency_overrides, docs_security_controls_prisma7_upgrade [INFERRED 0.85]
- **Respaldos cifrados con roles mínimos y prueba de restauración** — docs_security_controls_encrypted_backups, docs_security_controls_restore_test, scripts_ops_backup, scripts_ops_restore_test, docs_security_controls_db_roles [EXTRACTED 1.00]
- **Capas de defensa de los webhooks (firma, chat autorizado, deduplicación, guard, límites)** — docs_webhooks_security_telegram_secret_token, docs_webhooks_security_whatsapp_hmac, docs_webhooks_security_authorized_chats, docs_webhooks_security_inbound_event_dedup, docs_webhooks_security_quote_answer_guard, docs_webhooks_security_rate_limits [EXTRACTED 1.00]
- **Ciclo de respaldo cifrado, retención, alerta y restauración verificada** — scripts_ops_backup, scripts_ops_restore_test, github_workflows_ci_backups, docs_ops_backups_encrypted_backup, docs_ops_backups_retention, docs_ops_backups_restore_test, docs_ops_backups_ping_url [EXTRACTED 1.00]
- **Stack de producción con arranque ordenado (db → migrate → api → web → caddy)** — docker_compose_prod_db, docker_compose_prod_migrate, docker_compose_prod_api, docker_compose_prod_web, docker_compose_prod_caddy, docker_compose_prod_internal_network [EXTRACTED 1.00]

## Communities (83 total, 15 thin omitted)

### Community 0 - "routes.ts"
Cohesion: 0.07
Nodes (34): api, CHAT, prisma, sent, suffix, loadWebhookConfig(), schema, secret() (+26 more)

### Community 1 - "scripts"
Cohesion: 0.04
Nodes (44): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, sharp, zod (+36 more)

### Community 2 - "ARCHITECTURE.md"
Cohesion: 0.08
Nodes (34): Confirmación sí/no antes de ejecutar (BotPending, caduca a 30 min), Horario de avisos: lunes a viernes 9:30–18:00 Colombia, API Fastify, Chat «Necesita tu ayuda» (avisos retenidos), Código de orden A-00 … Z-99, Cola de trabajos pg-boss sobre Postgres, Fotos del equipo en Attachment.data (bytea), Recordatorios de retiro (30/60 días) y reciclaje (+26 more)

### Community 3 - "store.test.ts"
Cohesion: 0.11
Nodes (28): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+20 more)

### Community 4 - "routes/store.ts"
Cohesion: 0.13
Nodes (29): internalEan13(), normalizeProductCode(), storeFileName(), idParam(), money, productBody, registerStoreRoutes(), text() (+21 more)

### Community 5 - "productos/[id]/page.tsx"
Cohesion: 0.10
Nodes (26): Line, METHODS, VenderPage(), Filter, ProductosPage(), BarcodeDetectorCtor, BarcodeDetectorLike, CameraButton() (+18 more)

### Community 6 - "lib/format.ts"
Cohesion: 0.15
Nodes (26): EquipoPage(), QUOTE_STATUS, EquiposPage(), Filter, usePagedOrders(), ACCEPTED, Photos(), photoSrc() (+18 more)

### Community 7 - "engine.ts"
Cohesion: 0.15
Nodes (29): cannot(), CLOSED, Env, findOrder(), handleConfirmation(), handleInstructions(), handlePhoto(), handleTelegramUpdate() (+21 more)

### Community 8 - "AppShell.tsx"
Cohesion: 0.18
Nodes (20): KIND_LABEL, ProductoPage(), VentasPage(), CuentaPage(), DeviceSession, ROLE_HELP, ROLES, UsuariosPage() (+12 more)

### Community 9 - "compilerOptions"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 10 - "devDependencies"
Cohesion: 0.07
Nodes (27): axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next, devDependencies (+19 more)

### Community 11 - "web/package.json"
Cohesion: 0.07
Nodes (26): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+18 more)

### Community 12 - "services/reminders.ts"
Cohesion: 0.14
Nodes (23): @prisma/client, login(), prisma, suffix, tenant(), anonymizeCustomer(), completeReminder(), dismissReminder() (+15 more)

### Community 13 - "app.test.ts"
Cohesion: 0.14
Nodes (21): deviceLabel(), b64(), createSession(), readSession(), SessionPayload, sign(), expiry(), extendSession() (+13 more)

### Community 14 - "engine.ts"
Cohesion: 0.19
Nodes (21): findOrderCodes(), addDays(), cleanText(), isSkip(), norm(), parseDay(), parseOrderCode(), parseYesNo() (+13 more)

### Community 15 - "engine.test.ts"
Cohesion: 0.11
Nodes (17): BotDeps, chat(), chatFor(), mk(), person(), prisma, suffix, newCtx() (+9 more)

### Community 16 - "createOrder"
Cohesion: 0.18
Nodes (20): execute(), seed(), demoData(), queueCustomerNotice(), recordMessage(), sendAgentMessage(), customer, prisma (+12 more)

### Community 17 - "orders.ts"
Cohesion: 0.14
Nodes (22): allowedTransitions(), canTransition(), isActive(), isAwaitingPickup(), isAwaitingQuoteAnswer(), ORDER_STATUSES, OrderStatus, TRANSITIONS (+14 more)

### Community 18 - "hashPassword"
Cohesion: 0.19
Nodes (19): hashPassword(), passwordProblem(), scrypt, verifyPassword(), revokeOtherSessions(), NUL, prisma, suffix (+11 more)

### Community 19 - "ci.yml (workflow CI)"
Cohesion: 0.16
Nodes (20): Migraciones solo hacia adelante y respaldo antes de actualizar, Dependabot GitHub Actions semanal, Dependabot npm semanal (menores y parches agrupados), ci.yml (workflow CI), Job api (Node 22/24: migraciones, tipos, pruebas y cobertura), Job backups (crear, cifrar y restaurar en base limpia), CI completo (chequeo resumen), Job commits (política sin atribución a IA) (+12 more)

### Community 20 - "BACKUPS.md"
Cohesion: 0.14
Nodes (17): Resumen de la mañana por Telegram (desde las 7:00), Respaldo pg_dump cifrado con AES-256 y suma SHA-256, BACKUP_PING_URL (aviso si el respaldo no corre), Recuperación real (pérdida de la base), Prueba de restauración semanal en base desechable, Primer despliegue (8 pasos), Volver a la versión anterior (IMAGE_TAG), Entorno de pruebas separado (cetronik-pruebas) (+9 more)

### Community 21 - "THREAT_MODEL.md"
Cohesion: 0.14
Nodes (18): Secretos fuera de la línea del cron (~/.pgpass, .env con permisos 600), Roles de base con mínimo privilegio (cetronik_owner/app/readonly), Dependabot (npm semanal, Actions mensual), Backups cifrados AES-256 con retención 7 diarios + 4 semanales, Endurecer la organización clapi-labs (2FA, menos admins), Búsqueda de secretos con gitleaks en CI, Resumen de lo que requiere a una persona, Postgres y API escuchan solo en 127.0.0.1 (+10 more)

### Community 22 - "app.ts"
Cohesion: 0.19
Nodes (13): buildReport(), Report, login(), prisma, RANGE, suffix, day, parseRange() (+5 more)

### Community 23 - "photos.test.ts"
Cohesion: 0.14
Nodes (13): makeThumb(), shrinkIfLarge(), addPhoto(), detectImage(), ImageMime, PhotoMeta, PhotoSource, login() (+5 more)

### Community 24 - "photos.test.ts"
Cohesion: 0.19
Nodes (18): buildApp(), fastify, FastifyRequest, SAFE_METHODS, listSessions(), revokeSession(), Session, normalizeCode() (+10 more)

### Community 25 - "xlsx.ts"
Cohesion: 0.19
Nodes (16): buildStoreExport(), StoreExport, storeToXlsx(), summary(), Cell, col(), esc(), reportToXlsx() (+8 more)

### Community 26 - "privacy.ts"
Cohesion: 0.14
Nodes (17): CLOSED, CONSENT_CHANNELS, ConsentChannel, customersDueForAnonymization(), Db, dueEverywhere(), exportCustomerData(), recordConsent() (+9 more)

### Community 27 - "flows.test.ts"
Cohesion: 0.14
Nodes (11): formatCode(), nextAvailableCode(), nextCode(), parseCode(), ana, luis, made, notices() (+3 more)

### Community 28 - "rules.exhaustive.test.ts"
Cohesion: 0.30
Nodes (14): cop, deliveredMessage(), device(), firstName(), hello(), MessageContext, money(), pickupFinalMessage() (+6 more)

### Community 29 - "README.md"
Cohesion: 0.12
Nodes (13): Avisos de prisma 6 (effect, deepmerge-ts); overrides nunca llegaron a dev; zod 3 → 4, Migración a prisma ≥ 7.10.1 (#31), Advisories aceptados (deepmerge-ts, effect vía CLI de Prisma), Chats de WhatsApp en el portal (intervenir / devolver al sistema), Negocio demo (usuario demo, DEMO_PASSWORD), Pruebas en paralelo con un negocio por archivo, Recordatorios (seguimiento de cotizaciones y equipos sin retirar), Bot de Telegram (registro de equipos con confirmación sí/no) (+5 more)

### Community 30 - "engine.ts"
Cohesion: 0.26
Nodes (13): register(), registrationSummary(), dayText(), prettyPhone(), dayNumber(), daysUntil(), isPressing(), Urgency (+5 more)

### Community 31 - "types.ts"
Cohesion: 0.18
Nodes (15): Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab(), messageTime(), nameOf(), sameDay() (+7 more)

### Community 32 - "AppShell.tsx"
Cohesion: 0.14
Nodes (9): AppShell(), ClientMenu(), isActive(), NAV, NavItem, ApiError, MeContext, useCanEdit() (+1 more)

### Community 33 - "types.ts"
Cohesion: 0.18
Nodes (14): RecordatoriosPage(), VIEWS, device(), firstName(), hint(), ReminderRow(), stateText(), TITLE (+6 more)

### Community 34 - "storeToPdf"
Cohesion: 0.27
Nodes (8): Doc, pdfText(), pesos(), reportToPdf(), trunc(), width(), summaryRows(), storeToPdf()

### Community 35 - "contabilidad/page.tsx"
Cohesion: 0.28
Nodes (11): CierrePage(), ContabilidadPage(), PeriodPicker(), usePeriod(), addDays(), PAYMENT_LABEL, todayBogota(), Preset (+3 more)

### Community 36 - "domain.test.ts"
Cohesion: 0.29
Nodes (9): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), normalizeColombianMobile(), PickupReminderKind, pickupReminders(), quoteReminderTimes() (+1 more)

### Community 37 - "services/users.ts"
Cohesion: 0.22
Nodes (11): DomainError, NotFoundError, BuiltMessage, ConversationListItem, Db, RecordMessageInput, assertMoney(), QuoteAnswer (+3 more)

### Community 38 - "users.test.ts"
Cohesion: 0.21
Nodes (11): forbiddenReason(), OWNER_ONLY, ROLE_LABEL, SAFE_METHODS, business(), Call, login(), member() (+3 more)

### Community 39 - "engine.ts"
Cohesion: 0.28
Nodes (11): amountAfter(), amounts(), Instruction, Intent, LineResult, norm(), parseInstruction(), err() (+3 more)

### Community 40 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 41 - "20261202204334_init/migration.sql"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 42 - "buildApp"
Cohesion: 0.21
Nodes (5): lockFor(), LoginThrottle, prisma, suffix, user()

### Community 43 - "scenarios.test.ts"
Cohesion: 0.18
Nodes (8): Ctx, prisma, S, Scenario, Setup, Stage, Step, suffix

### Community 44 - "watchdog.test.ts"
Cohesion: 0.24
Nodes (6): bogotaHour(), Watchdog, brokenDb, hangingDb, prisma, suffix

### Community 45 - "DailyChart.tsx"
Cohesion: 0.26
Nodes (10): CATEGORIES, GastosPage(), DailyChart(), dayLabel(), niceCeil(), Point, dateOnly(), money() (+2 more)

### Community 46 - "e2e-check.py"
Cohesion: 0.25
Nodes (9): Chequeo axe-core en el recorrido e2e (serio/crítico = fallo), Revisión manual con lector de pantalla (NVDA/TalkBack/VoiceOver), Meta WCAG 2.1 AA, axe_check(), Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, Revisa la pantalla tal como está ahora (con lo que haya abierto) y falla con el, reseed(), run() (+1 more)

### Community 47 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.18
Nodes (11): Descuento condicionado del stock (stock >= pedido, CHECK stock >= 0), Costo y precio congelados por renglón vendido, Consecutivo de ventas sin huecos (V-0001, bloqueo por negocio), EAN-13 interno con prefijo 2 (rango GS1 de tienda), Cierre del mes (ventas, costo, ganancia; Excel y PDF), Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Costo promedio ponderado (+3 more)

### Community 48 - "telegram.ts"
Cohesion: 0.33
Nodes (4): createTelegramApi(), Fetch, isBotToken(), setWebhook()

### Community 49 - "docker-compose.prod.yml"
Cohesion: 0.31
Nodes (8): Postgres de desarrollo en 127.0.0.1:5432, Servicio api (TRUST_PROXY 172.28.0.0/24), Servicio caddy (único con puertos 80/443, HTTPS automático), Servicio db (Postgres 16 con TLS autofirmado), Red interna 172.28.0.0/24, Servicio migrate (prisma migrate deploy, solo hacia adelante), Servicio web (portal Next.js), R9 API y base de datos expuestas directamente

### Community 50 - "DEPLOY.md"
Cohesion: 0.33
Nodes (7): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET, La API se niega a arrancar en producción con configuración insegura

### Community 51 - "http.flows.test.ts"
Cohesion: 0.22
Nodes (5): Biz, customer, prisma, SECRET, suffix

### Community 52 - "index.ts"
Cohesion: 0.22
Nodes (8): config, prisma, retention(), retentionTimer, shutdown(), watchdog, watchdogTimer, webhookConfig

### Community 53 - "storeReport.ts"
Cohesion: 0.31
Nodes (6): bot(), jpeg(), login(), prisma, suffix, tenant()

### Community 54 - "app/layout.tsx"
Cohesion: 0.28
Nodes (4): metadata, sora, viewport, BRAND

### Community 55 - "app.test.ts"
Cohesion: 0.25
Nodes (5): customer, prisma, SECRET, suffix, today

### Community 56 - "restore-test.sh"
Cohesion: 0.32
Nodes (5): Prueba de restauración automatizada, alert(), on_error(), restore-test.sh script, summary()

### Community 57 - "20261209000000_store/migration.sql"
Cohesion: 0.80
Nodes (4): "Product", "ProductSale", "ProductSaleItem", "StockMovement"

### Community 58 - "20261209020000_user_roles/migration.sql"
Cohesion: 0.70
Nodes (4): "OrderEvent", "ProductSale", "StockMovement", "User"

### Community 59 - "tsconfig.build.json"
Cohesion: 0.40
Nodes (4): exclude, extends, src/**/*.test.ts, ./tsconfig.json

### Community 60 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

## Knowledge Gaps
- **307 isolated node(s):** `"Order"`, `"User"`, `"InboundEvent"`, `"Customer"`, `"BotSession"` (+302 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `xlsx.ts` to `AppShell.tsx`, `productos/[id]/page.tsx`?**
  _High betweenness centrality (0.208) - this node is a cross-community bridge._
- **Why does `ClientMenu()` connect `AppShell.tsx` to `AppShell.tsx`, `xlsx.ts`?**
  _High betweenness centrality (0.176) - this node is a cross-community bridge._
- **Why does `api()` connect `AppShell.tsx` to `AppShell.tsx`, `types.ts`, `productos/[id]/page.tsx`, `lib/format.ts`, `DailyChart.tsx`, `app/layout.tsx`, `types.ts`?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `buildApp()` (e.g. with `user()` and `err()`) actually correct?**
  _`buildApp()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Are the 2 inferred relationships involving `registerStoreRoutes()` (e.g. with `withLow()` and `Almacén (venta de productos de mostrador)`) actually correct?**
  _`registerStoreRoutes()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `"Order"`, `"User"`, `"InboundEvent"` to the rest of the system?**
  _307 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `routes.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07149758454106281 - nodes in this community are weakly interconnected._
# Graph Report - Cetronik  (2026-12-09)

## Corpus Check
- 160 files · ~132,773 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1152 nodes · 2795 edges · 84 communities (69 shown, 15 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 63 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f4e46f2b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- engine.ts
- scripts
- productos/[id]/page.tsx
- AppShell.tsx
- app.test.ts
- createOrder
- lib/format.ts
- app.ts
- compilerOptions
- devDependencies
- store.test.ts
- web/package.json
- types.ts
- ARCHITECTURE.md
- services/reminders.ts
- photos.test.ts
- hashPassword
- orders.ts
- BACKUPS.md
- privacy.ts
- routes.ts
- THREAT_MODEL.md
- flows.test.ts
- watchdog.test.ts
- ci.yml (workflow CI)
- domain.test.ts
- services/store.ts
- rules.exhaustive.test.ts
- routes/store.ts
- conversaciones/page.tsx
- buildApp
- bogotaDay
- services/users.ts
- users.test.ts
- storeToPdf
- webhooks.test.ts
- compilerOptions
- 20261202204334_init/migration.sql
- scenarios.test.ts
- xlsx.ts
- engine.test.ts
- index.ts
- e2e-check.py
- telegram.ts
- storeReport.ts
- contabilidad/page.tsx
- Almacén (venta de productos de mostrador)
- http.flows.test.ts
- docker-compose.prod.yml
- app/layout.tsx
- DEPLOY.md
- MONITOREO.md
- webhook.test.ts
- README.md
- DailyChart.tsx
- 20261209000000_store/migration.sql
- 20261209020000_user_roles/migration.sql
- proxy.ts
- check-licenses.mjs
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
- seed.ts
- restore-test.sh
- tsconfig.build.json

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 64 edges
2. `createOrder()` - 39 edges
3. `bogotaDay()` - 30 edges
4. `hashPassword()` - 29 edges
5. `registerStoreRoutes()` - 26 edges
6. `@prisma/client` - 23 edges
7. `sendQuote()` - 23 edges
8. `answerQuote()` - 23 edges
9. `money()` - 23 edges
10. `changeStatus()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `Almacén (venta de productos de mostrador)` --implements--> `registerStoreRoutes()`  [INFERRED]
  docs/ALMACEN.md → apps/api/src/routes/store.ts
- `Prueba de autorización (Customer.consentAt/Version/Channel)` --implements--> `recordConsent()`  [INFERRED]
  docs/PRIVACIDAD.md → apps/api/src/services/privacy.ts
- `Vigilante de la API (base caída, resumen no enviado)` --implements--> `Watchdog`  [INFERRED]
  docs/ops/MONITOREO.md → apps/api/src/services/watchdog.ts
- `Secret token del webhook de Telegram (comparación en tiempo constante)` --implements--> `verifyTelegramSecret()`  [INFERRED]
  docs/WEBHOOKS_SECURITY.md → apps/api/src/webhooks/verify.ts
- `Firma X-Hub-Signature-256 sobre el cuerpo crudo` --implements--> `verifyWhatsAppSignature()`  [INFERRED]
  docs/WEBHOOKS_SECURITY.md → apps/api/src/webhooks/verify.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Capas de defensa de los webhooks (firma, chat autorizado, deduplicación, guard, límites)** — docs_webhooks_security_telegram_secret_token, docs_webhooks_security_whatsapp_hmac, docs_webhooks_security_authorized_chats, docs_webhooks_security_inbound_event_dedup, docs_webhooks_security_quote_answer_guard, docs_webhooks_security_rate_limits [EXTRACTED 1.00]
- **Ciclo de respaldo cifrado, retención, alerta y restauración verificada** — scripts_ops_backup, scripts_ops_restore_test, github_workflows_ci_backups, docs_ops_backups_encrypted_backup, docs_ops_backups_retention, docs_ops_backups_restore_test, docs_ops_backups_ping_url [EXTRACTED 1.00]
- **Stack de producción con arranque ordenado (db → migrate → api → web → caddy)** — docker_compose_prod_db, docker_compose_prod_migrate, docker_compose_prod_api, docker_compose_prod_web, docker_compose_prod_caddy, docker_compose_prod_internal_network [EXTRACTED 1.00]

## Communities (84 total, 15 thin omitted)

### Community 0 - "engine.ts"
Cohesion: 0.06
Nodes (75): BotDeps, cannot(), CLOSED, Env, execute(), findOrder(), handleConfirmation(), handleInstructions() (+67 more)

### Community 1 - "scripts"
Cohesion: 0.04
Nodes (44): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, sharp, zod (+36 more)

### Community 2 - "productos/[id]/page.tsx"
Cohesion: 0.14
Nodes (26): Line, METHODS, VenderPage(), KIND_LABEL, ProductoPage(), Filter, VentasPage(), PeriodPicker() (+18 more)

### Community 3 - "AppShell.tsx"
Cohesion: 0.10
Nodes (21): CuentaPage(), DeviceSession, ROLE_HELP, ROLES, UsuariosPage(), AppShell(), ClientMenu(), isActive() (+13 more)

### Community 4 - "app.test.ts"
Cohesion: 0.09
Nodes (28): customer, prisma, SECRET, suffix, today, deviceLabel(), b64(), createSession() (+20 more)

### Community 5 - "createOrder"
Cohesion: 0.16
Nodes (23): seed(), demoData(), queueCustomerNotice(), recordMessage(), sendAgentMessage(), customer, prisma, suffix (+15 more)

### Community 6 - "lib/format.ts"
Cohesion: 0.15
Nodes (25): QUOTE_STATUS, EquiposPage(), Filter, usePagedOrders(), ACCEPTED, Photos(), photoSrc(), prepare() (+17 more)

### Community 7 - "app.ts"
Cohesion: 0.25
Nodes (13): fastify, FastifyRequest, SAFE_METHODS, Session, buildReport(), Report, reportFileName(), day (+5 more)

### Community 8 - "compilerOptions"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 9 - "devDependencies"
Cohesion: 0.07
Nodes (27): axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next, devDependencies (+19 more)

### Community 10 - "store.test.ts"
Cohesion: 0.13
Nodes (24): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+16 more)

### Community 11 - "web/package.json"
Cohesion: 0.07
Nodes (26): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+18 more)

### Community 12 - "types.ts"
Cohesion: 0.08
Nodes (37): Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab(), messageTime(), nameOf(), sameDay() (+29 more)

### Community 13 - "ARCHITECTURE.md"
Cohesion: 0.12
Nodes (23): Confirmación sí/no antes de ejecutar (BotPending, caduca a 30 min), Horario de avisos: lunes a viernes 9:30–18:00 Colombia, API Fastify, Chat «Necesita tu ayuda» (avisos retenidos), Código de orden A-00 … Z-99, Cola de trabajos pg-boss sobre Postgres, Recordatorios de retiro (30/60 días) y reciclaje, Flujo de reparación (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED) (+15 more)

### Community 14 - "services/reminders.ts"
Cohesion: 0.15
Nodes (21): login(), prisma, suffix, tenant(), completeReminder(), countDueReminders(), dismissReminder(), LABEL (+13 more)

### Community 15 - "photos.test.ts"
Cohesion: 0.14
Nodes (20): @prisma/client, buildApp(), normalizeCode(), getThread(), listConversations(), updateConversation(), makeThumb(), shrinkIfLarge() (+12 more)

### Community 16 - "hashPassword"
Cohesion: 0.13
Nodes (23): hashPassword(), passwordProblem(), scrypt, verifyPassword(), revokeOtherSessions(), NUL, prisma, suffix (+15 more)

### Community 17 - "orders.ts"
Cohesion: 0.23
Nodes (12): isActive(), paid(), ChangeStatusOptions, clean(), CreateOrderInput, FIELD_LABEL, getOrThrow(), setDeposit() (+4 more)

### Community 18 - "BACKUPS.md"
Cohesion: 0.18
Nodes (11): Fotos del equipo en Attachment.data (bytea), Respaldo pg_dump cifrado con AES-256 y suma SHA-256, Prueba de restauración semanal en base desechable, Decisión: fotos en Postgres mientras < 10 GB fotos / < 20 GB base, Plan de migración a almacenamiento S3 (expandir / contraer), R16 Fotos de recepción expuestas, R17 Backups sin cifrar o que no restauran, alert() (+3 more)

### Community 19 - "privacy.ts"
Cohesion: 0.20
Nodes (10): customersDueForAnonymization(), exportCustomerData(), Ventas de mostrador sin datos de clientes, Retención 7 diarios + 4 semanales, Prueba de autorización (Customer.consentAt/Version/Channel), Minimización de datos (sin cédula, dirección ni correo), Encargados (Meta, Telegram, proveedor del servidor, CLAPI SOLUTIONS), Ley 1581 de 2012 (protección de datos personales) (+2 more)

### Community 20 - "routes.ts"
Cohesion: 0.19
Nodes (14): clean(), firstTime(), forget(), pickPhoto(), registerWebhooks(), telegramUpdate, waMessage, waStatus (+6 more)

### Community 21 - "THREAT_MODEL.md"
Cohesion: 0.15
Nodes (13): Postgres de desarrollo en 127.0.0.1:5432, Recuperación real (pérdida de la base), Secretos fuera de la línea del cron (~/.pgpass, .env con permisos 600), Primer despliegue (8 pasos), Volver a la versión anterior (IMAGE_TAG), Entorno de pruebas separado (cetronik-pruebas), Roles de base con mínimo privilegio (cetronik_owner/app/readonly), Tabla de secretos y su rotación (+5 more)

### Community 22 - "flows.test.ts"
Cohesion: 0.17
Nodes (7): ana, luis, made, notices(), prisma, suffix, templates()

### Community 23 - "watchdog.test.ts"
Cohesion: 0.24
Nodes (7): bogotaHour(), dbIsUp(), Watchdog, brokenDb, hangingDb, prisma, suffix

### Community 24 - "ci.yml (workflow CI)"
Cohesion: 0.20
Nodes (18): Migraciones solo hacia adelante y respaldo antes de actualizar, ci.yml (workflow CI), Job api (Node 22/24: migraciones, tipos, pruebas y cobertura), Job backups (crear, cifrar y restaurar en base limpia), CI completo (chequeo resumen), Job commits (política sin atribución a IA), Job deps (npm audit, firmas y licencias), Job e2e (Playwright: responsivo y recorrido completo) (+10 more)

### Community 25 - "domain.test.ts"
Cohesion: 0.17
Nodes (18): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), parseCode() (+10 more)

### Community 26 - "services/store.ts"
Cohesion: 0.18
Nodes (15): buildStoreExport(), StoreExport, CodeTaken, getStoreReport(), listSales(), PAYMENT_LABEL, ProductInput, ProductListQuery (+7 more)

### Community 27 - "rules.exhaustive.test.ts"
Cohesion: 0.31
Nodes (14): cop, deliveredMessage(), device(), firstName(), hello(), MessageContext, money(), pickupFinalMessage() (+6 more)

### Community 28 - "routes/store.ts"
Cohesion: 0.19
Nodes (21): normalizeProductCode(), storeFileName(), storeToXlsx(), idParam(), money, productBody, registerStoreRoutes(), text() (+13 more)

### Community 29 - "conversaciones/page.tsx"
Cohesion: 0.27
Nodes (9): retention(), anonymizeCustomer(), CLOSED, CONSENT_CHANNELS, ConsentChannel, Db, dueEverywhere(), recordConsent() (+1 more)

### Community 30 - "buildApp"
Cohesion: 0.21
Nodes (5): lockFor(), LoginThrottle, prisma, suffix, user()

### Community 31 - "bogotaDay"
Cohesion: 0.23
Nodes (10): prisma, suffix, tenant(), todayStr, isPressing(), URGENCY_RANK, bogotaDay(), bogotaHour() (+2 more)

### Community 32 - "services/users.ts"
Cohesion: 0.20
Nodes (12): DomainError, NotFoundError, BuiltMessage, ConversationListItem, Db, RecordMessageInput, scheduleQuoteReminders(), assertMoney() (+4 more)

### Community 33 - "users.test.ts"
Cohesion: 0.21
Nodes (11): forbiddenReason(), OWNER_ONLY, ROLE_LABEL, SAFE_METHODS, business(), Call, login(), member() (+3 more)

### Community 34 - "storeToPdf"
Cohesion: 0.16
Nodes (12): Doc, pdfText(), pesos(), reportToPdf(), trunc(), width(), storeToPdf(), summary() (+4 more)

### Community 35 - "webhooks.test.ts"
Cohesion: 0.18
Nodes (8): TelegramMessage, WhatsAppStatus, signWhatsAppBody(), CHAT, prisma, seen, suffix, wa()

### Community 36 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 37 - "20261202204334_init/migration.sql"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 38 - "scenarios.test.ts"
Cohesion: 0.18
Nodes (8): Ctx, prisma, S, Scenario, Setup, Stage, Step, suffix

### Community 39 - "xlsx.ts"
Cohesion: 0.23
Nodes (10): summaryRows(), Cell, col(), esc(), reportToXlsx(), Sheet, sheetXml(), workbook() (+2 more)

### Community 40 - "engine.test.ts"
Cohesion: 0.24
Nodes (9): chat(), chatFor(), mk(), person(), prisma, suffix, newCtx(), text() (+1 more)

### Community 41 - "index.ts"
Cohesion: 0.17
Nodes (11): config, prisma, retentionTimer, shutdown(), watchdog, watchdogTimer, webhookConfig, loadWebhookConfig() (+3 more)

### Community 42 - "e2e-check.py"
Cohesion: 0.25
Nodes (9): Chequeo axe-core en el recorrido e2e (serio/crítico = fallo), Revisión manual con lector de pantalla (NVDA/TalkBack/VoiceOver), Meta WCAG 2.1 AA, axe_check(), Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, Revisa la pantalla tal como está ahora (con lo que haya abierto) y falla con el, reseed(), run() (+1 more)

### Community 43 - "telegram.ts"
Cohesion: 0.33
Nodes (4): createTelegramApi(), Fetch, isBotToken(), setWebhook()

### Community 44 - "storeReport.ts"
Cohesion: 0.31
Nodes (6): bot(), jpeg(), login(), prisma, suffix, tenant()

### Community 45 - "contabilidad/page.tsx"
Cohesion: 0.25
Nodes (15): CierrePage(), ProductosPage(), ContabilidadPage(), EquipoPage(), CATEGORIES, GastosPage(), addDays(), dateOnly() (+7 more)

### Community 46 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.20
Nodes (10): Descuento condicionado del stock (stock >= pedido, CHECK stock >= 0), Costo y precio congelados por renglón vendido, Consecutivo de ventas sin huecos (V-0001, bloqueo por negocio), Cierre del mes (ventas, costo, ganancia; Excel y PDF), Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Costo promedio ponderado, Roles dueño / operador / solo lectura (+2 more)

### Community 47 - "http.flows.test.ts"
Cohesion: 0.22
Nodes (5): Biz, customer, prisma, SECRET, suffix

### Community 48 - "docker-compose.prod.yml"
Cohesion: 0.36
Nodes (8): RATE, Servicio api (TRUST_PROXY 172.28.0.0/24), Servicio caddy (único con puertos 80/443, HTTPS automático), Servicio db (Postgres 16 con TLS autofirmado), Red interna 172.28.0.0/24, Servicio migrate (prisma migrate deploy, solo hacia adelante), Servicio web (portal Next.js), Límites de frecuencia de webhooks (300/min POST, 20/min GET)

### Community 49 - "app/layout.tsx"
Cohesion: 0.28
Nodes (4): metadata, sora, viewport, BRAND

### Community 50 - "DEPLOY.md"
Cohesion: 0.36
Nodes (6): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET

### Community 51 - "MONITOREO.md"
Cohesion: 0.31
Nodes (8): Resumen de la mañana por Telegram (desde las 7:00), BACKUP_PING_URL (aviso si el respaldo no corre), ALERT_TELEGRAM_CHAT_ID, Vigilante de la API (base caída, resumen no enviado), Monitor externo de /api/health, GET /health (SELECT 1, 503 si falla), Logs sin datos personales (ruta sin consulta, sin cabeceras), R20 Logs con datos personales (?q=)

### Community 52 - "webhook.test.ts"
Cohesion: 0.29
Nodes (5): api, CHAT, prisma, sent, suffix

### Community 53 - "README.md"
Cohesion: 0.14
Nodes (9): Overrides de effect y deepmerge-ts; zod 3 → 4, Endurecer la organización clapi-labs (2FA, menos admins), R21 Dependencias vulnerables, R22 Rama main no protegible con el plan actual, R7 Usuario demo con la misma contraseña que el real, Advisories aceptados (deepmerge-ts, effect vía CLI de Prisma), Limitación del plan gratuito de GitHub (sin protección de ramas ni CodeQL), Cobertura mínima (95 % líneas/sentencias/funciones, 92 % ramas) (+1 more)

### Community 54 - "DailyChart.tsx"
Cohesion: 0.53
Nodes (5): DailyChart(), dayLabel(), niceCeil(), Point, moneyShort()

### Community 55 - "20261209000000_store/migration.sql"
Cohesion: 0.80
Nodes (4): "Product", "ProductSale", "ProductSaleItem", "StockMovement"

### Community 56 - "20261209020000_user_roles/migration.sql"
Cohesion: 0.70
Nodes (4): "OrderEvent", "ProductSale", "StockMovement", "User"

### Community 57 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 58 - "check-licenses.mjs"
Cohesion: 0.50
Nodes (4): ALLOWED, bad, lock, ok()

### Community 81 - "seed.ts"
Cohesion: 0.36
Nodes (6): gs1CheckDigit(), demoStore(), prisma, wantsDemo, changeStock(), createSale()

### Community 82 - "restore-test.sh"
Cohesion: 0.38
Nodes (4): alert(), on_error(), restore-test.sh script, summary()

### Community 83 - "tsconfig.build.json"
Cohesion: 0.40
Nodes (4): exclude, extends, src/**/*.test.ts, ./tsconfig.json

## Knowledge Gaps
- **299 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+294 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `xlsx.ts` to `AppShell.tsx`?**
  _High betweenness centrality (0.200) - this node is a cross-community bridge._
- **Why does `ClientMenu()` connect `AppShell.tsx` to `xlsx.ts`?**
  _High betweenness centrality (0.178) - this node is a cross-community bridge._
- **Why does `api()` connect `AppShell.tsx` to `productos/[id]/page.tsx`, `lib/format.ts`, `types.ts`, `contabilidad/page.tsx`, `app/layout.tsx`?**
  _High betweenness centrality (0.101) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `buildApp()` (e.g. with `user()` and `err()`) actually correct?**
  _`buildApp()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Are the 2 inferred relationships involving `registerStoreRoutes()` (e.g. with `withLow()` and `Almacén (venta de productos de mostrador)`) actually correct?**
  _`registerStoreRoutes()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _299 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `engine.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06201550387596899 - nodes in this community are weakly interconnected._
# Graph Report - Cetronik  (2026-12-17)

## Corpus Check
- 178 files · ~154,491 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1455 nodes · 3590 edges · 84 communities (66 shown, 18 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 122 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- DomainError
- createOrder
- 20261202204334_init/migration.sql
- e2e-check.py
- routes.ts
- BACKUPS.md
- almacen/page.tsx
- services/store.ts
- createOrder
- lib/format.ts
- store.test.ts
- lib/format.ts
- engine.ts
- types.ts
- AppShell.tsx
- Almacén: inventario y venta de productos
- createOrder
- intent.ts
- rules.exhaustive.test.ts
- Modelo de amenazas de Cetronik (2026-12-02, #6)
- package.json
- services/reminders.ts
- almacen/page.tsx
- AUDIT_REPORT.md (Informe de auditoría 2026-12-10)
- storeReport.ts
- photos.test.ts
- digest.ts
- telegram.ts
- almacen/page.tsx
- compilerOptions
- services/reminders.ts
- app.ts
- WEBHOOKS_SECURITY.md
- privacy.ts
- app.ts
- lib/format.ts
- loginThrottle.test.ts
- createOrder
- api/package.json
- scripts
- scenarios.test.ts
- photos.test.ts
- BACKUPS.md
- compilerOptions
- storeReport.ts
- ARCHITECTURE.md
- dependencies
- web/package.json
- engine.test.ts
- Watchdog
- privacy.ts
- WEBHOOKS_SECURITY.md
- createOrder
- photos.test.ts
- lib/format.ts
- lib/format.ts
- photos.test.ts
- devDependencies
- createOrder
- AUDIT_REPORT.md (Informe de auditoría 2026-12-10)
- dependencies
- devDependencies
- scripts
- proxy.ts
- 20261203030000_inbound_events/migration.sql
- tsconfig.build.json
- lib/format.ts
- api
- 20261203050000_bot_sessions/migration.sql
- 20261203060000_bot_pending/migration.sql
- 20261208000000_login_attempts/migration.sql

## God Nodes (most connected - your core abstractions)
1. `@prisma/client` - 48 edges
2. `api()` - 40 edges
3. `createOrder()` - 37 edges
4. `vitest` - 31 edges
5. `Modelo de amenazas de Cetronik (2026-12-02, #6)` - 28 edges
6. `DomainError` - 27 edges
7. `NotFoundError` - 27 edges
8. `registerStoreRoutes()` - 26 edges
9. `hashPassword()` - 25 edges
10. `bogotaDay()` - 25 edges

## Surprising Connections (you probably didn't know these)
- `Cada monto de la cotización va con su etiqueta vecina; si hay más de una lectura, pregunta` --conceptually_related_to--> `parseInstruction()`  [INFERRED]
  AUDIT_REPORT.md → apps/api/src/bot/intent.ts
- `Vigilante de la API (base caída, resumen no enviado)` --implements--> `Watchdog`  [INFERRED]
  docs/ops/MONITOREO.md → apps/api/src/services/watchdog.ts
- `Todo el flujo del equipo desde el portal (registrar, cotizar, responder, listo, entregar)` --implements--> `createOrder()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/services/orders.ts
- `Celular compartido: anonimizar o consultar solo toca los mensajes de sus equipos` --references--> `anonymizeCustomer()`  [INFERRED]
  docs/PRIVACIDAD.md → apps/api/src/services/privacy.ts
- `Firma X-Hub-Signature-256 sobre el cuerpo crudo` --implements--> `verifyWhatsAppSignature()`  [INFERRED]
  docs/WEBHOOKS_SECURITY.md → apps/api/src/webhooks/verify.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Modelo de datos del Almacén** — docs_almacen_tabla_product, docs_almacen_tabla_stockmovement, docs_almacen_tabla_productsale, docs_almacen_tabla_productsaleitem [EXTRACTED 1.00]
- **Respaldos cifrados con roles mínimos y prueba de restauración** — docs_security_controls_encrypted_backups, docs_security_controls_restore_test, scripts_ops_backup, scripts_ops_restore_test, docs_security_controls_db_roles [EXTRACTED 1.00]
- **Ciclo de respaldo cifrado, retención, alerta y restauración verificada** — scripts_ops_backup, scripts_ops_restore_test, github_workflows_ci_backups, docs_ops_backups_encrypted_backup, docs_ops_backups_retention, docs_ops_backups_restore_test, docs_ops_backups_ping_url [EXTRACTED 1.00]
- **Medidas para que las fotos crezcan despacio** — docs_ops_fotos_shrink, docs_ops_fotos_miniaturas, docs_ops_fotos_topes, docs_ops_fotos_anonimizacion [EXTRACTED 1.00]
- **Stack de producción con arranque ordenado (db → migrate → api → web → caddy)** — docker_compose_prod_db, docker_compose_prod_migrate, docker_compose_prod_api, docker_compose_prod_web, docker_compose_prod_caddy, docker_compose_prod_internal_network [EXTRACTED 1.00]
- **Capas de defensa de los webhooks (firma, chat autorizado, deduplicación, guard, límites)** — docs_webhooks_security_telegram_secret_token, docs_webhooks_security_whatsapp_hmac, docs_webhooks_security_authorized_chats, docs_webhooks_security_inbound_event_dedup, docs_webhooks_security_quote_answer_guard, docs_webhooks_security_rate_limits [EXTRACTED 1.00]
- **Puertas de seguridad del CI (gitleaks, npm audit, licencias, Dependabot)** — docs_security_controls_gitleaks, docs_security_controls_npm_audit_gate, scripts_check_licenses, docs_security_controls_dependabot [INFERRED 0.85]
- **Avisos de effect/deepmerge-ts vía prisma y su corrección** — docs_security_controls_dependency_overrides, docs_security_controls_prisma7_upgrade [INFERRED 0.85]
- **Protecciones de los cambios de estado desde Telegram (confirmación, negación, bloqueo de fila, idempotencia)** — docs_architecture_bot_confirmation, docs_architecture_bot_negation_rule, audit_report_order_row_lock, audit_report_pending_action_atomic, docs_webhooks_security_idempotent_money [INFERRED 0.85]
- **Riesgos críticos de autenticidad de webhooks (issue #8)** — docs_threat_model_r1, docs_threat_model_r2, docs_threat_model_r3, docs_threat_model_r13 [INFERRED 0.85]

## Communities (84 total, 18 thin omitted)

### Community 0 - "DomainError"
Cohesion: 0.06
Nodes (57): deviceLabel(), hashPassword(), MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, passwordProblem(), scrypt, verifyPassword(), forbiddenReason() (+49 more)

### Community 1 - "createOrder"
Cohesion: 0.05
Nodes (45): buildApp(), customer, prisma, SECRET, suffix, today, tooManyAttempts(), api (+37 more)

### Community 2 - "20261202204334_init/migration.sql"
Cohesion: 0.06
Nodes (52): "Attachment", "Customer", Customer_tenantId_phone_fullName_key, Customer_tenantId_phone_idx, "Expense", Expense_tenantId_spentAt_idx, "Message", "Order" (+44 more)

### Community 3 - "e2e-check.py"
Cohesion: 0.05
Nodes (29): databaseUrl, Verificación de la auditoría (1067 pruebas, e2e, responsive, npm audit), Meta WCAG 2.1 AA, axe_check(), reseed(), run(), step(), Dependabot GitHub Actions semanal (+21 more)

### Community 4 - "routes.ts"
Cohesion: 0.07
Nodes (35): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET, loadWebhookConfig(), schema (+27 more)

### Community 5 - "BACKUPS.md"
Cohesion: 0.07
Nodes (33): Resumen de la mañana por Telegram (desde las 7:00), Urgencia (día límite del equipo), Respaldo pg_dump cifrado con AES-256 y suma SHA-256, BACKUP_PING_URL (aviso si el respaldo no corre), Recuperación real (pérdida de la base), Primer despliegue (8 pasos), Volver a la versión anterior (IMAGE_TAG), Entorno de pruebas separado (cetronik-pruebas) (+25 more)

### Community 6 - "almacen/page.tsx"
Cohesion: 0.10
Nodes (38): Done, Flash, Line, METHODS, PriceEdit(), Receipt(), VenderPage(), charge() (+30 more)

### Community 7 - "services/store.ts"
Cohesion: 0.12
Nodes (37): normalizeProductCode(), DomainError, NotFoundError, storeFileName(), day, parseRange(), idParam(), money (+29 more)

### Community 8 - "createOrder"
Cohesion: 0.08
Nodes (30): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), BuiltMessage, login(), prisma, suffix (+22 more)

### Community 9 - "lib/format.ts"
Cohesion: 0.11
Nodes (33): QUOTE_STATUS, EquiposPage(), Filter, nowText(), usePagedOrders(), AT, cls(), Dot() (+25 more)

### Community 10 - "store.test.ts"
Cohesion: 0.09
Nodes (30): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+22 more)

### Community 11 - "lib/format.ts"
Cohesion: 0.11
Nodes (25): COUNTRIES, DEVICES, FAULTS, MoneyInput(), balanceOf(), DepositEditor(), save(), digits() (+17 more)

### Community 12 - "engine.ts"
Cohesion: 0.12
Nodes (31): AlreadyTaken, BotDeps, cannot(), claimOf(), CLOSED, consumesPending(), Env, findOrder() (+23 more)

### Community 13 - "types.ts"
Cohesion: 0.10
Nodes (28): Bubble(), ConversacionesPage(), act(), send(), dayLabel(), initials(), inTab(), messageTime() (+20 more)

### Community 14 - "AppShell.tsx"
Cohesion: 0.10
Nodes (20): AppLayout(), metadata, sora, viewport, AppShell(), ClientLogo(), ClientMenu(), logout() (+12 more)

### Community 15 - "Almacén: inventario y venta de productos"
Cohesion: 0.09
Nodes (25): Almacén: inventario y venta de productos, GET /store/products/:id/barcode.svg, apps/api/src/domain/barcode.ts (codificador sin librerías), Cierre del mes (Excel y PDF), Códigos de barras (EAN-13, UPC-A, EAN-8, Code 128), Consecutivo de ventas sin huecos (V-0001), EAN-13 interno con prefijo 2, Lector USB/Bluetooth y cámara (BarcodeDetector) (+17 more)

### Community 16 - "createOrder"
Cohesion: 0.13
Nodes (27): execute(), cancelReminders(), ChangeStatusOptions, Claim, clean(), CreateOrderInput, FIELD_LABEL, getOrThrow() (+19 more)

### Community 17 - "intent.ts"
Cohesion: 0.15
Nodes (26): amounts(), breakdown(), findOrderCodes(), Instruction, instructionLines(), Intent, LineResult, negated() (+18 more)

### Community 18 - "rules.exhaustive.test.ts"
Cohesion: 0.14
Nodes (21): formatCode(), nextAvailableCode(), nextCode(), normalizeCode(), parseCode(), allowedTransitions(), canTransition(), isActive() (+13 more)

### Community 19 - "Modelo de amenazas de Cetronik (2026-12-02, #6)"
Cohesion: 0.13
Nodes (27): Quién vende: usuario propio y rol operador/dueño, Usuarios y roles (dueño, operador, solo lectura), Borrado de fotos al anonimizar al cliente (24 meses), Logs sin datos personales (ruta sin consulta, sin cabeceras), Perfiles de atacante, Modelo de amenazas de Cetronik (2026-12-02, #6), R1 Suplantar a Daniel con updates falsos de Telegram, R10 Filtración de los secretos (+19 more)

### Community 20 - "package.json"
Cohesion: 0.08
Nodes (26): devDependencies, axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next (+18 more)

### Community 21 - "services/reminders.ts"
Cohesion: 0.11
Nodes (26): MessageContext, countNeedsReminders(), ctxOf(), dismissReminder(), endOfBogotaDay(), INCLUDE, LABEL, listOrderReminders() (+18 more)

### Community 22 - "almacen/page.tsx"
Cohesion: 0.20
Nodes (18): CierrePage(), VentasPage(), CATEGORIES, GROUPS, RecordatoriosPage(), PeriodPicker(), usePeriod(), dayGroup() (+10 more)

### Community 23 - "AUDIT_REPORT.md (Informe de auditoría 2026-12-10)"
Cohesion: 0.10
Nodes (17): AUDIT_REPORT.md (Informe de auditoría 2026-12-10), «Cambiar contraseña» aplica el mismo bloqueo por intentos (429), Pendiente: fallo único sin causa en export.test.ts, Pendiente: 4 vulnerabilidades altas en la CLI de Prisma (se corrigen con Prisma 7, #31), Pendiente: el envío por WhatsApp debe tomar solo mensajes QUEUED, Ganancia por venta visible solo para el dueño, Seguridad revisada (sesiones, roles, CSRF, CSP, webhooks, aislamiento), Archivo del cierre del Almacén cortado en 1.000 ventas (corregido) (+9 more)

### Community 24 - "storeReport.ts"
Cohesion: 0.21
Nodes (14): Doc, LINE, MARGIN, PAGE_W, pdfText(), pesos(), reportToPdf(), trunc() (+6 more)

### Community 25 - "photos.test.ts"
Cohesion: 0.14
Nodes (18): bot(), jpeg(), login(), prisma, suffix, tenant(), addPhoto(), detectImage() (+10 more)

### Community 26 - "digest.ts"
Cohesion: 0.19
Nodes (14): dayText(), STATUS_LABEL, TelegramApi, dayNumber(), daysUntil(), isPressing(), Urgency, URGENCY_RANK (+6 more)

### Community 27 - "telegram.ts"
Cohesion: 0.14
Nodes (13): createTelegramApi(), Fetch, isBotToken(), setWebhook(), config, prisma, remindersTimer, retention() (+5 more)

### Community 28 - "almacen/page.tsx"
Cohesion: 0.17
Nodes (18): CuentaPage(), changePassword(), closeSession(), logoutAll(), DeviceSession, rawText(), ROLE_HELP, ROLES (+10 more)

### Community 29 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 30 - "services/reminders.ts"
Cohesion: 0.29
Nodes (17): cop, deliveredMessage(), device(), firstName(), hello(), money(), pickupDailyMessage(), pickupFinalMessage() (+9 more)

### Community 31 - "app.ts"
Cohesion: 0.20
Nodes (15): EVENTS, fastify, FastifyRequest, SAFE_METHODS, addCost(), COST_CATEGORY, CostItem, listCosts() (+7 more)

### Community 32 - "WEBHOOKS_SECURITY.md"
Cohesion: 0.16
Nodes (16): Abono (monto y recibido o pendiente), BotPending (acciones pendientes del bot), services/digest.ts (resumen cada mañana), Flujo de etapas de la orden (RECEIVED → DELIVERED), Código de orden A-00 … Z-99, Todo el flujo del equipo desde el portal (registrar, cotizar, responder, listo, entregar), Bot de Telegram de Daniel (grammY), Scripts telegram:webhook y telegram:poll (+8 more)

### Community 33 - "privacy.ts"
Cohesion: 0.17
Nodes (13): anonymizeCustomer(), CLOSED, CONSENT_CHANNELS, CONSENT_VERSION, ConsentChannel, ConsentInput, customersDueForAnonymization(), Db (+5 more)

### Community 34 - "app.ts"
Cohesion: 0.29
Nodes (12): buildReport(), Report, reportFileName(), buildStoreExport(), bogotaDay(), Dashboard, DashboardRange, getDashboard() (+4 more)

### Community 35 - "lib/format.ts"
Cohesion: 0.19
Nodes (13): bogotaDay(), KIND, MSG_STATUS, NEED, ReminderCard(), statusLine(), timeOnly(), WaText() (+5 more)

### Community 36 - "loginThrottle.test.ts"
Cohesion: 0.20
Nodes (6): FREE_ATTEMPTS, lockFor(), LoginThrottle, MAX_LOCK_MS, prisma, suffix

### Community 37 - "createOrder"
Cohesion: 0.17
Nodes (9): ana, create(), device, FAR, luis, order(), prisma, suffix (+1 more)

### Community 38 - "api/package.json"
Cohesion: 0.17
Nodes (11): name, private, type, version, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss (+3 more)

### Community 39 - "scripts"
Cohesion: 0.17
Nodes (12): scripts, build, coverage, db:generate, db:migrate, dev, seed, start (+4 more)

### Community 40 - "scenarios.test.ts"
Cohesion: 0.17
Nodes (8): Ctx, prisma, S, Scenario, Setup, Stage, Step, suffix

### Community 41 - "photos.test.ts"
Cohesion: 0.17
Nodes (9): makeThumb(), MAX_STORED_SIDE, stripMetadata(), THUMB_SIDE, Estimación de crecimiento (~2,2 GB/año), Medición del proceso de guardado (2026-12-09), Miniaturas (GET /photos/:id?size=thumb), shrinkIfLarge y makeThumb (+1 more)

### Community 42 - "BACKUPS.md"
Cohesion: 0.24
Nodes (10): RATE, Postgres de desarrollo en 127.0.0.1:5432, Servicio api (TRUST_PROXY 172.28.0.0/24), Servicio caddy (único con puertos 80/443, HTTPS automático), Servicio db (Postgres 16 con TLS autofirmado), Red interna 172.28.0.0/24, Servicio migrate (prisma migrate deploy, solo hacia adelante), Servicio web (portal Next.js) (+2 more)

### Community 43 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+3 more)

### Community 44 - "storeReport.ts"
Cohesion: 0.29
Nodes (8): summaryRows(), Cell, col(), esc(), reportToXlsx(), Sheet, sheetXml(), workbook()

### Community 45 - "ARCHITECTURE.md"
Cohesion: 0.31
Nodes (9): Arquitectura general de Cetronik, API Fastify, Cola de trabajos pg-boss sobre Postgres, Cola de trabajos pg-boss, Portal web (Next.js PWA, apps/web), PostgreSQL, Flujo de reparación (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED), Portal web Next.js (PWA, mobile-first) (+1 more)

### Community 46 - "dependencies"
Cohesion: 0.22
Nodes (9): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, @prisma/client, sharp (+1 more)

### Community 47 - "web/package.json"
Cohesion: 0.22
Nodes (8): @types/node, typescript, name, private, version, react-dom, @types/react, @types/react-dom

### Community 48 - "engine.test.ts"
Cohesion: 0.28
Nodes (7): PENDING_TTL_MS, chat(), chatFor(), mk(), person(), prisma, suffix

### Community 49 - "Watchdog"
Cohesion: 0.36
Nodes (4): DIGEST_HOUR, bogotaHour(), dbIsUp(), Watchdog

### Community 50 - "privacy.ts"
Cohesion: 0.25
Nodes (5): recordConsent(), Prueba de autorización (Customer.consentAt/Version/Channel), Encargados (Meta, Telegram, proveedor del servidor, CLAPI SOLUTIONS), Ley 1581 de 2012 (protección de datos personales), Procedimiento de solicitudes del titular (consulta, corrección, supresión)

### Community 51 - "WEBHOOKS_SECURITY.md"
Cohesion: 0.25
Nodes (8): apps/api/src/domain (reglas de negocio puras), Horario de avisos al cliente (L-V 9:30 a 18:00), Recordatorios de retiro (30/60 días) y reciclaje, Recordatorios de retiro a 30 y 60 días, R14 Datos sin validar desde el bot, R4 Reciclar sin que el cliente recibiera el aviso, Validación de entradas (zod, parsers del bot, Prisma parametrizado), Portal: Recordatorios (/recordatorios)

### Community 52 - "createOrder"
Cohesion: 0.25
Nodes (4): prisma, suffix, tenant(), todayStr

### Community 53 - "photos.test.ts"
Cohesion: 0.32
Nodes (5): shrinkIfLarge(), deletePhoto(), Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos), Fotos del equipo en Attachment.data (bytea), Plan de migración a almacenamiento S3 (expandir / contraer)

### Community 54 - "lib/format.ts"
Cohesion: 0.32
Nodes (6): More(), NuevoEquipoPage(), phoneToSend(), problem(), submit(), opt()

### Community 55 - "lib/format.ts"
Cohesion: 0.39
Nodes (7): DailyChart(), dayLabel(), niceCeil(), Point, detail(), money(), moneyShort()

### Community 56 - "photos.test.ts"
Cohesion: 0.46
Nodes (8): Attachment (data bytea, groupId), Fotos del equipo (Telegram y portal), Consulta SQL para medir fotos y base, Decisión: las fotos se quedan en Postgres (#22), Plan de migración de fotos a almacenamiento S3 (expandir-escribir-contraer), Bucket S3 privado con URL firmadas de ≤ 60 s, Umbrales: fotos < 10 GB y base < 20 GB, R16 Fotos de recepción expuestas

### Community 57 - "devDependencies"
Cohesion: 0.29
Nodes (7): devDependencies, prisma, tsx, @types/node, typescript, vitest, @vitest/coverage-v8

### Community 58 - "createOrder"
Cohesion: 0.33
Nodes (3): demoStore(), prisma, wantsDemo

### Community 59 - "AUDIT_REPORT.md (Informe de auditoría 2026-12-10)"
Cohesion: 0.33
Nodes (6): Aviso retenido vuelve a la cola al corregir el celular, Envío automático de recordatorios (cada minuto, en horario de atención), Horario de avisos: lunes a viernes 9:30–18:00 Colombia, Chat «Necesita tu ayuda» (avisos retenidos), Descarte de recordatorios obsoletos al cambiar de etapa (CANCELLED), Portal: Chats (/conversaciones)

### Community 60 - "dependencies"
Cohesion: 0.40
Nodes (5): dependencies, lucide-react, next, react, react-dom

### Community 61 - "devDependencies"
Cohesion: 0.40
Nodes (5): devDependencies, @types/node, @types/react, @types/react-dom, typescript

### Community 62 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, start, typecheck

### Community 63 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 64 - "20261203030000_inbound_events/migration.sql"
Cohesion: 0.83
Nodes (3): "InboundEvent", InboundEvent_channel_externalId_key, InboundEvent_receivedAt_idx

### Community 65 - "tsconfig.build.json"
Cohesion: 0.50
Nodes (3): exclude, extends, ./tsconfig.json

## Knowledge Gaps
- **344 isolated node(s):** `SessionUser`, `UserRow`, `NewUser`, `UserPatch`, `Call` (+339 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 459 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `createOrder` to `DomainError`, `routes.ts`, `services/store.ts`, `createOrder`, `store.test.ts`, `engine.ts`, `createOrder`, `services/reminders.ts`, `storeReport.ts`, `photos.test.ts`, `digest.ts`, `telegram.ts`, `app.ts`, `privacy.ts`, `app.ts`, `loginThrottle.test.ts`, `createOrder`, `api/package.json`, `scenarios.test.ts`, `engine.test.ts`, `Watchdog`, `createOrder`, `createOrder`?**
  _High betweenness centrality (0.196) - this node is a cross-community bridge._
- **Why does `@types/node` connect `web/package.json` to `api/package.json`?**
  _High betweenness centrality (0.148) - this node is a cross-community bridge._
- **Why does `typescript` connect `web/package.json` to `api/package.json`?**
  _High betweenness centrality (0.148) - this node is a cross-community bridge._
- **What connects `SessionUser`, `UserRow`, `NewUser` to the rest of the system?**
  _344 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `DomainError` be split into smaller, more focused modules?**
  _Cohesion score 0.05827505827505827 - nodes in this community are weakly interconnected._
- **Should `createOrder` be split into smaller, more focused modules?**
  _Cohesion score 0.052083333333333336 - nodes in this community are weakly interconnected._
- **Should `20261202204334_init/migration.sql` be split into smaller, more focused modules?**
  _Cohesion score 0.060285563194077206 - nodes in this community are weakly interconnected._
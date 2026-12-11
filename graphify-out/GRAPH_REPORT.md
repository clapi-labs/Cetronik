# Graph Report - Cetronik  (2026-12-11)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1421 nodes · 3712 edges · 82 communities (66 shown, 16 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 132 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8c5f96be`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.ts
- 20261202204334_init/migration.sql
- BACKUPS.md
- e2e-check.py
- lib/format.ts
- createOrder
- AppShell.tsx
- almacen/page.tsx
- services/reminders.ts
- engine.ts
- DomainError
- orders.ts
- Almacén: inventario y venta de productos
- types.ts
- digest.ts
- store.test.ts
- rules.exhaustive.test.ts
- Spinner
- package.json
- routes/store.ts
- template.ts
- routes.ts
- api
- storeReport.ts
- Modelo de amenazas de Cetronik (2026-12-02, #6)
- intent.ts
- services/store.ts
- compilerOptions
- WEBHOOKS_SECURITY.md
- photos.test.ts
- index.ts
- flows.test.ts
- AUDIT_REPORT.md (Informe de auditoría 2026-12-10)
- fastify
- loginThrottle.test.ts
- vitest
- regressions.test.ts
- privacy.ts
- Reminders.tsx
- roles.ts
- scenarios.test.ts
- xlsx.ts
- api/package.json
- scripts
- thumbs.test.ts
- Estimación de crecimiento (~2,2 GB/año)
- webhooks.test.ts
- compilerOptions
- Flujo de etapas de la orden (RECEIVED → DELIVERED)
- ARCHITECTURE.md
- anonymizeCustomer
- telegram.ts
- R16 Fotos de recepción expuestas
- dependencies
- web/package.json
- engine.test.ts
- devDependencies
- Cetronik (gestión de reparaciones de electrodomésticos)
- Watchdog
- DailyChart.tsx
- Almacén (venta de productos de mostrador)
- dependencies
- devDependencies
- scripts
- proxy.ts
- 20261203030000_inbound_events/migration.sql
- tsconfig.build.json
- 20261203050000_bot_sessions/migration.sql
- 20261203060000_bot_pending/migration.sql
- 20261208000000_login_attempts/migration.sql

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 67 edges
2. `api()` - 49 edges
3. `@prisma/client` - 47 edges
4. `DomainError` - 45 edges
5. `createOrder()` - 39 edges
6. `NotFoundError` - 33 edges
7. `vitest` - 32 edges
8. `bogotaDay()` - 31 edges
9. `hashPassword()` - 29 edges
10. `Modelo de amenazas de Cetronik (2026-12-02, #6)` - 28 edges

## Surprising Connections (you probably didn't know these)
- `Cada monto de la cotización va con su etiqueta vecina; si hay más de una lectura, pregunta` --conceptually_related_to--> `parseInstruction()`  [INFERRED]
  AUDIT_REPORT.md → apps/api/src/bot/intent.ts
- `Vigilante de la API (base caída, resumen no enviado)` --implements--> `Watchdog`  [INFERRED]
  docs/ops/MONITOREO.md → apps/api/src/services/watchdog.ts
- `Prueba de autorización (Customer.consentAt/Version/Channel)` --implements--> `recordConsent()`  [INFERRED]
  docs/PRIVACIDAD.md → apps/api/src/services/privacy.ts
- `Almacén (venta de productos de mostrador)` --implements--> `registerStoreRoutes()`  [INFERRED]
  docs/ALMACEN.md → apps/api/src/routes/store.ts
- `Envío automático de recordatorios (cada minuto, en horario de atención)` --references--> `dispatchDueReminders()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/services/reminders.ts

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
- **Ciclo de vida de los datos personales (autorización, solicitudes, conservación, anonimización)** — docs_privacidad_consent_record, docs_privacidad_request_procedure, docs_privacidad_retention_24_months, docs_privacidad_shared_phone_chat [INFERRED 0.85]
- **Avisos de effect/deepmerge-ts vía prisma y su corrección** — docs_security_controls_dependency_overrides, docs_security_controls_prisma7_upgrade [INFERRED 0.85]
- **Protecciones de los cambios de estado desde Telegram (confirmación, negación, bloqueo de fila, idempotencia)** — docs_architecture_bot_confirmation, docs_architecture_bot_negation_rule, audit_report_order_row_lock, audit_report_pending_action_atomic, docs_webhooks_security_idempotent_money [INFERRED 0.85]
- **Riesgos críticos de autenticidad de webhooks (issue #8)** — docs_threat_model_r1, docs_threat_model_r2, docs_threat_model_r3, docs_threat_model_r13 [INFERRED 0.85]

## Communities (82 total, 16 thin omitted)

### Community 0 - "app.ts"
Cohesion: 0.07
Nodes (52): buildApp(), EVENTS, fastify, FastifyRequest, SAFE_METHODS, customer, prisma, SECRET (+44 more)

### Community 1 - "20261202204334_init/migration.sql"
Cohesion: 0.06
Nodes (52): "Attachment", "Customer", Customer_tenantId_phone_fullName_key, Customer_tenantId_phone_idx, "Expense", Expense_tenantId_spentAt_idx, "Message", "Order" (+44 more)

### Community 2 - "BACKUPS.md"
Cohesion: 0.06
Nodes (44): RATE, Pendiente: 4 vulnerabilidades altas en la CLI de Prisma (se corrigen con Prisma 7, #31), Servicio api (TRUST_PROXY 172.28.0.0/24), Servicio caddy (único con puertos 80/443, HTTPS automático), Servicio db (Postgres 16 con TLS autofirmado), Red interna 172.28.0.0/24, Servicio migrate (prisma migrate deploy, solo hacia adelante), Servicio web (portal Next.js) (+36 more)

### Community 3 - "e2e-check.py"
Cohesion: 0.05
Nodes (29): databaseUrl, Verificación de la auditoría (1067 pruebas, e2e, responsive, npm audit), Meta WCAG 2.1 AA, axe_check(), reseed(), run(), step(), Dependabot GitHub Actions semanal (+21 more)

### Community 4 - "lib/format.ts"
Cohesion: 0.08
Nodes (44): EquipoPage(), saveEdit(), saveNeededBy(), QUOTE_STATUS, EquiposPage(), Filter, nowText(), usePagedOrders() (+36 more)

### Community 5 - "createOrder"
Cohesion: 0.09
Nodes (34): hashPassword(), seed(), Biz, customer, prisma, SECRET, suffix, login() (+26 more)

### Community 6 - "AppShell.tsx"
Cohesion: 0.09
Nodes (27): DeviceSession, ROLE_HELP, ROLES, AppLayout(), metadata, sora, viewport, AppShell() (+19 more)

### Community 7 - "almacen/page.tsx"
Cohesion: 0.12
Nodes (34): Done, Flash, Line, METHODS, PriceEdit(), Receipt(), VenderPage(), charge() (+26 more)

### Community 8 - "services/reminders.ts"
Cohesion: 0.10
Nodes (38): BuiltMessage, cop, deliveredMessage(), device(), firstName(), hello(), MessageContext, pickupFinalMessage() (+30 more)

### Community 9 - "engine.ts"
Cohesion: 0.11
Nodes (37): AlreadyTaken, BotDeps, cannot(), claimOf(), CLOSED, consumesPending(), Env, execute() (+29 more)

### Community 10 - "DomainError"
Cohesion: 0.12
Nodes (29): MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, passwordProblem(), scrypt, verifyPassword(), forbiddenReason(), revokeOtherSessions(), DomainError (+21 more)

### Community 11 - "orders.ts"
Cohesion: 0.12
Nodes (28): isActive(), normalizeColombianMobile(), cancelReminders(), ChangeStatusOptions, Claim, clean(), FIELD_LABEL, getOrThrow() (+20 more)

### Community 12 - "Almacén: inventario y venta de productos"
Cohesion: 0.09
Nodes (25): Almacén: inventario y venta de productos, GET /store/products/:id/barcode.svg, apps/api/src/domain/barcode.ts (codificador sin librerías), Cierre del mes (Excel y PDF), Códigos de barras (EAN-13, UPC-A, EAN-8, Code 128), Consecutivo de ventas sin huecos (V-0001), EAN-13 interno con prefijo 2, Lector USB/Bluetooth y cámara (BarcodeDetector) (+17 more)

### Community 13 - "types.ts"
Cohesion: 0.10
Nodes (27): Bubble(), ConversacionesPage(), act(), send(), dayLabel(), initials(), inTab(), messageTime() (+19 more)

### Community 14 - "digest.ts"
Cohesion: 0.12
Nodes (21): register(), dayText(), STATUS_LABEL, TelegramApi, at(), prisma, suffix, tenant() (+13 more)

### Community 15 - "store.test.ts"
Cohesion: 0.12
Nodes (27): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+19 more)

### Community 16 - "rules.exhaustive.test.ts"
Cohesion: 0.16
Nodes (20): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+12 more)

### Community 17 - "Spinner"
Cohesion: 0.16
Nodes (22): CierrePage(), ContabilidadPage(), CATEGORIES, GROUPS, RecordatoriosPage(), PeriodPicker(), usePeriod(), dayGroup() (+14 more)

### Community 18 - "package.json"
Cohesion: 0.08
Nodes (26): devDependencies, axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next (+18 more)

### Community 19 - "routes/store.ts"
Cohesion: 0.16
Nodes (23): buildStoreExport(), storeFileName(), day, parseRange(), idParam(), money, productBody, registerStoreRoutes() (+15 more)

### Community 20 - "template.ts"
Cohesion: 0.21
Nodes (20): addDays(), cleanText(), isSkip(), norm(), parseDay(), parseMoney(), parseYesNo(), readPaid() (+12 more)

### Community 21 - "routes.ts"
Cohesion: 0.15
Nodes (17): clean(), firstTime(), forget(), pickPhoto(), registerWebhooks(), telegramUpdate, waMessage, waStatus (+9 more)

### Community 22 - "api"
Cohesion: 0.20
Nodes (23): ProductoPage(), run(), save(), stock(), create(), CuentaPage(), changePassword(), closeSession() (+15 more)

### Community 23 - "storeReport.ts"
Cohesion: 0.21
Nodes (14): Doc, LINE, MARGIN, PAGE_W, pdfText(), pesos(), reportToPdf(), trunc() (+6 more)

### Community 24 - "Modelo de amenazas de Cetronik (2026-12-02, #6)"
Cohesion: 0.21
Nodes (19): Logs sin datos personales (ruta sin consulta, sin cabeceras), Perfiles de atacante, Modelo de amenazas de Cetronik (2026-12-02, #6), R1 Suplantar a Daniel con updates falsos de Telegram, R10 Filtración de los secretos, R11 Phishing a clientes desde el portal (medio), R12 Cambios de dinero o estado sin autor, R13 Mensajes de webhook repetidos o reenviados (+11 more)

### Community 25 - "intent.ts"
Cohesion: 0.18
Nodes (17): parseConfirmation(), amounts(), breakdown(), findOrderCodes(), Instruction, instructionLines(), Intent, LineResult (+9 more)

### Community 26 - "services/store.ts"
Cohesion: 0.16
Nodes (17): normalizeProductCode(), CodeTaken, codeVariants(), createProduct(), findProductByCode(), isUniqueViolation(), PAYMENT_LABEL, PAYMENT_METHODS (+9 more)

### Community 27 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 28 - "WEBHOOKS_SECURITY.md"
Cohesion: 0.15
Nodes (16): BotPending (acciones pendientes del bot), services/digest.ts (resumen cada mañana), Bot de Telegram de Daniel (grammY), Scripts telegram:webhook y telegram:poll, Tenant (telegramChatIds, lastDigestDay), Urgencia / fecha límite del equipo, Activos protegidos, R14 Datos sin validar desde el bot (+8 more)

### Community 29 - "photos.test.ts"
Cohesion: 0.16
Nodes (14): bot(), jpeg(), login(), prisma, suffix, tenant(), addPhoto(), detectImage() (+6 more)

### Community 30 - "index.ts"
Cohesion: 0.14
Nodes (12): config, prisma, remindersTimer, retention(), retentionTimer, watchdog, watchdogTimer, webhookConfig (+4 more)

### Community 31 - "flows.test.ts"
Cohesion: 0.13
Nodes (9): getThread(), THREAD_PAGE, ana, luis, made, notices(), prisma, suffix (+1 more)

### Community 32 - "AUDIT_REPORT.md (Informe de auditoría 2026-12-10)"
Cohesion: 0.12
Nodes (9): AUDIT_REPORT.md (Informe de auditoría 2026-12-10), «Cambiar contraseña» aplica el mismo bloqueo por intentos (429), Pendiente: fallo único sin causa en export.test.ts, Pendiente: el envío por WhatsApp debe tomar solo mensajes QUEUED, Seguridad revisada (sesiones, roles, CSRF, CSP, webhooks, aislamiento), Envío automático de recordatorios (cada minuto, en horario de atención), Horario de avisos: lunes a viernes 9:30–18:00 Colombia, Flujo de reparación (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED) (+1 more)

### Community 33 - "fastify"
Cohesion: 0.18
Nodes (12): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET, brokenDb, hangingDb (+4 more)

### Community 34 - "loginThrottle.test.ts"
Cohesion: 0.20
Nodes (6): FREE_ATTEMPTS, lockFor(), LoginThrottle, MAX_LOCK_MS, prisma, suffix

### Community 35 - "vitest"
Cohesion: 0.14
Nodes (11): api, CHAT, prisma, sent, suffix, text(), NUL, prisma (+3 more)

### Community 36 - "regressions.test.ts"
Cohesion: 0.15
Nodes (10): ana, create(), device, FAR, luis, order(), prisma, suffix (+2 more)

### Community 37 - "privacy.ts"
Cohesion: 0.16
Nodes (11): CreateOrderInput, CLOSED, CONSENT_CHANNELS, CONSENT_VERSION, ConsentChannel, ConsentInput, customersDueForAnonymization(), Db (+3 more)

### Community 38 - "Reminders.tsx"
Cohesion: 0.21
Nodes (13): bogotaDay(), KIND, MSG_STATUS, NEED, ReminderCard(), act(), statusLine(), timeOnly() (+5 more)

### Community 39 - "roles.ts"
Cohesion: 0.15
Nodes (12): OWNER_ONLY, ROLE_LABEL, ROLES, SAFE_METHODS, Ganancia por venta visible solo para el dueño, Archivo del cierre del Almacén cortado en 1.000 ventas (corregido), Cierre del mes (ventas, costo, ganancia; Excel y PDF), Quién vende: usuario propio y rol operador/dueño (+4 more)

### Community 40 - "scenarios.test.ts"
Cohesion: 0.15
Nodes (9): Ctx, newCtx(), prisma, S, Scenario, Setup, Stage, Step (+1 more)

### Community 41 - "xlsx.ts"
Cohesion: 0.23
Nodes (10): summaryRows(), storeToXlsx(), summary(), Cell, col(), esc(), reportToXlsx(), Sheet (+2 more)

### Community 42 - "api/package.json"
Cohesion: 0.17
Nodes (11): name, private, type, version, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss (+3 more)

### Community 43 - "scripts"
Cohesion: 0.17
Nodes (12): scripts, build, coverage, db:generate, db:migrate, dev, seed, start (+4 more)

### Community 44 - "thumbs.test.ts"
Cohesion: 0.21
Nodes (7): MAX_STORED_SIDE, stripMetadata(), THUMB_SIDE, prisma, Session, suffix, sharp

### Community 45 - "Estimación de crecimiento (~2,2 GB/año)"
Cohesion: 0.21
Nodes (9): makeThumb(), shrinkIfLarge(), Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos), Fotos del equipo en Attachment.data (bytea), Estimación de crecimiento (~2,2 GB/año), Medición del proceso de guardado (2026-12-09), Miniaturas (GET /photos/:id?size=thumb), Plan de migración a almacenamiento S3 (expandir / contraer) (+1 more)

### Community 46 - "webhooks.test.ts"
Cohesion: 0.18
Nodes (8): TelegramMessage, WhatsAppStatus, signWhatsAppBody(), CHAT, prisma, seen, suffix, wa()

### Community 47 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+3 more)

### Community 48 - "Flujo de etapas de la orden (RECEIVED → DELIVERED)"
Cohesion: 0.23
Nodes (11): Aviso retenido vuelve a la cola al corregir el celular, Abono (monto y recibido o pendiente), apps/api/src/domain (reglas de negocio puras), Flujo de etapas de la orden (RECEIVED → DELIVERED), Horario de avisos al cliente (L-V 9:30 a 18:00), Chat «Necesita tu ayuda» (avisos retenidos), Código de orden A-00 … Z-99, Recordatorios de retiro (30/60 días) y reciclaje (+3 more)

### Community 49 - "ARCHITECTURE.md"
Cohesion: 0.27
Nodes (10): Postgres de desarrollo en 127.0.0.1:5432, Arquitectura general de Cetronik, API Fastify, Cola de trabajos pg-boss sobre Postgres, Cola de trabajos pg-boss, Portal web (Next.js PWA, apps/web), PostgreSQL, Portal web Next.js (PWA, mobile-first) (+2 more)

### Community 50 - "anonymizeCustomer"
Cohesion: 0.24
Nodes (7): anonymizeCustomer(), exportCustomerData(), sharesPhone(), Prueba de autorización (Customer.consentAt/Version/Channel), Encargados (Meta, Telegram, proveedor del servidor, CLAPI SOLUTIONS), Ley 1581 de 2012 (protección de datos personales), Procedimiento de solicitudes del titular (consulta, corrección, supresión)

### Community 51 - "telegram.ts"
Cohesion: 0.33
Nodes (4): createTelegramApi(), Fetch, isBotToken(), setWebhook()

### Community 52 - "R16 Fotos de recepción expuestas"
Cohesion: 0.33
Nodes (9): Attachment (data bytea, groupId), Fotos del equipo (Telegram y portal), Borrado de fotos al anonimizar al cliente (24 meses), Consulta SQL para medir fotos y base, Decisión: las fotos se quedan en Postgres (#22), Plan de migración de fotos a almacenamiento S3 (expandir-escribir-contraer), Bucket S3 privado con URL firmadas de ≤ 60 s, Umbrales: fotos < 10 GB y base < 20 GB (+1 more)

### Community 53 - "dependencies"
Cohesion: 0.22
Nodes (9): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, @prisma/client, sharp (+1 more)

### Community 54 - "web/package.json"
Cohesion: 0.22
Nodes (8): @types/node, typescript, name, private, version, react-dom, @types/react, @types/react-dom

### Community 55 - "engine.test.ts"
Cohesion: 0.28
Nodes (7): PENDING_TTL_MS, chat(), chatFor(), mk(), person(), prisma, suffix

### Community 56 - "devDependencies"
Cohesion: 0.29
Nodes (7): devDependencies, prisma, tsx, @types/node, typescript, vitest, @vitest/coverage-v8

### Community 57 - "Cetronik (gestión de reparaciones de electrodomésticos)"
Cohesion: 0.33
Nodes (6): Cetronik (gestión de reparaciones de electrodomésticos), Revisión automática (CI, ci.yml), Marca CLAPI SOLUTIONS (azul #0049AF), Suite de pruebas (npm test), Portal: Recordatorios (/recordatorios), Seed y negocio demo (DEMO_PASSWORD)

### Community 59 - "DailyChart.tsx"
Cohesion: 0.53
Nodes (5): DailyChart(), dayLabel(), niceCeil(), Point, moneyShort()

### Community 60 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.33
Nodes (3): Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Aislamiento por tenantId entre negocios

### Community 61 - "dependencies"
Cohesion: 0.40
Nodes (5): dependencies, lucide-react, next, react, react-dom

### Community 62 - "devDependencies"
Cohesion: 0.40
Nodes (5): devDependencies, @types/node, @types/react, @types/react-dom, typescript

### Community 63 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, start, typecheck

### Community 64 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 65 - "20261203030000_inbound_events/migration.sql"
Cohesion: 0.83
Nodes (3): "InboundEvent", InboundEvent_channel_externalId_key, InboundEvent_receivedAt_idx

### Community 66 - "tsconfig.build.json"
Cohesion: 0.50
Nodes (3): exclude, extends, ./tsconfig.json

## Knowledge Gaps
- **334 isolated node(s):** `SessionUser`, `UserRow`, `NewUser`, `UserPatch`, `Call` (+329 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 431 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `app.ts` to `createOrder`, `services/reminders.ts`, `engine.ts`, `DomainError`, `orders.ts`, `digest.ts`, `store.test.ts`, `routes/store.ts`, `routes.ts`, `storeReport.ts`, `services/store.ts`, `photos.test.ts`, `index.ts`, `flows.test.ts`, `fastify`, `loginThrottle.test.ts`, `vitest`, `regressions.test.ts`, `privacy.ts`, `roles.ts`, `scenarios.test.ts`, `api/package.json`, `thumbs.test.ts`, `webhooks.test.ts`, `engine.test.ts`?**
  _High betweenness centrality (0.200) - this node is a cross-community bridge._
- **Why does `@types/node` connect `web/package.json` to `api/package.json`?**
  _High betweenness centrality (0.147) - this node is a cross-community bridge._
- **Why does `typescript` connect `web/package.json` to `api/package.json`?**
  _High betweenness centrality (0.147) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `buildApp()` (e.g. with `.fail()` and `.retryAfter()`) actually correct?**
  _`buildApp()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `SessionUser`, `UserRow`, `NewUser` to the rest of the system?**
  _334 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06829488919041157 - nodes in this community are weakly interconnected._
- **Should `20261202204334_init/migration.sql` be split into smaller, more focused modules?**
  _Cohesion score 0.060285563194077206 - nodes in this community are weakly interconnected._
# Graph Report - .  (2026-12-09)

## Corpus Check
- 172 files · ~138,476 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1209 nodes · 2510 edges · 81 communities (65 shown, 16 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 63 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- services/reminders.ts
- docker-compose.prod.yml
- photos.test.ts
- scripts
- routes.ts
- lib/format.ts
- engine.ts
- flows.test.ts
- productos/[id]/page.tsx
- domain.test.ts
- store.test.ts
- compilerOptions
- devDependencies
- web/package.json
- AppShell.tsx
- createOrder
- ci.yml (workflow CI)
- routes/store.ts
- engine.ts
- watchdog.test.ts
- contabilidad/page.tsx
- lib/format.ts
- app.ts
- engine.ts
- AppShell.tsx
- types.ts
- app.ts
- engine.ts
- routes/store.ts
- app.test.ts
- domain.test.ts
- rules.exhaustive.test.ts
- BACKUPS.md
- README.md
- http.flows.test.ts
- storeToPdf
- types.ts
- hashPassword
- compilerOptions
- README.md
- 20261202204334_init/migration.sql
- buildApp
- engine.ts
- engine.ts
- app.test.ts
- engine.ts
- ci.yml (workflow CI)
- THREAT_MODEL.md
- Almacén (venta de productos de mostrador)
- app.test.ts
- restore-test.sh
- store.test.ts
- DailyChart.tsx
- BACKUPS.md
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
- Community 77

## God Nodes (most connected - your core abstractions)
1. `createOrder()` - 34 edges
2. `bogotaDay()` - 26 edges
3. `registerStoreRoutes()` - 24 edges
4. `buildApp()` - 24 edges
5. `hashPassword()` - 21 edges
6. `sendQuote()` - 21 edges
7. `answerQuote()` - 21 edges
8. `@prisma/client` - 19 edges
9. `handleTelegramUpdate()` - 17 edges
10. `changeStatus()` - 17 edges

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

## Communities (81 total, 16 thin omitted)

### Community 0 - "services/reminders.ts"
Cohesion: 0.06
Nodes (52): buildApp(), fastify, FastifyRequest, SAFE_METHODS, config, prisma, remindersTimer, retentionTimer (+44 more)

### Community 1 - "docker-compose.prod.yml"
Cohesion: 0.05
Nodes (49): forbiddenReason(), OWNER_ONLY, ROLE_LABEL, SAFE_METHODS, RATE, Postgres de desarrollo en 127.0.0.1:5432, Servicio api (TRUST_PROXY 172.28.0.0/24), Servicio caddy (único con puertos 80/443, HTTPS automático) (+41 more)

### Community 2 - "photos.test.ts"
Cohesion: 0.06
Nodes (42): bot(), jpeg(), login(), prisma, suffix, tenant(), makeThumb(), shrinkIfLarge() (+34 more)

### Community 3 - "scripts"
Cohesion: 0.04
Nodes (44): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, sharp, zod (+36 more)

### Community 4 - "routes.ts"
Cohesion: 0.07
Nodes (33): api, CHAT, prisma, sent, suffix, QuoteAnswerRejected, loadWebhookConfig(), schema (+25 more)

### Community 5 - "lib/format.ts"
Cohesion: 0.08
Nodes (31): QUOTE_STATUS, EquiposPage(), Filter, nowText(), usePagedOrders(), GROUPS, RecordatoriosPage(), bogotaDay() (+23 more)

### Community 6 - "engine.ts"
Cohesion: 0.13
Nodes (31): CLOSED, Env, findOrder(), handleConfirmation(), handleInstructions(), handlePhoto(), handleTelegramUpdate(), handleTemplate() (+23 more)

### Community 7 - "flows.test.ts"
Cohesion: 0.10
Nodes (22): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), BuiltMessage, ConversationListItem, Db, getThread() (+14 more)

### Community 8 - "productos/[id]/page.tsx"
Cohesion: 0.09
Nodes (20): Done, Flash, Line, METHODS, KIND_LABEL, Filter, looksLikeCode(), ProductosPage() (+12 more)

### Community 9 - "domain.test.ts"
Cohesion: 0.15
Nodes (19): cannot(), paidOf(), plan(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode(), parseCode() (+11 more)

### Community 10 - "store.test.ts"
Cohesion: 0.12
Nodes (26): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+18 more)

### Community 11 - "compilerOptions"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 12 - "devDependencies"
Cohesion: 0.07
Nodes (27): axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next, devDependencies (+19 more)

### Community 13 - "web/package.json"
Cohesion: 0.07
Nodes (26): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+18 more)

### Community 14 - "AppShell.tsx"
Cohesion: 0.11
Nodes (11): metadata, sora, viewport, AppShell(), ClientMenu(), isActive(), NAV, NavItem (+3 more)

### Community 15 - "createOrder"
Cohesion: 0.18
Nodes (21): execute(), seed(), queueCustomerNotice(), recordMessage(), cancelReminders(), changeStatus(), createOrder(), scheduleQuoteReminders() (+13 more)

### Community 16 - "ci.yml (workflow CI)"
Cohesion: 0.15
Nodes (21): Migraciones solo hacia adelante y respaldo antes de actualizar, Dependabot GitHub Actions semanal, Dependabot npm semanal (menores y parches agrupados), ci.yml (workflow CI), Job api (Node 22/24: migraciones, tipos, pruebas y cobertura), Job backups (crear, cifrar y restaurar en base limpia), CI completo (chequeo resumen), Job commits (política sin atribución a IA) (+13 more)

### Community 17 - "routes/store.ts"
Cohesion: 0.18
Nodes (21): @prisma/client, buildStoreExport(), storeFileName(), idParam(), money, productBody, registerStoreRoutes(), text() (+13 more)

### Community 18 - "engine.ts"
Cohesion: 0.24
Nodes (18): addDays(), cleanText(), isSkip(), norm(), parseDay(), parseMoney(), parseYesNo(), splitNameAndPhone() (+10 more)

### Community 19 - "watchdog.test.ts"
Cohesion: 0.14
Nodes (14): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET, bogotaHour(), dbIsUp() (+6 more)

### Community 20 - "contabilidad/page.tsx"
Cohesion: 0.23
Nodes (16): CierrePage(), ContabilidadPage(), CATEGORIES, GastosPage(), PeriodPicker(), usePeriod(), Spinner(), addDays() (+8 more)

### Community 21 - "lib/format.ts"
Cohesion: 0.12
Nodes (11): BADGE, UrgencyBadge(), cop, dayLabel(), PAYMENT_LABEL, Stage, STAGES, STATUS_LABEL (+3 more)

### Community 22 - "app.ts"
Cohesion: 0.18
Nodes (13): buildReport(), Report, login(), prisma, RANGE, suffix, day, parseRange() (+5 more)

### Community 23 - "engine.ts"
Cohesion: 0.14
Nodes (10): BotDeps, createTelegramApi(), Fetch, isBotToken(), setWebhook(), TelegramApi, prisma, suffix (+2 more)

### Community 24 - "AppShell.tsx"
Cohesion: 0.16
Nodes (16): CuentaPage(), DeviceSession, ROLE_HELP, ROLES, UsuariosPage(), ErrorBox(), dateTime(), formText() (+8 more)

### Community 25 - "types.ts"
Cohesion: 0.12
Nodes (18): ACCEPTED, Photos(), photoSrc(), prepare(), ChatMessage, ConversationItem, Dashboard, MessageRole (+10 more)

### Community 26 - "app.ts"
Cohesion: 0.18
Nodes (15): label(), summaryRows(), StoreExport, storeToXlsx(), summary(), Cell, col(), esc() (+7 more)

### Community 27 - "engine.ts"
Cohesion: 0.25
Nodes (13): register(), dayText(), dayNumber(), daysUntil(), isPressing(), Urgency, URGENCY_RANK, urgencyOf() (+5 more)

### Community 28 - "routes/store.ts"
Cohesion: 0.18
Nodes (14): DomainError, NotFoundError, CodeTaken, codeVariants(), createProduct(), isUniqueViolation(), ProductInput, ProductListQuery (+6 more)

### Community 29 - "app.test.ts"
Cohesion: 0.17
Nodes (12): deviceLabel(), SessionPayload, expiry(), extendSession(), liveSessionUser(), openSession(), Session, SessionUser (+4 more)

### Community 30 - "domain.test.ts"
Cohesion: 0.20
Nodes (14): isActive(), paid(), ChangeStatusOptions, clean(), CreateOrderInput, FIELD_LABEL, getOrThrow(), setDeposit() (+6 more)

### Community 31 - "rules.exhaustive.test.ts"
Cohesion: 0.31
Nodes (14): cop, deliveredMessage(), device(), firstName(), hello(), MessageContext, money(), pickupFinalMessage() (+6 more)

### Community 32 - "BACKUPS.md"
Cohesion: 0.21
Nodes (12): Respaldo pg_dump cifrado con AES-256 y suma SHA-256, BACKUP_PING_URL (aviso si el respaldo no corre), Recuperación real (pérdida de la base), Prueba de restauración semanal en base desechable, Primer despliegue (8 pasos), Volver a la versión anterior (IMAGE_TAG), Entorno de pruebas separado (cetronik-pruebas), ALERT_TELEGRAM_CHAT_ID (+4 more)

### Community 33 - "README.md"
Cohesion: 0.15
Nodes (14): Dependabot (npm semanal, Actions mensual), Endurecer la organización clapi-labs (2FA, menos admins), Búsqueda de secretos con gitleaks en CI, npm audit en CI (falla con alta o crítica), Actualización a vitest 5.1.2 (sin avisos de desarrollo), Política de commits sin atribución a IA, Limitación del plan gratuito de GitHub (sin protección de ramas ni CodeQL), Revisión automática CI (.github/workflows/ci.yml) (+6 more)

### Community 34 - "http.flows.test.ts"
Cohesion: 0.19
Nodes (9): hashPassword(), scrypt, verifyPassword(), Biz, customer, prisma, SECRET, suffix (+1 more)

### Community 35 - "storeToPdf"
Cohesion: 0.29
Nodes (7): Doc, pdfText(), pesos(), reportToPdf(), trunc(), width(), storeToPdf()

### Community 36 - "types.ts"
Cohesion: 0.25
Nodes (12): Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab(), messageTime(), nameOf(), sameDay() (+4 more)

### Community 37 - "hashPassword"
Cohesion: 0.36
Nodes (11): passwordProblem(), revokeOtherSessions(), registerUserRoutes(), clean(), createUser(), listUsers(), NewUser, otherUserOrThrow() (+3 more)

### Community 38 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 39 - "README.md"
Cohesion: 0.17
Nodes (9): Avisos de prisma 6 (effect, deepmerge-ts); overrides nunca llegaron a dev; zod 3 → 4, Migración a prisma ≥ 7.10.1 (#31), Advisories aceptados (deepmerge-ts, effect vía CLI de Prisma), Chats de WhatsApp en el portal (intervenir / devolver al sistema), Negocio demo (usuario demo, DEMO_PASSWORD), Pruebas en paralelo con un negocio por archivo, Recordatorios (seguimiento de cotizaciones y equipos sin retirar), Bot de Telegram (registro de equipos con confirmación sí/no) (+1 more)

### Community 40 - "20261202204334_init/migration.sql"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 41 - "buildApp"
Cohesion: 0.21
Nodes (4): lockFor(), LoginThrottle, prisma, suffix

### Community 42 - "engine.ts"
Cohesion: 0.29
Nodes (10): amountAfter(), amounts(), Instruction, Intent, LineResult, norm(), parseInstruction(), err() (+2 more)

### Community 43 - "engine.ts"
Cohesion: 0.18
Nodes (8): Ctx, prisma, S, Scenario, Setup, Stage, Step, suffix

### Community 44 - "app.test.ts"
Cohesion: 0.29
Nodes (9): b64(), createSession(), readSession(), sign(), device(), prisma, SECRET, suffix (+1 more)

### Community 45 - "engine.ts"
Cohesion: 0.24
Nodes (9): chat(), chatFor(), mk(), person(), prisma, suffix, newCtx(), text() (+1 more)

### Community 46 - "ci.yml (workflow CI)"
Cohesion: 0.25
Nodes (9): Chequeo axe-core en el recorrido e2e (serio/crítico = fallo), Revisión manual con lector de pantalla (NVDA/TalkBack/VoiceOver), Meta WCAG 2.1 AA, axe_check(), Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, Revisa la pantalla tal como está ahora (con lo que haya abierto) y falla con el, reseed(), run() (+1 more)

### Community 47 - "THREAT_MODEL.md"
Cohesion: 0.29
Nodes (8): Secretos fuera de la línea del cron (~/.pgpass, .env con permisos 600), Roles de base con mínimo privilegio (cetronik_owner/app/readonly), Backups cifrados AES-256 con retención 7 diarios + 4 semanales, Resumen de lo que requiere a una persona, Postgres y API escuchan solo en 127.0.0.1, Tabla de secretos y su rotación, Gestor de secretos (Bitwarden/1Password), Bloqueo tras 5 intentos fallidos y política de contraseñas (12+ caracteres)

### Community 48 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.22
Nodes (9): Descuento condicionado del stock (stock >= pedido, CHECK stock >= 0), Costo y precio congelados por renglón vendido, Consecutivo de ventas sin huecos (V-0001, bloqueo por negocio), EAN-13 interno con prefijo 2 (rango GS1 de tienda), Ventas de mostrador sin datos de clientes, Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Costo promedio ponderado (+1 more)

### Community 49 - "app.test.ts"
Cohesion: 0.25
Nodes (5): customer, prisma, SECRET, suffix, today

### Community 50 - "restore-test.sh"
Cohesion: 0.32
Nodes (5): Prueba de restauración automatizada, alert(), on_error(), restore-test.sh script, summary()

### Community 51 - "store.test.ts"
Cohesion: 0.33
Nodes (4): demoData(), demoStore(), prisma, wantsDemo

### Community 52 - "DailyChart.tsx"
Cohesion: 0.53
Nodes (5): DailyChart(), dayLabel(), niceCeil(), Point, moneyShort()

### Community 53 - "BACKUPS.md"
Cohesion: 0.53
Nodes (4): alert(), on_error(), prune(), backup.sh script

### Community 54 - "20261209000000_store/migration.sql"
Cohesion: 0.80
Nodes (4): "Product", "ProductSale", "ProductSaleItem", "StockMovement"

### Community 55 - "20261209020000_user_roles/migration.sql"
Cohesion: 0.70
Nodes (4): "OrderEvent", "ProductSale", "StockMovement", "User"

### Community 56 - "tsconfig.build.json"
Cohesion: 0.40
Nodes (4): exclude, extends, src/**/*.test.ts, ./tsconfig.json

### Community 57 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

## Knowledge Gaps
- **335 isolated node(s):** `"Order"`, `"User"`, `"InboundEvent"`, `"Customer"`, `"BotSession"` (+330 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `app.ts` to `AppShell.tsx`?**
  _High betweenness centrality (0.187) - this node is a cross-community bridge._
- **Why does `ClientMenu()` connect `AppShell.tsx` to `app.ts`?**
  _High betweenness centrality (0.187) - this node is a cross-community bridge._
- **Why does `@prisma/client` connect `routes/store.ts` to `photos.test.ts`, `scripts`, `hashPassword`, `createOrder`, `watchdog.test.ts`, `routes/store.ts`, `domain.test.ts`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `registerStoreRoutes()` (e.g. with `withLow()` and `Almacén (venta de productos de mostrador)`) actually correct?**
  _`registerStoreRoutes()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `"Order"`, `"User"`, `"InboundEvent"` to the rest of the system?**
  _335 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `services/reminders.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.062146892655367235 - nodes in this community are weakly interconnected._
- **Should `docker-compose.prod.yml` be split into smaller, more focused modules?**
  _Cohesion score 0.05185185185185185 - nodes in this community are weakly interconnected._
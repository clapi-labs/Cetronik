# Graph Report - Cetronik  (2026-12-10)

## Corpus Check
- 174 files · ~144,219 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1354 nodes · 3570 edges · 71 communities (57 shown, 14 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 86 edges (avg confidence: 0.85)
- Token cost: 62,826 input · 0 output

## Community Hubs (Navigation)
- Esquema de la base y migraciones
- Arranque, watchdog y escenarios
- Crear equipos y cotizaciones
- Fotos y privacidad
- Portal: equipos y formato
- routes/store.ts
- engine.ts
- Estructura y sesión del portal
- productos/[id]/page.tsx
- app.ts
- domain.test.ts
- routes.ts
- services/reminders.ts
- Contraseñas, roles y usuarios
- store.test.ts
- Arquitectura y auditoría
- types.ts
- Sesiones
- Resumen diario y urgencias
- contabilidad/page.tsx
- devDependencies
- Servidor, errores y acciones
- Pruebas e2e y accesibilidad
- Respaldos, despliegue y seguridad
- flows.test.ts
- Plantilla y lectura de datos del bot
- AppShell.tsx
- ci.yml (workflow CI)
- compilerOptions
- docker-compose.prod.yml
- Instrucciones del bot
- Respaldos y monitoreo
- buildApp
- Pruebas de flujos y avisos
- lib/format.ts
- Pruebas de regresión
- Despliegue en producción
- README y dependencias
- scripts
- Scripts de la API
- tsconfig de la API
- Revisión de licencias
- Almacén (venta de productos de mostrador)
- Dependencias de la API
- web/package.json
- Pruebas de fotos y bot
- Reducción y metadatos de fotos
- Prueba del webhook de Telegram
- restore-test.sh
- Dependencias de desarrollo de la API
- Formato y gráficas del portal
- Dependencias del portal
- Dependencias de desarrollo del portal
- Scripts del portal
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
4. `DomainError` - 46 edges
5. `createOrder()` - 40 edges
6. `NotFoundError` - 37 edges
7. `vitest` - 32 edges
8. `bogotaDay()` - 31 edges
9. `hashPassword()` - 30 edges
10. `registerStoreRoutes()` - 27 edges

## Surprising Connections (you probably didn't know these)
- `Cada monto de la cotización va con su etiqueta vecina; si hay más de una lectura, pregunta` --conceptually_related_to--> `parseInstruction()`  [INFERRED]
  AUDIT_REPORT.md → apps/api/src/bot/intent.ts
- `Almacén (venta de productos de mostrador)` --implements--> `registerStoreRoutes()`  [INFERRED]
  docs/ALMACEN.md → apps/api/src/routes/store.ts
- `EAN-13 interno con prefijo 2 (rango GS1 de tienda)` --implements--> `internalEan13()`  [INFERRED]
  docs/ALMACEN.md → apps/api/src/domain/barcode.ts
- `Vigilante de la API (base caída, resumen no enviado)` --implements--> `Watchdog`  [INFERRED]
  docs/ops/MONITOREO.md → apps/api/src/services/watchdog.ts
- `Envío automático de recordatorios (cada minuto, en horario de atención)` --references--> `dispatchDueReminders()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/services/reminders.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Respaldos cifrados con roles mínimos y prueba de restauración** — docs_security_controls_encrypted_backups, docs_security_controls_restore_test, scripts_ops_backup, scripts_ops_restore_test, docs_security_controls_db_roles [EXTRACTED 1.00]
- **Ciclo de respaldo cifrado, retención, alerta y restauración verificada** — scripts_ops_backup, scripts_ops_restore_test, github_workflows_ci_backups, docs_ops_backups_encrypted_backup, docs_ops_backups_retention, docs_ops_backups_restore_test, docs_ops_backups_ping_url [EXTRACTED 1.00]
- **Stack de producción con arranque ordenado (db → migrate → api → web → caddy)** — docker_compose_prod_db, docker_compose_prod_migrate, docker_compose_prod_api, docker_compose_prod_web, docker_compose_prod_caddy, docker_compose_prod_internal_network [EXTRACTED 1.00]
- **Capas de defensa de los webhooks (firma, chat autorizado, deduplicación, guard, límites)** — docs_webhooks_security_telegram_secret_token, docs_webhooks_security_whatsapp_hmac, docs_webhooks_security_authorized_chats, docs_webhooks_security_inbound_event_dedup, docs_webhooks_security_quote_answer_guard, docs_webhooks_security_rate_limits [EXTRACTED 1.00]
- **Puertas de seguridad del CI (gitleaks, npm audit, licencias, Dependabot)** — readme_ci_pipeline, docs_security_controls_gitleaks, docs_security_controls_npm_audit_gate, scripts_check_licenses, docs_security_controls_dependabot [INFERRED 0.85]
- **Ciclo de vida de los datos personales (autorización, solicitudes, conservación, anonimización)** — docs_privacidad_consent_record, docs_privacidad_request_procedure, docs_privacidad_retention_24_months, docs_privacidad_shared_phone_chat [INFERRED 0.85]
- **Avisos de effect/deepmerge-ts vía prisma y su corrección** — readme_accepted_advisories, docs_security_controls_dependency_overrides, docs_security_controls_prisma7_upgrade [INFERRED 0.85]
- **Protecciones de los cambios de estado desde Telegram (confirmación, negación, bloqueo de fila, idempotencia)** — docs_architecture_bot_confirmation, docs_architecture_bot_negation_rule, audit_report_order_row_lock, audit_report_pending_action_atomic, docs_webhooks_security_idempotent_money [INFERRED 0.85]

## Communities (71 total, 14 thin omitted)

### Community 0 - "Esquema de la base y migraciones"
Cohesion: 0.06
Nodes (52): "Attachment", "Customer", Customer_tenantId_phone_fullName_key, Customer_tenantId_phone_idx, "Expense", Expense_tenantId_spentAt_idx, "Message", "Order" (+44 more)

### Community 1 - "Arranque, watchdog y escenarios"
Cohesion: 0.05
Nodes (37): Ctx, newCtx(), prisma, S, Scenario, Setup, Stage, Step (+29 more)

### Community 2 - "Crear equipos y cotizaciones"
Cohesion: 0.08
Nodes (41): customer, prisma, SECRET, suffix, today, seed(), Biz, customer (+33 more)

### Community 3 - "Fotos y privacidad"
Cohesion: 0.06
Nodes (38): bot(), jpeg(), login(), prisma, suffix, tenant(), MAX_STORED_SIDE, stripMetadata() (+30 more)

### Community 4 - "Portal: equipos y formato"
Cohesion: 0.08
Nodes (44): EquipoPage(), saveEdit(), saveNeededBy(), QUOTE_STATUS, EquiposPage(), Filter, nowText(), usePagedOrders() (+36 more)

### Community 5 - "routes/store.ts"
Cohesion: 0.09
Nodes (40): buildReport(), Report, reportFileName(), buildStoreExport(), StoreExport, storeFileName(), day, parseRange() (+32 more)

### Community 6 - "engine.ts"
Cohesion: 0.09
Nodes (43): AlreadyTaken, BotDeps, cannot(), claimOf(), CLOSED, consumesPending(), Env, execute() (+35 more)

### Community 7 - "Estructura y sesión del portal"
Cohesion: 0.09
Nodes (27): DeviceSession, ROLE_HELP, ROLES, AppLayout(), metadata, sora, viewport, AppShell() (+19 more)

### Community 8 - "productos/[id]/page.tsx"
Cohesion: 0.12
Nodes (34): Done, Flash, Line, METHODS, PriceEdit(), Receipt(), VenderPage(), charge() (+26 more)

### Community 9 - "app.ts"
Cohesion: 0.11
Nodes (25): Doc, LINE, MARGIN, PAGE_W, pdfText(), pesos(), reportToPdf(), trunc() (+17 more)

### Community 10 - "domain.test.ts"
Cohesion: 0.12
Nodes (28): formatCode(), nextAvailableCode(), nextCode(), normalizeCode(), parseCode(), allowedTransitions(), canTransition(), isActive() (+20 more)

### Community 11 - "routes.ts"
Cohesion: 0.09
Nodes (26): loadWebhookConfig(), schema, clean(), firstTime(), forget(), pickPhoto(), registerWebhooks(), TelegramMessage (+18 more)

### Community 12 - "services/reminders.ts"
Cohesion: 0.11
Nodes (35): cop, deliveredMessage(), device(), firstName(), hello(), MessageContext, pickupFinalMessage(), pickupReminderMessage() (+27 more)

### Community 13 - "Contraseñas, roles y usuarios"
Cohesion: 0.11
Nodes (31): hashPassword(), MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, passwordProblem(), scrypt, verifyPassword(), forbiddenReason(), OWNER_ONLY (+23 more)

### Community 14 - "store.test.ts"
Cohesion: 0.11
Nodes (33): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+25 more)

### Community 15 - "Arquitectura y auditoría"
Cohesion: 0.08
Nodes (26): AUDIT_REPORT.md (Informe de auditoría 2026-12-10), Aviso retenido vuelve a la cola al corregir el celular, Pendiente: fallo único sin causa en export.test.ts, Pendiente: el envío por WhatsApp debe tomar solo mensajes QUEUED, Ganancia por venta visible solo para el dueño, Seguridad revisada (sesiones, roles, CSRF, CSP, webhooks, aislamiento), Archivo del cierre del Almacén cortado en 1.000 ventas (corregido), Cierre del mes (ventas, costo, ganancia; Excel y PDF) (+18 more)

### Community 16 - "types.ts"
Cohesion: 0.10
Nodes (27): Bubble(), ConversacionesPage(), act(), send(), dayLabel(), initials(), inTab(), messageTime() (+19 more)

### Community 17 - "Sesiones"
Cohesion: 0.11
Nodes (25): deviceLabel(), b64(), createSession(), readSession(), SESSION_TTL_SECONDS, SessionPayload, sign(), expiry() (+17 more)

### Community 18 - "Resumen diario y urgencias"
Cohesion: 0.13
Nodes (20): register(), dayText(), STATUS_LABEL, TelegramApi, at(), prisma, suffix, tenant() (+12 more)

### Community 19 - "contabilidad/page.tsx"
Cohesion: 0.16
Nodes (22): CierrePage(), ContabilidadPage(), CATEGORIES, GROUPS, RecordatoriosPage(), PeriodPicker(), usePeriod(), dayGroup() (+14 more)

### Community 20 - "devDependencies"
Cohesion: 0.08
Nodes (26): devDependencies, axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next (+18 more)

### Community 21 - "Servidor, errores y acciones"
Cohesion: 0.19
Nodes (25): buildApp(), EVENTS, fastify, FastifyRequest, SAFE_METHODS, tooManyAttempts(), Session, DomainError (+17 more)

### Community 22 - "Pruebas e2e y accesibilidad"
Cohesion: 0.10
Nodes (6): Verificación de la auditoría (1067 pruebas, e2e, responsive, npm audit), Meta WCAG 2.1 AA, axe_check(), reseed(), run(), step()

### Community 23 - "Respaldos, despliegue y seguridad"
Cohesion: 0.12
Nodes (18): Recuperación real (pérdida de la base), Primer despliegue (8 pasos), Volver a la versión anterior (IMAGE_TAG), Entorno de pruebas separado (cetronik-pruebas), Roles de base con mínimo privilegio (cetronik_owner/app/readonly), Dependabot (npm semanal, Actions mensual), Backups cifrados AES-256 con retención 7 diarios + 4 semanales, Endurecer la organización clapi-labs (2FA, menos admins) (+10 more)

### Community 24 - "flows.test.ts"
Cohesion: 0.15
Nodes (19): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), BuiltMessage, login(), prisma, suffix (+11 more)

### Community 25 - "Plantilla y lectura de datos del bot"
Cohesion: 0.22
Nodes (19): addDays(), cleanText(), isSkip(), norm(), parseDay(), parseMoney(), parseYesNo(), splitNameAndPhone() (+11 more)

### Community 26 - "AppShell.tsx"
Cohesion: 0.20
Nodes (23): ProductoPage(), run(), save(), stock(), create(), CuentaPage(), changePassword(), closeSession() (+15 more)

### Community 27 - "ci.yml (workflow CI)"
Cohesion: 0.16
Nodes (18): Dependabot GitHub Actions semanal, Dependabot npm semanal (menores y parches agrupados), ci.yml (workflow CI), Job api (Node 22/24: migraciones, tipos, pruebas y cobertura), Job backups (crear, cifrar y restaurar en base limpia), CI completo (chequeo resumen), Job commits (política sin atribución a IA), Job deps (npm audit, firmas y licencias) (+10 more)

### Community 28 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 29 - "docker-compose.prod.yml"
Cohesion: 0.15
Nodes (16): R1 Suplantar a Daniel con updates falsos de Telegram, R10 Filtración de los secretos, R13 Mensajes de webhook repetidos o reenviados, R14 Datos sin validar desde el bot, R2 Aprobaciones o rechazos falsos por WhatsApp, R21 Dependencias vulnerables, R22 Rama main no protegible con el plan actual, R3 Botón viejo o número ajeno aprueba la cotización equivocada (+8 more)

### Community 30 - "Instrucciones del bot"
Cohesion: 0.20
Nodes (16): amounts(), breakdown(), findOrderCodes(), Instruction, Intent, LineResult, negated(), norm() (+8 more)

### Community 31 - "Respaldos y monitoreo"
Cohesion: 0.18
Nodes (12): Respaldo pg_dump cifrado con AES-256 y suma SHA-256, BACKUP_PING_URL (aviso si el respaldo no corre), ALERT_TELEGRAM_CHAT_ID, Vigilante de la API (base caída, resumen no enviado), GET /health (SELECT 1, 503 si falla), Logs sin datos personales (ruta sin consulta, sin cabeceras), R17 Backups sin cifrar o que no restauran, R20 Logs con datos personales (?q=) (+4 more)

### Community 32 - "buildApp"
Cohesion: 0.20
Nodes (6): FREE_ATTEMPTS, lockFor(), LoginThrottle, MAX_LOCK_MS, prisma, suffix

### Community 33 - "Pruebas de flujos y avisos"
Cohesion: 0.15
Nodes (7): ana, luis, made, notices(), prisma, suffix, templates()

### Community 34 - "lib/format.ts"
Cohesion: 0.21
Nodes (13): bogotaDay(), KIND, MSG_STATUS, NEED, ReminderCard(), act(), statusLine(), timeOnly() (+5 more)

### Community 35 - "Pruebas de regresión"
Cohesion: 0.17
Nodes (9): ana, create(), device, FAR, luis, order(), prisma, suffix (+1 more)

### Community 36 - "Despliegue en producción"
Cohesion: 0.22
Nodes (11): RATE, Postgres de desarrollo en 127.0.0.1:5432, Servicio api (TRUST_PROXY 172.28.0.0/24), Servicio caddy (único con puertos 80/443, HTTPS automático), Servicio db (Postgres 16 con TLS autofirmado), Red interna 172.28.0.0/24, Servicio migrate (prisma migrate deploy, solo hacia adelante), Servicio web (portal Next.js) (+3 more)

### Community 37 - "README y dependencias"
Cohesion: 0.17
Nodes (10): «Cambiar contraseña» aplica el mismo bloqueo por intentos (429), Pendiente: 4 vulnerabilidades altas en la CLI de Prisma (se corrigen con Prisma 7, #31), Avisos de prisma 6 (effect, deepmerge-ts); overrides nunca llegaron a dev; zod 3 → 4, Migración a prisma ≥ 7.10.1 (#31), Advisories aceptados (deepmerge-ts, effect vía CLI de Prisma), Chats de WhatsApp en el portal (intervenir / devolver al sistema), Negocio demo (usuario demo, DEMO_PASSWORD), Recordatorios (seguimiento de cotizaciones y equipos sin retirar) (+2 more)

### Community 38 - "scripts"
Cohesion: 0.17
Nodes (11): name, private, type, version, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss (+3 more)

### Community 39 - "Scripts de la API"
Cohesion: 0.17
Nodes (12): scripts, build, coverage, db:generate, db:migrate, dev, seed, start (+4 more)

### Community 40 - "tsconfig de la API"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+3 more)

### Community 41 - "Revisión de licencias"
Cohesion: 0.20
Nodes (5): databaseUrl, ALLOWED, bad, lock, ok()

### Community 42 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.20
Nodes (4): EAN-13 interno con prefijo 2 (rango GS1 de tienda), Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Aislamiento por tenantId entre negocios

### Community 43 - "Dependencias de la API"
Cohesion: 0.22
Nodes (9): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, @prisma/client, sharp (+1 more)

### Community 44 - "web/package.json"
Cohesion: 0.22
Nodes (8): @types/node, typescript, name, private, version, react-dom, @types/react, @types/react-dom

### Community 45 - "Pruebas de fotos y bot"
Cohesion: 0.28
Nodes (7): PENDING_TTL_MS, chat(), chatFor(), mk(), person(), prisma, suffix

### Community 46 - "Reducción y metadatos de fotos"
Cohesion: 0.31
Nodes (6): shrinkIfLarge(), Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos), Fotos del equipo en Attachment.data (bytea), Estimación de crecimiento (~2,2 GB/año), Plan de migración a almacenamiento S3 (expandir / contraer), R16 Fotos de recepción expuestas

### Community 47 - "Prueba del webhook de Telegram"
Cohesion: 0.25
Nodes (6): api, CHAT, prisma, sent, suffix, text()

### Community 48 - "restore-test.sh"
Cohesion: 0.36
Nodes (6): Prueba de restauración automatizada, alert(), on_error(), restore-test.sh script, summary(), with_db()

### Community 49 - "Dependencias de desarrollo de la API"
Cohesion: 0.29
Nodes (7): devDependencies, prisma, tsx, @types/node, typescript, vitest, @vitest/coverage-v8

### Community 50 - "Formato y gráficas del portal"
Cohesion: 0.53
Nodes (5): DailyChart(), dayLabel(), niceCeil(), Point, moneyShort()

### Community 51 - "Dependencias del portal"
Cohesion: 0.40
Nodes (5): dependencies, lucide-react, next, react, react-dom

### Community 52 - "Dependencias de desarrollo del portal"
Cohesion: 0.40
Nodes (5): devDependencies, @types/node, @types/react, @types/react-dom, typescript

### Community 53 - "Scripts del portal"
Cohesion: 0.40
Nodes (5): scripts, build, dev, start, typecheck

### Community 54 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 55 - "20261203030000_inbound_events/migration.sql"
Cohesion: 0.83
Nodes (3): "InboundEvent", InboundEvent_channel_externalId_key, InboundEvent_receivedAt_idx

### Community 56 - "tsconfig.build.json"
Cohesion: 0.50
Nodes (3): exclude, extends, ./tsconfig.json

## Knowledge Gaps
- **333 isolated node(s):** `Dependabot npm semanal (menores y parches agrupados)`, `SESSION_SECRET de 32+ caracteres`, `Tablas Product, StockMovement, ProductSale, ProductSaleItem`, `R5 Robo de sesión del portal sin revocación`, `R7 Usuario demo con la misma contraseña que el real` (+328 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 432 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **14 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `Crear equipos y cotizaciones` to `Arranque, watchdog y escenarios`, `Fotos y privacidad`, `routes/store.ts`, `engine.ts`, `app.ts`, `domain.test.ts`, `routes.ts`, `services/reminders.ts`, `Contraseñas, roles y usuarios`, `store.test.ts`, `Sesiones`, `Resumen diario y urgencias`, `Servidor, errores y acciones`, `flows.test.ts`, `buildApp`, `Pruebas de flujos y avisos`, `Pruebas de regresión`, `scripts`, `Pruebas de fotos y bot`, `Prueba del webhook de Telegram`?**
  _High betweenness centrality (0.177) - this node is a cross-community bridge._
- **Why does `@types/node` connect `web/package.json` to `scripts`?**
  _High betweenness centrality (0.127) - this node is a cross-community bridge._
- **Why does `typescript` connect `web/package.json` to `scripts`?**
  _High betweenness centrality (0.127) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `buildApp()` (e.g. with `.fail()` and `.retryAfter()`) actually correct?**
  _`buildApp()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Dependabot npm semanal (menores y parches agrupados)`, `SESSION_SECRET de 32+ caracteres`, `Tablas Product, StockMovement, ProductSale, ProductSaleItem` to the rest of the system?**
  _333 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Esquema de la base y migraciones` be split into smaller, more focused modules?**
  _Cohesion score 0.060285563194077206 - nodes in this community are weakly interconnected._
- **Should `Arranque, watchdog y escenarios` be split into smaller, more focused modules?**
  _Cohesion score 0.05012531328320802 - nodes in this community are weakly interconnected._
# Graph Report - .  (2026-12-09)

## Corpus Check
- 173 files · ~140,411 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1218 nodes · 2602 edges · 85 communities (67 shown, 18 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 65 edges (avg confidence: 0.81)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- services/reminders.ts
- engine.ts
- photos.test.ts
- scripts
- engine.ts
- lib/format.ts
- engine.ts
- createOrder
- routes/store.ts
- domain.test.ts
- flows.test.ts
- compilerOptions
- devDependencies
- web/package.json
- AppShell.tsx
- store.test.ts
- lib/format.ts
- watchdog.test.ts
- routes.ts
- app.ts
- ci.yml (workflow CI)
- Almacén (venta de productos de mostrador)
- app.ts
- Community 25
- routes.ts
- AppShell.tsx
- types.ts
- productos/[id]/page.tsx
- app.test.ts
- http.flows.test.ts
- rules.exhaustive.test.ts
- contabilidad/page.tsx
- AppShell.tsx
- ARCHITECTURE.md
- hashPassword
- storeToPdf
- types.ts
- README.md
- compilerOptions
- BACKUPS.md
- 20261202204334_init/migration.sql
- buildApp
- docker-compose.prod.yml
- ARCHITECTURE.md
- app.test.ts
- ci.yml (workflow CI)
- ARCHITECTURE.md
- THREAT_MODEL.md
- README.md
- app.test.ts
- restore-test.sh
- store.test.ts
- DailyChart.tsx
- lib/format.ts
- BACKUPS.md
- 20261209000000_store/migration.sql
- 20261209020000_user_roles/migration.sql
- tsconfig.build.json
- proxy.ts
- README.md
- 20261202215736_conversations/migration.sql
- vitest.config.ts
- ci.yml (workflow CI)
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
- routes/store.ts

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

## Communities (85 total, 18 thin omitted)

### Community 0 - "services/reminders.ts"
Cohesion: 0.06
Nodes (52): buildApp(), fastify, FastifyRequest, SAFE_METHODS, config, prisma, remindersTimer, retentionTimer (+44 more)

### Community 1 - "engine.ts"
Cohesion: 0.05
Nodes (37): BotDeps, chat(), chatFor(), mk(), person(), prisma, suffix, Ctx (+29 more)

### Community 2 - "photos.test.ts"
Cohesion: 0.06
Nodes (42): bot(), jpeg(), login(), prisma, suffix, tenant(), makeThumb(), shrinkIfLarge() (+34 more)

### Community 3 - "scripts"
Cohesion: 0.04
Nodes (44): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, sharp, zod (+36 more)

### Community 4 - "engine.ts"
Cohesion: 0.11
Nodes (41): cannot(), CLOSED, Env, execute(), findOrder(), handleConfirmation(), handleInstructions(), handlePhoto() (+33 more)

### Community 5 - "lib/format.ts"
Cohesion: 0.08
Nodes (31): QUOTE_STATUS, EquiposPage(), Filter, nowText(), usePagedOrders(), GROUPS, RecordatoriosPage(), bogotaDay() (+23 more)

### Community 6 - "engine.ts"
Cohesion: 0.13
Nodes (32): amountAfter(), amounts(), findOrderCodes(), Instruction, Intent, LineResult, norm(), parseInstruction() (+24 more)

### Community 7 - "createOrder"
Cohesion: 0.13
Nodes (28): @prisma/client, DomainError, NotFoundError, seed(), queueCustomerNotice(), recordMessage(), sendAgentMessage(), customer (+20 more)

### Community 8 - "routes/store.ts"
Cohesion: 0.14
Nodes (32): normalizeProductCode(), buildStoreExport(), storeFileName(), idParam(), money, productBody, registerStoreRoutes(), text() (+24 more)

### Community 9 - "domain.test.ts"
Cohesion: 0.14
Nodes (24): formatCode(), nextAvailableCode(), nextCode(), normalizeCode(), parseCode(), allowedTransitions(), canTransition(), isActive() (+16 more)

### Community 10 - "flows.test.ts"
Cohesion: 0.10
Nodes (21): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), BuiltMessage, ConversationListItem, Db, getThread() (+13 more)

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

### Community 15 - "store.test.ts"
Cohesion: 0.13
Nodes (24): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+16 more)

### Community 16 - "lib/format.ts"
Cohesion: 0.12
Nodes (14): CATEGORIES, GastosPage(), BADGE, UrgencyBadge(), cop, dateOnly(), dayLabel(), Stage (+6 more)

### Community 17 - "watchdog.test.ts"
Cohesion: 0.14
Nodes (14): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET, bogotaHour(), dbIsUp() (+6 more)

### Community 18 - "routes.ts"
Cohesion: 0.17
Nodes (16): clean(), firstTime(), forget(), pickPhoto(), registerWebhooks(), TelegramMessage, telegramUpdate, waMessage (+8 more)

### Community 19 - "app.ts"
Cohesion: 0.19
Nodes (12): buildReport(), Report, prisma, RANGE, suffix, day, parseRange(), bogotaDay() (+4 more)

### Community 20 - "ci.yml (workflow CI)"
Cohesion: 0.20
Nodes (18): Migraciones solo hacia adelante y respaldo antes de actualizar, ci.yml (workflow CI), Job api (Node 22/24: migraciones, tipos, pruebas y cobertura), Job backups (crear, cifrar y restaurar en base limpia), CI completo (chequeo resumen), Job commits (política sin atribución a IA), Job deps (npm audit, firmas y licencias), Job e2e (Playwright: responsivo y recorrido completo) (+10 more)

### Community 21 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.11
Nodes (17): forbiddenReason(), OWNER_ONLY, ROLE_LABEL, SAFE_METHODS, Descuento condicionado del stock (stock >= pedido, CHECK stock >= 0), Costo y precio congelados por renglón vendido, Consecutivo de ventas sin huecos (V-0001, bloqueo por negocio), EAN-13 interno con prefijo 2 (rango GS1 de tienda) (+9 more)

### Community 22 - "app.ts"
Cohesion: 0.20
Nodes (14): summaryRows(), StoreExport, storeToXlsx(), summary(), Cell, col(), esc(), reportToXlsx() (+6 more)

### Community 23 - "Community 25"
Cohesion: 0.15
Nodes (11): AlmacenPropuesta(), Line, METHODS, Product, Products(), Sale, SALES, START (+3 more)

### Community 24 - "routes.ts"
Cohesion: 0.14
Nodes (11): loadWebhookConfig(), schema, secret(), WebhookConfig, WhatsAppInbound, signWhatsAppBody(), CHAT, prisma (+3 more)

### Community 25 - "AppShell.tsx"
Cohesion: 0.29
Nodes (14): CierrePage(), VenderPage(), KIND_LABEL, ProductoPage(), ProductosPage(), VentasPage(), CuentaPage(), UsuariosPage() (+6 more)

### Community 26 - "types.ts"
Cohesion: 0.16
Nodes (14): Line, METHODS, ChatMessage, ConversationItem, Dashboard, MessageRole, OrderSummary, PaymentMethod (+6 more)

### Community 27 - "productos/[id]/page.tsx"
Cohesion: 0.18
Nodes (13): Filter, BarcodeDetectorCtor, BarcodeDetectorLike, CameraButton(), CameraScanner(), DetectedBarcode, noSubscribe(), StockBadge() (+5 more)

### Community 28 - "app.test.ts"
Cohesion: 0.19
Nodes (11): deviceLabel(), expiry(), extendSession(), liveSessionUser(), openSession(), Session, SessionUser, toSessionUser() (+3 more)

### Community 29 - "http.flows.test.ts"
Cohesion: 0.17
Nodes (10): hashPassword(), scrypt, verifyPassword(), login(), Biz, customer, prisma, SECRET (+2 more)

### Community 30 - "rules.exhaustive.test.ts"
Cohesion: 0.31
Nodes (14): cop, deliveredMessage(), device(), firstName(), hello(), MessageContext, money(), pickupFinalMessage() (+6 more)

### Community 31 - "contabilidad/page.tsx"
Cohesion: 0.28
Nodes (11): ContabilidadPage(), PeriodPicker(), usePeriod(), Spinner(), addDays(), PAYMENT_LABEL, todayBogota(), Preset (+3 more)

### Community 32 - "AppShell.tsx"
Cohesion: 0.18
Nodes (11): DeviceSession, ROLE_HELP, ROLES, ErrorBox(), ROLE_LABEL, MeContext, useCanEdit(), useMe() (+3 more)

### Community 33 - "ARCHITECTURE.md"
Cohesion: 0.13
Nodes (14): Fotos del equipo en Attachment.data (bytea), Decisión: fotos en Postgres mientras < 10 GB fotos / < 20 GB base, Logs sin datos personales (ruta sin consulta, sin cabeceras), R10 Filtración de los secretos, R14 Datos sin validar desde el bot, R16 Fotos de recepción expuestas, R2 Aprobaciones o rechazos falsos por WhatsApp, R20 Logs con datos personales (?q=) (+6 more)

### Community 34 - "hashPassword"
Cohesion: 0.32
Nodes (12): passwordProblem(), SessionPayload, revokeOtherSessions(), registerUserRoutes(), clean(), createUser(), listUsers(), NewUser (+4 more)

### Community 35 - "storeToPdf"
Cohesion: 0.29
Nodes (7): Doc, pdfText(), pesos(), reportToPdf(), trunc(), width(), storeToPdf()

### Community 36 - "types.ts"
Cohesion: 0.25
Nodes (12): Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab(), messageTime(), nameOf(), sameDay() (+4 more)

### Community 37 - "README.md"
Cohesion: 0.15
Nodes (10): Avisos de prisma 6 (effect, deepmerge-ts); overrides nunca llegaron a dev; zod 3 → 4, Migración a prisma ≥ 7.10.1 (#31), Advisories aceptados (deepmerge-ts, effect vía CLI de Prisma), Chats de WhatsApp en el portal (intervenir / devolver al sistema), Negocio demo (usuario demo, DEMO_PASSWORD), Bloqueo tras 5 intentos fallidos y política de contraseñas (12+ caracteres), Pruebas en paralelo con un negocio por archivo, Recordatorios (seguimiento de cotizaciones y equipos sin retirar) (+2 more)

### Community 38 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 39 - "BACKUPS.md"
Cohesion: 0.23
Nodes (11): Respaldo pg_dump cifrado con AES-256 y suma SHA-256, BACKUP_PING_URL (aviso si el respaldo no corre), Recuperación real (pérdida de la base), Prueba de restauración semanal en base desechable, Secretos fuera de la línea del cron (~/.pgpass, .env con permisos 600), Volver a la versión anterior (IMAGE_TAG), ALERT_TELEGRAM_CHAT_ID, Vigilante de la API (base caída, resumen no enviado) (+3 more)

### Community 40 - "20261202204334_init/migration.sql"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 41 - "buildApp"
Cohesion: 0.21
Nodes (4): lockFor(), LoginThrottle, prisma, suffix

### Community 42 - "docker-compose.prod.yml"
Cohesion: 0.24
Nodes (10): RATE, Postgres de desarrollo en 127.0.0.1:5432, Servicio api (TRUST_PROXY 172.28.0.0/24), Servicio caddy (único con puertos 80/443, HTTPS automático), Servicio db (Postgres 16 con TLS autofirmado), Red interna 172.28.0.0/24, Servicio migrate (prisma migrate deploy, solo hacia adelante), Servicio web (portal Next.js) (+2 more)

### Community 43 - "ARCHITECTURE.md"
Cohesion: 0.21
Nodes (11): Horario de avisos: lunes a viernes 9:30–18:00 Colombia, API Fastify, Resumen de la mañana por Telegram (desde las 7:00), Chat «Necesita tu ayuda» (avisos retenidos), Código de orden A-00 … Z-99, Cola de trabajos pg-boss sobre Postgres, Recordatorios de retiro (30/60 días) y reciclaje, Flujo de reparación (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED) (+3 more)

### Community 44 - "app.test.ts"
Cohesion: 0.29
Nodes (9): b64(), createSession(), readSession(), sign(), device(), prisma, SECRET, suffix (+1 more)

### Community 45 - "ci.yml (workflow CI)"
Cohesion: 0.25
Nodes (9): Chequeo axe-core en el recorrido e2e (serio/crítico = fallo), Revisión manual con lector de pantalla (NVDA/TalkBack/VoiceOver), Meta WCAG 2.1 AA, axe_check(), Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, Revisa la pantalla tal como está ahora (con lo que haya abierto) y falla con el, reseed(), run() (+1 more)

### Community 46 - "ARCHITECTURE.md"
Cohesion: 0.22
Nodes (10): Confirmación sí/no antes de ejecutar (BotPending, caduca a 30 min), Bot de Telegram de Daniel (grammY), R1 Suplantar a Daniel con updates falsos de Telegram, R13 Mensajes de webhook repetidos o reenviados, R3 Botón viejo o número ajeno aprueba la cotización equivocada, Chats autorizados (Tenant.telegramChatIds), Deduplicación con InboundEvent (channel, externalId), Decisión: no rechazar eventos por antigüedad (+2 more)

### Community 47 - "THREAT_MODEL.md"
Cohesion: 0.33
Nodes (8): Primer despliegue (8 pasos), Entorno de pruebas separado (cetronik-pruebas), Roles de base con mínimo privilegio (cetronik_owner/app/readonly), Backups cifrados AES-256 con retención 7 diarios + 4 semanales, Resumen de lo que requiere a una persona, Postgres y API escuchan solo en 127.0.0.1, Tabla de secretos y su rotación, Gestor de secretos (Bitwarden/1Password)

### Community 48 - "README.md"
Cohesion: 0.22
Nodes (10): Dependabot (npm semanal, Actions mensual), Endurecer la organización clapi-labs (2FA, menos admins), Búsqueda de secretos con gitleaks en CI, npm audit en CI (falla con alta o crítica), Actualización a vitest 5.1.2 (sin avisos de desarrollo), Política de commits sin atribución a IA, Limitación del plan gratuito de GitHub (sin protección de ramas ni CodeQL), Revisión automática CI (.github/workflows/ci.yml) (+2 more)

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

### Community 53 - "lib/format.ts"
Cohesion: 0.47
Nodes (5): ACCEPTED, Photos(), photoSrc(), prepare(), OrderPhoto

### Community 54 - "BACKUPS.md"
Cohesion: 0.53
Nodes (4): alert(), on_error(), prune(), backup.sh script

### Community 55 - "20261209000000_store/migration.sql"
Cohesion: 0.80
Nodes (4): "Product", "ProductSale", "ProductSaleItem", "StockMovement"

### Community 56 - "20261209020000_user_roles/migration.sql"
Cohesion: 0.70
Nodes (4): "OrderEvent", "ProductSale", "StockMovement", "User"

### Community 57 - "tsconfig.build.json"
Cohesion: 0.40
Nodes (4): exclude, extends, src/**/*.test.ts, ./tsconfig.json

### Community 58 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 59 - "README.md"
Cohesion: 0.50
Nodes (4): ALLOWED, bad, lock, ok()

## Knowledge Gaps
- **334 isolated node(s):** `"Order"`, `"User"`, `"InboundEvent"`, `"Customer"`, `"BotSession"` (+329 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `app.ts` to `productos/[id]/page.tsx`, `AppShell.tsx`?**
  _High betweenness centrality (0.180) - this node is a cross-community bridge._
- **Why does `ClientMenu()` connect `AppShell.tsx` to `app.ts`?**
  _High betweenness centrality (0.139) - this node is a cross-community bridge._
- **Why does `buildApp()` connect `services/reminders.ts` to `engine.ts`, `photos.test.ts`, `createOrder`, `app.test.ts`, `store.test.ts`, `app.test.ts`, `watchdog.test.ts`, `app.ts`, `routes.ts`, `http.flows.test.ts`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `registerStoreRoutes()` (e.g. with `withLow()` and `Almacén (venta de productos de mostrador)`) actually correct?**
  _`registerStoreRoutes()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `"Order"`, `"User"`, `"InboundEvent"` to the rest of the system?**
  _334 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `services/reminders.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.062146892655367235 - nodes in this community are weakly interconnected._
- **Should `engine.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05137844611528822 - nodes in this community are weakly interconnected._
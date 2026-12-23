# Graph Report - Cetronik  (2026-12-23)

## Corpus Check
- 177 files · ~159,654 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 7, .toml 2, .example 1)

## Summary
- 1535 nodes · 3888 edges · 85 communities (66 shown, 19 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 100 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f0707091`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- 20261202204334_init/migration.sql
- e2e-check.py
- orders.ts
- (app)/page.tsx
- regressions.test.ts
- nuevo/page.tsx
- services/reminders.ts
- createOrder
- money
- Almacén (venta de productos de mostrador)
- photos.test.ts
- conversaciones/page.tsx
- NotFoundError
- formText
- routes/priceList.ts
- routes.ts
- package.json
- types.ts
- routes/store.ts
- store.test.ts
- index.ts
- AppShell.tsx
- storeReport.ts
- messageMedia.ts
- THREAT_MODEL.md (modelo de amenazas)
- deploy.sh
- app.ts
- PRIVACIDAD.md (Ley 1581)
- compilerOptions
- api
- DomainError
- almacen/page.tsx
- AUDIT_REPORT.md (Informe de auditoría 2026-12-10)
- ARCHITECTURE.md
- services/store.ts
- Almacén: inventario y venta de productos
- ci.yml (workflow CI)
- hashPassword
- loginThrottle.test.ts
- inbound.test.ts
- format.ts
- Primer despliegue (8 pasos)
- FOTOS.md (fotos en Postgres #22)
- users.test.ts
- DEPLOY.md (despliegue a producción #18)
- SECURITY_CONTROLS.md (secretos, accesos e infraestructura)
- watchdog.test.ts
- app/layout.tsx
- compilerOptions
- check-licenses.mjs
- api/package.json
- src/config.ts
- xlsx.ts
- TRUST_PROXY
- Chequeo axe-core en el recorrido e2e (serio/crítico = fallo)
- voice.ts
- receptionPhotos.ts
- MONITOREO.md (monitoreo y alertas #23)
- web/package.json
- dependabot.yml
- Cetronik Brand Identity
- backup.sh
- restore-test.sh
- api.ts
- proxy.ts
- 20261203030000_inbound_events/migration.sql
- tsconfig.build.json
- 20261203050000_bot_sessions/migration.sql
- 20261203060000_bot_pending/migration.sql
- 20261208000000_login_attempts/migration.sql
- Quién vende: usuario propio y rol operador/dueño

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 86 edges
2. `api()` - 68 edges
3. `DomainError` - 56 edges
4. `NotFoundError` - 50 edges
5. `@prisma/client` - 48 edges
6. `createOrder()` - 39 edges
7. `money()` - 38 edges
8. `hashPassword()` - 32 edges
9. `react` - 30 edges
10. `Spinner()` - 28 edges

## Surprising Connections (you probably didn't know these)
- `shrinkIfLarge()` --conceptually_related_to--> `Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos)`  [INFERRED]
  apps/api/src/services/images.ts → AUDIT_REPORT.md
- `registerStoreRoutes()` --implements--> `Almacén (venta de productos de mostrador)`  [INFERRED]
  apps/api/src/routes/store.ts → docs/ALMACEN.md
- `LISTA DE PRECIOS (Cetronik, PDF)` --conceptually_related_to--> `PriceItem (modelo)`  [INFERRED]
  LISTA DE PRECIOS (1).pdf → docs/ARCHITECTURE.md
- `Recordatorios (/recordatorios)` --semantically_similar_to--> `Recordatorios automáticos (services/reminders.ts)`  [INFERRED] [semantically similar]
  README.md → docs/ARCHITECTURE.md
- `internalEan13()` --implements--> `EAN-13 interno con prefijo 2 (rango GS1 de tienda)`  [INFERRED]
  apps/api/src/domain/barcode.ts → docs/ALMACEN.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Modelo de datos del Almacén** — docs_almacen_tabla_product, docs_almacen_tabla_stockmovement, docs_almacen_tabla_productsale, docs_almacen_tabla_productsaleitem [EXTRACTED 1.00]
- **Portal → API → Postgres + pg-boss + proveedor WhatsApp** — docs_architecture_portal_nextjs_pwa, docs_architecture_api_fastify, docs_architecture_postgresql, docs_architecture_pg_boss, docs_architecture_proveedor_whatsapp [EXTRACTED 1.00]
- **Atención humana de WhatsApp (sin respuesta automática, Por responder, avisos retenidos)** — docs_architecture_sin_respuesta_automatica, docs_architecture_chats, docs_architecture_por_responder, docs_architecture_recordatorios_automaticos, docs_architecture_ventana_24_horas [EXTRACTED 1.00]
- **Stack de producción en Docker (Caddy → web → api → migrate → db en red interna)** — docker_compose_prod_caddy_service, docker_compose_prod_web_service, docker_compose_prod_api_service, docker_compose_prod_migrate_service, docker_compose_prod_db_service, docker_compose_prod_internal_network, docs_ops_deploy_topology [EXTRACTED 1.00]
- **Registro de equipo con lista de precios, precio y abono** — docs_architecture_lista_de_precios, docs_architecture_precio_al_registrar, docs_architecture_hay_que_revisarlo, docs_architecture_abono, docs_architecture_plantillas_de_recepcion, docs_architecture_boton_borrar_con_confirmacion [EXTRACTED 1.00]
- **Pipeline de seguridad del webhook de WhatsApp (firma, negocio, deduplicación, validación, handler)** — docs_webhooks_security_register_webhooks, docs_webhooks_security_hmac_signature, docs_webhooks_security_tenant_resolution, docs_webhooks_security_inbound_event_dedup, docs_webhooks_security_input_validation, docs_webhooks_security_rate_limits, apps_api_src_services_inbound [EXTRACTED 1.00]
- **Ciclo de respaldo cifrado, restauración probada y retención alineada con privacidad** — scripts_ops_backup, scripts_ops_restore_test, docs_ops_backups_encryption_key, docs_ops_backups_retention, docs_ops_backups_backup_ping, docs_ops_backups_restore_test_weekly, docs_privacidad_retention_24m [INFERRED 0.85]
- **Carga inicial de la lista desde el PDF** — lista_de_precios_1, apps_api_src_domain_pricelist, docs_architecture_priceitem [INFERRED 0.85]
- **Protecciones de los cambios de estado desde Telegram (confirmación, negación, bloqueo de fila, idempotencia)** — audit_report_order_row_lock, audit_report_pending_action_atomic, docs_webhooks_security_idempotent_money [INFERRED 0.85]
- **WhatsApp atendido por personas (sin respuestas automáticas)** — docs_architecture_chats, docs_architecture_telegram_retirado, readme_recordatorios, apps_api_src_services_inbound [INFERRED 0.85]
- **Cetronik PWA / home-screen icon set** — apps_web_public_icons_apple_touch_icon_icon, apps_web_public_icons_icon_192_icon, apps_web_public_icons_icon_512_icon, apps_web_public_icons_maskable_512_icon [INFERRED 0.95]

## Communities (85 total, 19 thin omitted)

### Community 0 - "20261202204334_init/migration.sql"
Cohesion: 0.05
Nodes (60): "Attachment", "Customer", Customer_tenantId_phone_fullName_key, Customer_tenantId_phone_idx, "Expense", Expense_tenantId_spentAt_idx, "Message", "Order" (+52 more)

### Community 1 - "e2e-check.py"
Cohesion: 0.14
Nodes (4): Verificación de la auditoría (1067 pruebas, e2e, responsive, npm audit), reseed(), run(), step()

### Community 2 - "orders.ts"
Cohesion: 0.10
Nodes (40): canTransition(), isActive(), isAwaitingPickup(), isAwaitingQuoteAnswer(), OrderStatus, TRANSITIONS, normalizeColombianMobile(), normalizePhone() (+32 more)

### Community 3 - "(app)/page.tsx"
Cohesion: 0.11
Nodes (25): EquiposPage(), Filter, nowText(), usePagedOrders(), AT, cls(), Dot(), OrderSteps() (+17 more)

### Community 4 - "regressions.test.ts"
Cohesion: 0.09
Nodes (23): ana, device, FAR, luis, order(), prisma, suffix, deletePhoto() (+15 more)

### Community 5 - "nuevo/page.tsx"
Cohesion: 0.13
Nodes (23): COUNTRIES, FALLBACK_DEVICES, FAULTS, More(), NuevoEquipoPage(), applyList(), chooseDevice(), chooseReview() (+15 more)

### Community 6 - "services/reminders.ts"
Cohesion: 0.06
Nodes (65): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+57 more)

### Community 7 - "createOrder"
Cohesion: 0.11
Nodes (20): seed(), login(), prisma, suffix, tenant(), demoData(), ensureTenant(), prisma (+12 more)

### Community 8 - "money"
Cohesion: 0.18
Nodes (28): CierrePage(), Filter, looksLikeCode(), ProductosPage(), VentasPage(), ContabilidadPage(), adjusted(), AdjustPrices() (+20 more)

### Community 9 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.33
Nodes (3): Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Aislamiento por tenantId entre negocios

### Community 10 - "photos.test.ts"
Cohesion: 0.15
Nodes (15): login(), prisma, suffix, tenant(), detectImage(), ImageMime, makeThumb(), shrinkIfLarge() (+7 more)

### Community 11 - "conversaciones/page.tsx"
Cohesion: 0.07
Nodes (40): Action, Chats(), act(), react(), ConversacionesPage(), dayLabel(), initials(), inTab() (+32 more)

### Community 12 - "NotFoundError"
Cohesion: 0.08
Nodes (29): ORDER_STATUSES, Place, SHOP_LOCATION, NotFoundError, ChatLookup, ConversationListItem, Db, getThread() (+21 more)

### Community 13 - "formText"
Cohesion: 0.18
Nodes (21): ProductoPage(), run(), save(), stock(), NewProduct(), create(), CuentaPage(), changePassword() (+13 more)

### Community 14 - "routes/priceList.ts"
Cohesion: 0.08
Nodes (36): DEFAULT_PRICE_LIST, PriceSeed, Item, login(), newTenant(), prisma, suffix, adjustBody (+28 more)

### Community 15 - "routes.ts"
Cohesion: 0.10
Nodes (24): send(), loadWebhookConfig(), schema, clean(), firstTime(), forget(), mediaOf(), RATE (+16 more)

### Community 16 - "package.json"
Cohesion: 0.08
Nodes (26): devDependencies, axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next (+18 more)

### Community 17 - "types.ts"
Cohesion: 0.09
Nodes (30): ROLE_HELP, ROLES, GROUPS, bogotaDay(), dayGroup(), KIND, MSG_STATUS, NEED (+22 more)

### Community 18 - "routes/store.ts"
Cohesion: 0.16
Nodes (24): buildStoreExport(), storeFileName(), day, parseRange(), idParam(), money, productBody, registerStoreRoutes() (+16 more)

### Community 19 - "store.test.ts"
Cohesion: 0.12
Nodes (27): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+19 more)

### Community 20 - "index.ts"
Cohesion: 0.18
Nodes (11): config, prisma, remindersTimer, retention(), retentionTimer, watchdog, watchdogTimer, webhookConfig (+3 more)

### Community 21 - "AppShell.tsx"
Cohesion: 0.18
Nodes (13): AppLayout(), AppShell(), ClientLogo(), ClientMenu(), logout(), isActive(), LiveStatus(), NAV (+5 more)

### Community 22 - "storeReport.ts"
Cohesion: 0.19
Nodes (16): Doc, LINE, MARGIN, PAGE_W, pdfText(), pesos(), reportToPdf(), trunc() (+8 more)

### Community 23 - "messageMedia.ts"
Cohesion: 0.16
Nodes (18): MAX_MEDIA_ATTEMPTS, toJpeg(), AgentFile, detectFile(), fetchPendingMedia(), MAX_CAPTION, MAX_FILE_BYTES, MediaData (+10 more)

### Community 24 - "THREAT_MODEL.md (modelo de amenazas)"
Cohesion: 0.10
Nodes (18): THREAT_MODEL.md (modelo de amenazas), Activos protegidos, Puntos de entrada (portal, webhook WhatsApp, trabajos programados, infraestructura), R11 Phishing a clientes desde el portal, R12 Cambios de dinero o estado sin autor, R13 Mensajes de webhook repetidos o reenviados, R14 Datos sin validar desde webhooks, R18 Conservación indefinida de datos personales (+10 more)

### Community 25 - "deploy.sh"
Cohesion: 0.15
Nodes (17): Publicación automática: main es producción, Usuario «despliegue» (llave de un solo comando), Si un despliegue falla, CI completo, Guardia: Telegram no vuelve, CI: retiro de Telegram sobre una base con datos, Secreto DEPLOY_SSH_KEY, Workflow «Publicar en producción» (CD) (+9 more)

### Community 26 - "app.ts"
Cohesion: 0.08
Nodes (44): buildApp(), EVENTS, fastify, FastifyRequest, SAFE_METHODS, tooManyAttempts(), deviceLabel(), expiry() (+36 more)

### Community 27 - "PRIVACIDAD.md (Ley 1581)"
Cohesion: 0.13
Nodes (14): PRIVACIDAD.md (Ley 1581), anonymizeCustomer, Aviso de privacidad (cartel en el local), Customer.consentAt / consentVersion / consentChannel, Derechos del titular (art. 8), Encargados del tratamiento (Meta, proveedor del servidor, CLAPI SOLUTIONS), exportCustomerData, Guion verbal en el local (+6 more)

### Community 28 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 29 - "api"
Cohesion: 0.13
Nodes (29): EquipoPage(), saveEdit(), saveNeededBy(), QUOTE_STATUS, GastosPage(), add(), remove(), saveEdit() (+21 more)

### Community 30 - "DomainError"
Cohesion: 0.24
Nodes (16): passwordProblem(), revokeOtherSessions(), DomainError, registerUserRoutes(), dismissReminder(), pendingOrThrow(), snoozeReminder(), clean() (+8 more)

### Community 31 - "almacen/page.tsx"
Cohesion: 0.10
Nodes (25): Done, Flash, Line, METHODS, PriceEdit(), Receipt(), VenderPage(), charge() (+17 more)

### Community 32 - "AUDIT_REPORT.md (Informe de auditoría 2026-12-10)"
Cohesion: 0.12
Nodes (11): AUDIT_REPORT.md (Informe de auditoría 2026-12-10), Aviso retenido vuelve a la cola al corregir el celular, «Cambiar contraseña» aplica el mismo bloqueo por intentos (429), Pendiente: fallo único sin causa en export.test.ts, Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos), Pendiente: el envío por WhatsApp debe tomar solo mensajes QUEUED, Ganancia por venta visible solo para el dueño, Seguridad revisada (sesiones, roles, CSRF, CSP, webhooks, aislamiento) (+3 more)

### Community 33 - "ARCHITECTURE.md"
Cohesion: 0.05
Nodes (50): Abono, Subir/bajar porcentaje de la lista (POST /price-list/adjust), Almacén: venta de productos, API (Fastify), Botón ✕ para borrar texto con confirmación (Clearable), Celulares de cualquier país (normalizePhone, E.164), Chats = WhatsApp del negocio, Código de orden A-00…Z-99 (+42 more)

### Community 34 - "services/store.ts"
Cohesion: 0.16
Nodes (17): normalizeProductCode(), CodeTaken, codeVariants(), createProduct(), findProductByCode(), isUniqueViolation(), PAYMENT_LABEL, PAYMENT_METHODS (+9 more)

### Community 35 - "Almacén: inventario y venta de productos"
Cohesion: 0.10
Nodes (21): Almacén: inventario y venta de productos, GET /store/products/:id/barcode.svg, apps/api/src/domain/barcode.ts (codificador sin librerías), Cierre del mes (Excel y PDF), Códigos de barras (EAN-13, UPC-A, EAN-8, Code 128), Consecutivo de ventas sin huecos (V-0001), EAN-13 interno con prefijo 2, Lector USB/Bluetooth y cámara (BarcodeDetector) (+13 more)

### Community 36 - "ci.yml (workflow CI)"
Cohesion: 0.22
Nodes (15): ci.yml (workflow CI), Job api (Node 22/24: migraciones, tipos, pruebas y cobertura), Job backups (crear, cifrar y restaurar en base limpia), CI completo (chequeo resumen), Job commits (política sin atribución a IA), Job deps (npm audit, firmas y licencias), Job hygiene (.only/.skip, marcas de conflicto, archivos >1 MB), Job lint (ESLint con tipos, cero advertencias) (+7 more)

### Community 37 - "hashPassword"
Cohesion: 0.07
Nodes (34): customer, prisma, SECRET, suffix, today, hashPassword(), MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH (+26 more)

### Community 38 - "loginThrottle.test.ts"
Cohesion: 0.20
Nodes (6): FREE_ATTEMPTS, lockFor(), LoginThrottle, MAX_LOCK_MS, prisma, suffix

### Community 39 - "inbound.test.ts"
Cohesion: 0.13
Nodes (15): files, media, order(), PDF, prisma, suffix, WEBM, MessageKind (+7 more)

### Community 40 - "format.ts"
Cohesion: 0.21
Nodes (14): DailyChart(), dayLabel(), niceCeil(), Point, addDays(), cop, dayLabel(), moneyShort() (+6 more)

### Community 41 - "Primer despliegue (8 pasos)"
Cohesion: 0.29
Nodes (3): .env.prod, Primer despliegue (8 pasos), Registro del webhook de WhatsApp en Meta

### Community 42 - "FOTOS.md (fotos en Postgres #22)"
Cohesion: 0.32
Nodes (5): FOTOS.md (fotos en Postgres #22), Estimación de crecimiento (~2,2 GB/año), Cómo medirlo (consulta de peso de fotos), shrinkIfLarge / makeThumb (máx. 1 600 px, miniaturas), R16 Fotos de recepción expuestas

### Community 43 - "users.test.ts"
Cohesion: 0.16
Nodes (13): forbiddenReason(), OWNER_ONLY, OWNER_WRITES, ROLE_LABEL, ROLES, SAFE_METHODS, business(), Call (+5 more)

### Community 44 - "DEPLOY.md (despliegue a producción #18)"
Cohesion: 0.29
Nodes (10): api service, caddy service (80/443, HTTPS automático), db service (postgres:16 con TLS), migrate service, web service, DEPLOY.md (despliegue a producción #18), Entorno de pruebas (cetronik-pruebas), Volver a la versión anterior (+2 more)

### Community 45 - "SECURITY_CONTROLS.md (secretos, accesos e infraestructura)"
Cohesion: 0.20
Nodes (10): Pendiente: 4 vulnerabilidades altas en la CLI de Prisma (se corrigen con Prisma 7, #31), SECURITY_CONTROLS.md (secretos, accesos e infraestructura), Dependabot, Organización GitHub clapi-labs, gitleaks en CI, npm audit en CI, Paso a prisma ≥ 7.10.1 (#31), SESSION_SECRET (32+ caracteres) (+2 more)

### Community 46 - "watchdog.test.ts"
Cohesion: 0.29
Nodes (5): dbIsUp(), Watchdog, brokenDb, hangingDb, prisma

### Community 47 - "app/layout.tsx"
Cohesion: 0.33
Nodes (3): metadata, sora, viewport

### Community 48 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+3 more)

### Community 49 - "check-licenses.mjs"
Cohesion: 0.20
Nodes (5): databaseUrl, ALLOWED, bad, lock, ok()

### Community 50 - "api/package.json"
Cohesion: 0.05
Nodes (37): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, pg-boss, @prisma/client, sharp, zod (+29 more)

### Community 51 - "src/config.ts"
Cohesion: 0.36
Nodes (6): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET

### Community 52 - "xlsx.ts"
Cohesion: 0.29
Nodes (8): summaryRows(), Cell, col(), esc(), reportToXlsx(), Sheet, sheetXml(), workbook()

### Community 53 - "TRUST_PROXY"
Cohesion: 0.29
Nodes (5): Postgres de desarrollo en 127.0.0.1:5432, Red interna 172.28.0.0/24, TRUST_PROXY, R8 Límite de login inútil detrás del proxy, R9 API y base expuestas directamente

### Community 54 - "Chequeo axe-core en el recorrido e2e (serio/crítico = fallo)"
Cohesion: 0.33
Nodes (3): Meta WCAG 2.1 AA, axe_check(), Job e2e (Playwright: responsivo y recorrido completo)

### Community 55 - "voice.ts"
Cohesion: 0.29
Nodes (9): CRC, EBML, MASTERS, page(), readWebm(), samplesOf(), vint(), webmToOgg() (+1 more)

### Community 56 - "receptionPhotos.ts"
Cohesion: 0.47
Nodes (5): isReadable(), joinPhotos(), RECEPTION, syncReceptionPhotos(), sharp

### Community 57 - "MONITOREO.md (monitoreo y alertas #23)"
Cohesion: 0.28
Nodes (6): MONITOREO.md (monitoreo y alertas #23), Vigilante de la API (cada minuto), Monitor externo de /api/health, GET /health (SELECT 1, 503 si falla), Rotación de logs de Docker (daemon.json), R20 Logs con datos personales

### Community 58 - "web/package.json"
Cohesion: 0.08
Nodes (23): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+15 more)

### Community 60 - "Cetronik Brand Identity"
Cohesion: 0.29
Nodes (8): Cetronik Brand Identity, Cetronik Logo (brand/cetronik.png), Apple Touch Icon, PWA Icon 192px, PWA Icon 512px, PWA Maskable Icon 512px, Clapi Portal Brand, Clapi Logotype (logotipo-clapi.svg)

### Community 64 - "backup.sh"
Cohesion: 0.15
Nodes (12): BACKUPS.md (respaldos #17), BACKUP_PING_URL (healthchecks), BACKUP_SYNC_CMD (copia fuera del servidor), Job backups del CI, Clave de cifrado de respaldos (AES-256), Recuperación real (se perdió la base), Prueba de restauración semanal, R17 Backups sin cifrar o que no restauran (+4 more)

### Community 65 - "restore-test.sh"
Cohesion: 0.43
Nodes (5): alert(), on_error(), restore-test.sh script, summary(), with_db()

### Community 68 - "api.ts"
Cohesion: 0.36
Nodes (4): CATEGORIES, ApiError, request(), Expense

### Community 73 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 74 - "20261203030000_inbound_events/migration.sql"
Cohesion: 0.83
Nodes (3): "InboundEvent", InboundEvent_channel_externalId_key, InboundEvent_receivedAt_idx

### Community 75 - "tsconfig.build.json"
Cohesion: 0.50
Nodes (3): exclude, extends, ./tsconfig.json

## Ambiguous Edges - Review These
- `Cetronik Brand Identity` → `Clapi Portal Brand`  [AMBIGUOUS]
  apps/web/src/assets/logotipo-clapi.svg · relation: conceptually_related_to

## Knowledge Gaps
- **381 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+376 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 497 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `Cetronik Brand Identity` and `Clapi Portal Brand`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **Why does `device()` connect `services/reminders.ts` to `money`?**
  _High betweenness centrality (0.257) - this node is a cross-community bridge._
- **Why does `apply()` connect `money` to `api`, `services/reminders.ts`?**
  _High betweenness centrality (0.257) - this node is a cross-community bridge._
- **Why does `api()` connect `api` to `api.ts`, `nuevo/page.tsx`, `money`, `conversaciones/page.tsx`, `formText`, `types.ts`, `AppShell.tsx`, `almacen/page.tsx`?**
  _High betweenness centrality (0.234) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `buildApp()` (e.g. with `.fail()` and `.retryAfter()`) actually correct?**
  _`buildApp()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _381 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `20261202204334_init/migration.sql` be split into smaller, more focused modules?**
  _Cohesion score 0.05086071987480438 - nodes in this community are weakly interconnected._
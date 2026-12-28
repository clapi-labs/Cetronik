# Graph Report - Cetronik  (2026-12-28)

## Corpus Check
- 203 files · ~173,326 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 7, .toml 2, .example 1)

## Summary
- 1719 nodes · 4484 edges · 99 communities (72 shown, 27 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 134 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2dd6d987`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- DomainError
- 20261202204334_init/migration.sql
- money
- orders.ts
- FOTOS.md (fotos en Postgres #22)
- conversaciones/page.tsx
- (app)/page.tsx
- outbound.test.ts
- Flujo y arquitectura de Cetronik
- sessions.ts
- precios/page.tsx
- AUDIT_REPORT.md (Informe de auditoría 2026-12-10)
- storeReport.ts
- services/push.ts
- routes.ts
- format.ts
- README de Cetronik
- Modelo de amenazas
- Guía de despliegue a producción (DEPLOY.md)
- AppShell.tsx
- services/store.ts
- routes/priceList.ts
- package.json
- types.ts
- seed.ts
- e2e-check.py
- web/package.json
- backup.sh
- store.test.ts
- messageMedia.ts
- Primer despliegue (8 pasos)
- index.ts
- Revisión automática (CI, .github/workflows/ci.yml)
- Despliegue continuo (CD)
- services/outbox.ts
- compilerOptions
- routes/store.ts
- @prisma/client
- api
- webhooks.test.ts
- photos.test.ts
- flows.test.ts
- Spinner
- NotFoundError
- privacy.ts
- loginThrottle.test.ts
- DailyChart.tsx
- Almacén (venta de productos de mostrador)
- api/package.json
- app.ts
- Almacén: inventario y venta de productos
- workbook
- compilerOptions
- react
- PRIVACIDAD.md (Ley 1581)
- Watchdog
- vitest.config.ts
- Chats = WhatsApp del negocio
- MONITOREO.md (monitoreo y alertas #23)
- Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)
- 20261209000000_store/migration.sql
- Cetronik Brand Identity
- "Message"
- "UserSession"
- proxy.ts
- telegram-migration-test.sh
- 20261203030000_inbound_events/migration.sql
- tsconfig.build.json
- cetronik-deploy.sh
- 20261204010000_indexes/migration.sql
- 20261203050000_bot_sessions/migration.sql
- 20261203060000_bot_pending/migration.sql
- 20261208000000_login_attempts/migration.sql
- dependabot.yml
- setup-cd.sh
- Quién vende: usuario propio y rol operador/dueño
- src/config.ts
- Marca Cetronik / CLAPI SOLUTIONS
- "Attachment"
- "Reminder"
- "PriceItem"

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 95 edges
2. `api()` - 83 edges
3. `DomainError` - 61 edges
4. `@prisma/client` - 60 edges
5. `NotFoundError` - 50 edges
6. `createOrder()` - 45 edges
7. `money()` - 41 edges
8. `hashPassword()` - 37 edges
9. `react` - 34 edges
10. `Spinner()` - 34 edges

## Surprising Connections (you probably didn't know these)
- `shrinkIfLarge()` --conceptually_related_to--> `Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos)`  [INFERRED]
  apps/api/src/services/images.ts → AUDIT_REPORT.md
- `PriceItem (modelo)` --conceptually_related_to--> `LISTA DE PRECIOS (Cetronik, PDF)`  [INFERRED]
  docs/ARCHITECTURE.md → LISTA DE PRECIOS (1).pdf
- `registerStoreRoutes()` --implements--> `Almacén (venta de productos de mostrador)`  [INFERRED]
  apps/api/src/routes/store.ts → docs/ALMACEN.md
- `Lista de precios (módulo Precios)` --semantically_similar_to--> `Lista de precios (PriceItem, /price-list)`  [INFERRED] [semantically similar]
  README.md → docs/ARCHITECTURE.md
- `R10 Filtración de secretos` --semantically_similar_to--> `Ninguna clave real en el repositorio`  [INFERRED] [semantically similar]
  docs/THREAT_MODEL.md → SECURITY.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Modelo de datos del Almacén** — docs_almacen_tabla_product, docs_almacen_tabla_stockmovement, docs_almacen_tabla_productsale, docs_almacen_tabla_productsaleitem [EXTRACTED 1.00]
- **Cadena CI -> CD -> servidor** — github_workflows_ci, github_workflows_cd_images, github_workflows_cd_deploy, docs_ops_cd_cetronik_deploy, docs_ops_cd_vuelta_atras [EXTRACTED 1.00]
- **Stack de producción en Docker Compose** — docker_compose_prod_db, docker_compose_prod_migrate, docker_compose_prod_api, docker_compose_prod_web, docker_compose_prod_caddy [EXTRACTED 1.00]
- **Pipeline de seguridad del webhook de WhatsApp (firma, negocio, deduplicación, validación, handler)** — docs_webhooks_security_register_webhooks, docs_webhooks_security_hmac_signature, docs_webhooks_security_tenant_resolution, docs_webhooks_security_inbound_event_dedup, docs_webhooks_security_input_validation, docs_webhooks_security_rate_limits, apps_api_src_services_inbound [EXTRACTED 1.00]
- **Ciclo de respaldo cifrado, restauración probada y retención alineada con privacidad** — scripts_ops_backup, scripts_ops_restore_test, docs_ops_backups_encryption_key, docs_ops_backups_retention, docs_ops_backups_backup_ping, docs_ops_backups_restore_test_weekly, docs_privacidad_retention_24m [INFERRED 0.85]
- **Avisos al cliente por WhatsApp** — docker_compose_prod_whatsapp_mode, docs_architecture_por_enviar, docs_architecture_chats, docs_architecture_recordatorios_automaticos, docs_architecture_horario_de_avisos, docs_architecture_sistema_no_contesta [INFERRED 0.85]
- **Protecciones de los cambios de estado desde Telegram (confirmación, negación, bloqueo de fila, idempotencia)** — audit_report_order_row_lock, audit_report_pending_action_atomic, docs_webhooks_security_idempotent_money [INFERRED 0.85]
- **Cetronik PWA / home-screen icon set** — apps_web_public_icons_apple_touch_icon_icon, apps_web_public_icons_icon_192_icon, apps_web_public_icons_icon_512_icon, apps_web_public_icons_maskable_512_icon [INFERRED 0.95]

## Communities (99 total, 27 thin omitted)

### Community 0 - "DomainError"
Cohesion: 0.11
Nodes (40): isAwaitingQuoteAnswer(), DomainError, seed(), login(), prisma, suffix, tenant(), demoData() (+32 more)

### Community 1 - "20261202204334_init/migration.sql"
Cohesion: 0.19
Nodes (16): "Customer", Customer_tenantId_phone_fullName_key, Customer_tenantId_phone_idx, "Expense", Expense_tenantId_spentAt_idx, "Order", Order_tenantId_code_idx, Order_tenantId_status_idx (+8 more)

### Community 2 - "money"
Cohesion: 0.10
Nodes (39): Done, Flash, Line, METHODS, PriceEdit(), Receipt(), VenderPage(), charge() (+31 more)

### Community 3 - "orders.ts"
Cohesion: 0.05
Nodes (84): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+76 more)

### Community 4 - "FOTOS.md (fotos en Postgres #22)"
Cohesion: 0.12
Nodes (15): Fotos del equipo (Attachment.data, máx. 3), Fotos del equipo en el aviso de recibido, Plantillas reception / reception_agreed / reception_quote, Ventana de 24 horas y plantillas de WhatsApp, FOTOS.md (fotos en Postgres #22), Estimación de crecimiento (~2,2 GB/año), Cómo medirlo (consulta de peso de fotos), shrinkIfLarge / makeThumb (máx. 1 600 px, miniaturas) (+7 more)

### Community 5 - "conversaciones/page.tsx"
Cohesion: 0.07
Nodes (38): Action, Chats(), act(), react(), ConversacionesPage(), dayLabel(), initials(), inTab() (+30 more)

### Community 6 - "(app)/page.tsx"
Cohesion: 0.11
Nodes (28): EquiposPage(), Filter, nowText(), usePagedOrders(), OrderCosts(), add(), run(), photoSrc() (+20 more)

### Community 7 - "outbound.test.ts"
Cohesion: 0.13
Nodes (20): text(), ASKS_APPROVAL, button(), dispatchOutbound(), dispatchReactions(), EXTENSION, freeForm(), MAX_DELAY (+12 more)

### Community 8 - "Flujo y arquitectura de Cetronik"
Cohesion: 0.07
Nodes (40): Flujo y arquitectura de Cetronik, Abono, Subir/bajar porcentaje de la lista (POST /price-list/adjust), Almacén: venta de productos, API (Fastify), Botón ✕ para borrar texto con confirmación (Clearable), Celulares de cualquier país (normalizePhone, E.164), Código de orden A-00…Z-99 (+32 more)

### Community 9 - "sessions.ts"
Cohesion: 0.21
Nodes (12): deviceLabel(), expiry(), extendSession(), listSessions(), liveSessionUser(), openSession(), revokeSession(), SessionUser (+4 more)

### Community 10 - "precios/page.tsx"
Cohesion: 0.27
Nodes (11): adjusted(), AdjustPrices(), depositLabel(), Editing, EditPrice(), remove(), save(), PreciosPage() (+3 more)

### Community 11 - "AUDIT_REPORT.md (Informe de auditoría 2026-12-10)"
Cohesion: 0.10
Nodes (13): AUDIT_REPORT.md (Informe de auditoría 2026-12-10), Aviso retenido vuelve a la cola al corregir el celular, «Cambiar contraseña» aplica el mismo bloqueo por intentos (429), Pendiente: fallo único sin causa en export.test.ts, Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos), Pendiente: 4 vulnerabilidades altas en la CLI de Prisma (se corrigen con Prisma 7, #31), Pendiente: el envío por WhatsApp debe tomar solo mensajes QUEUED, Ganancia por venta visible solo para el dueño (+5 more)

### Community 12 - "storeReport.ts"
Cohesion: 0.18
Nodes (16): Doc, LINE, MARGIN, PAGE_W, pdfText(), pesos(), reportToPdf(), trunc() (+8 more)

### Community 13 - "services/push.ts"
Cohesion: 0.16
Nodes (22): capture(), prisma, sent, suffix, registerPushRoutes(), allowedEndpoint(), chatUrl(), clip() (+14 more)

### Community 14 - "routes.ts"
Cohesion: 0.21
Nodes (13): clean(), firstTime(), forget(), mediaOf(), RATE, registerWebhooks(), waMedia, waMessage (+5 more)

### Community 15 - "format.ts"
Cohesion: 0.12
Nodes (39): EquipoPage(), QUOTE_STATUS, PorEnviarPage(), GROUPS, RecordatoriosPage(), balanceOf(), DepositEditor(), save() (+31 more)

### Community 16 - "README de Cetronik"
Cohesion: 0.14
Nodes (17): Secretos en .env.prod solo en el servidor, Respaldos y prueba de restauración, Activos protegidos (datos de clientes, órdenes, dinero, número, credenciales), R17 Backups sin cifrar o que no restauran, Plantilla de pull request, Lista de verificación antes de unir, Workflow CD (cd.yml), Workflow CI (ci.yml) (+9 more)

### Community 17 - "Modelo de amenazas"
Cohesion: 0.06
Nodes (29): Postgres de desarrollo en 127.0.0.1:5432, Cotización de un solo valor y precio al registrar, SECURITY_CONTROLS.md (secretos, accesos e infraestructura), Dependabot, Organización GitHub clapi-labs, gitleaks en CI, npm audit en CI, SESSION_SECRET (32+ caracteres) (+21 more)

### Community 18 - "Guía de despliegue a producción (DEPLOY.md)"
Cohesion: 0.12
Nodes (28): Compose de producción (docker-compose.prod.yml), Servicio api, api service, Servicio caddy (HTTPS automático), Servicio db (Postgres 16 con TLS), db service (postgres:16 con TLS), Red interna 172.28.0.0/24, Servicio migrate (migraciones solo hacia adelante) (+20 more)

### Community 19 - "AppShell.tsx"
Cohesion: 0.08
Nodes (40): AppLayout(), metadata, sora, viewport, LoginPage(), submit(), AppBridge(), AppSetup() (+32 more)

### Community 20 - "services/store.ts"
Cohesion: 0.15
Nodes (20): normalizeProductCode(), buildStoreExport(), CodeTaken, codeVariants(), createProduct(), findProductByCode(), getStoreReport(), isUniqueViolation() (+12 more)

### Community 21 - "routes/priceList.ts"
Cohesion: 0.08
Nodes (36): DEFAULT_PRICE_LIST, PriceSeed, Item, login(), newTenant(), prisma, suffix, adjustBody (+28 more)

### Community 22 - "package.json"
Cohesion: 0.08
Nodes (26): devDependencies, axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next (+18 more)

### Community 23 - "types.ts"
Cohesion: 0.13
Nodes (14): Expense, MessageRole, OutboxResponse, PaymentMethod, ReminderItem, ReminderKind, ReminderNeed, RemindersResponse (+6 more)

### Community 24 - "seed.ts"
Cohesion: 0.19
Nodes (16): MAX_PASSWORD_LENGTH, passwordProblem(), revokeOtherSessions(), registerUserRoutes(), ensureTenant(), prisma, wantsDemo, clean() (+8 more)

### Community 25 - "e2e-check.py"
Cohesion: 0.11
Nodes (6): Verificación de la auditoría (1067 pruebas, e2e, responsive, npm audit), Meta WCAG 2.1 AA, axe_check(), reseed(), run(), step()

### Community 26 - "web/package.json"
Cohesion: 0.08
Nodes (24): browserslist, dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node (+16 more)

### Community 27 - "backup.sh"
Cohesion: 0.13
Nodes (15): BACKUPS.md (respaldos #17), BACKUP_SYNC_CMD (copia fuera del servidor), Job backups del CI, Clave de cifrado de respaldos (AES-256), Recuperación real (se perdió la base), Prueba de restauración semanal, alert(), on_error() (+7 more)

### Community 28 - "store.test.ts"
Cohesion: 0.12
Nodes (27): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+19 more)

### Community 29 - "messageMedia.ts"
Cohesion: 0.08
Nodes (37): MAX_MEDIA_ATTEMPTS, detectImage(), ImageMime, MAX_STORED_SIDE, THUMB_SIDE, toJpeg(), AgentFile, detectFile() (+29 more)

### Community 30 - "Primer despliegue (8 pasos)"
Cohesion: 0.29
Nodes (3): .env.prod, Primer despliegue (8 pasos), Registro del webhook de WhatsApp en Meta

### Community 31 - "index.ts"
Cohesion: 0.18
Nodes (12): config, prisma, pushOutbox(), remindersTimer, retention(), retentionTimer, watchdog, watchdogTimer (+4 more)

### Community 32 - "Revisión automática (CI, .github/workflows/ci.yml)"
Cohesion: 0.29
Nodes (3): Revisión automática (CI, .github/workflows/ci.yml), CI completo (check resumen), docs/responsive-check.py (12 tamaños de pantalla)

### Community 33 - "Despliegue continuo (CD)"
Cohesion: 0.40
Nodes (5): Cómo se protege el servidor, Despliegue continuo (CD), Lo que el CD no hace (y hay que vigilar), Operación, Puesta en marcha (una vez)

### Community 34 - "services/outbox.ts"
Cohesion: 0.25
Nodes (16): registerOutboxRoutes(), countOutbox(), discardOutbox(), INCLUDE, listOutbox(), markSent(), notices(), OutboxItem (+8 more)

### Community 35 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 36 - "routes/store.ts"
Cohesion: 0.21
Nodes (16): storeFileName(), idParam(), money, productBody, registerStoreRoutes(), text(), withLow(), demoStore() (+8 more)

### Community 37 - "@prisma/client"
Cohesion: 0.05
Nodes (57): customer, prisma, SECRET, suffix, today, hashPassword(), MIN_PASSWORD_LENGTH, scrypt (+49 more)

### Community 38 - "api"
Cohesion: 0.10
Nodes (30): CuentaPage(), changePassword(), closeSession(), logoutAll(), DeviceSession, rawText(), UsuariosPage(), add() (+22 more)

### Community 39 - "webhooks.test.ts"
Cohesion: 0.14
Nodes (11): send(), loadWebhookConfig(), schema, WebhookConfig, WhatsAppInbound, WhatsAppStatus, signWhatsAppBody(), prisma (+3 more)

### Community 40 - "photos.test.ts"
Cohesion: 0.14
Nodes (17): login(), prisma, suffix, tenant(), makeThumb(), shrinkIfLarge(), stripMetadata(), addPhoto() (+9 more)

### Community 41 - "flows.test.ts"
Cohesion: 0.14
Nodes (8): THREAD_PAGE, ana, luis, made, notices(), prisma, suffix, templates()

### Community 42 - "Spinner"
Cohesion: 0.17
Nodes (24): CierrePage(), VentasPage(), ContabilidadPage(), cost(), CostosPage(), save(), Line(), rate() (+16 more)

### Community 43 - "NotFoundError"
Cohesion: 0.07
Nodes (43): Place, SHOP_LOCATION, NotFoundError, files, media, order(), PDF, prisma (+35 more)

### Community 44 - "privacy.ts"
Cohesion: 0.11
Nodes (19): anonymizeCustomer(), CLOSED, CONSENT_CHANNELS, CONSENT_VERSION, ConsentChannel, customersDueForAnonymization(), Db, dueEverywhere() (+11 more)

### Community 45 - "loginThrottle.test.ts"
Cohesion: 0.20
Nodes (6): FREE_ATTEMPTS, lockFor(), LoginThrottle, MAX_LOCK_MS, prisma, suffix

### Community 46 - "DailyChart.tsx"
Cohesion: 0.53
Nodes (5): DailyChart(), dayLabel(), niceCeil(), Point, moneyShort()

### Community 48 - "api/package.json"
Cohesion: 0.05
Nodes (41): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, pg-boss, @prisma/client, sharp, web-push (+33 more)

### Community 49 - "app.ts"
Cohesion: 0.10
Nodes (36): buildApp(), EVENTS, fastify, FastifyRequest, SAFE_METHODS, tooManyAttempts(), Session, buildReport() (+28 more)

### Community 50 - "Almacén: inventario y venta de productos"
Cohesion: 0.10
Nodes (21): Almacén: inventario y venta de productos, GET /store/products/:id/barcode.svg, apps/api/src/domain/barcode.ts (codificador sin librerías), Cierre del mes (Excel y PDF), Códigos de barras (EAN-13, UPC-A, EAN-8, Code 128), Consecutivo de ventas sin huecos (V-0001), EAN-13 interno con prefijo 2, Lector USB/Bluetooth y cámara (BarcodeDetector) (+13 more)

### Community 51 - "workbook"
Cohesion: 0.67
Nodes (4): col(), esc(), sheetXml(), workbook()

### Community 52 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+3 more)

### Community 53 - "react"
Cohesion: 0.10
Nodes (29): COUNTRIES, FALLBACK_DEVICES, FAULTS, More(), NuevoEquipoPage(), applyList(), chooseDevice(), chooseReview() (+21 more)

### Community 54 - "PRIVACIDAD.md (Ley 1581)"
Cohesion: 0.13
Nodes (14): PRIVACIDAD.md (Ley 1581), anonymizeCustomer, Aviso de privacidad (cartel en el local), Customer.consentAt / consentVersion / consentChannel, Derechos del titular (art. 8), Encargados del tratamiento (Meta, proveedor del servidor, CLAPI SOLUTIONS), exportCustomerData, Guion verbal en el local (+6 more)

### Community 57 - "vitest.config.ts"
Cohesion: 0.20
Nodes (5): databaseUrl, ALLOWED, bad, lock, ok()

### Community 60 - "Chats = WhatsApp del negocio"
Cohesion: 0.20
Nodes (7): Chats = WhatsApp del negocio, Contrato para construir el envío (#3-#5, externalId), Message / MessageMedia (tope 16 MB), «Por responder» y avisos retenidos, Ubicación del local (mensaje location), R2 Aprobaciones o rechazos falsos por WhatsApp, Chats (/conversaciones)

### Community 61 - "MONITOREO.md (monitoreo y alertas #23)"
Cohesion: 0.28
Nodes (8): caddy service (80/443, HTTPS automático), BACKUP_PING_URL (healthchecks), MONITOREO.md (monitoreo y alertas #23), Vigilante de la API (cada minuto), Monitor externo de /api/health, GET /health (SELECT 1, 503 si falla), Rotación de logs de Docker (daemon.json), R20 Logs con datos personales

### Community 62 - "Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)"
Cohesion: 0.18
Nodes (11): 0. Resumen en cinco líneas, 1. Estado de cada pieza, 2. Cómo funciona el CD (para entenderlo, no para rehacerlo), 3. Qué hacer, en orden, 4. Cómo verificar el servidor, 5. WhatsApp: qué existe y qué falta, 6. Lo que NO debes hacer, 7. Mapa rápido (+3 more)

### Community 63 - "20261209000000_store/migration.sql"
Cohesion: 0.29
Nodes (13): "Product", Product_tenantId_active_name_idx, Product_tenantId_code_key, "ProductSale", ProductSale_tenantId_number_key, ProductSale_tenantId_soldAt_idx, "ProductSaleItem", ProductSaleItem_productId_idx (+5 more)

### Community 65 - "Cetronik Brand Identity"
Cohesion: 0.29
Nodes (8): Cetronik Brand Identity, Cetronik Logo (brand/cetronik.png), Apple Touch Icon, PWA Icon 192px, PWA Icon 512px, PWA Maskable Icon 512px, Clapi Portal Brand, Clapi Logotype (logotipo-clapi.svg)

### Community 66 - ""Message""
Cohesion: 0.26
Nodes (11): "Message", "Conversation", Conversation_tenantId_lastMessageAt_idx, Conversation_tenantId_phone_key, Message_conversationId_createdAt_idx, Message_status_scheduledAt_idx, Message_externalId_idx, Message_mediaRef_idx (+3 more)

### Community 68 - ""UserSession""
Cohesion: 0.36
Nodes (6): "UserSession", UserSession_userId_revokedAt_idx, "PushSubscription", PushSubscription_endpoint_key, PushSubscription_sessionId_idx, "Setting"

### Community 70 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 71 - "telegram-migration-test.sh"
Cohesion: 0.70
Nodes (3): expect(), telegram-migration-test.sh script, sql()

### Community 72 - "20261203030000_inbound_events/migration.sql"
Cohesion: 0.83
Nodes (3): "InboundEvent", InboundEvent_channel_externalId_key, InboundEvent_receivedAt_idx

### Community 73 - "tsconfig.build.json"
Cohesion: 0.50
Nodes (3): exclude, extends, ./tsconfig.json

### Community 75 - "cetronik-deploy.sh"
Cohesion: 1.00
Nodes (3): compose(), cetronik-deploy.sh script, wait_healthy()

### Community 77 - "20261204010000_indexes/migration.sql"
Cohesion: 0.29
Nodes (7): "Payment", Message_orderId_idx, Order_customerId_idx, Order_tenantId_receivedAt_idx, OrderEvent_orderId_at_idx, Payment_orderId_idx, Payment_paidAt_idx

### Community 99 - "src/config.ts"
Cohesion: 0.36
Nodes (6): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET

### Community 103 - ""Attachment""
Cohesion: 0.40
Nodes (4): "Attachment", Attachment_orderId_createdAt_idx, Attachment_orderId_sha256_key, Attachment_groupId_idx

### Community 105 - ""Reminder""
Cohesion: 0.40
Nodes (4): "Reminder", Reminder_dueAt_sentAt_cancelledAt_idx, Reminder_orderId_kind_idx, Reminder_messageId_key

### Community 107 - ""PriceItem""
Cohesion: 0.83
Nodes (3): "PriceItem", PriceItem_tenantId_device_service_key, PriceItem_tenantId_sortOrder_idx

## Ambiguous Edges - Review These
- `Modelo de amenazas` → `Usuarios y roles (Dueño, DEV; auth/roles.ts)`  [AMBIGUOUS]
  docs/THREAT_MODEL.md · relation: conceptually_related_to
- `Cetronik Brand Identity` → `Clapi Portal Brand`  [AMBIGUOUS]
  apps/web/src/assets/logotipo-clapi.svg · relation: conceptually_related_to
- `Por enviar: outbox manual con enlaces wa.me` → `Worker de envío por WhatsApp pendiente (al 23/12)`  [AMBIGUOUS]
  docs/ops/TRASPASO-CD.md · relation: conceptually_related_to

## Knowledge Gaps
- **420 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+415 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 547 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `Modelo de amenazas` and `Usuarios y roles (Dueño, DEV; auth/roles.ts)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **What is the exact relationship between `Cetronik Brand Identity` and `Clapi Portal Brand`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **What is the exact relationship between `Por enviar: outbox manual con enlaces wa.me` and `Worker de envío por WhatsApp pendiente (al 23/12)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **Why does `apply()` connect `orders.ts` to `precios/page.tsx`, `api`?**
  _High betweenness centrality (0.272) - this node is a cross-community bridge._
- **Why does `api()` connect `api` to `money`, `orders.ts`, `conversaciones/page.tsx`, `(app)/page.tsx`, `Spinner`, `precios/page.tsx`, `format.ts`, `AppShell.tsx`, `react`?**
  _High betweenness centrality (0.255) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `buildApp()` (e.g. with `.fail()` and `.retryAfter()`) actually correct?**
  _`buildApp()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _420 weakly-connected nodes found - possible documentation gaps or missing edges._
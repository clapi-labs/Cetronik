# Graph Report - Cetronik  (2026-12-25)

## Corpus Check
- 215 files · ~0 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1717 nodes · 4480 edges · 94 communities (67 shown, 27 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 134 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- DailyChart.tsx
- services/reminders.ts
- push.test.ts
- routes.ts
- equipos/[id]/page.tsx
- lib/push.ts
- money
- services/store.ts
- routes/priceList.ts
- types.ts
- outbound.test.ts
- storeReport.ts
- messageMedia.ts
- orders.ts
- services/outbox.ts
- services/users.ts
- api
- barcode.ts
- app.ts
- @prisma/client
- Spinner
- NotFoundError
- regressions.test.ts
- loginThrottle.test.ts
- bogotaDay
- conversaciones/page.tsx
- NuevoEquipoPage()
- lib/push.ts
- sessions.ts
- src/config.ts
- store.test.ts
- e2e-check.py
- index.ts
- routes/store.ts
- vitest.config.ts
- app/layout.tsx
- proxy.ts
- Marca Cetronik / CLAPI SOLUTIONS
- README de Cetronik
- THREAT_MODEL.md (modelo de amenazas)
- DEPLOY.md (despliegue a producción #18)
- backup.sh
- SECURITY_CONTROLS.md (secretos, accesos e infraestructura)
- ARCHITECTURE.md
- FOTOS.md (fotos en Postgres #22)
- Almacén: inventario y venta de productos
- PRIVACIDAD.md (Ley 1581)
- Chats = WhatsApp del negocio
- MONITOREO.md (monitoreo y alertas #23)
- Flujo y arquitectura de Cetronik
- Quién vende: usuario propio y rol operador/dueño
- 20261202204334_init/migration.sql
- "Attachment"
- "Reminder"
- "PriceItem"
- package.json
- web/package.json
- compilerOptions
- api/package.json
- compilerOptions
- Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)
- 20261209000000_store/migration.sql
- "Message"
- "UserSession"
- telegram-migration-test.sh
- 20261203030000_inbound_events/migration.sql
- tsconfig.build.json
- cetronik-deploy.sh
- 20261204010000_indexes/migration.sql
- 20261203050000_bot_sessions/migration.sql
- 20261203060000_bot_pending/migration.sql
- 20261208000000_login_attempts/migration.sql
- setup-cd.sh
- seed.ts
- Cetronik Brand Identity
- dependabot.yml

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 95 edges
2. `api()` - 83 edges
3. `DomainError` - 60 edges
4. `@prisma/client` - 60 edges
5. `NotFoundError` - 50 edges
6. `createOrder()` - 45 edges
7. `money()` - 41 edges
8. `hashPassword()` - 37 edges
9. `Spinner()` - 34 edges
10. `react` - 34 edges

## Surprising Connections (you probably didn't know these)
- `shrinkIfLarge()` --conceptually_related_to--> `Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos)`  [INFERRED]
  apps/api/src/services/images.ts → AUDIT_REPORT.md
- `registerStoreRoutes()` --implements--> `Almacén (venta de productos de mostrador)`  [INFERRED]
  apps/api/src/routes/store.ts → docs/ALMACEN.md
- `Lista de precios (módulo Precios)` --semantically_similar_to--> `Lista de precios (PriceItem, /price-list)`  [INFERRED] [semantically similar]
  README.md → docs/ARCHITECTURE.md
- `R10 Filtración de secretos` --semantically_similar_to--> `Ninguna clave real en el repositorio`  [INFERRED] [semantically similar]
  docs/THREAT_MODEL.md → SECURITY.md
- `PriceItem (modelo)` --conceptually_related_to--> `LISTA DE PRECIOS (Cetronik, PDF)`  [INFERRED]
  docs/ARCHITECTURE.md → LISTA DE PRECIOS (1).pdf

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

## Communities (94 total, 27 thin omitted)

### Community 10 - "DailyChart.tsx"
Cohesion: 0.53
Nodes (5): Point, DailyChart(), dayLabel(), niceCeil(), moneyShort()

### Community 12 - "services/reminders.ts"
Cohesion: 0.09
Nodes (36): DomainError, MessageContext, QuoteAnswerRejected, ReminderItem, ReminderNeed, ReminderState, ReminderView, Row (+28 more)

### Community 13 - "push.test.ts"
Cohesion: 0.12
Nodes (29): MessageKind, PushMessage, Sender, Subscription, VapidKeys, capture(), device(), registerPushRoutes() (+21 more)

### Community 14 - "routes.ts"
Cohesion: 0.10
Nodes (24): WebhookConfig, WebhookHandlers, WhatsAppInbound, WhatsAppStatus, send(), loadWebhookConfig(), clean(), firstTime() (+16 more)

### Community 15 - "equipos/[id]/page.tsx"
Cohesion: 0.09
Nodes (48): Filter, Panel, Step, StepKey, Stage, OrderDetail, Status, Urgency (+40 more)

### Community 19 - "lib/push.ts"
Cohesion: 0.21
Nodes (22): InstallPrompt, platform, PushStatus, AppBridge(), AppSetup(), canPromptInstall(), captureInstallPrompt(), changed() (+14 more)

### Community 2 - "money"
Cohesion: 0.09
Nodes (40): Done, Flash, Line, Filter, Editing, BarcodeDetectorCtor, BarcodeDetectorLike, DetectedBarcode (+32 more)

### Community 20 - "services/store.ts"
Cohesion: 0.18
Nodes (16): CodeTaken, ProductInput, ProductListQuery, ProductPatch, SaleInput, StockChange, normalizeProductCode(), codeVariants() (+8 more)

### Community 21 - "routes/priceList.ts"
Cohesion: 0.13
Nodes (25): PriceSeed, Item, PriceInput, login(), newTenant(), idParam(), registerPriceListRoutes(), view() (+17 more)

### Community 23 - "types.ts"
Cohesion: 0.07
Nodes (41): Dashboard, Expense, MessageRole, OrderSummary, OutboxItem, OutboxResponse, PaymentMethod, PriceItem (+33 more)

### Community 24 - "outbound.test.ts"
Cohesion: 0.13
Nodes (21): OrderData, ButtonMessage, SendResult, WhatsAppPayload, WhatsAppSendApi, text(), button(), dispatchOutbound() (+13 more)

### Community 28 - "storeReport.ts"
Cohesion: 0.18
Nodes (16): Doc, StoreExport, Cell, DashboardRange, StoreReport, pdfText(), pesos(), reportToPdf() (+8 more)

### Community 29 - "messageMedia.ts"
Cohesion: 0.05
Nodes (47): ImageMime, AgentFile, MediaData, WhatsAppMediaApi, detectImage(), shrinkIfLarge(), stripMetadata(), toJpeg() (+39 more)

### Community 3 - "orders.ts"
Cohesion: 0.06
Nodes (71): OrderStatus, PickupReminderKind, Urgency, ChangeStatusOptions, CreateOrderInput, Tx, UpdateOrderInput, ConsentInput (+63 more)

### Community 34 - "services/outbox.ts"
Cohesion: 0.25
Nodes (16): OutboxItem, Row, registerOutboxRoutes(), countOutbox(), discardOutbox(), listOutbox(), markSent(), notices() (+8 more)

### Community 37 - "services/users.ts"
Cohesion: 0.07
Nodes (42): Biz, NewUser, UserPatch, Call, hashPassword(), passwordProblem(), verifyPassword(), forbiddenReason() (+34 more)

### Community 38 - "api"
Cohesion: 0.12
Nodes (36): SystemUsage, ProductoPage(), run(), save(), stock(), create(), cost(), CostosPage() (+28 more)

### Community 39 - "barcode.ts"
Cohesion: 0.14
Nodes (21): Modules, Symbology, barcodeModules(), barcodeSvg(), code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+13 more)

### Community 40 - "app.ts"
Cohesion: 0.12
Nodes (25): CostItem, PhotoMeta, PhotoSource, buildApp(), tooManyAttempts(), addCost(), listCosts(), ownCostOrThrow() (+17 more)

### Community 42 - "Spinner"
Cohesion: 0.21
Nodes (21): Preset, SystemHealth, CierrePage(), VentasPage(), voidSale(), ContabilidadPage(), RecordatoriosPage(), Line() (+13 more)

### Community 43 - "NotFoundError"
Cohesion: 0.06
Nodes (47): Place, NotFoundError, BuiltMessage, ChatLookup, ConversationListItem, Db, RecordMessageInput, seed() (+39 more)

### Community 44 - "regressions.test.ts"
Cohesion: 0.06
Nodes (37): ConsentChannel, Db, Session, register(), login(), tenant(), order(), changeStatus() (+29 more)

### Community 45 - "loginThrottle.test.ts"
Cohesion: 0.20
Nodes (6): LoginThrottle, lockFor(), FREE_ATTEMPTS, MAX_LOCK_MS, prisma, suffix

### Community 49 - "bogotaDay"
Cohesion: 0.08
Nodes (37): FastifyRequest, Session, Report, Sheet, Dashboard, buildReport(), reportFileName(), summaryRows() (+29 more)

### Community 5 - "conversaciones/page.tsx"
Cohesion: 0.08
Nodes (33): Action, Tab, ChatMessage, ConversationItem, ThreadResponse, Chats(), act(), react() (+25 more)

### Community 53 - "NuevoEquipoPage()"
Cohesion: 0.11
Nodes (28): Draft, OrderPhoto, More(), NuevoEquipoPage(), applyList(), chooseDevice(), chooseReview(), phoneToSend() (+20 more)

### Community 7 - "lib/push.ts"
Cohesion: 0.12
Nodes (21): DeviceSession, NavItem, ApiError, Me, PortalUser, AppLayout(), AppShell(), ClientLogo() (+13 more)

### Community 9 - "sessions.ts"
Cohesion: 0.09
Nodes (29): SessionPayload, SessionUser, UserRow, deviceLabel(), b64(), createSession(), readSession(), sign() (+21 more)

### Community 99 - "src/config.ts"
Cohesion: 0.31
Nodes (7): Config, assertProductionSafe(), loadConfig(), prod(), schema, SECRET, zod

### Community 0 - "store.test.ts"
Cohesion: 0.27
Nodes (10): buildStoreExport(), getStoreReport(), listSales(), rangeBounds(), saleLabel(), login(), newTenant(), prisma (+2 more)

### Community 25 - "e2e-check.py"
Cohesion: 0.11
Nodes (6): axe_check(), reseed(), run(), step(), Verificación de la auditoría (1067 pruebas, e2e, responsive, npm audit), Meta WCAG 2.1 AA

### Community 31 - "index.ts"
Cohesion: 0.18
Nodes (12): pushOutbox(), retention(), receiveWhatsAppStatus(), outboxPush(), pruneInboundEvents(), config, prisma, remindersTimer (+4 more)

### Community 32 - "routes/store.ts"
Cohesion: 0.20
Nodes (17): storeFileName(), idParam(), registerStoreRoutes(), text(), withLow(), demoStore(), changeStock(), countLowStock() (+9 more)

### Community 57 - "vitest.config.ts"
Cohesion: 0.20
Nodes (5): ok(), databaseUrl, ALLOWED, bad, lock

### Community 6 - "app/layout.tsx"
Cohesion: 0.33
Nodes (3): metadata, sora, viewport

### Community 70 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), isHttps(), proxy(), config

### Community 16 - "README de Cetronik"
Cohesion: 0.08
Nodes (25): docs/e2e-check.py (recorrido en navegador), docs/responsive-check.py (12 tamaños de pantalla), R17 Backups sin cifrar o que no restauran, Revisión automática (CI, .github/workflows/ci.yml), CI completo (check resumen), Lista de precios (módulo Precios), Pruebas (npm test, ~800 pruebas), Cómo se protege el servidor (+17 more)

### Community 17 - "THREAT_MODEL.md (modelo de amenazas)"
Cohesion: 0.07
Nodes (26): answerQuote guard (quoteId, fromPhone, tenantId), Dependabot, Organización GitHub clapi-labs, gitleaks en CI, npm audit en CI, Paso a prisma ≥ 7.10.1 (#31), SESSION_SECRET (32+ caracteres), Activos protegidos (+18 more)

### Community 18 - "DEPLOY.md (despliegue a producción #18)"
Cohesion: 0.10
Nodes (32): api service, caddy service (80/443, HTTPS automático), db service (postgres:16 con TLS), Red interna 172.28.0.0/24, migrate service, TRUST_PROXY, web service, Entorno de pruebas (cetronik-pruebas) (+24 more)

### Community 27 - "backup.sh"
Cohesion: 0.13
Nodes (15): BACKUP_SYNC_CMD (copia fuera del servidor), Job backups del CI, Clave de cifrado de respaldos (AES-256), Recuperación real (se perdió la base), Prueba de restauración semanal, alert(), on_error(), prune() (+7 more)

### Community 30 - "SECURITY_CONTROLS.md (secretos, accesos e infraestructura)"
Cohesion: 0.10
Nodes (8): pruneInboundEvents (30 días, cada 6 horas), registerWebhooks, .env.prod, Primer despliegue (8 pasos), Registro del webhook de WhatsApp en Meta, Puntos de entrada (portal, webhook WhatsApp, trabajos programados, infraestructura), R13 Mensajes de webhook repetidos o reenviados, R14 Datos sin validar desde webhooks

### Community 36 - "ARCHITECTURE.md"
Cohesion: 0.11
Nodes (19): Subir/bajar porcentaje de la lista (POST /price-list/adjust), Botón ✕ para borrar texto con confirmación (Clearable), OWNER_WRITES (solo el dueño escribe), PriceItem (modelo), R12 Cambios de dinero o estado sin autor, Usuarios y roles (Cuenta → Usuarios), Lista de precios (PriceItem, /price-list), Usuarios y roles (Dueño, DEV; auth/roles.ts) (+11 more)

### Community 4 - "FOTOS.md (fotos en Postgres #22)"
Cohesion: 0.32
Nodes (5): shrinkIfLarge / makeThumb (máx. 1 600 px, miniaturas), Estimación de crecimiento (~2,2 GB/año), Cómo medirlo (consulta de peso de fotos), R16 Fotos de recepción expuestas, FOTOS.md (fotos en Postgres #22)

### Community 50 - "Almacén: inventario y venta de productos"
Cohesion: 0.10
Nodes (21): GET /store/products/:id/barcode.svg, apps/api/src/domain/barcode.ts (codificador sin librerías), Migración 20261209000000_store, API /store/*, store.test.ts (es una contabilidad aparte), Tabla Product, Tabla ProductSale, Tabla ProductSaleItem (+13 more)

### Community 54 - "PRIVACIDAD.md (Ley 1581)"
Cohesion: 0.13
Nodes (14): anonymizeCustomer, exportCustomerData, runRetention (al arrancar y cada 6 horas), Aviso de privacidad (cartel en el local), Customer.consentAt / consentVersion / consentChannel, Derechos del titular (art. 8), Encargados del tratamiento (Meta, proveedor del servidor, CLAPI SOLUTIONS), Guion verbal en el local (+6 more)

### Community 60 - "Chats = WhatsApp del negocio"
Cohesion: 0.22
Nodes (6): Chats = WhatsApp del negocio, Contrato para construir el envío (#3-#5, externalId), Message / MessageMedia (tope 16 MB), Ubicación del local (mensaje location), R2 Aprobaciones o rechazos falsos por WhatsApp, Chats (/conversaciones)

### Community 61 - "MONITOREO.md (monitoreo y alertas #23)"
Cohesion: 0.32
Nodes (7): BACKUP_PING_URL (healthchecks), Vigilante de la API (cada minuto), Monitor externo de /api/health, GET /health (SELECT 1, 503 si falla), Rotación de logs de Docker (daemon.json), R20 Logs con datos personales, MONITOREO.md (monitoreo y alertas #23)

### Community 8 - "Flujo y arquitectura de Cetronik"
Cohesion: 0.06
Nodes (42): Abono, Almacén: venta de productos, API (Fastify), Celulares de cualquier país (normalizePhone, E.164), Código de orden A-00…Z-99, Costos del equipo (repuestos internos), apps/api/src/domain: reglas de negocio puras, Flujo de etapas (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED) (+34 more)

### Community 1 - "20261202204334_init/migration.sql"
Cohesion: 0.19
Nodes (16): "Customer", Customer_tenantId_phone_fullName_key, Customer_tenantId_phone_idx, "Expense", Expense_tenantId_spentAt_idx, "Order", Order_tenantId_code_idx, Order_tenantId_status_idx (+8 more)

### Community 103 - ""Attachment""
Cohesion: 0.40
Nodes (4): "Attachment", Attachment_orderId_createdAt_idx, Attachment_orderId_sha256_key, Attachment_groupId_idx

### Community 105 - ""Reminder""
Cohesion: 0.40
Nodes (4): "Reminder", Reminder_dueAt_sentAt_cancelledAt_idx, Reminder_orderId_kind_idx, Reminder_messageId_key

### Community 107 - ""PriceItem""
Cohesion: 0.83
Nodes (3): "PriceItem", PriceItem_tenantId_device_service_key, PriceItem_tenantId_sortOrder_idx

### Community 22 - "package.json"
Cohesion: 0.08
Nodes (26): devDependencies, axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next (+18 more)

### Community 26 - "web/package.json"
Cohesion: 0.08
Nodes (23): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+15 more)

### Community 35 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 48 - "api/package.json"
Cohesion: 0.05
Nodes (40): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, pg-boss, @prisma/client, sharp, web-push (+32 more)

### Community 52 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+3 more)

### Community 62 - "Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)"
Cohesion: 0.18
Nodes (11): 0. Resumen en cinco líneas, 1. Estado de cada pieza, 2. Cómo funciona el CD (para entenderlo, no para rehacerlo), 3. Qué hacer, en orden, 4. Cómo verificar el servidor, 5. WhatsApp: qué existe y qué falta, 6. Lo que NO debes hacer, 7. Mapa rápido (+3 more)

### Community 63 - "20261209000000_store/migration.sql"
Cohesion: 0.29
Nodes (13): "Product", Product_tenantId_active_name_idx, Product_tenantId_code_key, "ProductSale", ProductSale_tenantId_number_key, ProductSale_tenantId_soldAt_idx, "ProductSaleItem", ProductSaleItem_productId_idx (+5 more)

### Community 66 - ""Message""
Cohesion: 0.26
Nodes (11): "Message", "Conversation", Conversation_tenantId_lastMessageAt_idx, Conversation_tenantId_phone_key, Message_conversationId_createdAt_idx, Message_status_scheduledAt_idx, Message_externalId_idx, Message_mediaRef_idx (+3 more)

### Community 68 - ""UserSession""
Cohesion: 0.36
Nodes (6): "UserSession", UserSession_userId_revokedAt_idx, "PushSubscription", PushSubscription_endpoint_key, PushSubscription_sessionId_idx, "Setting"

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

### Community 65 - "Cetronik Brand Identity"
Cohesion: 0.29
Nodes (8): Cetronik Brand Identity, Clapi Portal Brand, Cetronik Logo (brand/cetronik.png), Apple Touch Icon, PWA Icon 192px, PWA Icon 512px, PWA Maskable Icon 512px, Clapi Logotype (logotipo-clapi.svg)

## Ambiguous Edges - Review These
- `Modelo de amenazas` → `Usuarios y roles (Dueño, DEV; auth/roles.ts)`  [AMBIGUOUS]
  docs/THREAT_MODEL.md · relation: conceptually_related_to
- `Por enviar: outbox manual con enlaces wa.me` → `Worker de envío por WhatsApp pendiente (al 23/12)`  [AMBIGUOUS]
  docs/ops/TRASPASO-CD.md · relation: conceptually_related_to
- `Cetronik Brand Identity` → `Clapi Portal Brand`  [AMBIGUOUS]
  apps/web/src/assets/logotipo-clapi.svg · relation: conceptually_related_to

## Knowledge Gaps
- **419 isolated node(s):** `Point`, `ReminderItem`, `ReminderNeed`, `ReminderState`, `ReminderView` (+414 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 546 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `Modelo de amenazas` and `Usuarios y roles (Dueño, DEV; auth/roles.ts)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **What is the exact relationship between `Por enviar: outbox manual con enlaces wa.me` and `Worker de envío por WhatsApp pendiente (al 23/12)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **What is the exact relationship between `Cetronik Brand Identity` and `Clapi Portal Brand`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **Why does `device()` connect `orders.ts` to `money`?**
  _High betweenness centrality (0.318) - this node is a cross-community bridge._
- **Why does `apply()` connect `money` to `orders.ts`, `api`?**
  _High betweenness centrality (0.317) - this node is a cross-community bridge._
- **Why does `api()` connect `api` to `money`, `conversaciones/page.tsx`, `lib/push.ts`, `Spinner`, `equipos/[id]/page.tsx`, `lib/push.ts`, `NuevoEquipoPage()`, `types.ts`?**
  _High betweenness centrality (0.299) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `buildApp()` (e.g. with `.retryAfter()` and `.fail()`) actually correct?**
  _`buildApp()` has 4 INFERRED edges - model-reasoned connections that need verification._
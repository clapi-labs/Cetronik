# Graph Report - Cetronik  (2026-12-21)

## Corpus Check
- 0 files · ~155,403 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1514 nodes · 3726 edges · 88 communities (64 shown, 24 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 94 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Horario y códigos de orden
- Migración inicial del esquema
- Arquitectura y lista de precios
- Pruebas, auditoría y accesibilidad
- Núcleo de la API
- Almacén: vender
- Ubicación del local y datos demo
- Chats del portal
- Equipos (lista y detalle)
- Lista de precios (dominio y pruebas)
- Contraseñas
- Cuenta y sesiones (portal)
- Rutas del Almacén
- Cierre, productos y usuarios (portal)
- Pruebas de regresión
- Servicio de órdenes
- Roles y permisos
- Layout y menú del portal
- Códigos de barras
- Imágenes y archivos
- Fotos, respaldos y retención
- Lint y paquete raíz
- Errores, rangos y costos
- Documentación del Almacén
- Pruebas de fotos
- Registro de equipo, ✕ y compositor
- Generador de PDF
- Infraestructura y secretos
- Modelo de amenazas
- Mensajes entrantes (pruebas)
- Configuración TS del portal
- Informe de auditoría
- Webhook de WhatsApp
- Arranque de la API
- Vigilante de la base
- Contabilidad (portal)
- Stack de producción (Docker)
- Bloqueo por intentos de login
- Recordatorios (portal)
- Mensajes entrantes
- Configuración TS de la API
- Formulario de registro
- Página de lista de precios
- Respaldos (documentación)
- Paquete de la API
- Configuración segura
- Reportes y tablero
- Exportar a Excel
- Scripts de la API
- Notas de voz (WebM a OGG)
- Paquete del portal
- Dependencias de la API
- Marca e íconos
- Dependencias de desarrollo de la API
- Script de respaldo
- Reglas del inventario
- Migración de la lista de precios
- Fotos del aviso de recibido
- Dependencias del portal
- Dependencias de desarrollo del portal
- Scripts del portal
- Proxy y CSP
- Migración de eventos entrantes
- Build de la API
- Logs sin datos personales
- Migración de sesiones del bot (histórica)
- Migración de pendientes del bot (histórica)
- Migración de intentos de login
- Quién vende: usuario propio y rol operador/dueño

## God Nodes (most connected - your core abstractions)
1. `api()` - 57 edges
2. `@prisma/client` - 48 edges
3. `buildApp()` - 42 edges
4. `DomainError` - 39 edges
5. `money()` - 33 edges
6. `NotFoundError` - 32 edges
7. `createOrder()` - 31 edges
8. `react` - 30 edges
9. `formText()` - 28 edges
10. `EquipoPage()` - 27 edges

## Surprising Connections (you probably didn't know these)
- `registerStoreRoutes()` --implements--> `Almacén (venta de productos de mostrador)`  [INFERRED]
  apps/api/src/routes/store.ts → docs/ALMACEN.md
- `shrinkIfLarge()` --conceptually_related_to--> `Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos)`  [INFERRED]
  apps/api/src/services/images.ts → AUDIT_REPORT.md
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

## Communities (88 total, 24 thin omitted)

### Community 0 - "Horario y códigos de orden"
Cohesion: 0.05
Nodes (75): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+67 more)

### Community 1 - "Migración inicial del esquema"
Cohesion: 0.05
Nodes (57): "Attachment", "Customer", Customer_tenantId_phone_fullName_key, Customer_tenantId_phone_idx, "Expense", Expense_tenantId_spentAt_idx, "Message", "Order" (+49 more)

### Community 2 - "Arquitectura y lista de precios"
Cohesion: 0.05
Nodes (48): Abono, Subir/bajar porcentaje de la lista (POST /price-list/adjust), Almacén: venta de productos, API (Fastify), Chats = WhatsApp del negocio, Código de orden A-00…Z-99, Contrato para construir el envío (#3-#5, externalId), Costos del equipo (repuestos internos) (+40 more)

### Community 3 - "Pruebas, auditoría y accesibilidad"
Cohesion: 0.05
Nodes (29): databaseUrl, Verificación de la auditoría (1067 pruebas, e2e, responsive, npm audit), Meta WCAG 2.1 AA, axe_check(), reseed(), run(), step(), Dependabot GitHub Actions semanal (+21 more)

### Community 4 - "Núcleo de la API"
Cohesion: 0.06
Nodes (41): EVENTS, fastify, FastifyRequest, SAFE_METHODS, customer, prisma, SECRET, suffix (+33 more)

### Community 5 - "Almacén: vender"
Cohesion: 0.09
Nodes (41): Done, Flash, Line, METHODS, PriceEdit(), Receipt(), VenderPage(), charge() (+33 more)

### Community 6 - "Ubicación del local y datos demo"
Cohesion: 0.07
Nodes (32): Place, SHOP_LOCATION, demoData(), demoStore(), prisma, wantsDemo, ChatLookup, ConversationListItem (+24 more)

### Community 7 - "Chats del portal"
Cohesion: 0.08
Nodes (37): Action, Chats(), act(), react(), ConversacionesPage(), dayLabel(), initials(), inTab() (+29 more)

### Community 8 - "Equipos (lista y detalle)"
Cohesion: 0.10
Nodes (38): QUOTE_STATUS, EquiposPage(), Filter, nowText(), usePagedOrders(), OrderCosts(), add(), run() (+30 more)

### Community 9 - "Lista de precios (dominio y pruebas)"
Cohesion: 0.08
Nodes (36): DEFAULT_PRICE_LIST, PriceSeed, Item, login(), newTenant(), prisma, suffix, adjustBody (+28 more)

### Community 10 - "Contraseñas"
Cohesion: 0.09
Nodes (27): hashPassword(), MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, scrypt, verifyPassword(), login(), prisma, RANGE (+19 more)

### Community 11 - "Cuenta y sesiones (portal)"
Cohesion: 0.13
Nodes (32): CuentaPage(), changePassword(), closeSession(), logoutAll(), DeviceSession, rawText(), UsuariosPage(), add() (+24 more)

### Community 12 - "Rutas del Almacén"
Cohesion: 0.13
Nodes (30): normalizeProductCode(), buildStoreExport(), storeFileName(), idParam(), money, productBody, registerStoreRoutes(), text() (+22 more)

### Community 13 - "Cierre, productos y usuarios (portal)"
Cohesion: 0.13
Nodes (24): CierrePage(), KIND_LABEL, ROLE_HELP, ROLES, CATEGORIES, GROUPS, RecordatoriosPage(), dayGroup() (+16 more)

### Community 14 - "Pruebas de regresión"
Cohesion: 0.09
Nodes (24): ana, device, FAR, luis, prisma, suffix, changeStatus(), anonymizeCustomer() (+16 more)

### Community 15 - "Servicio de órdenes"
Cohesion: 0.13
Nodes (27): queueCustomerNotice(), cancelReminders(), ChangeStatusOptions, clean(), CreateOrderInput, FIELD_LABEL, getOrThrow(), lockOrder() (+19 more)

### Community 16 - "Roles y permisos"
Cohesion: 0.12
Nodes (26): passwordProblem(), forbiddenReason(), OWNER_ONLY, OWNER_WRITES, ROLE_LABEL, ROLES, SAFE_METHODS, revokeOtherSessions() (+18 more)

### Community 17 - "Layout y menú del portal"
Cohesion: 0.10
Nodes (18): AppLayout(), metadata, sora, viewport, AppShell(), ClientLogo(), ClientMenu(), isActive() (+10 more)

### Community 18 - "Códigos de barras"
Cohesion: 0.12
Nodes (27): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+19 more)

### Community 19 - "Imágenes y archivos"
Cohesion: 0.12
Nodes (25): MAX_MEDIA_ATTEMPTS, detectImage(), ImageMime, MAX_STORED_SIDE, shrinkIfLarge(), THUMB_SIDE, toJpeg(), AgentFile (+17 more)

### Community 20 - "Fotos, respaldos y retención"
Cohesion: 0.09
Nodes (20): FOTOS.md (fotos en Postgres #22), Estimación de crecimiento (~2,2 GB/año), Cómo medirlo (consulta de peso de fotos), shrinkIfLarge / makeThumb (máx. 1 600 px, miniaturas), PRIVACIDAD.md (Ley 1581), anonymizeCustomer, Aviso de privacidad (cartel en el local), Customer.consentAt / consentVersion / consentChannel (+12 more)

### Community 21 - "Lint y paquete raíz"
Cohesion: 0.08
Nodes (26): devDependencies, axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next (+18 more)

### Community 22 - "Errores, rangos y costos"
Cohesion: 0.14
Nodes (24): DomainError, NotFoundError, day, parseRange(), addCost(), COST_CATEGORY, CostItem, listCosts() (+16 more)

### Community 23 - "Documentación del Almacén"
Cohesion: 0.10
Nodes (21): Almacén: inventario y venta de productos, GET /store/products/:id/barcode.svg, apps/api/src/domain/barcode.ts (codificador sin librerías), Cierre del mes (Excel y PDF), Códigos de barras (EAN-13, UPC-A, EAN-8, Code 128), Consecutivo de ventas sin huecos (V-0001), EAN-13 interno con prefijo 2, Lector USB/Bluetooth y cámara (BarcodeDetector) (+13 more)

### Community 24 - "Pruebas de fotos"
Cohesion: 0.14
Nodes (19): buildApp(), tooManyAttempts(), login(), prisma, suffix, tenant(), makeThumb(), stripMetadata() (+11 more)

### Community 25 - "Registro de equipo, ✕ y compositor"
Cohesion: 0.14
Nodes (19): COUNTRIES, FALLBACK_DEVICES, FAULTS, Draft, EMOJIS, VOICE_TYPES, Clearable(), ClearX() (+11 more)

### Community 26 - "Generador de PDF"
Cohesion: 0.19
Nodes (15): Doc, LINE, MARGIN, PAGE_W, pdfText(), pesos(), reportToPdf(), trunc() (+7 more)

### Community 27 - "Infraestructura y secretos"
Cohesion: 0.11
Nodes (16): Postgres de desarrollo en 127.0.0.1:5432, Clave de cifrado de respaldos (AES-256), .env.prod, Primer despliegue (8 pasos), Registro del webhook de WhatsApp en Meta, SECURITY_CONTROLS.md (secretos, accesos e infraestructura), Dependabot, Organización GitHub clapi-labs (+8 more)

### Community 28 - "Modelo de amenazas"
Cohesion: 0.11
Nodes (16): THREAT_MODEL.md (modelo de amenazas), Activos protegidos, Puntos de entrada (portal, webhook WhatsApp, trabajos programados, infraestructura), R11 Phishing a clientes desde el portal, R12 Cambios de dinero o estado sin autor, R13 Mensajes de webhook repetidos o reenviados, R14 Datos sin validar desde webhooks, R17 Backups sin cifrar o que no restauran (+8 more)

### Community 29 - "Mensajes entrantes (pruebas)"
Cohesion: 0.10
Nodes (13): files, media, PDF, prisma, send(), suffix, WEBM, QuoteAnswerRejected (+5 more)

### Community 30 - "Configuración TS del portal"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 31 - "Informe de auditoría"
Cohesion: 0.11
Nodes (12): AUDIT_REPORT.md (Informe de auditoría 2026-12-10), Aviso retenido vuelve a la cola al corregir el celular, «Cambiar contraseña» aplica el mismo bloqueo por intentos (429), Pendiente: fallo único sin causa en export.test.ts, Pendiente: 4 vulnerabilidades altas en la CLI de Prisma (se corrigen con Prisma 7, #31), Pendiente: el envío por WhatsApp debe tomar solo mensajes QUEUED, Ganancia por venta visible solo para el dueño, Seguridad revisada (sesiones, roles, CSRF, CSP, webhooks, aislamiento) (+4 more)

### Community 32 - "Webhook de WhatsApp"
Cohesion: 0.21
Nodes (13): clean(), firstTime(), forget(), mediaOf(), RATE, registerWebhooks(), waMedia, waMessage (+5 more)

### Community 33 - "Arranque de la API"
Cohesion: 0.14
Nodes (12): config, prisma, remindersTimer, retention(), retentionTimer, watchdog, watchdogTimer, webhookConfig (+4 more)

### Community 34 - "Vigilante de la base"
Cohesion: 0.19
Nodes (11): dbIsUp(), Watchdog, brokenDb, hangingDb, prisma, BACKUP_PING_URL (healthchecks), MONITOREO.md (monitoreo y alertas #23), Vigilante de la API (cada minuto) (+3 more)

### Community 35 - "Contabilidad (portal)"
Cohesion: 0.27
Nodes (12): ContabilidadPage(), DailyChart(), dayLabel(), niceCeil(), Point, usePeriod(), addDays(), moneyShort() (+4 more)

### Community 36 - "Stack de producción (Docker)"
Cohesion: 0.22
Nodes (14): api service, caddy service (80/443, HTTPS automático), db service (postgres:16 con TLS), Red interna 172.28.0.0/24, migrate service, TRUST_PROXY, web service, Recuperación real (se perdió la base) (+6 more)

### Community 37 - "Bloqueo por intentos de login"
Cohesion: 0.20
Nodes (6): FREE_ATTEMPTS, lockFor(), LoginThrottle, MAX_LOCK_MS, prisma, suffix

### Community 38 - "Recordatorios (portal)"
Cohesion: 0.21
Nodes (13): bogotaDay(), KIND, MSG_STATUS, NEED, ReminderCard(), act(), statusLine(), timeOnly() (+5 more)

### Community 39 - "Mensajes entrantes"
Cohesion: 0.19
Nodes (10): MessageKind, contentOf(), NEXT_STATUS, receiveWhatsApp(), receiveWhatsAppStatus(), cleanFileName(), WhatsAppInbound, WhatsAppStatus (+2 more)

### Community 40 - "Configuración TS de la API"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+3 more)

### Community 41 - "Formulario de registro"
Cohesion: 0.24
Nodes (10): More(), NuevoEquipoPage(), applyList(), chooseDevice(), chooseReview(), phoneToSend(), problem(), submit() (+2 more)

### Community 42 - "Página de lista de precios"
Cohesion: 0.24
Nodes (8): adjusted(), AdjustPrices(), depositLabel(), Editing, EditPrice(), PreciosPage(), when(), PriceItem

### Community 43 - "Respaldos (documentación)"
Cohesion: 0.24
Nodes (8): BACKUPS.md (respaldos #17), Job backups del CI, Prueba de restauración semanal, alert(), on_error(), restore-test.sh script, summary(), with_db()

### Community 44 - "Paquete de la API"
Cohesion: 0.18
Nodes (10): name, private, type, version, @fastify/cookie, @fastify/rate-limit, pg-boss, prisma (+2 more)

### Community 45 - "Configuración segura"
Cohesion: 0.24
Nodes (7): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET, zod

### Community 46 - "Reportes y tablero"
Cohesion: 0.40
Nodes (8): buildReport(), Report, reportFileName(), bogotaDay(), Dashboard, DashboardRange, getDashboard(), startOfBogotaDay()

### Community 47 - "Exportar a Excel"
Cohesion: 0.29
Nodes (8): summaryRows(), Cell, col(), esc(), reportToXlsx(), Sheet, sheetXml(), workbook()

### Community 48 - "Scripts de la API"
Cohesion: 0.20
Nodes (10): scripts, build, coverage, db:generate, db:migrate, dev, seed, start (+2 more)

### Community 49 - "Notas de voz (WebM a OGG)"
Cohesion: 0.29
Nodes (9): CRC, EBML, MASTERS, page(), readWebm(), samplesOf(), vint(), webmToOgg() (+1 more)

### Community 50 - "Paquete del portal"
Cohesion: 0.22
Nodes (8): @types/node, typescript, name, private, version, react-dom, @types/react, @types/react-dom

### Community 51 - "Dependencias de la API"
Cohesion: 0.25
Nodes (8): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, pg-boss, @prisma/client, sharp, zod

### Community 52 - "Marca e íconos"
Cohesion: 0.29
Nodes (8): Cetronik Brand Identity, Cetronik Logo (brand/cetronik.png), Apple Touch Icon, PWA Icon 192px, PWA Icon 512px, PWA Maskable Icon 512px, Clapi Portal Brand, Clapi Logotype (logotipo-clapi.svg)

### Community 53 - "Dependencias de desarrollo de la API"
Cohesion: 0.29
Nodes (7): devDependencies, prisma, tsx, @types/node, typescript, vitest, @vitest/coverage-v8

### Community 54 - "Script de respaldo"
Cohesion: 0.43
Nodes (5): BACKUP_SYNC_CMD (copia fuera del servidor), alert(), on_error(), prune(), backup.sh script

### Community 55 - "Reglas del inventario"
Cohesion: 0.33
Nodes (3): Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Aislamiento por tenantId entre negocios

### Community 56 - "Migración de la lista de precios"
Cohesion: 0.60
Nodes (3): "PriceItem", PriceItem_tenantId_device_service_key, PriceItem_tenantId_sortOrder_idx

### Community 57 - "Fotos del aviso de recibido"
Cohesion: 0.60
Nodes (4): isReadable(), joinPhotos(), RECEPTION, syncReceptionPhotos()

### Community 58 - "Dependencias del portal"
Cohesion: 0.40
Nodes (5): dependencies, lucide-react, next, react, react-dom

### Community 59 - "Dependencias de desarrollo del portal"
Cohesion: 0.40
Nodes (5): devDependencies, @types/node, @types/react, @types/react-dom, typescript

### Community 60 - "Scripts del portal"
Cohesion: 0.40
Nodes (5): scripts, build, dev, start, typecheck

### Community 61 - "Proxy y CSP"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 62 - "Migración de eventos entrantes"
Cohesion: 0.83
Nodes (3): "InboundEvent", InboundEvent_channel_externalId_key, InboundEvent_receivedAt_idx

### Community 63 - "Build de la API"
Cohesion: 0.50
Nodes (3): exclude, extends, ./tsconfig.json

## Ambiguous Edges - Review These
- `Cetronik Brand Identity` → `Clapi Portal Brand`  [AMBIGUOUS]
  apps/web/src/assets/logotipo-clapi.svg · relation: conceptually_related_to

## Knowledge Gaps
- **371 isolated node(s):** `PickupReminderKind`, `ReminderItem`, `ReminderNeed`, `ReminderState`, `ReminderView` (+366 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 495 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **24 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `Cetronik Brand Identity` and `Clapi Portal Brand`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **Why does `@prisma/client` connect `Roles y permisos` to `Horario y códigos de orden`, `Núcleo de la API`, `Ubicación del local y datos demo`, `Lista de precios (dominio y pruebas)`, `Contraseñas`, `Rutas del Almacén`, `Pruebas de regresión`, `Servicio de órdenes`, `Códigos de barras`, `Imágenes y archivos`, `Errores, rangos y costos`, `Pruebas de fotos`, `Generador de PDF`, `Mensajes entrantes (pruebas)`, `Webhook de WhatsApp`, `Arranque de la API`, `Vigilante de la base`, `Bloqueo por intentos de login`, `Mensajes entrantes`, `Paquete de la API`, `Reportes y tablero`, `Fotos del aviso de recibido`?**
  _High betweenness centrality (0.177) - this node is a cross-community bridge._
- **Why does `@types/node` connect `Paquete del portal` to `Paquete de la API`?**
  _High betweenness centrality (0.103) - this node is a cross-community bridge._
- **Why does `typescript` connect `Paquete del portal` to `Paquete de la API`?**
  _High betweenness centrality (0.103) - this node is a cross-community bridge._
- **What connects `PickupReminderKind`, `ReminderItem`, `ReminderNeed` to the rest of the system?**
  _371 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Horario y códigos de orden` be split into smaller, more focused modules?**
  _Cohesion score 0.052349336057201226 - nodes in this community are weakly interconnected._
- **Should `Migración inicial del esquema` be split into smaller, more focused modules?**
  _Cohesion score 0.05443371378402107 - nodes in this community are weakly interconnected._
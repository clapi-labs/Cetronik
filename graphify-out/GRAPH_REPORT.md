# Graph Report - Cetronik  (2026-12-23)

## Corpus Check
- 182 files · ~163,946 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 7, .toml 2, .example 1)

## Summary
- 1571 nodes · 3959 edges · 89 communities (70 shown, 19 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 108 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e8295c50`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- 20261202204334_init/migration.sql
- e2e-check.py
- DomainError
- (app)/page.tsx
- regressions.test.ts
- rules.exhaustive.test.ts
- services/reminders.ts
- NotFoundError
- format.ts
- orders.ts
- receptionPhotos.ts
- conversaciones/page.tsx
- conversations.ts
- api
- routes/priceList.ts
- routes.ts
- package.json
- types.ts
- store.test.ts
- barcode.ts
- index.ts
- AppShell.tsx
- storeReport.ts
- messageMedia.ts
- THREAT_MODEL.md (modelo de amenazas)
- telegram-migration-test.sh
- buildApp
- PRIVACIDAD.md (Ley 1581)
- compilerOptions
- equipos/[id]/page.tsx
- app.ts
- money
- AUDIT_REPORT.md (Informe de auditoría 2026-12-10)
- ARCHITECTURE.md
- xlsx.ts
- Almacén: inventario y venta de productos
- Almacén (venta de productos de mostrador)
- hashPassword
- outbound.test.ts
- inbound.test.ts
- README.md
- Primer despliegue (8 pasos)
- FOTOS.md (fotos en Postgres #22)
- @prisma/client
- DEPLOY.md (despliegue a producción #18)
- SECURITY_CONTROLS.md (secretos, accesos e infraestructura)
- api.ts
- templates.ts
- compilerOptions
- sessions.ts
- api/package.json
- src/config.ts
- loginThrottle.test.ts
- watchdog.test.ts
- backup.sh
- voice.ts
- Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)
- MONITOREO.md (monitoreo y alertas #23)
- web/package.json
- Cetronik Brand Identity
- Chats = WhatsApp del negocio
- Flujo de etapas (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED)
- BACKUPS.md (respaldos #17)
- API (Fastify)
- Despliegue continuo (CD)
- cetronik-deploy.sh
- Panel contable
- setup-cd.sh
- proxy.ts
- 20261203030000_inbound_events/migration.sql
- tsconfig.build.json
- 20261203050000_bot_sessions/migration.sql
- 20261203060000_bot_pending/migration.sql
- 20261208000000_login_attempts/migration.sql
- Quién vende: usuario propio y rol operador/dueño

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 86 edges
2. `api()` - 70 edges
3. `DomainError` - 56 edges
4. `@prisma/client` - 50 edges
5. `NotFoundError` - 50 edges
6. `createOrder()` - 41 edges
7. `money()` - 38 edges
8. `hashPassword()` - 32 edges
9. `react` - 30 edges
10. `Spinner()` - 28 edges

## Surprising Connections (you probably didn't know these)
- `2. Cómo funciona el CD (para entenderlo, no para rehacerlo)` --references--> `api()`  [INFERRED]
  docs/ops/TRASPASO-CD.md → apps/web/src/lib/api.ts
- `internalEan13()` --implements--> `EAN-13 interno con prefijo 2 (rango GS1 de tienda)`  [INFERRED]
  apps/api/src/domain/barcode.ts → docs/ALMACEN.md
- `registerStoreRoutes()` --implements--> `Almacén (venta de productos de mostrador)`  [INFERRED]
  apps/api/src/routes/store.ts → docs/ALMACEN.md
- `shrinkIfLarge()` --conceptually_related_to--> `Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos)`  [INFERRED]
  apps/api/src/services/images.ts → AUDIT_REPORT.md
- `5. WhatsApp: qué existe y qué falta` --references--> `api()`  [INFERRED]
  docs/ops/TRASPASO-CD.md → apps/web/src/lib/api.ts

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

## Communities (89 total, 19 thin omitted)

### Community 0 - "20261202204334_init/migration.sql"
Cohesion: 0.05
Nodes (60): "Attachment", "Customer", Customer_tenantId_phone_fullName_key, Customer_tenantId_phone_idx, "Expense", Expense_tenantId_spentAt_idx, "Message", "Order" (+52 more)

### Community 1 - "e2e-check.py"
Cohesion: 0.05
Nodes (29): databaseUrl, Verificación de la auditoría (1067 pruebas, e2e, responsive, npm audit), Meta WCAG 2.1 AA, axe_check(), reseed(), run(), step(), Dependabot GitHub Actions semanal (+21 more)

### Community 2 - "DomainError"
Cohesion: 0.11
Nodes (40): DomainError, seed(), login(), prisma, suffix, tenant(), demoData(), prisma (+32 more)

### Community 3 - "(app)/page.tsx"
Cohesion: 0.10
Nodes (31): EquipoPage(), saveEdit(), saveNeededBy(), EquiposPage(), Filter, nowText(), usePagedOrders(), Photos() (+23 more)

### Community 4 - "regressions.test.ts"
Cohesion: 0.10
Nodes (22): ana, device, FAR, luis, order(), prisma, suffix, anonymizeCustomer() (+14 more)

### Community 5 - "rules.exhaustive.test.ts"
Cohesion: 0.15
Nodes (18): formatCode(), nextAvailableCode(), nextCode(), normalizeCode(), parseCode(), allowedTransitions(), canTransition(), isAwaitingPickup() (+10 more)

### Community 6 - "services/reminders.ts"
Cohesion: 0.12
Nodes (23): BuiltMessage, MessageContext, ctxOf(), endOfBogotaDay(), INCLUDE, LABEL, listOrderReminders(), listReminders() (+15 more)

### Community 7 - "NotFoundError"
Cohesion: 0.21
Nodes (19): NotFoundError, buildStoreExport(), storeFileName(), idParam(), money, productBody, registerStoreRoutes(), text() (+11 more)

### Community 8 - "format.ts"
Cohesion: 0.17
Nodes (17): ContabilidadPage(), DailyChart(), dayLabel(), niceCeil(), Point, BADGE, addDays(), cop (+9 more)

### Community 9 - "orders.ts"
Cohesion: 0.16
Nodes (20): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), isActive(), dailyTimes(), PICKUP_DAILY_REMINDERS, PickupReminderKind (+12 more)

### Community 10 - "receptionPhotos.ts"
Cohesion: 0.47
Nodes (5): isReadable(), joinPhotos(), RECEPTION, syncReceptionPhotos(), sharp

### Community 11 - "conversaciones/page.tsx"
Cohesion: 0.07
Nodes (40): Action, Chats(), act(), react(), ConversacionesPage(), dayLabel(), initials(), inTab() (+32 more)

### Community 12 - "conversations.ts"
Cohesion: 0.08
Nodes (26): ORDER_STATUSES, Place, SHOP_LOCATION, ChatLookup, ConversationListItem, Db, getThread(), isEmoji() (+18 more)

### Community 13 - "api"
Cohesion: 0.18
Nodes (24): ProductoPage(), run(), save(), stock(), create(), CuentaPage(), changePassword(), closeSession() (+16 more)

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
Cohesion: 0.12
Nodes (25): GROUPS, bogotaDay(), dayGroup(), KIND, MSG_STATUS, NEED, ReminderCard(), act() (+17 more)

### Community 18 - "store.test.ts"
Cohesion: 0.11
Nodes (29): gs1CheckDigit(), internalEan13(), isValidGs1(), normalizeProductCode(), symbologyOf(), CodeTaken, codeVariants(), createProduct() (+21 more)

### Community 19 - "barcode.ts"
Cohesion: 0.15
Nodes (17): barcodeModules(), barcodeSvg(), C128, CODE128_TABLE, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules() (+9 more)

### Community 20 - "index.ts"
Cohesion: 0.20
Nodes (10): config, prisma, remindersTimer, retention(), retentionTimer, watchdog, watchdogTimer, webhookConfig (+2 more)

### Community 21 - "AppShell.tsx"
Cohesion: 0.13
Nodes (15): AppLayout(), metadata, sora, viewport, AppShell(), ClientLogo(), ClientMenu(), logout() (+7 more)

### Community 22 - "storeReport.ts"
Cohesion: 0.21
Nodes (14): Doc, LINE, MARGIN, PAGE_W, pdfText(), pesos(), reportToPdf(), trunc() (+6 more)

### Community 23 - "messageMedia.ts"
Cohesion: 0.11
Nodes (26): MAX_MEDIA_ATTEMPTS, MessageKind, detectImage(), ImageMime, MAX_STORED_SIDE, shrinkIfLarge(), stripMetadata(), THUMB_SIDE (+18 more)

### Community 24 - "THREAT_MODEL.md (modelo de amenazas)"
Cohesion: 0.10
Nodes (18): THREAT_MODEL.md (modelo de amenazas), Activos protegidos, Puntos de entrada (portal, webhook WhatsApp, trabajos programados, infraestructura), R11 Phishing a clientes desde el portal, R12 Cambios de dinero o estado sin autor, R13 Mensajes de webhook repetidos o reenviados, R14 Datos sin validar desde webhooks, R18 Conservación indefinida de datos personales (+10 more)

### Community 25 - "telegram-migration-test.sh"
Cohesion: 0.36
Nodes (6): CI completo, Guardia: Telegram no vuelve, CI: retiro de Telegram sobre una base con datos, expect(), telegram-migration-test.sh script, sql()

### Community 26 - "buildApp"
Cohesion: 0.10
Nodes (29): buildApp(), tooManyAttempts(), login(), prisma, suffix, tenant(), addCost(), COST_CATEGORY (+21 more)

### Community 27 - "PRIVACIDAD.md (Ley 1581)"
Cohesion: 0.15
Nodes (14): PRIVACIDAD.md (Ley 1581), anonymizeCustomer, Aviso de privacidad (cartel en el local), Customer.consentAt / consentVersion / consentChannel, Derechos del titular (art. 8), Encargados del tratamiento (Meta, proveedor del servidor, CLAPI SOLUTIONS), exportCustomerData, Guion verbal en el local (+6 more)

### Community 28 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 29 - "equipos/[id]/page.tsx"
Cohesion: 0.10
Nodes (37): QUOTE_STATUS, COUNTRIES, FALLBACK_DEVICES, FAULTS, More(), NuevoEquipoPage(), applyList(), chooseDevice() (+29 more)

### Community 30 - "app.ts"
Cohesion: 0.15
Nodes (21): EVENTS, fastify, FastifyRequest, SAFE_METHODS, Session, buildReport(), Report, reportFileName() (+13 more)

### Community 31 - "money"
Cohesion: 0.08
Nodes (54): CierrePage(), Done, Flash, Line, METHODS, PriceEdit(), Receipt(), VenderPage() (+46 more)

### Community 32 - "AUDIT_REPORT.md (Informe de auditoría 2026-12-10)"
Cohesion: 0.14
Nodes (8): AUDIT_REPORT.md (Informe de auditoría 2026-12-10), Aviso retenido vuelve a la cola al corregir el celular, «Cambiar contraseña» aplica el mismo bloqueo por intentos (429), Pendiente: fallo único sin causa en export.test.ts, Pendiente: el envío por WhatsApp debe tomar solo mensajes QUEUED, Ganancia por venta visible solo para el dueño, Seguridad revisada (sesiones, roles, CSRF, CSP, webhooks, aislamiento), WEBHOOKS_SECURITY.md (webhook de WhatsApp)

### Community 33 - "ARCHITECTURE.md"
Cohesion: 0.18
Nodes (16): Subir/bajar porcentaje de la lista (POST /price-list/adjust), Botón ✕ para borrar texto con confirmación (Clearable), Celulares de cualquier país (normalizePhone, E.164), El portal maneja todo el flujo del equipo, Fotos del equipo (Attachment.data, máx. 3), Fotos del equipo en el aviso de recibido, «Hay que revisarlo» (precio pendiente), Lista de precios (módulo Precios, /precios, /price-list) (+8 more)

### Community 34 - "xlsx.ts"
Cohesion: 0.29
Nodes (8): summaryRows(), Cell, col(), esc(), reportToXlsx(), Sheet, sheetXml(), workbook()

### Community 35 - "Almacén: inventario y venta de productos"
Cohesion: 0.10
Nodes (21): Almacén: inventario y venta de productos, GET /store/products/:id/barcode.svg, apps/api/src/domain/barcode.ts (codificador sin librerías), Cierre del mes (Excel y PDF), Códigos de barras (EAN-13, UPC-A, EAN-8, Code 128), Consecutivo de ventas sin huecos (V-0001), EAN-13 interno con prefijo 2, Lector USB/Bluetooth y cámara (BarcodeDetector) (+13 more)

### Community 36 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.20
Nodes (5): Archivo del cierre del Almacén cortado en 1.000 ventas (corregido), Cierre del mes (ventas, costo, ganancia; Excel y PDF), Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Aislamiento por tenantId entre negocios

### Community 37 - "hashPassword"
Cohesion: 0.05
Nodes (47): customer, prisma, SECRET, suffix, today, hashPassword(), MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH (+39 more)

### Community 38 - "outbound.test.ts"
Cohesion: 0.16
Nodes (16): text(), dispatchOutbound(), dispatchReactions(), EXTENSION, freeForm(), MAX_DELAY, OrderData, agent() (+8 more)

### Community 39 - "inbound.test.ts"
Cohesion: 0.13
Nodes (18): isAwaitingQuoteAnswer(), files, media, order(), PDF, prisma, suffix, WEBM (+10 more)

### Community 40 - "README.md"
Cohesion: 0.15
Nodes (11): Almacén: venta de productos, Almacén (/almacen), Revisión automática (CI, .github/workflows/ci.yml), CI completo (check resumen), Correr en local (docker db, migrate, seed, dev), docs/e2e-check.py (recorrido en navegador), Lista de precios (módulo Precios), Marca Cetronik / CLAPI SOLUTIONS (+3 more)

### Community 41 - "Primer despliegue (8 pasos)"
Cohesion: 0.20
Nodes (5): Postgres de desarrollo en 127.0.0.1:5432, .env.prod, Primer despliegue (8 pasos), Registro del webhook de WhatsApp en Meta, R9 API y base expuestas directamente

### Community 42 - "FOTOS.md (fotos en Postgres #22)"
Cohesion: 0.32
Nodes (5): FOTOS.md (fotos en Postgres #22), Estimación de crecimiento (~2,2 GB/año), Cómo medirlo (consulta de peso de fotos), shrinkIfLarge / makeThumb (máx. 1 600 px, miniaturas), R16 Fotos de recepción expuestas

### Community 43 - "@prisma/client"
Cohesion: 0.17
Nodes (19): passwordProblem(), OWNER_ONLY, OWNER_WRITES, ROLE_LABEL, ROLES, SAFE_METHODS, revokeOtherSessions(), registerUserRoutes() (+11 more)

### Community 44 - "DEPLOY.md (despliegue a producción #18)"
Cohesion: 0.16
Nodes (16): api service, caddy service (80/443, HTTPS automático), db service (postgres:16 con TLS), Red interna 172.28.0.0/24, migrate service, TRUST_PROXY, web service, DEPLOY.md (despliegue a producción #18) (+8 more)

### Community 45 - "SECURITY_CONTROLS.md (secretos, accesos e infraestructura)"
Cohesion: 0.20
Nodes (10): Pendiente: 4 vulnerabilidades altas en la CLI de Prisma (se corrigen con Prisma 7, #31), SECURITY_CONTROLS.md (secretos, accesos e infraestructura), Dependabot, Organización GitHub clapi-labs, gitleaks en CI, npm audit en CI, Paso a prisma ≥ 7.10.1 (#31), SESSION_SECRET (32+ caracteres) (+2 more)

### Community 46 - "api.ts"
Cohesion: 0.15
Nodes (12): DeviceSession, ROLE_HELP, ROLES, CATEGORIES, ApiError, request(), ROLE_LABEL, useMe() (+4 more)

### Community 47 - "templates.ts"
Cohesion: 0.27
Nodes (18): cop, deliveredMessage(), device(), firstName(), hello(), money(), pickupDailyMessage(), pickupFinalMessage() (+10 more)

### Community 48 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+3 more)

### Community 49 - "sessions.ts"
Cohesion: 0.17
Nodes (14): deviceLabel(), SESSION_TTL_SECONDS, SessionPayload, expiry(), extendSession(), listSessions(), liveSessionUser(), openSession() (+6 more)

### Community 50 - "api/package.json"
Cohesion: 0.05
Nodes (37): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, pg-boss, @prisma/client, sharp, zod (+29 more)

### Community 51 - "src/config.ts"
Cohesion: 0.36
Nodes (6): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET

### Community 52 - "loginThrottle.test.ts"
Cohesion: 0.20
Nodes (6): FREE_ATTEMPTS, lockFor(), LoginThrottle, MAX_LOCK_MS, prisma, suffix

### Community 53 - "watchdog.test.ts"
Cohesion: 0.29
Nodes (5): dbIsUp(), Watchdog, brokenDb, hangingDb, prisma

### Community 54 - "backup.sh"
Cohesion: 0.36
Nodes (6): BACKUP_SYNC_CMD (copia fuera del servidor), Clave de cifrado de respaldos (AES-256), alert(), on_error(), prune(), backup.sh script

### Community 55 - "voice.ts"
Cohesion: 0.29
Nodes (9): CRC, EBML, MASTERS, page(), readWebm(), samplesOf(), vint(), webmToOgg() (+1 more)

### Community 56 - "Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)"
Cohesion: 0.18
Nodes (10): 0. Resumen en cinco líneas, 1. Estado de cada pieza, 2. Cómo funciona el CD (para entenderlo, no para rehacerlo), 3. Qué hacer, en orden, 4. Cómo verificar el servidor, 6. Lo que NO debes hacer, 7. Mapa rápido, Lo que necesita a la persona dueña de la cuenta (no se puede delegar) (+2 more)

### Community 57 - "MONITOREO.md (monitoreo y alertas #23)"
Cohesion: 0.24
Nodes (7): BACKUP_PING_URL (healthchecks), MONITOREO.md (monitoreo y alertas #23), Vigilante de la API (cada minuto), Monitor externo de /api/health, GET /health (SELECT 1, 503 si falla), Rotación de logs de Docker (daemon.json), R20 Logs con datos personales

### Community 58 - "web/package.json"
Cohesion: 0.08
Nodes (23): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+15 more)

### Community 60 - "Cetronik Brand Identity"
Cohesion: 0.29
Nodes (8): Cetronik Brand Identity, Cetronik Logo (brand/cetronik.png), Apple Touch Icon, PWA Icon 192px, PWA Icon 512px, PWA Maskable Icon 512px, Clapi Portal Brand, Clapi Logotype (logotipo-clapi.svg)

### Community 62 - "Chats = WhatsApp del negocio"
Cohesion: 0.28
Nodes (6): Chats = WhatsApp del negocio, Contrato para construir el envío (#3-#5, externalId), Message / MessageMedia (tope 16 MB), «Por responder» y avisos retenidos, Ubicación del local (mensaje location), Chats (/conversaciones)

### Community 63 - "Flujo de etapas (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED)"
Cohesion: 0.29
Nodes (8): Abono, Fases del proyecto, Flujo de etapas (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED), Horario de avisos (L-V 9:30-18:00, Colombia), Recordatorios automáticos (services/reminders.ts), Recordatorios de retiro y reciclaje, Urgencia (día límite), Recordatorios (/recordatorios)

### Community 64 - "BACKUPS.md (respaldos #17)"
Cohesion: 0.17
Nodes (10): BACKUPS.md (respaldos #17), Job backups del CI, Recuperación real (se perdió la base), Prueba de restauración semanal, R17 Backups sin cifrar o que no restauran, alert(), on_error(), restore-test.sh script (+2 more)

### Community 66 - "API (Fastify)"
Cohesion: 0.33
Nodes (6): API (Fastify), Código de orden A-00…Z-99, apps/api/src/domain: reglas de negocio puras, Cola de trabajos (pg-boss), Portal web (Next.js, PWA), PostgreSQL

### Community 67 - "Despliegue continuo (CD)"
Cohesion: 0.33
Nodes (5): Cómo se protege el servidor, Despliegue continuo (CD), Lo que el CD no hace (y hay que vigilar), Operación, Puesta en marcha (una vez)

### Community 68 - "cetronik-deploy.sh"
Cohesion: 1.00
Nodes (3): compose(), cetronik-deploy.sh script, wait_healthy()

### Community 69 - "Panel contable"
Cohesion: 0.67
Nodes (3): Costos del equipo (repuestos internos), Ganancia por equipo (Contabilidad), Panel contable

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
- **397 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+392 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 515 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `Cetronik Brand Identity` and `Clapi Portal Brand`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **Why does `api()` connect `api` to `(app)/page.tsx`, `inbound.test.ts`, `conversaciones/page.tsx`, `api.ts`, `types.ts`, `AppShell.tsx`, `Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)`, `equipos/[id]/page.tsx`, `money`?**
  _High betweenness centrality (0.257) - this node is a cross-community bridge._
- **Why does `5. WhatsApp: qué existe y qué falta` connect `inbound.test.ts` to `Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)`, `api`?**
  _High betweenness centrality (0.230) - this node is a cross-community bridge._
- **Why does `receiveWhatsApp()` connect `inbound.test.ts` to `DomainError`, `index.ts`, `rules.exhaustive.test.ts`, `messageMedia.ts`?**
  _High betweenness centrality (0.138) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `buildApp()` (e.g. with `.fail()` and `.retryAfter()`) actually correct?**
  _`buildApp()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 2 inferred relationships involving `api()` (e.g. with `2. Cómo funciona el CD (para entenderlo, no para rehacerlo)` and `5. WhatsApp: qué existe y qué falta`) actually correct?**
  _`api()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _397 weakly-connected nodes found - possible documentation gaps or missing edges._
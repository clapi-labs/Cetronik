# Graph Report - Cetronik  (2026-12-23)

## Corpus Check
- 197 files · ~169,231 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 7, .toml 2, .example 1)

## Summary
- 1655 nodes · 4241 edges · 104 communities (81 shown, 23 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 109 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9a83aafc`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- 20261202204334_init/migration.sql
- e2e-check.py
- quotes.ts
- format.ts
- app.ts
- rules.exhaustive.test.ts
- services/reminders.ts
- photos.test.ts
- Spinner
- push.test.ts
- precios/page.tsx
- conversaciones/page.tsx
- regressions.test.ts
- api
- routes/priceList.ts
- routes.ts
- package.json
- types.ts
- services/store.ts
- barcode.ts
- loginThrottle.test.ts
- AppShell.tsx
- storeReport.ts
- messageMedia.ts
- THREAT_MODEL.md (modelo de amenazas)
- telegram-migration-test.sh
- orders.ts
- privacy.ts
- compilerOptions
- equipos/[id]/page.tsx
- lib/push.ts
- money
- AUDIT_REPORT.md (Informe de auditoría 2026-12-10)
- ARCHITECTURE.md
- routes/store.ts
- Almacén: inventario y venta de productos
- Almacén (venta de productos de mostrador)
- sessions.ts
- outbound.test.ts
- inbound.test.ts
- README.md
- Primer despliegue (8 pasos)
- FOTOS.md (fotos en Postgres #22)
- services/users.ts
- DEPLOY.md (despliegue a producción #18)
- SECURITY_CONTROLS.md (secretos, accesos e infraestructura)
- api.ts
- templates.ts
- compilerOptions
- flows.test.ts
- api/package.json
- bogotaDay
- @prisma/client
- webhooks.test.ts
- backup.sh
- hashPassword
- Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)
- MONITOREO.md (monitoreo y alertas #23)
- web/package.json
- index.ts
- Cetronik Brand Identity
- Chats = WhatsApp del negocio
- Flujo de etapas (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED)
- restore-test.sh
- API (Fastify)
- Despliegue continuo (CD)
- cetronik-deploy.sh
- Panel contable
- setup-cd.sh
- Stepper.tsx
- src/config.ts
- proxy.ts
- 20261203030000_inbound_events/migration.sql
- tsconfig.build.json
- 20261203050000_bot_sessions/migration.sql
- 20261203060000_bot_pending/migration.sql
- 20261208000000_login_attempts/migration.sql
- 20261209000000_store/migration.sql
- "Message"
- store.test.ts
- 20261204010000_indexes/migration.sql
- Quién vende: usuario propio y rol operador/dueño
- "UserSession"
- "Attachment"
- "Reminder"
- "PriceItem"

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 92 edges
2. `api()` - 77 edges
3. `@prisma/client` - 56 edges
4. `DomainError` - 56 edges
5. `NotFoundError` - 50 edges
6. `createOrder()` - 41 edges
7. `money()` - 41 edges
8. `hashPassword()` - 36 edges
9. `react` - 32 edges
10. `Spinner()` - 32 edges

## Surprising Connections (you probably didn't know these)
- `shrinkIfLarge()` --conceptually_related_to--> `Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos)`  [INFERRED]
  apps/api/src/services/images.ts → AUDIT_REPORT.md
- `2. Cómo funciona el CD (para entenderlo, no para rehacerlo)` --references--> `api()`  [INFERRED]
  docs/ops/TRASPASO-CD.md → apps/web/src/lib/api.ts
- `registerStoreRoutes()` --implements--> `Almacén (venta de productos de mostrador)`  [INFERRED]
  apps/api/src/routes/store.ts → docs/ALMACEN.md
- `5. WhatsApp: qué existe y qué falta` --references--> `api()`  [INFERRED]
  docs/ops/TRASPASO-CD.md → apps/web/src/lib/api.ts
- `Lista de precios (módulo Precios)` --semantically_similar_to--> `Lista de precios (módulo Precios, /precios, /price-list)`  [INFERRED] [semantically similar]
  README.md → docs/ARCHITECTURE.md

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

## Communities (104 total, 23 thin omitted)

### Community 0 - "20261202204334_init/migration.sql"
Cohesion: 0.19
Nodes (16): "Customer", Customer_tenantId_phone_fullName_key, Customer_tenantId_phone_idx, "Expense", Expense_tenantId_spentAt_idx, "Order", Order_tenantId_code_idx, Order_tenantId_status_idx (+8 more)

### Community 1 - "e2e-check.py"
Cohesion: 0.05
Nodes (29): databaseUrl, Verificación de la auditoría (1067 pruebas, e2e, responsive, npm audit), Meta WCAG 2.1 AA, axe_check(), reseed(), run(), step(), Dependabot GitHub Actions semanal (+21 more)

### Community 2 - "quotes.ts"
Cohesion: 0.12
Nodes (33): isAwaitingQuoteAnswer(), seed(), demoData(), prisma, wantsDemo, queueCustomerNotice(), recordMessage(), sendAgentMessage() (+25 more)

### Community 3 - "format.ts"
Cohesion: 0.12
Nodes (24): EquiposPage(), Filter, nowText(), usePagedOrders(), DailyChart(), dayLabel(), niceCeil(), Point (+16 more)

### Community 4 - "app.ts"
Cohesion: 0.14
Nodes (37): buildApp(), EVENTS, fastify, SAFE_METHODS, tooManyAttempts(), listSessions(), revokeSession(), DomainError (+29 more)

### Community 5 - "rules.exhaustive.test.ts"
Cohesion: 0.11
Nodes (30): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+22 more)

### Community 6 - "services/reminders.ts"
Cohesion: 0.10
Nodes (28): BuiltMessage, MessageContext, login(), prisma, suffix, tenant(), ctxOf(), dispatchDueReminders() (+20 more)

### Community 7 - "photos.test.ts"
Cohesion: 0.10
Nodes (22): login(), prisma, suffix, tenant(), ImageMime, makeThumb(), MAX_STORED_SIDE, shrinkIfLarge() (+14 more)

### Community 8 - "Spinner"
Cohesion: 0.20
Nodes (22): CierrePage(), VentasPage(), voidSale(), ContabilidadPage(), RecordatoriosPage(), Line(), SaludPage(), uptime() (+14 more)

### Community 9 - "push.test.ts"
Cohesion: 0.15
Nodes (23): capture(), device(), prisma, sent, suffix, registerPushRoutes(), allowedEndpoint(), chatUrl() (+15 more)

### Community 10 - "precios/page.tsx"
Cohesion: 0.24
Nodes (11): adjusted(), AdjustPrices(), apply(), depositLabel(), Editing, EditPrice(), remove(), save() (+3 more)

### Community 11 - "conversaciones/page.tsx"
Cohesion: 0.07
Nodes (39): Action, Chats(), act(), react(), ConversacionesPage(), dayLabel(), initials(), inTab() (+31 more)

### Community 12 - "regressions.test.ts"
Cohesion: 0.10
Nodes (20): Place, SHOP_LOCATION, ana, device, FAR, luis, order(), prisma (+12 more)

### Community 13 - "api"
Cohesion: 0.13
Nodes (28): CuentaPage(), changePassword(), closeSession(), logoutAll(), DeviceSession, rawText(), UsuariosPage(), add() (+20 more)

### Community 14 - "routes/priceList.ts"
Cohesion: 0.08
Nodes (36): DEFAULT_PRICE_LIST, PriceSeed, Item, login(), newTenant(), prisma, suffix, adjustBody (+28 more)

### Community 15 - "routes.ts"
Cohesion: 0.21
Nodes (13): clean(), firstTime(), forget(), mediaOf(), RATE, registerWebhooks(), waMedia, waMessage (+5 more)

### Community 16 - "package.json"
Cohesion: 0.08
Nodes (26): devDependencies, axe-core, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next (+18 more)

### Community 17 - "types.ts"
Cohesion: 0.11
Nodes (27): GROUPS, bogotaDay(), dayGroup(), KIND, MSG_STATUS, NEED, ReminderCard(), act() (+19 more)

### Community 18 - "services/store.ts"
Cohesion: 0.16
Nodes (17): normalizeProductCode(), CodeTaken, codeVariants(), createProduct(), findProductByCode(), isUniqueViolation(), PAYMENT_LABEL, PAYMENT_METHODS (+9 more)

### Community 19 - "barcode.ts"
Cohesion: 0.15
Nodes (20): barcodeModules(), barcodeSvg(), C128, code128Modules(), code128Symbols(), ean13Modules(), ean8Modules(), EAN_G (+12 more)

### Community 20 - "loginThrottle.test.ts"
Cohesion: 0.20
Nodes (6): FREE_ATTEMPTS, lockFor(), LoginThrottle, MAX_LOCK_MS, prisma, suffix

### Community 21 - "AppShell.tsx"
Cohesion: 0.13
Nodes (16): AppLayout(), metadata, sora, viewport, AppShell(), ClientLogo(), ClientMenu(), logout() (+8 more)

### Community 22 - "storeReport.ts"
Cohesion: 0.19
Nodes (15): Doc, LINE, MARGIN, PAGE_W, pdfText(), pesos(), reportToPdf(), trunc() (+7 more)

### Community 23 - "messageMedia.ts"
Cohesion: 0.08
Nodes (34): MAX_MEDIA_ATTEMPTS, MessageKind, detectImage(), AgentFile, detectFile(), fetchPendingMedia(), MAX_CAPTION, MAX_FILE_BYTES (+26 more)

### Community 24 - "THREAT_MODEL.md (modelo de amenazas)"
Cohesion: 0.11
Nodes (17): THREAT_MODEL.md (modelo de amenazas), Activos protegidos, Puntos de entrada (portal, webhook WhatsApp, trabajos programados, infraestructura), R11 Phishing a clientes desde el portal, R12 Cambios de dinero o estado sin autor, R13 Mensajes de webhook repetidos o reenviados, R14 Datos sin validar desde webhooks, R18 Conservación indefinida de datos personales (+9 more)

### Community 25 - "telegram-migration-test.sh"
Cohesion: 0.36
Nodes (6): CI completo, Guardia: Telegram no vuelve, CI: retiro de Telegram sobre una base con datos, expect(), telegram-migration-test.sh script, sql()

### Community 26 - "orders.ts"
Cohesion: 0.21
Nodes (11): isActive(), ChangeStatusOptions, clean(), CreateOrderInput, FIELD_LABEL, namesByPhone(), Tx, updateOrder() (+3 more)

### Community 27 - "privacy.ts"
Cohesion: 0.08
Nodes (26): anonymizeCustomer(), CLOSED, CONSENT_CHANNELS, CONSENT_VERSION, ConsentChannel, customersDueForAnonymization(), Db, dueEverywhere() (+18 more)

### Community 28 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 29 - "equipos/[id]/page.tsx"
Cohesion: 0.10
Nodes (37): QUOTE_STATUS, COUNTRIES, FALLBACK_DEVICES, FAULTS, More(), NuevoEquipoPage(), applyList(), chooseDevice() (+29 more)

### Community 30 - "lib/push.ts"
Cohesion: 0.21
Nodes (22): AppBridge(), AppSetup(), canPromptInstall(), captureInstallPrompt(), changed(), disablePush(), enablePush(), fromBase64Url() (+14 more)

### Community 31 - "money"
Cohesion: 0.10
Nodes (37): Done, Flash, Line, METHODS, PriceEdit(), Receipt(), VenderPage(), charge() (+29 more)

### Community 32 - "AUDIT_REPORT.md (Informe de auditoría 2026-12-10)"
Cohesion: 0.11
Nodes (12): AUDIT_REPORT.md (Informe de auditoría 2026-12-10), Aviso retenido vuelve a la cola al corregir el celular, «Cambiar contraseña» aplica el mismo bloqueo por intentos (429), Pendiente: fallo único sin causa en export.test.ts, Corregido: foto pequeña enviada como archivo conservaba la ubicación (se reescribe sin metadatos), Pendiente: el envío por WhatsApp debe tomar solo mensajes QUEUED, Ganancia por venta visible solo para el dueño, Seguridad revisada (sesiones, roles, CSRF, CSP, webhooks, aislamiento) (+4 more)

### Community 33 - "ARCHITECTURE.md"
Cohesion: 0.18
Nodes (16): Subir/bajar porcentaje de la lista (POST /price-list/adjust), Botón ✕ para borrar texto con confirmación (Clearable), Celulares de cualquier país (normalizePhone, E.164), El portal maneja todo el flujo del equipo, Fotos del equipo (Attachment.data, máx. 3), Fotos del equipo en el aviso de recibido, «Hay que revisarlo» (precio pendiente), Lista de precios (módulo Precios, /precios, /price-list) (+8 more)

### Community 34 - "routes/store.ts"
Cohesion: 0.22
Nodes (16): storeFileName(), idParam(), money, productBody, registerStoreRoutes(), text(), withLow(), demoStore() (+8 more)

### Community 35 - "Almacén: inventario y venta de productos"
Cohesion: 0.10
Nodes (21): Almacén: inventario y venta de productos, GET /store/products/:id/barcode.svg, apps/api/src/domain/barcode.ts (codificador sin librerías), Cierre del mes (Excel y PDF), Códigos de barras (EAN-13, UPC-A, EAN-8, Code 128), Consecutivo de ventas sin huecos (V-0001), EAN-13 interno con prefijo 2, Lector USB/Bluetooth y cámara (BarcodeDetector) (+13 more)

### Community 36 - "Almacén (venta de productos de mostrador)"
Cohesion: 0.33
Nodes (3): Almacén (venta de productos de mostrador), Tablas Product, StockMovement, ProductSale, ProductSaleItem, Aislamiento por tenantId entre negocios

### Community 37 - "sessions.ts"
Cohesion: 0.08
Nodes (29): FastifyRequest, customer, prisma, SECRET, suffix, today, deviceLabel(), b64() (+21 more)

### Community 38 - "outbound.test.ts"
Cohesion: 0.13
Nodes (20): text(), ASKS_APPROVAL, button(), dispatchOutbound(), dispatchReactions(), EXTENSION, freeForm(), MAX_DELAY (+12 more)

### Community 39 - "inbound.test.ts"
Cohesion: 0.13
Nodes (18): normalizeColombianMobile(), normalizePhone(), files, media, order(), PDF, prisma, suffix (+10 more)

### Community 40 - "README.md"
Cohesion: 0.15
Nodes (11): Almacén: venta de productos, Almacén (/almacen), Revisión automática (CI, .github/workflows/ci.yml), CI completo (check resumen), Correr en local (docker db, migrate, seed, dev), docs/e2e-check.py (recorrido en navegador), Lista de precios (módulo Precios), Marca Cetronik / CLAPI SOLUTIONS (+3 more)

### Community 41 - "Primer despliegue (8 pasos)"
Cohesion: 0.14
Nodes (8): Postgres de desarrollo en 127.0.0.1:5432, Red interna 172.28.0.0/24, TRUST_PROXY, .env.prod, Primer despliegue (8 pasos), Registro del webhook de WhatsApp en Meta, R8 Límite de login inútil detrás del proxy, R9 API y base expuestas directamente

### Community 42 - "FOTOS.md (fotos en Postgres #22)"
Cohesion: 0.32
Nodes (5): FOTOS.md (fotos en Postgres #22), Estimación de crecimiento (~2,2 GB/año), Cómo medirlo (consulta de peso de fotos), shrinkIfLarge / makeThumb (máx. 1 600 px, miniaturas), R16 Fotos de recepción expuestas

### Community 43 - "services/users.ts"
Cohesion: 0.29
Nodes (13): passwordProblem(), revokeOtherSessions(), registerUserRoutes(), ensureTenant(), clean(), createUser(), listUsers(), NewUser (+5 more)

### Community 44 - "DEPLOY.md (despliegue a producción #18)"
Cohesion: 0.21
Nodes (13): api service, caddy service (80/443, HTTPS automático), db service (postgres:16 con TLS), migrate service, web service, DEPLOY.md (despliegue a producción #18), Publicación automática: main es producción, Usuario «despliegue» (llave de un solo comando) (+5 more)

### Community 45 - "SECURITY_CONTROLS.md (secretos, accesos e infraestructura)"
Cohesion: 0.16
Nodes (10): Pendiente: 4 vulnerabilidades altas en la CLI de Prisma (se corrigen con Prisma 7, #31), SECURITY_CONTROLS.md (secretos, accesos e infraestructura), Dependabot, Organización GitHub clapi-labs, gitleaks en CI, npm audit en CI, Paso a prisma ≥ 7.10.1 (#31), SESSION_SECRET (32+ caracteres) (+2 more)

### Community 46 - "api.ts"
Cohesion: 0.22
Nodes (10): cost(), CostosPage(), save(), Line(), rate(), ApiError, apiList(), request() (+2 more)

### Community 47 - "templates.ts"
Cohesion: 0.27
Nodes (18): cop, deliveredMessage(), device(), firstName(), hello(), money(), pickupDailyMessage(), pickupFinalMessage() (+10 more)

### Community 48 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+3 more)

### Community 49 - "flows.test.ts"
Cohesion: 0.14
Nodes (8): THREAD_PAGE, ana, luis, made, notices(), prisma, suffix, templates()

### Community 50 - "api/package.json"
Cohesion: 0.05
Nodes (40): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, pg-boss, @prisma/client, sharp, web-push (+32 more)

### Community 51 - "bogotaDay"
Cohesion: 0.17
Nodes (17): buildReport(), Report, summaryRows(), col(), esc(), reportToXlsx(), Sheet, sheetXml() (+9 more)

### Community 52 - "@prisma/client"
Cohesion: 0.11
Nodes (22): DEV_ONLY, forbiddenReason(), SESSION_COOKIE, registerSystemRoutes(), systemHealth(), systemUsage(), dbIsUp(), Watchdog (+14 more)

### Community 53 - "webhooks.test.ts"
Cohesion: 0.14
Nodes (11): send(), loadWebhookConfig(), schema, WebhookConfig, WhatsAppInbound, WhatsAppStatus, signWhatsAppBody(), prisma (+3 more)

### Community 54 - "backup.sh"
Cohesion: 0.17
Nodes (10): BACKUPS.md (respaldos #17), BACKUP_SYNC_CMD (copia fuera del servidor), Job backups del CI, Clave de cifrado de respaldos (AES-256), Recuperación real (se perdió la base), R17 Backups sin cifrar o que no restauran, alert(), on_error() (+2 more)

### Community 55 - "hashPassword"
Cohesion: 0.09
Nodes (19): hashPassword(), MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, scrypt, verifyPassword(), login(), prisma, RANGE (+11 more)

### Community 56 - "Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)"
Cohesion: 0.18
Nodes (10): 0. Resumen en cinco líneas, 1. Estado de cada pieza, 2. Cómo funciona el CD (para entenderlo, no para rehacerlo), 3. Qué hacer, en orden, 4. Cómo verificar el servidor, 6. Lo que NO debes hacer, 7. Mapa rápido, Lo que necesita a la persona dueña de la cuenta (no se puede delegar) (+2 more)

### Community 57 - "MONITOREO.md (monitoreo y alertas #23)"
Cohesion: 0.24
Nodes (7): BACKUP_PING_URL (healthchecks), MONITOREO.md (monitoreo y alertas #23), Vigilante de la API (cada minuto), Monitor externo de /api/health, GET /health (SELECT 1, 503 si falla), Rotación de logs de Docker (daemon.json), R20 Logs con datos personales

### Community 58 - "web/package.json"
Cohesion: 0.08
Nodes (23): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+15 more)

### Community 59 - "index.ts"
Cohesion: 0.20
Nodes (9): config, prisma, remindersTimer, retention(), retentionTimer, watchdog, watchdogTimer, webhookConfig (+1 more)

### Community 60 - "Cetronik Brand Identity"
Cohesion: 0.29
Nodes (8): Cetronik Brand Identity, Cetronik Logo (brand/cetronik.png), Apple Touch Icon, PWA Icon 192px, PWA Icon 512px, PWA Maskable Icon 512px, Clapi Portal Brand, Clapi Logotype (logotipo-clapi.svg)

### Community 62 - "Chats = WhatsApp del negocio"
Cohesion: 0.28
Nodes (6): Chats = WhatsApp del negocio, Contrato para construir el envío (#3-#5, externalId), Message / MessageMedia (tope 16 MB), «Por responder» y avisos retenidos, Ubicación del local (mensaje location), Chats (/conversaciones)

### Community 63 - "Flujo de etapas (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED)"
Cohesion: 0.29
Nodes (8): Abono, Fases del proyecto, Flujo de etapas (RECEIVED → QUOTE_SENT → IN_REPAIR/RETURN_READY → READY → DELIVERED), Horario de avisos (L-V 9:30-18:00, Colombia), Recordatorios automáticos (services/reminders.ts), Recordatorios de retiro y reciclaje, Urgencia (día límite), Recordatorios (/recordatorios)

### Community 64 - "restore-test.sh"
Cohesion: 0.36
Nodes (6): Prueba de restauración semanal, alert(), on_error(), restore-test.sh script, summary(), with_db()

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

### Community 71 - "Stepper.tsx"
Cohesion: 0.24
Nodes (13): AT, cls(), Dot(), OrderSteps(), waiting(), stateText, Step, STEP_STATUS (+5 more)

### Community 72 - "src/config.ts"
Cohesion: 0.36
Nodes (6): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET

### Community 73 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 74 - "20261203030000_inbound_events/migration.sql"
Cohesion: 0.83
Nodes (3): "InboundEvent", InboundEvent_channel_externalId_key, InboundEvent_receivedAt_idx

### Community 75 - "tsconfig.build.json"
Cohesion: 0.50
Nodes (3): exclude, extends, ./tsconfig.json

### Community 91 - "20261209000000_store/migration.sql"
Cohesion: 0.29
Nodes (13): "Product", Product_tenantId_active_name_idx, Product_tenantId_code_key, "ProductSale", ProductSale_tenantId_number_key, ProductSale_tenantId_soldAt_idx, "ProductSaleItem", ProductSaleItem_productId_idx (+5 more)

### Community 93 - ""Message""
Cohesion: 0.26
Nodes (11): "Message", "Conversation", Conversation_tenantId_lastMessageAt_idx, Conversation_tenantId_phone_key, Message_conversationId_createdAt_idx, Message_status_scheduledAt_idx, Message_externalId_idx, Message_mediaRef_idx (+3 more)

### Community 94 - "store.test.ts"
Cohesion: 0.24
Nodes (11): CODE128_TABLE, buildStoreExport(), getStoreReport(), listSales(), rangeBounds(), saleLabel(), login(), newTenant() (+3 more)

### Community 95 - "20261204010000_indexes/migration.sql"
Cohesion: 0.29
Nodes (7): "Payment", Message_orderId_idx, Order_customerId_idx, Order_tenantId_receivedAt_idx, OrderEvent_orderId_at_idx, Payment_orderId_idx, Payment_paidAt_idx

### Community 97 - ""UserSession""
Cohesion: 0.36
Nodes (6): "UserSession", UserSession_userId_revokedAt_idx, "PushSubscription", PushSubscription_endpoint_key, PushSubscription_sessionId_idx, "Setting"

### Community 100 - ""Attachment""
Cohesion: 0.40
Nodes (4): "Attachment", Attachment_orderId_createdAt_idx, Attachment_orderId_sha256_key, Attachment_groupId_idx

### Community 101 - ""Reminder""
Cohesion: 0.40
Nodes (4): "Reminder", Reminder_dueAt_sentAt_cancelledAt_idx, Reminder_orderId_kind_idx, Reminder_messageId_key

### Community 102 - ""PriceItem""
Cohesion: 0.83
Nodes (3): "PriceItem", PriceItem_tenantId_device_service_key, PriceItem_tenantId_sortOrder_idx

## Ambiguous Edges - Review These
- `Cetronik Brand Identity` → `Clapi Portal Brand`  [AMBIGUOUS]
  apps/web/src/assets/logotipo-clapi.svg · relation: conceptually_related_to

## Knowledge Gaps
- **410 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+405 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 533 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `Cetronik Brand Identity` and `Clapi Portal Brand`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **Why does `api()` connect `api` to `inbound.test.ts`, `Spinner`, `precios/page.tsx`, `conversaciones/page.tsx`, `api.ts`, `types.ts`, `AppShell.tsx`, `Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)`, `equipos/[id]/page.tsx`, `lib/push.ts`, `money`?**
  _High betweenness centrality (0.268) - this node is a cross-community bridge._
- **Why does `5. WhatsApp: qué existe y qué falta` connect `inbound.test.ts` to `Traspaso: CD, servidor y WhatsApp (23 de diciembre de 2026)`, `api`?**
  _High betweenness centrality (0.238) - this node is a cross-community bridge._
- **Why does `receiveWhatsApp()` connect `inbound.test.ts` to `push.test.ts`, `quotes.ts`, `index.ts`, `messageMedia.ts`?**
  _High betweenness centrality (0.157) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `buildApp()` (e.g. with `.fail()` and `.retryAfter()`) actually correct?**
  _`buildApp()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 2 inferred relationships involving `api()` (e.g. with `2. Cómo funciona el CD (para entenderlo, no para rehacerlo)` and `5. WhatsApp: qué existe y qué falta`) actually correct?**
  _`api()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _410 weakly-connected nodes found - possible documentation gaps or missing edges._
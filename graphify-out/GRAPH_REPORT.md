# Graph Report - Cetronik  (2026-12-03)

## Corpus Check
- 106 files · ~85,347 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 756 nodes · 1636 edges · 50 communities (40 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 27 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `af7c2837`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Pantallas del portal y Chats
- Reglas del negocio y plantillas
- Servicios, errores y datos de ejemplo
- API Fastify y pruebas HTTP
- Paquete de la API
- Configuración TypeScript del portal
- Paquete del portal
- Paquete raíz y herramientas de lint
- Arquitectura y reglas del negocio
- Configuración TypeScript de la API
- Esquema de base de datos
- Layout y marca del portal
- Prueba de extremo a extremo
- Chequeo de licencias (CI)
- Migración de conversaciones
- Migración: urgencia (neededBy)
- webhooks.test.ts
- Cetronik: seguridad de webhooks y del bot de Telegram
- Cetronik: protección de datos personales (Ley 1581 de 2012)
- proxy.ts
- pull_request_template.md
- Seguridad
- 20261203020000_session_version/migration.sql
- 20261203030000_inbound_events/migration.sql
- 20261203040000_customer_consent/migration.sql
- scenarios.test.ts
- 20261203070000_order_photos/migration.sql
- engine.test.ts
- 20261203050000_bot_sessions/migration.sql
- flows.test.ts
- 20261203060000_bot_pending/migration.sql
- webhooks.test.ts
- telegram.ts
- webhook.test.ts
- index.ts
- src/config.ts
- 20261203080000_photo_album/migration.sql
- lib/format.ts
- conversaciones/page.tsx
- gastos/page.tsx
- types.ts
- DailyChart.tsx
- Photos.tsx

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 35 edges
2. `createOrder()` - 30 edges
3. `sendQuote()` - 20 edges
4. `bogotaDay()` - 19 edges
5. `answerQuote()` - 18 edges
6. `handleTelegramUpdate()` - 17 edges
7. `registerWebhooks()` - 16 edges
8. `compilerOptions` - 16 edges
9. `changeStatus()` - 15 edges
10. `transition()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Recordatorios diarios de cotización (5 días)` --references--> `isAwaitingQuoteAnswer()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Código de orden A-00 … Z-99` --references--> `normalizeCode()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Flujo de 5 etapas de reparación` --implements--> `canTransition()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Recordatorios de retiro a 30 y 60 días` --references--> `isAwaitingPickup()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Cetronik (gestión de reparaciones)` --references--> `normalizeColombianMobile()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/phone.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Programación de recordatorios** — quote_reminders_rule, pickup_reminders_rule, auto_recycle_rule, business_hours_rule [EXTRACTED 1.00]

## Communities (50 total, 10 thin omitted)

### Community 0 - "Pantallas del portal y Chats"
Cohesion: 0.11
Nodes (12): metadata, sora, viewport, AppShell(), ClientMenu(), isActive(), NAV, NavItem (+4 more)

### Community 1 - "Reglas del negocio y plantillas"
Cohesion: 0.11
Nodes (35): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+27 more)

### Community 2 - "Servicios, errores y datos de ejemplo"
Cohesion: 0.13
Nodes (32): amountAfter(), amounts(), findOrderCodes(), Instruction, Intent, LineResult, norm(), parseInstruction() (+24 more)

### Community 4 - "Paquete de la API"
Cohesion: 0.05
Nodes (42): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, zod, devDependencies (+34 more)

### Community 5 - "Configuración TypeScript del portal"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 6 - "Paquete del portal"
Cohesion: 0.07
Nodes (26): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+18 more)

### Community 7 - "Paquete raíz y herramientas de lint"
Cohesion: 0.08
Nodes (25): eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-security, globals, @next/eslint-plugin-next, devDependencies, eslint (+17 more)

### Community 8 - "Arquitectura y reglas del negocio"
Cohesion: 0.16
Nodes (16): Panel contable, TRANSITIONS, Identidad: Cetronik manda, CLAPI SOLUTIONS firma, Cetronik (gestión de reparaciones), Pestaña Chats (seguimiento de WhatsApp), Abono (monto y si fue recibido), PostgreSQL 16 (docker-compose), Cetronik: flujo y arquitectura (+8 more)

### Community 9 - "Configuración TypeScript de la API"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 10 - "Esquema de base de datos"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 11 - "Layout y marca del portal"
Cohesion: 0.06
Nodes (52): buildApp(), day, fastify, FastifyRequest, SAFE_METHODS, customer, prisma, SECRET (+44 more)

### Community 12 - "Prueba de extremo a extremo"
Cohesion: 0.60
Nodes (4): Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, reseed(), run(), step()

### Community 13 - "Chequeo de licencias (CI)"
Cohesion: 0.50
Nodes (4): ALLOWED, bad, lock, ok()

### Community 22 - "webhooks.test.ts"
Cohesion: 0.17
Nodes (15): firstTime(), forget(), pickPhoto(), RATE, registerWebhooks(), TelegramMessage, telegramUpdate, waMessage (+7 more)

### Community 23 - "Cetronik: seguridad de webhooks y del bot de Telegram"
Cohesion: 0.06
Nodes (28): 1. Secretos, 2. GitHub: organización `clapi-labs` y repositorio, 3. Base de datos, 4. Backups, 5. Dependencias, Cetronik: secretos, accesos e infraestructura, Resumen de lo que requiere a una persona, Altos (+20 more)

### Community 24 - "Cetronik: protección de datos personales (Ley 1581 de 2012)"
Cohesion: 0.17
Nodes (11): 1. Qué datos se tratan y para qué, 2.1 Guion verbal para Daniel (en el local), 2.2 Primer mensaje de WhatsApp (refuerzo y prueba escrita), 2.3 Cartel en el local (aviso de privacidad), 2. Autorización del titular, 3. Política de tratamiento de datos (borrador), 4. Procedimiento para atender solicitudes, 5. Plazo de conservación (implementado) (+3 more)

### Community 25 - "proxy.ts"
Cohesion: 0.60
Nodes (4): buildCsp(), config, isHttps(), proxy()

### Community 26 - "pull_request_template.md"
Cohesion: 0.40
Nodes (4): Antes de unir, Cómo se probó, Qué cambia y por qué, Revisar con cuidado

### Community 27 - "Seguridad"
Cohesion: 0.40
Nodes (4): Cómo reportar un problema, Qué revisa el CI en cada pull request, Reglas del proyecto, Seguridad

### Community 32 - "scenarios.test.ts"
Cohesion: 0.18
Nodes (8): Ctx, prisma, S, Scenario, Setup, Stage, Step, suffix

### Community 35 - "engine.test.ts"
Cohesion: 0.06
Nodes (61): BotDeps, cannot(), CLOSED, Env, execute(), findOrder(), handleConfirmation(), handleInstructions() (+53 more)

### Community 38 - "flows.test.ts"
Cohesion: 0.06
Nodes (62): @prisma/client, isActive(), isAwaitingPickup(), normalizeColombianMobile(), demoData(), prisma, wantsDemo, queueCustomerNotice() (+54 more)

### Community 41 - "webhooks.test.ts"
Cohesion: 0.18
Nodes (8): QuoteAnswerRejected, WhatsAppInbound, signWhatsAppBody(), CHAT, prisma, seen, suffix, wa()

### Community 42 - "telegram.ts"
Cohesion: 0.33
Nodes (4): createTelegramApi(), Fetch, isBotToken(), setWebhook()

### Community 43 - "webhook.test.ts"
Cohesion: 0.29
Nodes (5): api, CHAT, prisma, sent, suffix

### Community 44 - "index.ts"
Cohesion: 0.22
Nodes (8): config, prisma, shutdown(), webhookConfig, loadWebhookConfig(), schema, secret(), WebhookConfig

### Community 46 - "src/config.ts"
Cohesion: 0.36
Nodes (6): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET

### Community 48 - "lib/format.ts"
Cohesion: 0.21
Nodes (18): QUOTE_STATUS, EquiposPage(), Filter, photoSrc(), BADGE, ErrorBox(), Spinner(), StatusBadge() (+10 more)

### Community 49 - "conversaciones/page.tsx"
Cohesion: 0.23
Nodes (14): Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab(), messageTime(), nameOf(), sameDay() (+6 more)

### Community 50 - "gastos/page.tsx"
Cohesion: 0.35
Nodes (11): ContabilidadPage(), Preset, presetRange(), EquipoPage(), CATEGORIES, GastosPage(), addDays(), dateOnly() (+3 more)

### Community 51 - "types.ts"
Cohesion: 0.18
Nodes (10): ChatMessage, ConversationItem, Dashboard, Expense, MessageRole, OrderDetail, OrderSummary, Status (+2 more)

### Community 53 - "DailyChart.tsx"
Cohesion: 0.53
Nodes (5): DailyChart(), dayLabel(), niceCeil(), Point, moneyShort()

### Community 54 - "Photos.tsx"
Cohesion: 0.47
Nodes (5): ACCEPTED, Photos(), prepare(), dateTime(), OrderPhoto

## Knowledge Gaps
- **252 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+247 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `flows.test.ts` to `Layout y marca del portal`, `Paquete de la API`, `index.ts`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Paquete de la API` to `flows.test.ts`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Why does `createOrder()` connect `flows.test.ts` to `scenarios.test.ts`, `Reglas del negocio y plantillas`, `engine.test.ts`, `webhooks.test.ts`, `Layout y marca del portal`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `buildApp()` (e.g. with `err()` and `text()`) actually correct?**
  _`buildApp()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _252 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pantallas del portal y Chats` be split into smaller, more focused modules?**
  _Cohesion score 0.10582010582010581 - nodes in this community are weakly interconnected._
- **Should `Reglas del negocio y plantillas` be split into smaller, more focused modules?**
  _Cohesion score 0.1101010101010101 - nodes in this community are weakly interconnected._
# Graph Report - Cetronik  (2026-12-03)

## Corpus Check
- 91 files · ~72,560 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 690 nodes · 1434 edges · 38 communities (31 shown, 7 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `122a1f67`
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
- quotes.ts
- http.flows.test.ts
- flows.test.ts
- privacy.test.ts
- LoginThrottle
- 20261203050000_bot_sessions/migration.sql

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 29 edges
2. `createOrder()` - 23 edges
3. `handleActionStep()` - 21 edges
4. `sendQuote()` - 20 edges
5. `answerQuote()` - 17 edges
6. `compilerOptions` - 16 edges
7. `transition()` - 15 edges
8. `bogotaDay()` - 14 edges
9. `changeStatus()` - 14 edges
10. `registerWebhooks()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `Código de orden A-00 … Z-99` --references--> `normalizeCode()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Flujo de 5 etapas de reparación` --implements--> `canTransition()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Recordatorios diarios de cotización (5 días)` --references--> `isAwaitingQuoteAnswer()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Cetronik (gestión de reparaciones)` --references--> `normalizeColombianMobile()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/phone.ts
- `Código de orden A-00 … Z-99` --implements--> `nextAvailableCode()`  [EXTRACTED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Programación de recordatorios** — quote_reminders_rule, pickup_reminders_rule, auto_recycle_rule, business_hours_rule [EXTRACTED 1.00]

## Communities (38 total, 7 thin omitted)

### Community 0 - "Pantallas del portal y Chats"
Cohesion: 0.05
Nodes (70): ContabilidadPage(), Preset, presetRange(), Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab() (+62 more)

### Community 1 - "Reglas del negocio y plantillas"
Cohesion: 0.09
Nodes (51): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+43 more)

### Community 2 - "Servicios, errores y datos de ejemplo"
Cohesion: 0.21
Nodes (19): @prisma/client, demoData(), prisma, wantsDemo, queueCustomerNotice(), recordMessage(), sendAgentMessage(), bogotaDay() (+11 more)

### Community 3 - "API Fastify y pruebas HTTP"
Cohesion: 0.13
Nodes (21): buildApp(), day, fastify, FastifyRequest, SAFE_METHODS, customer, prisma, SECRET (+13 more)

### Community 4 - "Paquete de la API"
Cohesion: 0.05
Nodes (41): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, zod, devDependencies (+33 more)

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
Cohesion: 0.05
Nodes (76): Action, ACTIONS, ASK, BotDeps, cancelRow, CLOSED, COMMANDS, createFromSession() (+68 more)

### Community 12 - "Prueba de extremo a extremo"
Cohesion: 0.60
Nodes (4): Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, reseed(), run(), step()

### Community 13 - "Chequeo de licencias (CI)"
Cohesion: 0.50
Nodes (4): ALLOWED, bad, lock, ok()

### Community 22 - "webhooks.test.ts"
Cohesion: 0.05
Nodes (45): createTelegramApi(), Fetch, isBotToken(), setWebhook(), answered, api, CHAT, prisma (+37 more)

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

### Community 32 - "quotes.ts"
Cohesion: 0.14
Nodes (16): DomainError, NotFoundError, BuiltMessage, ConversationListItem, Db, listConversations(), RecordMessageInput, customer (+8 more)

### Community 33 - "http.flows.test.ts"
Cohesion: 0.18
Nodes (10): hashPassword(), passwordProblem(), scrypt, verifyPassword(), Biz, customer, prisma, SECRET (+2 more)

### Community 34 - "flows.test.ts"
Cohesion: 0.15
Nodes (8): ana, luis, made, notices(), paid(), prisma, suffix, templates()

### Community 35 - "privacy.test.ts"
Cohesion: 0.21
Nodes (11): anonymizeCustomer(), CLOSED, CONSENT_CHANNELS, ConsentChannel, customersDueForAnonymization(), Db, exportCustomerData(), recordConsent() (+3 more)

## Knowledge Gaps
- **238 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+233 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `Servicios, errores y datos de ejemplo` to `Reglas del negocio y plantillas`, `privacy.test.ts`, `Paquete de la API`, `webhooks.test.ts`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Paquete de la API` to `Servicios, errores y datos de ejemplo`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Why does `createOrder()` connect `Servicios, errores y datos de ejemplo` to `quotes.ts`, `http.flows.test.ts`, `flows.test.ts`, `API Fastify y pruebas HTTP`, `Reglas del negocio y plantillas`, `privacy.test.ts`, `Layout y marca del portal`, `webhooks.test.ts`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `buildApp()` (e.g. with `text()` and `isPressing()`) actually correct?**
  _`buildApp()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _238 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pantallas del portal y Chats` be split into smaller, more focused modules?**
  _Cohesion score 0.052192982456140354 - nodes in this community are weakly interconnected._
- **Should `Reglas del negocio y plantillas` be split into smaller, more focused modules?**
  _Cohesion score 0.08653353814644137 - nodes in this community are weakly interconnected._
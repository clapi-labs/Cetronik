# Graph Report - Cetronik  (2026-12-03)

## Corpus Check
- 81 files · ~63,174 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 589 nodes · 1157 edges · 32 communities (27 shown, 5 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 15 edges (avg confidence: 0.83)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `49dc2717`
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

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 27 edges
2. `createOrder()` - 20 edges
3. `sendQuote()` - 18 edges
4. `answerQuote()` - 16 edges
5. `compilerOptions` - 16 edges
6. `transition()` - 15 edges
7. `nextBusinessWindow()` - 13 edges
8. `changeStatus()` - 12 edges
9. `registerWebhooks()` - 12 edges
10. `@prisma/client` - 11 edges

## Surprising Connections (you probably didn't know these)
- `Código de orden A-00 … Z-99` --references--> `normalizeCode()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Recordatorios diarios de cotización (5 días)` --references--> `isAwaitingQuoteAnswer()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Cetronik (gestión de reparaciones)` --references--> `normalizeColombianMobile()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/phone.ts
- `Código de orden A-00 … Z-99` --implements--> `nextAvailableCode()`  [EXTRACTED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Regateo de la cotización` --references--> `TRANSITIONS`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Programación de recordatorios** — quote_reminders_rule, pickup_reminders_rule, auto_recycle_rule, business_hours_rule [EXTRACTED 1.00]

## Communities (32 total, 5 thin omitted)

### Community 0 - "Pantallas del portal y Chats"
Cohesion: 0.06
Nodes (66): ContabilidadPage(), Preset, presetRange(), Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab() (+58 more)

### Community 1 - "Reglas del negocio y plantillas"
Cohesion: 0.12
Nodes (33): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+25 more)

### Community 2 - "Servicios, errores y datos de ejemplo"
Cohesion: 0.05
Nodes (73): @prisma/client, isActive(), normalizeColombianMobile(), DomainError, NotFoundError, BuiltMessage, demoData(), prisma (+65 more)

### Community 3 - "API Fastify y pruebas HTTP"
Cohesion: 0.07
Nodes (38): buildApp(), day, fastify, FastifyRequest, SAFE_METHODS, customer, prisma, SECRET (+30 more)

### Community 4 - "Paquete de la API"
Cohesion: 0.05
Nodes (40): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, zod, devDependencies (+32 more)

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
Cohesion: 0.15
Nodes (17): Panel contable, canTransition(), TRANSITIONS, Identidad: Cetronik manda, CLAPI SOLUTIONS firma, Cetronik (gestión de reparaciones), Pestaña Chats (seguimiento de WhatsApp), Abono (monto y si fue recibido), PostgreSQL 16 (docker-compose) (+9 more)

### Community 9 - "Configuración TypeScript de la API"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 10 - "Esquema de base de datos"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 11 - "Layout y marca del portal"
Cohesion: 0.28
Nodes (4): metadata, sora, viewport, BRAND

### Community 12 - "Prueba de extremo a extremo"
Cohesion: 0.60
Nodes (4): Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, reseed(), run(), step()

### Community 13 - "Chequeo de licencias (CI)"
Cohesion: 0.50
Nodes (4): ALLOWED, bad, lock, ok()

### Community 22 - "webhooks.test.ts"
Cohesion: 0.07
Nodes (34): assertProductionSafe(), Config, loadConfig(), schema, prod(), SECRET, config, prisma (+26 more)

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

## Knowledge Gaps
- **213 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+208 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `Servicios, errores y datos de ejemplo` to `Paquete de la API`, `webhooks.test.ts`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Paquete de la API` to `Servicios, errores y datos de ejemplo`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **Why does `normalizeColombianMobile()` connect `Servicios, errores y datos de ejemplo` to `Arquitectura y reglas del negocio`, `Reglas del negocio y plantillas`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _213 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pantallas del portal y Chats` be split into smaller, more focused modules?**
  _Cohesion score 0.05987703822507351 - nodes in this community are weakly interconnected._
- **Should `Reglas del negocio y plantillas` be split into smaller, more focused modules?**
  _Cohesion score 0.12195121951219512 - nodes in this community are weakly interconnected._
- **Should `Servicios, errores y datos de ejemplo` be split into smaller, more focused modules?**
  _Cohesion score 0.05423094904160823 - nodes in this community are weakly interconnected._
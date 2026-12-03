# Graph Report - .  (2026-12-02)

## Corpus Check
- Corpus is ~45,162 words - fits in a single context window. You may not need a graph.

## Summary
- 427 nodes · 915 edges · 20 communities (18 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 13 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Pantallas del portal y Chats
- Servicios, errores y datos de ejemplo
- API Fastify y pruebas HTTP
- Reglas del negocio y sus pruebas
- Paquete de la API
- Configuración TypeScript del portal
- Paquete del portal
- Layout y marca del portal
- Arquitectura y reglas del negocio
- Plantillas de mensajes
- Configuración TypeScript de la API
- Esquema de base de datos
- Workspace raíz
- Prueba de extremo a extremo
- Migración de conversaciones
- Migración: urgencia (neededBy)

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 20 edges
2. `createOrder()` - 16 edges
3. `compilerOptions` - 16 edges
4. `transition()` - 15 edges
5. `sendQuote()` - 15 edges
6. `nextBusinessWindow()` - 13 edges
7. `answerQuote()` - 12 edges
8. `EquipoPage()` - 11 edges
9. `money()` - 11 edges
10. `@prisma/client` - 10 edges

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

## Communities (20 total, 2 thin omitted)

### Community 0 - "Pantallas del portal y Chats"
Cohesion: 0.08
Nodes (60): ContabilidadPage(), Preset, presetRange(), Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab() (+52 more)

### Community 1 - "Servicios, errores y datos de ejemplo"
Cohesion: 0.08
Nodes (45): @prisma/client, DomainError, NotFoundError, BuiltMessage, demoData(), prisma, ConversationListItem, Db (+37 more)

### Community 2 - "API Fastify y pruebas HTTP"
Cohesion: 0.07
Nodes (39): buildApp(), day, fastify, FastifyRequest, customer, prisma, SECRET, suffix (+31 more)

### Community 3 - "Reglas del negocio y sus pruebas"
Cohesion: 0.11
Nodes (33): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+25 more)

### Community 4 - "Paquete de la API"
Cohesion: 0.05
Nodes (37): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, zod, devDependencies (+29 more)

### Community 5 - "Configuración TypeScript del portal"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 6 - "Paquete del portal"
Cohesion: 0.07
Nodes (26): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+18 more)

### Community 7 - "Layout y marca del portal"
Cohesion: 0.12
Nodes (9): metadata, sora, viewport, AppShell(), ClientMenu(), isActive(), NAV, NavItem (+1 more)

### Community 8 - "Arquitectura y reglas del negocio"
Cohesion: 0.16
Nodes (16): Panel contable, TRANSITIONS, Identidad: Cetronik manda, CLAPI SOLUTIONS firma, Cetronik (gestión de reparaciones), Pestaña Chats (seguimiento de WhatsApp), Abono (monto y si fue recibido), PostgreSQL 16 (docker-compose), Cetronik: flujo y arquitectura (+8 more)

### Community 9 - "Plantillas de mensajes"
Cohesion: 0.31
Nodes (14): cop, deliveredMessage(), device(), firstName(), hello(), MessageContext, money(), pickupFinalMessage() (+6 more)

### Community 10 - "Configuración TypeScript de la API"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 11 - "Esquema de base de datos"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 12 - "Workspace raíz"
Cohesion: 0.22
Nodes (8): name, private, scripts, dev:api, test, typecheck, workspaces, apps/*

### Community 13 - "Prueba de extremo a extremo"
Cohesion: 0.60
Nodes (4): Recorrido completo en el navegador (celular y escritorio): python docs/e2e-check, reseed(), run(), step()

## Knowledge Gaps
- **138 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+133 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `Servicios, errores y datos de ejemplo` to `API Fastify y pruebas HTTP`, `Paquete de la API`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Paquete de la API` to `Servicios, errores y datos de ejemplo`?**
  _High betweenness centrality (0.081) - this node is a cross-community bridge._
- **Why does `normalizeColombianMobile()` connect `Reglas del negocio y sus pruebas` to `Arquitectura y reglas del negocio`, `Servicios, errores y datos de ejemplo`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _138 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pantallas del portal y Chats` be split into smaller, more focused modules?**
  _Cohesion score 0.07534246575342465 - nodes in this community are weakly interconnected._
- **Should `Servicios, errores y datos de ejemplo` be split into smaller, more focused modules?**
  _Cohesion score 0.08408953418027829 - nodes in this community are weakly interconnected._
- **Should `API Fastify y pruebas HTTP` be split into smaller, more focused modules?**
  _Cohesion score 0.06531986531986532 - nodes in this community are weakly interconnected._
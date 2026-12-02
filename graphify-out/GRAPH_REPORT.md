# Graph Report - .  (2026-12-02)

## Corpus Check
- Corpus is ~29,698 words - fits in a single context window. You may not need a graph.

## Summary
- 388 nodes · 777 edges · 18 communities (16 shown, 2 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 12 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Servicios y pruebas de órdenes
- Pantallas del portal
- API Fastify y rutas
- Paquete de la API
- Pestaña Chats y marca del portal
- Configuración TypeScript del portal
- Paquete del portal
- Horario y recordatorios
- Arquitectura y reglas del negocio
- Plantillas de mensajes
- Configuración TypeScript de la API
- Esquema de base de datos
- Workspace raíz
- Migración de conversaciones
- Migración: urgencia (neededBy)

## God Nodes (most connected - your core abstractions)
1. `buildApp()` - 18 edges
2. `compilerOptions` - 16 edges
3. `transition()` - 15 edges
4. `createOrder()` - 14 edges
5. `sendQuote()` - 13 edges
6. `nextBusinessWindow()` - 12 edges
7. `EquipoPage()` - 11 edges
8. `money()` - 11 edges
9. `hello()` - 10 edges
10. `bogotaDay()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `Código de orden A-00 … Z-99` --references--> `normalizeCode()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Cetronik (gestión de reparaciones)` --references--> `normalizeColombianMobile()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/phone.ts
- `Recordatorios diarios de cotización (5 días)` --implements--> `quoteReminderTimes()`  [EXTRACTED]
  docs/ARCHITECTURE.md → apps/api/src/domain/reminders.ts
- `Código de orden A-00 … Z-99` --implements--> `nextAvailableCode()`  [EXTRACTED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Regateo de la cotización` --references--> `TRANSITIONS`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Programación de recordatorios** — quote_reminders_rule, pickup_reminders_rule, auto_recycle_rule, business_hours_rule [EXTRACTED 1.00]

## Communities (18 total, 2 thin omitted)

### Community 0 - "Servicios y pruebas de órdenes"
Cohesion: 0.07
Nodes (48): @prisma/client, customer, prisma, SECRET, suffix, today, hashPassword(), scrypt (+40 more)

### Community 1 - "Pantallas del portal"
Cohesion: 0.10
Nodes (46): ContabilidadPage(), Preset, presetRange(), EquipoPage(), QUOTE_STATUS, CATEGORIES, GastosPage(), EquiposPage() (+38 more)

### Community 2 - "API Fastify y rutas"
Cohesion: 0.10
Nodes (32): buildApp(), day, fastify, FastifyRequest, b64(), createSession(), readSession(), SessionPayload (+24 more)

### Community 3 - "Paquete de la API"
Cohesion: 0.05
Nodes (37): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, zod, devDependencies (+29 more)

### Community 4 - "Pestaña Chats y marca del portal"
Cohesion: 0.08
Nodes (22): Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab(), messageTime(), nameOf(), sameDay() (+14 more)

### Community 5 - "Configuración TypeScript del portal"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 6 - "Paquete del portal"
Cohesion: 0.07
Nodes (26): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+18 more)

### Community 7 - "Horario y recordatorios"
Cohesion: 0.19
Nodes (17): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+9 more)

### Community 8 - "Arquitectura y reglas del negocio"
Cohesion: 0.15
Nodes (17): Panel contable, canTransition(), TRANSITIONS, Identidad: Cetronik manda, CLAPI SOLUTIONS firma, Cetronik (gestión de reparaciones), Pestaña Chats (seguimiento de WhatsApp), Abono (monto y si fue recibido), PostgreSQL 16 (docker-compose) (+9 more)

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

## Knowledge Gaps
- **127 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+122 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@prisma/client` connect `Servicios y pruebas de órdenes` to `API Fastify y rutas`, `Paquete de la API`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Paquete de la API` to `Servicios y pruebas de órdenes`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Why does `createOrder()` connect `Servicios y pruebas de órdenes` to `Plantillas de mensajes`, `API Fastify y rutas`, `Horario y recordatorios`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _127 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Servicios y pruebas de órdenes` be split into smaller, more focused modules?**
  _Cohesion score 0.0745637228979376 - nodes in this community are weakly interconnected._
- **Should `Pantallas del portal` be split into smaller, more focused modules?**
  _Cohesion score 0.10235690235690235 - nodes in this community are weakly interconnected._
- **Should `API Fastify y rutas` be split into smaller, more focused modules?**
  _Cohesion score 0.09639953542392567 - nodes in this community are weakly interconnected._
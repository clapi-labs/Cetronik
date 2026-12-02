# Graph Report - .  (2026-12-02)

## Corpus Check
- Corpus is ~13,366 words - fits in a single context window. You may not need a graph.

## Summary
- 303 nodes · 538 edges · 16 communities (15 shown, 1 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 11 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Pantallas del portal
- API Fastify y rutas
- Servicios de órdenes y estados
- Configuración TypeScript del portal
- Paquete de la API
- Paquete del portal
- Horario y recordatorios
- Arquitectura y reglas del negocio
- Dependencias de la API
- Configuración TypeScript de la API
- Esquema de base de datos
- Acceso y estructura del portal
- Workspace raíz
- Layout raíz del portal

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 16 edges
2. `transition()` - 11 edges
3. `money()` - 11 edges
4. `buildApp()` - 10 edges
5. `sendQuote()` - 10 edges
6. `compilerOptions` - 10 edges
7. `scripts` - 9 edges
8. `"Order"` - 9 edges
9. `nextBusinessWindow()` - 9 edges
10. `createOrder()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `Código de orden A-00 … Z-99` --references--> `normalizeCode()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Flujo de 5 etapas de reparación` --implements--> `canTransition()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Recordatorios de retiro a 30 y 60 días` --references--> `isAwaitingPickup()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Recordatorios diarios de cotización (5 días)` --references--> `isAwaitingQuoteAnswer()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Cetronik (gestión de reparaciones)` --references--> `normalizeColombianMobile()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/phone.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Programación de recordatorios** — quote_reminders_rule, pickup_reminders_rule, auto_recycle_rule, business_hours_rule [EXTRACTED 1.00]

## Communities (16 total, 1 thin omitted)

### Community 0 - "Pantallas del portal"
Cohesion: 0.12
Nodes (38): ContabilidadPage(), Preset, presetRange(), EquipoPage(), QUOTE_STATUS, CATEGORIES, GastosPage(), EquiposPage() (+30 more)

### Community 1 - "API Fastify y rutas"
Cohesion: 0.09
Nodes (30): buildApp(), day, fastify, FastifyRequest, customer, prisma, SECRET, suffix (+22 more)

### Community 2 - "Servicios de órdenes y estados"
Cohesion: 0.13
Nodes (29): @prisma/client, canTransition(), isActive(), isAwaitingPickup(), isAwaitingQuoteAnswer(), OrderStatus, normalizeColombianMobile(), demoData() (+21 more)

### Community 3 - "Configuración TypeScript del portal"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 4 - "Paquete de la API"
Cohesion: 0.08
Nodes (24): devDependencies, prisma, tsx, @types/node, typescript, vitest, @types/node, typescript (+16 more)

### Community 5 - "Paquete del portal"
Cohesion: 0.08
Nodes (24): dependencies, next, react, react-dom, devDependencies, @types/node, @types/react, @types/react-dom (+16 more)

### Community 6 - "Horario y recordatorios"
Cohesion: 0.18
Nodes (17): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+9 more)

### Community 7 - "Arquitectura y reglas del negocio"
Cohesion: 0.16
Nodes (14): Panel contable, TRANSITIONS, Cetronik (gestión de reparaciones), Abono (monto y si fue recibido), PostgreSQL 16 (docker-compose), Cetronik: flujo y arquitectura, Cola de trabajos pg-boss, Modelo de datos (Prisma / PostgreSQL) (+6 more)

### Community 8 - "Dependencias de la API"
Cohesion: 0.15
Nodes (13): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, zod, fastify (+5 more)

### Community 9 - "Configuración TypeScript de la API"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 10 - "Esquema de base de datos"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 11 - "Acceso y estructura del portal"
Cohesion: 0.27
Nodes (4): AppShell(), TABS, api(), ApiError

### Community 12 - "Workspace raíz"
Cohesion: 0.22
Nodes (8): name, private, scripts, dev:api, test, typecheck, workspaces, apps/*

## Knowledge Gaps
- **112 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+107 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dependencies` connect `Dependencias de la API` to `Servicios de órdenes y estados`, `Paquete de la API`?**
  _High betweenness centrality (0.099) - this node is a cross-community bridge._
- **Why does `@prisma/client` connect `Servicios de órdenes y estados` to `Dependencias de la API`, `API Fastify y rutas`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Why does `createOrder()` connect `Servicios de órdenes y estados` to `API Fastify y rutas`, `Horario y recordatorios`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _112 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pantallas del portal` be split into smaller, more focused modules?**
  _Cohesion score 0.1211840888066605 - nodes in this community are weakly interconnected._
- **Should `API Fastify y rutas` be split into smaller, more focused modules?**
  _Cohesion score 0.09102564102564102 - nodes in this community are weakly interconnected._
- **Should `Servicios de órdenes y estados` be split into smaller, more focused modules?**
  _Cohesion score 0.13174603174603175 - nodes in this community are weakly interconnected._
# Graph Report - .  (2026-12-02)

## Corpus Check
- Corpus is ~27,517 words - fits in a single context window. You may not need a graph.

## Summary
- 370 nodes · 709 edges · 17 communities (16 shown, 1 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 11 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- API Fastify y rutas
- Pantallas del portal
- Servicios de órdenes y estados
- Paquete de la API
- Configuración TypeScript del portal
- Paquete del portal
- Layout y marca del portal
- Horario y recordatorios
- Pestaña Chats
- Arquitectura y reglas del negocio
- Plantillas de mensajes
- Configuración TypeScript de la API
- Esquema de base de datos
- Workspace raíz
- Migración de conversaciones

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 16 edges
2. `buildApp()` - 15 edges
3. `transition()` - 15 edges
4. `sendQuote()` - 13 edges
5. `nextBusinessWindow()` - 12 edges
6. `createOrder()` - 12 edges
7. `money()` - 11 edges
8. `hello()` - 10 edges
9. `compilerOptions` - 10 edges
10. `Cetronik (gestión de reparaciones)` - 10 edges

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

## Communities (17 total, 1 thin omitted)

### Community 0 - "API Fastify y rutas"
Cohesion: 0.07
Nodes (39): buildApp(), day, fastify, FastifyRequest, customer, prisma, SECRET, suffix (+31 more)

### Community 1 - "Pantallas del portal"
Cohesion: 0.12
Nodes (39): ContabilidadPage(), Preset, presetRange(), EquipoPage(), QUOTE_STATUS, CATEGORIES, GastosPage(), EquiposPage() (+31 more)

### Community 2 - "Servicios de órdenes y estados"
Cohesion: 0.12
Nodes (32): @prisma/client, canTransition(), isActive(), isAwaitingPickup(), isAwaitingQuoteAnswer(), ORDER_STATUSES, OrderStatus, normalizeColombianMobile() (+24 more)

### Community 3 - "Paquete de la API"
Cohesion: 0.05
Nodes (37): dependencies, fastify, @fastify/cookie, @fastify/rate-limit, grammy, pg-boss, zod, devDependencies (+29 more)

### Community 4 - "Configuración TypeScript del portal"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 5 - "Paquete del portal"
Cohesion: 0.07
Nodes (26): dependencies, lucide-react, next, react, react-dom, devDependencies, @types/node, @types/react (+18 more)

### Community 6 - "Layout y marca del portal"
Cohesion: 0.12
Nodes (10): metadata, sora, viewport, AppShell(), isActive(), NAV, NavItem, api() (+2 more)

### Community 7 - "Horario y recordatorios"
Cohesion: 0.18
Nodes (17): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), formatCode(), nextAvailableCode(), nextCode(), normalizeCode() (+9 more)

### Community 8 - "Pestaña Chats"
Cohesion: 0.19
Nodes (15): Bubble(), ConversacionesPage(), dayLabel(), initials(), inTab(), messageTime(), nameOf(), sameDay() (+7 more)

### Community 9 - "Arquitectura y reglas del negocio"
Cohesion: 0.16
Nodes (16): Panel contable, TRANSITIONS, Identidad: Cetronik manda, CLAPI SOLUTIONS firma, Cetronik (gestión de reparaciones), Pestaña Chats (seguimiento de WhatsApp), Abono (monto y si fue recibido), PostgreSQL 16 (docker-compose), Cetronik: flujo y arquitectura (+8 more)

### Community 10 - "Plantillas de mensajes"
Cohesion: 0.28
Nodes (15): BuiltMessage, cop, deliveredMessage(), device(), firstName(), hello(), MessageContext, money() (+7 more)

### Community 11 - "Configuración TypeScript de la API"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 12 - "Esquema de base de datos"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 13 - "Workspace raíz"
Cohesion: 0.22
Nodes (8): name, private, scripts, dev:api, test, typecheck, workspaces, apps/*

## Knowledge Gaps
- **126 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+121 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dependencies` connect `Paquete de la API` to `Servicios de órdenes y estados`?**
  _High betweenness centrality (0.085) - this node is a cross-community bridge._
- **Why does `@prisma/client` connect `Servicios de órdenes y estados` to `API Fastify y rutas`, `Paquete de la API`?**
  _High betweenness centrality (0.085) - this node is a cross-community bridge._
- **Why does `createOrder()` connect `Servicios de órdenes y estados` to `API Fastify y rutas`, `Plantillas de mensajes`, `Horario y recordatorios`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _126 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `API Fastify y rutas` be split into smaller, more focused modules?**
  _Cohesion score 0.07402031930333818 - nodes in this community are weakly interconnected._
- **Should `Pantallas del portal` be split into smaller, more focused modules?**
  _Cohesion score 0.11702127659574468 - nodes in this community are weakly interconnected._
- **Should `Servicios de órdenes y estados` be split into smaller, more focused modules?**
  _Cohesion score 0.11666666666666667 - nodes in this community are weakly interconnected._
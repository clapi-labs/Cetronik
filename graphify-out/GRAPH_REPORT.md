# Graph Report - .  (2026-12-02)

## Corpus Check
- Corpus is ~5,247 words - fits in a single context window. You may not need a graph.

## Summary
- 137 nodes · 220 edges · 11 communities
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Servicios de órdenes y cotizaciones
- Dependencias de runtime
- Horario y recordatorios
- Configuración TypeScript
- Esquema de base de datos
- Arquitectura y sistema
- Dependencias de desarrollo
- Workspace raíz
- Máquina de estados
- Códigos de orden

## God Nodes (most connected - your core abstractions)
1. `transition()` - 11 edges
2. `compilerOptions` - 10 edges
3. `"Order"` - 9 edges
4. `nextBusinessWindow()` - 9 edges
5. `Cetronik (gestión de reparaciones)` - 9 edges
6. `scripts` - 7 edges
7. `@prisma/client` - 7 edges
8. `pickupReminders()` - 7 edges
9. `sendQuote()` - 7 edges
10. `nextAvailableCode()` - 6 edges

## Surprising Connections (you probably didn't know these)
- `Recordatorios diarios de cotización (5 días)` --references--> `isAwaitingQuoteAnswer()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Cetronik (gestión de reparaciones)` --references--> `normalizeColombianMobile()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/phone.ts
- `Código de orden A-00 … Z-99` --implements--> `nextAvailableCode()`  [EXTRACTED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Código de orden A-00 … Z-99` --references--> `normalizeCode()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Regateo de la cotización` --references--> `TRANSITIONS`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Programación de recordatorios** — quote_reminders_rule, pickup_reminders_rule, auto_recycle_rule, business_hours_rule [EXTRACTED 1.00]

## Communities (11 total, 0 thin omitted)

### Community 0 - "Servicios de órdenes y cotizaciones"
Cohesion: 0.15
Nodes (24): @prisma/client, isActive(), isAwaitingQuoteAnswer(), normalizeColombianMobile(), cancelReminders(), changeStatus(), ChangeStatusOptions, createOrder() (+16 more)

### Community 1 - "Dependencias de runtime"
Cohesion: 0.10
Nodes (20): dependencies, fastify, grammy, pg-boss, zod, name, private, scripts (+12 more)

### Community 2 - "Horario y recordatorios"
Cohesion: 0.25
Nodes (12): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), isAwaitingPickup(), PickupReminderKind, pickupReminders(), quoteReminderTimes() (+4 more)

### Community 3 - "Configuración TypeScript"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 4 - "Esquema de base de datos"
Cohesion: 0.33
Nodes (11): "Attachment", "Customer", "Expense", "Message", "Order", "OrderEvent", "Payment", "Quote" (+3 more)

### Community 5 - "Arquitectura y sistema"
Cohesion: 0.20
Nodes (11): Panel contable, Cetronik (gestión de reparaciones), Abono (monto y si fue recibido), PostgreSQL 16 (docker-compose), Cetronik: flujo y arquitectura, Cola de trabajos pg-boss, Modelo de datos (Prisma / PostgreSQL), Cetronik README (+3 more)

### Community 6 - "Dependencias de desarrollo"
Cohesion: 0.18
Nodes (11): devDependencies, prisma, tsx, @types/node, typescript, vitest, prisma, tsx (+3 more)

### Community 7 - "Workspace raíz"
Cohesion: 0.22
Nodes (8): name, private, scripts, dev:api, test, typecheck, workspaces, apps/*

### Community 8 - "Máquina de estados"
Cohesion: 0.32
Nodes (6): canTransition(), ORDER_STATUSES, OrderStatus, TRANSITIONS, Regateo de la cotización, Flujo de 5 etapas de reparación

### Community 9 - "Códigos de orden"
Cohesion: 0.48
Nodes (6): formatCode(), nextAvailableCode(), nextCode(), normalizeCode(), parseCode(), Código de orden A-00 … Z-99

## Knowledge Gaps
- **49 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+44 more)
  These have ≤1 connection - possible missing edges or undocumented components.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dependencies` connect `Dependencias de runtime` to `Servicios de órdenes y cotizaciones`?**
  _High betweenness centrality (0.259) - this node is a cross-community bridge._
- **Why does `@prisma/client` connect `Servicios de órdenes y cotizaciones` to `Dependencias de runtime`?**
  _High betweenness centrality (0.249) - this node is a cross-community bridge._
- **Why does `createOrder()` connect `Servicios de órdenes y cotizaciones` to `Códigos de orden`?**
  _High betweenness centrality (0.116) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Cetronik (gestión de reparaciones)` (e.g. with `normalizeColombianMobile()` and `Modelo de datos (Prisma / PostgreSQL)`) actually correct?**
  _`Cetronik (gestión de reparaciones)` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _49 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Servicios de órdenes y cotizaciones` be split into smaller, more focused modules?**
  _Cohesion score 0.14814814814814814 - nodes in this community are weakly interconnected._
- **Should `Dependencias de runtime` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._
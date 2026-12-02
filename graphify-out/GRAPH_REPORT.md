# Graph Report - .  (2026-12-02)

## Corpus Check
- Corpus is ~1,975 words - fits in a single context window. You may not need a graph.

## Summary
- 102 nodes · 128 edges · 9 communities
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Horario y recordatorios
- Configuración TypeScript
- Scripts de la API
- Arquitectura y sistema
- Dependencias de runtime
- Dependencias de desarrollo
- Máquina de estados
- Workspace raíz
- Códigos de orden

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 10 edges
2. `nextBusinessWindow()` - 9 edges
3. `Cetronik (gestión de reparaciones)` - 9 edges
4. `scripts` - 7 edges
5. `isWithinBusinessHours()` - 5 edges
6. `nextCode()` - 5 edges
7. `nextAvailableCode()` - 4 edges
8. `quoteReminderTimes()` - 4 edges
9. `pickupReminders()` - 4 edges
10. `scripts` - 4 edges

## Surprising Connections (you probably didn't know these)
- `Cetronik (gestión de reparaciones)` --references--> `normalizeColombianMobile()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/phone.ts
- `Código de orden A-00 … Z-99` --references--> `normalizeCode()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderCode.ts
- `Regateo de la cotización` --references--> `TRANSITIONS`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Flujo de 5 etapas de reparación` --implements--> `TRANSITIONS`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts
- `Flujo de 5 etapas de reparación` --implements--> `canTransition()`  [INFERRED]
  docs/ARCHITECTURE.md → apps/api/src/domain/orderStatus.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Programación de recordatorios** — quote_reminders_rule, pickup_reminders_rule, business_hours_rule [EXTRACTED 1.00]

## Communities (9 total, 0 thin omitted)

### Community 0 - "Horario y recordatorios"
Cohesion: 0.25
Nodes (11): fromBogota(), isWithinBusinessHours(), nextBusinessWindow(), toBogota(), isAwaitingPickup(), normalizeColombianMobile(), PickupReminderKind, pickupReminders() (+3 more)

### Community 1 - "Configuración TypeScript"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, module, moduleResolution, noUncheckedIndexedAccess, outDir, rootDir, skipLibCheck (+4 more)

### Community 2 - "Scripts de la API"
Cohesion: 0.17
Nodes (11): name, private, scripts, build, db:generate, db:migrate, dev, test (+3 more)

### Community 3 - "Arquitectura y sistema"
Cohesion: 0.20
Nodes (11): Panel contable, Cetronik (gestión de reparaciones), Abono (monto y si fue recibido), PostgreSQL 16 (docker-compose), Cetronik: flujo y arquitectura, Cola de trabajos pg-boss, Modelo de datos (Prisma / PostgreSQL), Cetronik README (+3 more)

### Community 4 - "Dependencias de runtime"
Cohesion: 0.18
Nodes (11): dependencies, fastify, grammy, pg-boss, @prisma/client, zod, fastify, grammy (+3 more)

### Community 5 - "Dependencias de desarrollo"
Cohesion: 0.18
Nodes (11): devDependencies, prisma, tsx, @types/node, typescript, vitest, prisma, tsx (+3 more)

### Community 6 - "Máquina de estados"
Cohesion: 0.22
Nodes (8): canTransition(), isAwaitingQuoteAnswer(), ORDER_STATUSES, OrderStatus, TRANSITIONS, Regateo de la cotización, Recordatorios diarios de cotización (5 días), Flujo de 5 etapas de reparación

### Community 7 - "Workspace raíz"
Cohesion: 0.22
Nodes (8): name, private, scripts, dev:api, test, typecheck, workspaces, apps/*

### Community 8 - "Códigos de orden"
Cohesion: 0.39
Nodes (7): formatCode(), nextAvailableCode(), nextCode(), normalizeCode(), parseCode(), Código de orden A-00 … Z-99, Garantía enlazada por código de orden

## Knowledge Gaps
- **44 isolated node(s):** `name`, `version`, `private`, `type`, `dev` (+39 more)
  These have ≤1 connection - possible missing edges or undocumented components.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Cetronik (gestión de reparaciones)` connect `Arquitectura y sistema` to `Horario y recordatorios`, `Máquina de estados`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Dependencias de runtime` to `Scripts de la API`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Why does `devDependencies` connect `Dependencias de desarrollo` to `Scripts de la API`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Cetronik (gestión de reparaciones)` (e.g. with `normalizeColombianMobile()` and `Modelo de datos (Prisma / PostgreSQL)`) actually correct?**
  _`Cetronik (gestión de reparaciones)` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `private` to the rest of the system?**
  _44 weakly-connected nodes found - possible documentation gaps or missing edges._
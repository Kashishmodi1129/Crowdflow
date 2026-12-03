# Crowdflow System Architecture

## 1. End-to-End Pipeline (Target Architecture)

Crowdflow separates high-performance graph/simulation logic from API transport and visual rendering:

```text
React + TypeScript + Vite UI (Port 5173 — Implemented Phase 3)
  ├── Operational Controls & Contextual Venue Explorer
  ├── Shared Simulation State Store (SimulationContext)
  └── Phase 4 Renderer Interfaces: StickmanRenderer | ParticleRenderer | ThreeDRenderer (Stubs Ready)
          │
          ▼  REST / JSON (WebSocket planned for Phase 3/4)
Python FastAPI Service (Port 8010; never 8000 — Implemented Phase 2)
  ├── Scenario & Venue Template Validation (Pydantic)
  ├── Port Conflict Detection & Env Configuration
  └── EngineProcessManager (Per-Session Async Lock + JSON Lines Pipes)
          │
          ▼  JSON Lines over stdin/stdout
C++20 Simulation & DSA Engine (`crowdflow_sim_server`)
  ├── Phase 1 (Implemented): Graph, CircularQueue, MinHeap/MaxHeap, HashTable, BFS/DFS/Dijkstra
  ├── Phase 2 (Implemented): Agent/Queue Simulation Loop, 6 Venue Templates, 8 Scenarios, State Snapshots
  └── Phase 5 (Planned): Adaptive Congestion-Aware Routing & Evacuation Solver
```

## 2. Phase 1 & Phase 2 Engine Architecture (Implemented)

- **Phase 1 DSA Core (`crowdflow::dsa`):** `DynamicArray<T>`, `HashTable<K, V>`, `Graph`, `CircularQueue<T>`, `BinaryHeap<T>` (`MinHeap`, `MaxHeap`), `bfs`, `dfs`, and `dijkstra`.
- **Phase 2 Simulation Engine (`crowdflow::sim`):** `SimulationEngine`, `Agent`, `ZoneState`, `PathwayState`, `VenueTopology` builders/validators, `SimulationConfig`, `SimulationStateSnapshot` (`schema_version: "2.0.0"`), and `SimulationProtocolHandler` (`crowdflow_sim_server`).
- **Phase 2 FastAPI Backend (`backend/app/`):** `EngineProcessManager` spawns one isolated `crowdflow_sim_server` child process per `simulation_id`, drains `stderr`, enforces timeouts and per-session `asyncio.Lock` serialization, and cleans up processes on shutdown.

## 3. Shared Simulation State Principle (Engine Ready; Frontend Planned Phase 3/4)

The C++20 simulation engine acts as the **single source of truth**. Every simulation tick produces a deterministic state snapshot (`agents`, `zones`, `pathways`, `metrics`). Future Stickman 2D, Dot/Particle 2D, and 3D Human Simulation renderers will all consume that exact same state snapshot.

## 4. Network & Port Constraints

- **Port `8000` is reserved/occupied** on the target host and is **strictly rejected** by FastAPI startup configuration.
- **Backend FastAPI (Implemented Phase 2):** default port **`8010`**, overridden via `CROWDFLOW_BACKEND_HOST` / `CROWDFLOW_BACKEND_PORT` with pre-bind socket conflict detection.
- **Frontend Vite (Planned Phase 3):** default port **`5173`**, configurable if occupied; CORS on the backend is already restricted to `http://localhost:5173` and `http://127.0.0.1:5173`.

# Crowdflow System Architecture

## 1. End-to-End Pipeline (Target Architecture)

Crowdflow separates high-performance graph/simulation logic from API transport and visual rendering:

```text
React + TypeScript + Vite UI (Port 5173 — Phases 3 & 4 Implemented)
  ├── Operational Controls & Contextual Venue Explorer
  ├── Shared Simulation State Store (SimulationContext)
  └── Phase 4 Visualization Pipeline (CrowdViewport -> Normalizer + AgentInterpolator)
        ├── StickmanRenderer  (Canvas 2D articulated stick figures)
        ├── ParticleRenderer  (Canvas 2D high-density particles & vectors)
        └── ThreeDRenderer    (Three.js WebGL instanced 3D low-poly humans)
          │
          ▼  REST / JSON over HTTP
Python FastAPI Service (Port 8010; never 8000 — Implemented Phase 2)
  ├── Scenario & Venue Template Validation (Pydantic)
  ├── Port Conflict Detection & Env Configuration
  └── EngineProcessManager (Per-Session Async Lock + 16 MiB Pipe Buffer + JSON Lines)
          │
          ▼  JSON Lines over stdin/stdout
C++20 Simulation & DSA Engine (`crowdflow_sim_server`)
  ├── Phase 1 (Implemented): Graph, CircularQueue, MinHeap/MaxHeap, HashTable, BFS/DFS/Dijkstra
  ├── Phase 2 (Implemented): Agent/Queue Simulation Loop, 6 Venue Templates, 8 Scenarios, State Snapshots (+ x, y, heading in Phase 4)
  └── Phase 5 (Planned): Adaptive Congestion-Aware Routing & Evacuation Solver
```

## 2. Phase 1, 2, 3 & 4 Engine & Visualization Architecture (Implemented)

- **Phase 1 DSA Core (`crowdflow::dsa`):** `DynamicArray<T>`, `HashTable<K, V>`, `Graph`, `CircularQueue<T>`, `BinaryHeap<T>` (`MinHeap`, `MaxHeap`), `bfs`, `dfs`, and `dijkstra`.
- **Phase 2 Simulation Engine (`crowdflow::sim`):** `SimulationEngine`, `Agent`, `ZoneState`, `PathwayState`, `VenueTopology` builders/validators, `SimulationConfig`, `SimulationStateSnapshot` (`schema_version: "2.0.0"`), and `SimulationProtocolHandler` (`crowdflow_sim_server`).
- **Phase 2 FastAPI Backend (`backend/app/`):** `EngineProcessManager` spawns one isolated `crowdflow_sim_server` child process per `simulation_id` with a `16 MiB` asyncio `StreamReader` limit for high-density snapshots (`500–1,000+` active agents), drains `stderr`, enforces timeouts and per-session `asyncio.Lock` serialization, and cleans up processes on shutdown.
- **Phase 4 Renderer Pipeline (`frontend/src/renderers/`):** `normalizeSimulationState` reconciles authoritative C++ agent coordinates (`x`, `y`, `heading` — with deterministic fallback projection if omitted), `AgentInterpolator` applies 260 ms ease-out smoothing, gait stride phase, and 6-point trail history, and `CrowdViewport` mounts the active renderer while preserving simulation session, tick count, and topology across live mode switches.

## 3. Shared Simulation State Principle (Implemented End-to-End)

The C++20 simulation engine acts as the **single source of truth**. Every simulation tick produces a deterministic state snapshot (`agents`, `zones`, `pathways`, `metrics`). `StickmanRenderer`, `ParticleRenderer`, and `ThreeDRenderer` all visualize that exact same snapshot stream without any client-side simulation logic.

## 4. Network & Port Constraints

- **Port `8000` is reserved/occupied** on the target host and is **strictly rejected** by FastAPI startup configuration.
- **Backend FastAPI (Implemented Phase 2):** default port **`8010`**, overridden via `CROWDFLOW_BACKEND_HOST` / `CROWDFLOW_BACKEND_PORT` with pre-bind socket conflict detection.
- **Frontend Vite (Implemented Phase 3):** default port **`5173`**, configurable if occupied; CORS on the backend is restricted to `http://localhost:5173` and `http://127.0.0.1:5173`.

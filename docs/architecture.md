# Crowdflow System Architecture

## 1. End-to-End Pipeline (Implemented System Architecture)

Crowdflow separates high-performance graph/simulation logic from API transport and visual rendering:

```text
React + TypeScript + Vite UI (Port 5173 — Phases 3, 4, 5 & 6 Implemented)
  ├── Operational Controls, Venue Explorer, Routing, Heatmaps, Queues, Analytics & Emergency Control
  ├── Shared Simulation State Store (SimulationContext)
  └── Phase 4/5 Visualization Pipeline (CrowdViewport -> Normalizer + AgentInterpolator)
        ├── StickmanRenderer  (Canvas 2D stick figures + live heatmap/pathway status layers)
        ├── ParticleRenderer  (Canvas 2D particles & trails + live heatmap/pathway status layers)
        └── ThreeDRenderer    (Three.js WebGL 3D humans + floor thermal tiles & barriers)
          │
          ▼  REST / JSON over HTTP
Python FastAPI Service (Port 8010; never 8000 — Phases 2 & 5 Implemented)
  ├── Scenario, Venue, Pathway, Queue, Threshold & Emergency Validation (Pydantic)
  ├── Port Conflict Detection & Env Configuration
  └── EngineProcessManager (Per-Session Async Lock + 16 MiB Pipe Buffer + JSON Lines)
          │
          ▼  JSON Lines over stdin/stdout
C++20 Simulation, Intelligence & DSA Engine (`crowdflow_sim_server`)
  ├── Phase 1 (Implemented): Graph, CircularQueue, MinHeap/MaxHeap, HashTable, BFS/DFS/Dijkstra + dijkstraWeighted
  ├── Phase 2 (Implemented): Agent/Queue Simulation Loop, 6 Venue Templates, 8 Scenarios, State Snapshots
  └── Phase 5 (Implemented): Density Engine, Congestion Alerts, Adaptive Cost Routing, Queue Opt & Multi-Exit Evacuation
```

## 2. Engine, Intelligence & Visualization Architecture (Implemented)

- **Phase 1 DSA Core (`crowdflow::dsa`):** `DynamicArray<T>`, `HashTable<K, V>`, `Graph`, `CircularQueue<T>`, `BinaryHeap<T>` (`MinHeap`, `MaxHeap`), `bfs`, `dfs`, `dijkstra`, and dynamic `dijkstraWeighted`.
- **Phase 2 & 5 Simulation & Intelligence Engine (`crowdflow::sim`):** `SimulationEngine` + `simulation_intelligence.cpp` compute $O(A)$ coordinate-space spatial density grids, persistence/cooldown/hysteresis congestion alerts, composite route-cost weighting, manual & emergency pathway blocking, confirmed queue optimizations, and balanced multi-exit evacuation allocation with stranded-agent tracking.
- **Phase 2 & 5 FastAPI Backend (`backend/app/`):** `EngineProcessManager` spawns one isolated `crowdflow_sim_server` process per `simulation_id` (`16 MiB` `StreamReader` limit supporting up to `2,000+` active agents per snapshot) and orchestrates all intelligence/control REST endpoints while keeping C++ authoritative.
- **Phase 4 & 5 Renderer Pipeline (`frontend/src/renderers/`):** `normalizeSimulationState`, `AgentInterpolator`, and `CrowdViewport` render all three live views from the same snapshot, adding toggleable thermal density overlays and 4-state pathway distinction (`OPEN`, `CONGESTED`, `BLOCKED`, `EMERGENCY_ONLY`).

## 3. Shared Simulation State Principle (Implemented End-to-End)

The C++20 simulation engine acts as the **single source of truth**. Every simulation tick produces a deterministic state snapshot (`agents`, `zones`, `pathways`, `metrics`). `StickmanRenderer`, `ParticleRenderer`, and `ThreeDRenderer` all visualize that exact same snapshot stream without any client-side simulation logic.

## 4. Network & Port Constraints

- **Port `8000` is reserved/occupied** on the target host and is **strictly rejected** by FastAPI startup configuration.
- **Backend FastAPI (Implemented Phase 2):** default port **`8010`**, overridden via `CROWDFLOW_BACKEND_HOST` / `CROWDFLOW_BACKEND_PORT` with pre-bind socket conflict detection.
- **Frontend Vite (Implemented Phase 3):** default port **`5173`**, configurable if occupied; CORS on the backend is restricted to `http://localhost:5173` and `http://127.0.0.1:5173`.

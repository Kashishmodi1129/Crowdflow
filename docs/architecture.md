# Crowdflow System Architecture

## 1. End-to-End Pipeline (Target Architecture)

Crowdflow separates high-performance graph/simulation logic from API transport and visual rendering:

```text
React + TypeScript + Vite UI (Port 5173)
  ├── Operational Controls & Contextual Zone Panels
  ├── Shared Simulation State Store
  └── Unified Renderers: Stickman 2D | Particle 2D | 3D Human (Three.js)
          │
          ▼  REST / WebSocket (JSON state snapshots & control commands)
Python FastAPI Service (Port 8010; never 8000)
  ├── Scenario & Venue Template Validation
  ├── Port Conflict Detection & Env Configuration
  └── Native Binding / Process Bridge
          │
          ▼
C++20 Simulation & DSA Engine
  ├── Phase 1 (Implemented): Graph, CircularQueue, MinHeap/MaxHeap, HashTable, BFS/DFS/Dijkstra
  ├── Phase 2 (Planned): Agent/Queue Simulation Loop, Arrival/Service Models, State Snapshots
  └── Phase 5 (Planned): Adaptive Congestion-Aware Routing & Evacuation Solver
```

## 2. Phase 1 Engine Architecture (Implemented)

In Phase 1, only the `engine/` C++20 foundation exists:

- `crowdflow::dsa::DynamicArray<T>`: lightweight RAII contiguous value sequence for returning neighbor lists, vertex IDs, traversal orders, and paths without `std::vector`.
- `crowdflow::dsa::HashTable<K, V>`: open-addressed linear-probing table with tombstones and automatic rehashing. Used internally by `Graph` (vertex ID -> slot index) and graph algorithms (`visited`, `dist`, `parent`, `settled` maps).
- `crowdflow::dsa::Graph`: manually managed slot array with intrusive free-list for deleted vertex slots and manually allocated singly-linked `EdgeNode` adjacency lists.
- `crowdflow::dsa::CircularQueue<T>`: array-based FIFO queue with wraparound and optional resizing. Used by BFS and planned for Phase 2 zone waiting queues.
- `crowdflow::dsa::BinaryHeap<T>` (`MinHeap`, `MaxHeap`): manually managed binary heap arrays. `MinHeap` drives Dijkstra's priority queue.
- `crowdflow::dsa::bfs`, `dfs`, `dijkstra`: core traversal and shortest-path algorithms built directly over the custom structures.

## 3. Shared Simulation State Principle (Planned — Phase 2 & Phase 4)

The C++20 simulation engine will act as the **single source of truth**. Every simulation tick will produce a deterministic state snapshot (zone occupancy, queue lengths, edge loads, blocked flags, and agent positions/states). Stickman 2D, Dot/Particle 2D, and 3D Human Simulation will all consume that exact same state snapshot rather than running separate client-side simulations.

## 4. Network & Port Constraints (Planned — Phase 2 & Phase 3)

- **Port `8000` is reserved/occupied** on the target host and must **never** be configured as the FastAPI backend port.
- **Backend FastAPI**: default port **`8010`**, overridden via environment variables (e.g., `CROWDFLOW_BACKEND_PORT`) with pre-bind port conflict detection.
- **Frontend Vite**: default port **`5173`**, configurable if occupied.
- **Phase 1 rule**: no backend or frontend servers are implemented or started during Phase 1.

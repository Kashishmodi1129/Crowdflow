# Crowdflow

**Intelligent Crowd Management, Crowd Flow Optimization, and Emergency Evacuation Simulation Platform**

> **Current Project Status:** **Phase 1 — Foundation and Custom DSA Engine** is implemented and verified. All backend APIs, frontend UI, simulation loop, heatmaps, adaptive congestion-aware routing, and 2D/3D renderers described below are **planned for Phases 2–6** and are explicitly marked as such.

---

## 1. Project Vision & Real-World Problem

High-density venues routinely face bottlenecks, queue spillovers, sudden surges, blocked walkways, and delayed emergency egress. Static floor-plan estimates cannot capture how localized queue delays or blocked pathways cascade across interconnected zones.

**Crowdflow** is designed as an interactive, simulation-oriented crowd-management platform that models venues as weighted, capacity-constrained spatial graphs, runs deterministic crowd-flow simulations in a custom **C++20** engine, and visualizes live state through an operational command interface.

---

## 2. Supported Venue & Event Templates (Planned)

- **Stadiums and sports arenas**
- **College festivals and campus events**
- **Music concerts and live performances**
- **Religious gatherings and processions**
- **Exhibitions and convention centres**
- **Large public gatherings and temporary event venues**

### Planned Clickable Venue Locations

Users will be able to inspect and configure individual venue zones directly on realistic top-down floor plans:

- `Food Stall A` (and multi-stall zones)
- `Ticket Counter`
- `Main Entrance`
- `Security Check`
- `Stage`
- `Washroom`
- `Medical Booth`
- `Emergency Exit`

---

## 3. Planned Simulation Scenarios

- **Normal Crowd** — baseline steady-state arrival and service balance
- **Peak Hour Rush** — elevated arrival rates across entry gates and service booths
- **Queue Overload** — service bottlenecks exceeding counter/stall throughput
- **Stall Closure & Visitor Redistribution** — closing active stalls and rerouting visitors
- **Sudden Crowd Surge** — localized arrival spikes near high-interest zones
- **Blocked Pathway** — corridor closures forcing route recalculation
- **Emergency Evacuation** — rapid egress routing toward open emergency exits
- **Custom Scenario** — user-configured population, arrival rate, service rate, duration, and random seed

---

## 4. Planned Visualization Modes (Shared Engine & State)

All three planned visualization modes will read from the **same C++20 simulation engine and simulation state**:

1. **Stickman 2D** (HTML Canvas): individual human-shaped agents moving across the floor plan.
2. **Dot / Particle 2D** (HTML Canvas): high-density particle rendering optimized for large populations.
3. **3D Human Simulation** (Three.js): original low-poly human-like characters in an isometric or top-down venue with a GTA-inspired overhead camera perspective (built exclusively with original assets).

---

## 5. Planned Heatmaps, Adaptive Routing & Analytics

- **Dynamic Occupancy Heatmap**: green / yellow / orange / red zone saturation overlay.
- **Directional Flow Heatmap**: corridor throughput and directional crowd movement vectors.
- **Live Telemetry**: real-time occupancy, total crowd count, queue lengths, and wait times.
- **Congestion Detection & Queue Optimization**: automated bottleneck alerts and service-rate insights.
- **Adaptive Congestion-Aware Routing (Phase 5)**: dynamic rerouting accounting for pathway load, capacity, and blocked exits during normal flow and emergency evacuation.
- **Scenario Comparisons**: side-by-side metrics across baseline, peak, and evacuation runs.

---

## 6. Technology Stack & System Architecture

| Layer | Technology | Status | Port Policy |
|---|---|---|---|
| Core DSA & Simulation Engine | **C++20** + **CMake** | **Phase 1 DSA Implemented** (simulation engine in Phase 2) | N/A |
| Backend Communication Layer | **Python FastAPI** | Planned (Phase 2) | Preferred **`8010`** (env-configurable, conflict-checked; **never `8000`**) |
| Operational Frontend | **React + TypeScript + Vite** | Planned (Phase 3) | Preferred **`5173`** (configurable if occupied) |
| 2D Visualization | **HTML Canvas** | Planned (Phase 4) | Served via Frontend |
| 3D Visualization | **Three.js** | Planned (Phase 4) | Served via Frontend |

See [docs/architecture.md](docs/architecture.md) for the end-to-end `React -> FastAPI -> C++ Engine -> Simulation State` design.

---

## 7. Current Phase 1 Implementation

Phase 1 delivers the foundational repository layout and a STL-container-free **C++20 custom DSA engine** in `engine/`:

- **Custom Graph** (`engine/include/graph/graph.hpp`, `engine/src/graph/graph.cpp`): manually managed slot array + singly-linked adjacency lists + free-list reuse + custom hash-table ID lookup; supports directed and undirected edges, edge distance/capacity/load/blocked status, duplicate prevention, updates, vertex/edge deletion, invalid-vertex checks, and disconnected graphs.
- **Custom Circular Queue** (`engine/include/queue/circular_queue.hpp`, `engine/src/queue/circular_queue.cpp`): array-based circular FIFO queue supporting bounded overflow checks, wraparound, and safe resizing.
- **Custom Binary Heaps** (`engine/include/heap/binary_heap.hpp`, `engine/src/heap/binary_heap.cpp`): manually managed array-backed `MinHeap` and `MaxHeap` supporting `insert`, `peek`, `extract`, $O(n)$ bottom-up `heapify`, and duplicate priorities.
- **Custom Hash Table** (`engine/include/hash_table/hash_table.hpp`, `engine/src/hash_table/hash_table.cpp`): open-addressed hash table with linear probing, tombstones, load-factor and effective-load-factor tracking, and automatic rehashing.
- **Graph Algorithms** (`engine/include/algorithms/graph_algorithms.hpp`, `engine/src/algorithms/graph_algorithms.cpp`): `bfs`, `dfs`, and `dijkstra` (respecting blocked edges and returning both path and total cost).
- **Automated Tests & Demo**: `engine/tests/` and `engine/examples/phase1_demo.cpp`.

Detailed complexity and design notes are in [docs/dsa-design.md](docs/dsa-design.md) and [docs/development-roadmap.md](docs/development-roadmap.md).

---

## 8. Build and Test Instructions (Phase 1)

From the repository root (`Crowdflow/`):

```bash
cmake -S engine -B engine/build
cmake --build engine/build
ctest --test-dir engine/build --output-on-failure
```

To run the Phase 1 demo executable:

```bash
./engine/build/crowdflow_phase1_demo
```

To build with AddressSanitizer and UndefinedBehaviorSanitizer:

```bash
cmake -S engine -B engine/build-asan -DCROWDFLOW_ENABLE_SANITIZERS=ON
cmake --build engine/build-asan
ctest --test-dir engine/build-asan --output-on-failure
```

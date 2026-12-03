# Crowdflow

**Intelligent Crowd Management, Crowd Flow Optimization, and Emergency Evacuation Simulation Platform**

> **Current Project Status:** **Phase 3 — Professional Frontend & Interactive Venue Explorer** is implemented and verified on top of the Phase 1 C++20 DSA engine and Phase 2 C++20 simulation engine + FastAPI backend. The live 2D/3D agent renderers (`StickmanRenderer`, `ParticleRenderer`, `ThreeDRenderer`), directional flow heatmaps, and adaptive congestion-aware routing remain **planned for Phases 4–6**.

---

## 1. Project Vision & Real-World Problem

High-density venues routinely face bottlenecks, queue spillovers, sudden surges, blocked walkways, and delayed emergency egress. Static floor-plan estimates cannot capture how localized queue delays or blocked pathways cascade across interconnected zones.

**Crowdflow** is designed as an interactive, simulation-oriented crowd-management platform that models venues as weighted, capacity-constrained spatial graphs, runs deterministic crowd-flow simulations in a custom **C++20** engine, and visualizes live state through an operational command interface.

---

## 2. Supported Venue & Event Templates (Engine Implemented; UI Planned in Phase 3)

- **Stadiums and sports arenas** (`STADIUM`)
- **College festivals and campus events** (`COLLEGE_FEST`)
- **Music concerts and live performances** (`CONCERT`)
- **Religious gatherings and processions** (`RELIGIOUS_GATHERING`)
- **Exhibitions and convention centres** (`EXHIBITION_CONVENTION`)
- **Large public gatherings and temporary event venues** (`LARGE_PUBLIC_EVENT`)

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

## 3. Simulation Scenarios (Engine Implemented; UI Controls Planned in Phase 3)

- **Normal Crowd** (`NORMAL_CROWD`) — baseline steady-state arrival and service balance
- **Peak Hour Rush** (`PEAK_HOUR_RUSH`) — elevated arrival rates across entry gates and service booths
- **Queue Overload** (`QUEUE_OVERLOAD`) — arrival rates exceeding service throughput
- **Stall Closure & Visitor Redistribution** (`STALL_CLOSURE`) — closing selected service zones and redirecting visitors
- **Sudden Crowd Surge** (`SUDDEN_CROWD_SURGE`) — localized arrival spikes near chosen zones
- **Blocked Pathway** (`BLOCKED_PATHWAY`) — corridor closures forcing Dijkstra route recalculation
- **Emergency Evacuation** (`EMERGENCY_EVACUATION`) — priority egress routing toward open emergency exits
- **Custom Scenario** (`CUSTOM`) — user-configured population, arrival rate, service rate, duration, and random seed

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
| Core DSA & Simulation Engine | **C++20** + **CMake** + `nlohmann/json` | **Phase 1 DSA & Phase 2 Engine Implemented** | N/A (stdin/stdout JSON Lines) |
| Backend Communication Layer | **Python FastAPI** + **Pydantic** | **Phase 2 Implemented** | Default **`8010`** (env-configurable, conflict-checked; **never `8000`**) |
| Operational Frontend | **React + TypeScript + Vite** | **Phase 3 Implemented** | Default **`5173`** (`http://127.0.0.1:5173`) |
| 2D Visualization | **HTML Canvas** (`StickmanRenderer` / `ParticleRenderer` interfaces ready) | Planned (Phase 4) | Served via Frontend |
| 3D Visualization | **Three.js** (`ThreeDRenderer` interface ready) | Planned (Phase 4) | Served via Frontend |

See [docs/architecture.md](docs/architecture.md), [docs/simulation-model.md](docs/simulation-model.md), and [docs/api-contract.md](docs/api-contract.md) for full details.

---

## 7. Current Phase 1 & Phase 2 Implementation

- **Phase 1 Custom DSA (`engine/`):** `Graph`, `CircularQueue<T>`, `MinHeap<T>` / `MaxHeap<T>`, `HashTable<K, V>`, `DynamicArray<T>`, `bfs()`, `dfs()`, and blocked-aware `dijkstra()`.
- **Phase 2 Simulation Engine (`engine/include/simulation/`, `engine/src/simulation/`):** deterministic discrete-time `SimulationEngine`, `Agent`, `ZoneState` (backed by `CircularQueue<int>`), `PathwayState` (synchronized with `Graph`), 6 validated venue templates, 8 scenarios, versioned `2.0.0` state snapshots, and long-running JSON Lines server `crowdflow_sim_server`.
- **Phase 2 Python FastAPI Backend (`backend/`):** REST API endpoints, Pydantic validation, per-session `EngineProcessManager` (isolated child processes, stderr draining, timeouts, crash detection, graceful shutdown), CORS for port `5173`, and strict port `8010` enforcement (never `8000`).
- **Phase 3 Operational Frontend (`frontend/`):** React + TypeScript + Vite command centre with Overview, interactive top-down Venue Explorer (all 6 templates, clickable zones & pathways, contextual drawer), Simulation Studio (full backend lifecycle & config), zone occupancy Heatmaps, Queue Management, Analytics & Reports, Emergency Control, and Phase 4 renderer interface stubs (`StickmanRenderer`, `ParticleRenderer`, `ThreeDRenderer`).

Detailed notes: [docs/dsa-design.md](docs/dsa-design.md), [docs/simulation-model.md](docs/simulation-model.md), [docs/api-contract.md](docs/api-contract.md), and [docs/development-roadmap.md](docs/development-roadmap.md).

---

## 8. Build, Test, and Run Instructions (Phase 1 & Phase 2)

From the repository root (`Crowdflow/`):

```bash
# Build C++ engine and run all C++ & Python integration tests
./scripts/test_all.sh

# Run the Phase 2 C++ simulation demo and FastAPI integration smoke check
./scripts/run_integration_demo.sh

# Start the FastAPI backend on http://127.0.0.1:8010 (never port 8000)
./scripts/run_backend.sh

# In a second terminal, install & start the React frontend on http://127.0.0.1:5173
cd frontend
cp .env.example .env
npm install
npm run dev
```

Direct CMake commands:

```bash
cmake -S engine -B engine/build
cmake --build engine/build
ctest --test-dir engine/build --output-on-failure
./engine/build/crowdflow_phase1_demo
./engine/build/crowdflow_phase2_demo
```

To build with AddressSanitizer and UndefinedBehaviorSanitizer:

```bash
cmake -S engine -B engine/build -DCROWDFLOW_ENABLE_SANITIZERS=ON
cmake --build engine/build
ctest --test-dir engine/build --output-on-failure
```

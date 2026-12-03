# Crowdflow

**Intelligent Crowd Management, Crowd Flow Optimization, and Emergency Evacuation Simulation Platform**

> **Current Project Status:** **Phase 4 — Real-Time Crowd Visualization Engine** is implemented and verified on top of the Phase 1 C++20 DSA engine, Phase 2 C++20 simulation engine + FastAPI backend, and Phase 3 React + TypeScript operational console. Three live visualization modes (**Stickman 2D**, **Particle / Dot 2D**, and **3D Low-Poly Human Simulation**) consume the exact same authoritative C++ state snapshot without resetting sessions. Directional flow heatmaps and adaptive congestion-aware routing remain **planned for Phases 5–6**.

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

## 4. Real-Time Visualization Modes (Implemented in Phase 4)

All three visualization modes read exclusively from the **same C++20 simulation engine and `SimulationStateSnapshot`**, using a shared frontend normalization & smooth gait/position interpolation pipeline (`normalizeSimulationState`, `AgentInterpolator`, `ViewportCamera2D`), and support seamless live mode switching without resetting session state, elapsed ticks, or active agents:

1. **Stickman 2D** (`StickmanRenderer`, HTML Canvas 2D): articulated walking stick figures with phase-driven arm/leg stride, directional orientation, head/body/state coloring, pan/zoom camera, and optional `Labels`, `Pathways`, and `Agent IDs` overlays.
2. **Dot / Particle 2D** (`ParticleRenderer`, HTML Canvas 2D): high-contrast density halos, trajectory motion trails, heading velocity vectors for moving agents, and double-ringed indicators for queued/waiting agents.
3. **3D Human Simulation** (`ThreeDRenderer`, Three.js WebGL): instanced low-poly articulated humanoids (`MAX_AGENTS = 2500` across 6 `InstancedMesh` layers) inside a procedurally constructed 3D venue with floor, perimeter walls, elevated walkways, entrances, exits, medical booth, stalls, directional lighting/shadows, floor-clamped `OrbitControls`, projected zone labels, and automatic WebGL fallback diagnostics if WebGL is unavailable.

### Verified Phase 4 Previews (Live C++ Engine + FastAPI `:8010` + React `:5173`)

| Stickman 2D | Particle / Dot 2D | 3D Low-Poly (Three.js) |
|---|---|---|
| ![Stickman 2D](docs/screenshots/phase4_stickman_2d.png) | ![Particle 2D](docs/screenshots/phase4_particle_2d.png) | ![3D Low-Poly](docs/screenshots/phase4_3d_lowpoly.png) |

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
| Backend Communication Layer | **Python FastAPI** + **Pydantic** | **Phase 2 Implemented** (+16 MiB pipe buffer in Phase 4) | Default **`8010`** (env-configurable, conflict-checked; **never `8000`**) |
| Operational Frontend | **React + TypeScript + Vite** | **Phase 3 Implemented** | Default **`5173`** (`http://127.0.0.1:5173`) |
| 2D Visualization | **HTML Canvas 2D** (`StickmanRenderer`, `ParticleRenderer`) | **Phase 4 Implemented** | Served via Frontend |
| 3D Visualization | **Three.js** (`ThreeDRenderer` + `OrbitControls`, `three` + `@types/three`) | **Phase 4 Implemented** | Served via Frontend |

See [docs/architecture.md](docs/architecture.md), [docs/simulation-model.md](docs/simulation-model.md), and [docs/api-contract.md](docs/api-contract.md) for full details.

---

## 7. Current Phase 1–4 Implementation

- **Phase 1 Custom DSA (`engine/`):** `Graph`, `CircularQueue<T>`, `MinHeap<T>` / `MaxHeap<T>`, `HashTable<K, V>`, `DynamicArray<T>`, `bfs()`, `dfs()`, and blocked-aware `dijkstra()`.
- **Phase 2 Simulation Engine (`engine/include/simulation/`, `engine/src/simulation/`):** deterministic discrete-time `SimulationEngine`, `Agent`, `ZoneState` (backed by `CircularQueue<int>`), `PathwayState` (synchronized with `Graph`), 6 validated venue templates, 8 scenarios, versioned `2.0.0` state snapshots (extended in Phase 4 with deterministic `x`, `y`, `heading` world positions), and long-running JSON Lines server `crowdflow_sim_server`.
- **Phase 2 Python FastAPI Backend (`backend/`):** REST API endpoints, Pydantic validation, per-session `EngineProcessManager` (isolated child processes, 16 MiB stdout `StreamReader` limit for high-density snapshots, stderr draining, timeouts, crash detection, graceful shutdown), CORS for port `5173`, and strict port `8010` enforcement (never `8000`).
- **Phase 3 Operational Frontend (`frontend/`):** React + TypeScript + Vite command centre with Overview, interactive top-down Venue Explorer (all 6 templates, clickable zones & pathways, contextual drawer), Simulation Studio, zone occupancy Heatmaps, Queue Management, Analytics & Reports, and Emergency Control.
- **Phase 4 Real-Time Visualization Engine (`frontend/src/renderers/`):** `CrowdViewport` integrating live `StickmanRenderer`, `ParticleRenderer`, and WebGL instanced `ThreeDRenderer`, seamless mode switching preserving active sessions/ticks, camera zoom/fit/reset controls, overlay toggles, and smooth 260 ms gait/position interpolation (`AgentInterpolator`).

### Verified High-Density Engine Benchmark (`STADIUM`, FastAPI `:8010` + C++20 Engine)

| Target Population | Active Agents in Snapshot | Mean 1-Tick Step Latency | 10-Tick Step Latency | Mean Snapshot Payload |
|---:|---:|---:|---:|---:|
| `100` | `100` | `13.55 ms` (`p95: 15.35 ms`) | `13.81 ms` | `30,926 B` (~`30.2 KiB`) |
| `500` | `500` | `49.70 ms` (`p95: 60.74 ms`) | `49.73 ms` | `122,233 B` (~`119.4 KiB`) |
| `1,000` | `1,000` | `88.85 ms` (`p95: 94.91 ms`) | `88.02 ms` | `235,060 B` (~`229.6 KiB`) |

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

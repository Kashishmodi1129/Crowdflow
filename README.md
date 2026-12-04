# Crowdflow

**Intelligent Crowd Management, Crowd Flow Optimization, and Emergency Evacuation Simulation Platform**

> **Current Project Status:** **Phase 5 — Intelligent Crowd Management, Adaptive Routing & Emergency Evacuation** is implemented and verified on top of Phases 1–4. Crowdflow now computes authoritative real-time density heatmaps, persistence-filtered congestion alerts, dynamic weighted-Dijkstra rerouting, blocked-pathway obstruction recovery, queue monitoring & confirmed service-point redistribution, and balanced multi-exit emergency evacuation analytics. Large-scale research evaluation & final submission packaging remain **planned for Phase 6**.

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

## 5. Intelligent Crowd Management, Routing & Emergency Evacuation (Implemented in Phase 5)

- **Real-Time Density Heatmaps:** Central configurable thresholds (`Normal`, `Elevated`, `High`, `Critical`), $O(A)$ coordinate-space spatial grid aggregation rendered live across Stickman 2D, Particle 2D, and Three.js 3D viewports, and honest separation of zone occupancy % from unavailable zone physical $m^2$ areas.
- **Congestion Detection Engine:** Persistence-, cooldown-, and hysteresis-filtered alerts across zones and pathways (`OVER_CAPACITY`, `QUEUE_SPILLOVER`, `HIGH_DENSITY`, `ENTRANCE_EXIT_BOTTLENECK`, `PATHWAY_BOTTLENECK`, `IMBALANCED_FLOW`, `STATIONARY_ACCUMULATION`) with human-readable explanations.
- **Adaptive Congestion-Aware Routing:** Custom C++ weighted Dijkstra (`dijkstraWeighted` using `MinHeap` and `HashTable`) with `route_cost = distance_cost + congestion_penalty + capacity_penalty + safety_penalty`, 12% hysteresis improvement gate, and 4-tick anti-oscillation cooldown.
- **Blocked Pathway Detection & Controls:** Live block/unblock and emergency-only corridor controls in **Routing & Pathways** and **Venue Explorer** that reroute affected visitors and track any isolated/stranded agents.
- **Queue Monitoring & Optimization:** Queue length, arrival/service rates, estimated wait time, growth rate, overflows, corridor interference, operator-confirmed redirection/throttling actions, and explicit advisory-only counter notices.
- **Emergency Evacuation & Analytics:** Triggerable emergency workflows (`FIRE_HAZARD`, `CROWD_SURGE`, `CRITICAL_OVERCROWDING`, `BLOCKED_PRIMARY_EXIT`, `MULTIPLE_BLOCKED_PATHWAYS`, `CUSTOM`), balanced multi-exit demand splitting, unreachable/stranded reporting, and structured evacuation reports clearly labeled as simulation decision-support models.

### Verified Phase 5 Interfaces (Live C++ Engine + FastAPI `:8010` + React `:5173`)

| Heatmaps & Congestion Alerts | Adaptive Routing & Corridors | Queue Optimization | Emergency Evacuation & Report |
|---|---|---|---|
| ![Heatmaps](docs/screenshots/phase5_heatmap.png) | ![Routing](docs/screenshots/phase5_routing.png) | ![Queues](docs/screenshots/phase5_queues.png) | ![Emergency](docs/screenshots/phase5_emergency.png) |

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

## 7. Current Phase 1–5 Implementation

- **Phase 1 Custom DSA (`engine/`):** `Graph`, `CircularQueue<T>`, `MinHeap<T>` / `MaxHeap<T>`, `HashTable<K, V>`, `DynamicArray<T>`, `bfs()`, `dfs()`, `dijkstra()`, and Phase 5 dynamic `dijkstraWeighted()`.
- **Phase 2 & 5 Simulation Engine (`engine/include/simulation/`, `engine/src/simulation/`):** deterministic discrete-time `SimulationEngine`, `Agent`, `ZoneState`, `PathwayState`, 6 venue templates, 8 scenarios, versioned `2.0.0` snapshots extended with `intelligence` (density grid, zone analytics, congestion alerts, routing decisions, queue recommendations, and multi-exit emergency evacuation state), in [simulation_engine.cpp](engine/src/simulation/simulation_engine.cpp) and [simulation_intelligence.cpp](engine/src/simulation/simulation_intelligence.cpp).
- **Phase 2 & 5 FastAPI Backend (`backend/`):** REST API endpoints (`/heatmap`, `/congestion`, `/routing`, `/pathways/block`, `/queues`, `/queues/recommendations/apply`, `/emergency/*`, `/intelligence/thresholds`), Pydantic validation, per-session `EngineProcessManager` (16 MiB stdout `StreamReader` limit), CORS for port `5173`, and port `8010` enforcement (never `8000`).
- **Phase 3–5 Operational Frontend & Visualization (`frontend/`):** Interactive Venue Explorer (with live pathway block/unblock), Simulation Studio (`StickmanRenderer`, `ParticleRenderer`, `ThreeDRenderer` with live thermal heatmap & 4-state pathway overlays), **Heatmaps**, **Routing & Pathways**, **Queue Management**, **Analytics & Reports**, and **Emergency Control**.

### Verified High-Density Engine Benchmark (`STADIUM`, FastAPI `:8010` + C++20 Engine)

| Target Population | Active Agents | Step 1t Mean (`p95`) | Snapshot Bytes | `/heatmap` Latency | `/routing/recalculate` | `/emergency/trigger` | `/emergency/report` |
|---:|---:|---:|---:|---:|---:|---:|---:|
| `100` | `100` | `29.16 ms` (`40.51 ms`) | `53,261 B` | `21.53 ms` | `32.22 ms` | `179.83 ms` | `4.88 ms` (`2,585 B`) |
| `500` | `500` | `96.28 ms` (`139.38 ms`) | `149,320 B` | `55.01 ms` | `73.82 ms` | `90.44 ms` | `5.49 ms` (`2,600 B`) |
| `1,000` | `1,000` | `103.06 ms` (`131.71 ms`) | `269,828 B` | `133.41 ms` | `107.75 ms` | `151.66 ms` | `6.47 ms` (`2,617 B`) |
| `2,000` | `2,000` | `241.65 ms` (`270.42 ms`) | `502,787 B` | `175.91 ms` | `220.86 ms` | `206.86 ms` | `6.37 ms` (`5,286 B`) |

### Known Limitations

- Venue templates specify zone `(x, y)` coordinates and maximum crowd capacity (`max_capacity`) rather than zone floor geometry in $m^2$; physical persons/$m^2$ per zone is therefore reported as **Unavailable** while coordinate-space grid cells report modeled cell density clearly.
- Counter staffing adjustments remain **Advisory Only** unless operator-configured `service_rate` overrides are chosen at creation, avoiding fabricated extra booths.
- `EMERGENCY_EVACUATION` and emergency reports are **simulation decision-support models** assuming deterministic ticks and template capacities; they are not real-world safety certifications.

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

# Crowdflow

**Intelligent Crowd Management, Crowd Flow Optimization, and Emergency Evacuation Simulation Platform**

[![Repository](https://img.shields.io/badge/GitHub-Kashishmodi1129%2FCrowdflow-blue)](https://github.com/Kashishmodi1129/Crowdflow)
**Phases 1–6 Complete · Production Verified · Zero-STL C++20 DSA Engine + FastAPI (`:8010`) + React / Three.js (`:5173`)**

---

## 1. Project Overview & Real-World Problem Statement

Large-scale public events—stadium matches, campus festivals, music concerts, religious gatherings, conventions, and temporary outdoor assemblies—regularly face localized crowd surges, queue spillovers into transit walkways, sudden corridor obstructions, and delayed emergency evacuations. Static floor-plan capacity counts cannot model how bottlenecks back-propagate across interconnected paths over time.

**Crowdflow** solves this problem as an interactive, deterministic simulation and operational decision-support platform. Venues are modeled as weighted, capacity-constrained spatial graphs inside a **custom STL-free C++20 engine** (`crowdflow_sim_server`), exposed over isolated child-process JSON Lines pipes via **Python FastAPI** (`:8010`), and rendered through a **React + TypeScript + Vite** operational command console (`:5173`) across **Stickman 2D**, **Particle 2D**, and **3D Low-Poly Instanced** views fed by one authoritative simulation state.

---

## 2. Key Features & Completed Phase 1–6 Capabilities

- **Phase 1 — Zero-STL C++20 Custom DSA Engine:** From-scratch `Graph` (manual adjacency lists + intrusive slot free-list + `HashTable` ID index), bounded/resizable `CircularQueue<T>`, `MinHeap<T>` / `MaxHeap<T>` (Floyd $O(n)$ `heapify`), open-addressed `HashTable<K, V>` (SplitMix64 + FNV-1a + tombstones), `DynamicArray<T>`, `bfs`, `dfs`, blocked-aware `dijkstra`, and weighted `dijkstraWeighted`.
- **Phase 2 — Deterministic Crowd Simulation Engine & FastAPI (`:8010`):** Discrete-time (`1.0 s` tick) `SimulationEngine` using SplitMix64 + Xorshift64* PRNG, 6 validated venue templates, 8 scenario modes, JSON Lines IPC (`16 MiB` `StreamReader` pipe limit), Pydantic schema validation, and explicit port `8000` rejection.
- **Phase 3 — Operational Frontend & Interactive Venue Explorer (`:5173`):** Eight dedicated views (**Overview**, **Venue Explorer**, **Simulation Studio**, **Heatmaps**, **Routing & Pathways**, **Queue Management**, **Analytics & Reports**, **Emergency Control**) with clickable zones/corridors and lifecycle controls.
- **Phase 4 — Unified 2D & 3D Real-Time Crowd Renderers:** Seamless live switching across **Stickman 2D**, **Particle 2D**, and **Three.js 3D Low-Poly Instanced Humanoids** (`MAX_AGENTS = 2500` across 6 GPU `InstancedMesh` layers) driven from the exact same `schema_version: "2.0.0"` snapshot coordinates `(x, y, heading)`.
- **Phase 5 — Intelligent Crowd Management & Multi-Exit Evacuation:** Single-pass $O(A)$ coordinate-space density grid, 9-rule persistence/hysteresis congestion detector, `dijkstraWeighted` adaptive routing (`12%` improvement gate + `4`-tick anti-oscillation cooldown), live corridor blocking/`EMERGENCY_ONLY` switching, operator-confirmed queue redistribution, and balanced multi-exit evacuation with `stranded_agents` detection and decision-support disclaimers.
- **Phase 6 — Benchmarks, Academic Paper & Capstone Documentation:** Reproducible `100–3,000` agent C++ / HTTP / Chrome benchmarks, 20-section [`research/research-paper.md`](research/research-paper.md) with 12 verified academic citations, [`docs/viva-preparation.md`](docs/viva-preparation.md), [`docs/demo-walkthrough.md`](docs/demo-walkthrough.md), installation/testing guides, and full CI/browser verification.

---

## 3. Supported Venue Templates & Operational Scenarios

### Six Reusable Venue Templates (`engine/src/simulation/venue_template.cpp`)

| Template Key | Venue Category | Zones ($V$) | Directed Pathways ($E$) | Entrances | Exits | Verified Egress Stranded |
|---|---|---:|---:|---:|---:|---:|
| `STADIUM` | Stadium and Sports Arena | 14 | 44 | 3 | 2 | `0` |
| `COLLEGE_FEST` | College Festival and Campus Event | 12 | 38 | 1 | 2 | `0` |
| `CONCERT` | Music Concert and Live Performance | 12 | 36 | 2 | 2 | `0` |
| `RELIGIOUS_GATHERING` | Religious Gathering and Procession | 10 | 30 | 2 | 3 | `0` |
| `EXHIBITION_CONVENTION` | Exhibition and Convention Centre | 12 | 36 | 1 | 2 | `0` |
| `LARGE_PUBLIC_EVENT` | Large Public Event and Temporary Venue | 11 | 34 | 2 | 2 | `0` |

### Eight Operational Scenarios

- `NORMAL_CROWD` — Balanced arrival and service rates
- `PEAK_HOUR_RUSH` — High entrance gate & hub surge pressure
- `QUEUE_OVERLOAD` — Service queues intentionally saturated for bottleneck testing
- `STALL_CLOSURE` — Closure of chosen service points with visitor redirection
- `SUDDEN_CROWD_SURGE` — Localized surge injection around target hubs
- `BLOCKED_PATHWAY` — Dynamic corridor obstructions triggering adaptive Dijkstra reroutes
- `EMERGENCY_EVACUATION` — Priority (`2.20 m/s`) multi-exit evacuation & clearance analytics
- `CUSTOM` — Custom arrival rate, service rate, population, duration, and random seed

---

## 4. Visualization Modes & Verified Screenshots

All visualization modes consume the exact same authoritative backend `SimulationStateSnapshot` without client-side pathfinding:

| Overview (`Crowdflow Command v1.0`) | Stickman 2D (`StickmanRenderer`) | Particle / Dot 2D (`ParticleRenderer`) | 3D Low-Poly (`ThreeDRenderer`) |
|---|---|---|---|
| ![Overview](docs/screenshots/phase6_overview.png) | ![Stickman 2D](docs/screenshots/phase4_stickman_2d.png) | ![Particle 2D](docs/screenshots/phase4_particle_2d.png) | ![3D Low-Poly](docs/screenshots/phase4_3d_lowpoly.png) |

| Heatmaps & Congestion Alerts | Adaptive Routing & Corridors | Queue Optimization | Emergency & Analytics Reports |
|---|---|---|---|
| ![Heatmaps](docs/screenshots/phase5_heatmap.png) | ![Routing](docs/screenshots/phase5_routing.png) | ![Queues](docs/screenshots/phase5_queues.png) | ![Analytics](docs/screenshots/phase6_analytics.png) |

Emergency control report preview: [`docs/screenshots/phase5_emergency.png`](docs/screenshots/phase5_emergency.png)

---

## 5. System Architecture

```text
React + TypeScript + Vite UI (http://127.0.0.1:5173)
  ├── Overview · Venue Explorer · Simulation Studio · Heatmaps
  ├── Routing & Pathways · Queue Management · Analytics & Reports · Emergency Control
  └── Shared Normalization & Interpolation -> Stickman 2D / Particle 2D / Three.js 3D
        │ HTTP REST + JSON (schema_version 2.0.0)
Python FastAPI Service (http://127.0.0.1:8010 — port 8000 explicitly rejected)
  ├── Pydantic Validation · CORS (:5173) · Port Conflict Detection
  └── EngineProcessManager (Per-Session Async Lock + 16 MiB stdout StreamReader)
        │ stdin / stdout JSON Lines
C++20 Simulation, Intelligence & Custom DSA Engine (`crowdflow_sim_server`)
  ├── Custom DSA: Graph, CircularQueue, MinHeap/MaxHeap, HashTable, DynamicArray, bfs/dfs/dijkstra/dijkstraWeighted
  ├── Simulation Core: Agent, ZoneState, PathwayState, DeterministicRng (SplitMix64 + Xorshift64*)
  └── Intelligence: O(A) Spatial Density Grid, 9-Rule Congestion Detector, Weighted Rerouting, Queue Opt, Multi-Exit Egress
```

Full architectural specification: [`docs/architecture.md`](docs/architecture.md) · [`docs/api-contract.md`](docs/api-contract.md)

---

## 6. Custom DSA Highlights

Every custom structure in [`engine/include/`](engine/include/) avoids standard STL containers (`std::vector`, `std::list`, `std::map`, `std::unordered_map`, `std::queue`, `std::priority_queue`, `std::set`):

- **`Graph`** — Adjacency-list slots with intrusive free-list reuse + `HashTable<int, size_t>` vertex lookup ($O(1)$ expected).
- **`CircularQueue<T>`** — Fixed bounded ring queues (`tryEnqueue`) for service booths and dynamic ring doubling for BFS.
- **`BinaryHeap<T>` (`MinHeap` / `MaxHeap`)** — Raw binary tree arrays with $O(n)$ bottom-up Floyd `heapify`.
- **`HashTable<K, V>`** — Open-addressed linear probing with SplitMix64 / FNV-1a hashes, tombstone preservation, and `effectiveLoadFactor` compaction.
- **`dijkstraWeighted`** — Shared core extending `dijkstra` with composite route-cost evaluation ($O((V + E)\log V)$).

Full complexity analysis: [`docs/dsa-design.md`](docs/dsa-design.md) · [`docs/simulation-model.md`](docs/simulation-model.md)

---

## 7. Quick-Start Installation & Port Policy

> [!IMPORTANT]
> **Never use port `8000`.** Crowdflow enforces backend port **`8010`** (`http://127.0.0.1:8010`) and frontend port **`5173`** (`http://127.0.0.1:5173`).

```bash
# 1. Build C++20 engine
./scripts/build_engine.sh

# 2. Configure Python backend virtualenv & dependencies
cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && cd ..

# 3. Configure React + TypeScript frontend
cd frontend && cp .env.example .env && npm install && cd ..

# 4. Run Backend (Terminal 1, port 8010) and Frontend (Terminal 2, port 5173)
./scripts/run_backend.sh
cd frontend && npm run dev
```

Detailed instructions & offline CMake notes: [`docs/installation-guide.md`](docs/installation-guide.md)

---

## 8. Running Tests & Verification

```bash
# Full verification pipeline (C++ build + CTest + Pytest + TypeScript + Vitest + Vite build)
./scripts/test_all.sh

# AddressSanitizer + UndefinedBehaviorSanitizer C++ test run
./scripts/build_engine.sh --asan && ctest --test-dir engine/build --output-on-failure

# C++ -> FastAPI live integration smoke demo
./scripts/run_integration_demo.sh

# Phase 6 benchmark & multi-venue suite (requires backend running on :8010)
python3 research/run_benchmarks.py
```

Detailed testing instructions: [`docs/testing-guide.md`](docs/testing-guide.md)

---

## 9. Benchmark & Performance Highlights (`100–3,000` Agents)

Measured on `macOS 12.7.6` (`Intel Core i5-5350U @ 1.80 GHz`, `4` logical cores, `8.0 GB RAM`, Apple Clang `14.0.0`, `STADIUM`, `NORMAL_CROWD`, `seed=42`):

| Active Agents | C++ Step Mean (`p95`) | C++ Intel Pass | C++ RSS | FastAPI `/step` Mean (`p95`) | Snapshot JSON |
|---:|---:|---:|---:|---:|---:|
| `100` | `18.49 ms` (`19.53 ms`) | `7.63 ms` | `2.65 MB` | `24.38 ms` (`26.76 ms`) | `59,060 B` |
| `500` | `48.27 ms` (`50.14 ms`) | `9.69 ms` | `3.40 MB` | `90.86 ms` (`200.93 ms`) | `151,854 B` |
| `1,000` | `83.73 ms` (`87.92 ms`) | `10.90 ms` | `4.43 MB` | `118.71 ms` (`170.05 ms`) | `270,783 B` |
| `2,000` | `190.28 ms` (`460.18 ms`) | `15.44 ms` | `6.55 MB` | `183.18 ms` (`207.88 ms`) | `511,173 B` |
| `3,000` | `249.85 ms` (`310.63 ms`) | `14.58 ms` | `8.41 MB` | `350.86 ms` (`613.80 ms`) | `734,320 B` |

Chrome headless (`SwiftShader`) frame timings (`100–1,000` agents) and all six venue test results are detailed in [`research/benchmark-report.md`](research/benchmark-report.md) and [`research/benchmark_results.json`](research/benchmark_results.json).

---

## 10. Documentation, Research Paper & Viva Resources

| Artifact | Link | Purpose |
|---|---|---|
| **Capstone Research Paper** | [`research/research-paper.md`](research/research-paper.md) | 20-section technical paper with verified academic citations & empirical analysis |
| **Benchmark Report & Script** | [`research/benchmark-report.md`](research/benchmark-report.md) · [`research/run_benchmarks.py`](research/run_benchmarks.py) | Systematic `100–3,000` agent evaluation & `Tests A–F` |
| **Installation Guide** | [`docs/installation-guide.md`](docs/installation-guide.md) | Prerequisites, `.venv`, `.env`, offline CMake & troubleshooting |
| **Testing Guide** | [`docs/testing-guide.md`](docs/testing-guide.md) | CTest, Sanitizers, Pytest, Vitest & benchmark suite commands |
| **Demo Walkthrough** | [`docs/demo-walkthrough.md`](docs/demo-walkthrough.md) | 5–7 minute guided presentation script |
| **Viva Preparation (44 Q&A)** | [`docs/viva-preparation.md`](docs/viva-preparation.md) | Deep DSA, C++20, IPC, routing, WebGL & limitation Q&A |
| **Project Summary** | [`docs/project-summary.md`](docs/project-summary.md) | One-liner, 100-word abstract, 250-word overview & contributions |
| **Architecture & API Docs** | [`docs/architecture.md`](docs/architecture.md) · [`docs/api-contract.md`](docs/api-contract.md) · [`docs/dsa-design.md`](docs/dsa-design.md) · [`docs/simulation-model.md`](docs/simulation-model.md) · [`docs/project-overview.md`](docs/project-overview.md) · [`docs/development-roadmap.md`](docs/development-roadmap.md) | Deep engineering design specs & phase history |

---

## 11. Repository Structure

```text
Crowdflow/
├── engine/      # C++20 custom DSA headers/sources, deterministic simulation engine & CTest suites
├── backend/     # Python FastAPI REST API (:8010), Pydantic schemas, EngineProcessManager & pytest
├── frontend/    # React + TypeScript + Vite console (:5173), 2D/3D renderers & Vitest suites
├── research/    # Capstone research paper, benchmark report, raw JSON results & benchmark runner
├── docs/        # Architecture, DSA, simulation, API, installation, testing, demo, viva & screenshots
└── scripts/     # Build, test_all, run_backend (:8010) & integration demo scripts
```

---

## 12. Known Limitations & Safety Disclaimer

- **Unavailable Physical Floor Area ($\text{m}^2$):** Venue templates encode `(x, y)` center points and nominal capacity limits without CAD floor-area polygons; `density_per_sqm` is explicitly marked unavailable (`null`), while occupancy ratios and modeled $10 \times 7$ grid densities are reported honestly.
- **Advisory Queue Staffing:** Counter allocation suggestions carry an explicit `ADVISORY ONLY` boundary to avoid inventing unmodeled physical service counters.
- **Decision-Support Boundary:** Crowdflow is a simulation and analytical planning platform—not a certified real-world fire code or life-safety egress sign-off tool.
- **Scale & Rendering Ceiling:** Full-snapshot JSON IPC (`~734 KB` at `3,000` agents) limits real-time 1-second HTTP stepping around `2,000–3,000` agents on dual-core CPUs, and `ThreeDRenderer` caps simultaneous instanced 3D humanoids at `MAX_AGENTS = 2500`.

---

## 13. Author & Repository

- **Maintainer / GitHub Owner:** [`Kashishmodi1129`](https://github.com/Kashishmodi1129)
- **Repository:** [`https://github.com/Kashishmodi1129/Crowdflow`](https://github.com/Kashishmodi1129/Crowdflow)

# Crowdflow Development Roadmap

Crowdflow is developed incrementally across six phases. Each phase builds on verified artifacts from prior phases.

---

## Phase 1 — Foundation and Custom DSA Engine (**Implemented**)

- Establish clean repository layout (`engine/`, `docs/`, `backend/`, `frontend/`, `research/`, `scripts/`).
- Implement STL-container-free C++20 custom data structures:
  - Manually managed adjacency-list `Graph` with venue zone metadata, directed/undirected edges, capacity/load/blocked status, duplicate prevention, and vertex/edge deletion.
  - Array-based `CircularQueue` with wraparound and safe resizing.
  - Array-based `MinHeap` and `MaxHeap` with $O(n)$ bottom-up `heapify`.
  - Open-addressed `HashTable` with linear probing, tombstones, load-factor tracking, and rehashing.
- Implement `bfs`, `dfs`, and blocked-aware `dijkstra` shortest-path routing.
- Build with CMake (`C++20`) and verify with automated unit tests and sanitizers.

---

## Phase 2 — Simulation Engine and FastAPI (**Implemented**)

- Implemented the deterministic C++20 crowd simulation engine (`SimulationEngine`, `Agent`, `ZoneState`, `PathwayState`), six validated venue templates, and all eight scenario modes using Phase 1 DSA and baseline Dijkstra routing.
- Implemented `crowdflow_sim_server` using a JSON Lines protocol over `stdin`/`stdout` with `nlohmann/json` (`v3.11.3`).
- Built the Python **FastAPI** backend service in `backend/` with Pydantic validation, isolated per-session `EngineProcessManager`, and strict port `8010` configuration (never `8000`).
- Verified with C++ unit tests, Python unit tests, and real C++ -> FastAPI integration tests.

---

## Phase 3 — Professional Frontend and Interactive Venue (**Implemented**)

- Built the **React + TypeScript + Vite** operational console in `frontend/` (default port `5173`, `VITE_API_BASE_URL=http://127.0.0.1:8010`).
- Implemented Overview, interactive top-down Venue Explorer for all 6 templates with clickable zones & pathways and `Configure Simulation` pre-fill, Simulation Studio with full lifecycle controls, zone occupancy Heatmaps, Queue Management, Analytics & Reports, and Emergency Control.
- Prepared Phase 4 renderer interface stubs (`StickmanRenderer`, `ParticleRenderer`, `ThreeDRenderer`).

---

## Phase 4 — Stickman, Particle, and 3D Simulation (**Implemented**)

- Extended C++20 `AgentSnapshot` (`x`, `y`, `heading` deterministic world coordinates) and FastAPI subprocess `StreamReader` (`16 MiB` limit) for high-density live snapshots.
- Implemented **Stickman 2D** (`StickmanRenderer`) and **Dot / Particle 2D** (`ParticleRenderer`) on HTML Canvas 2D with zoom/pan/fit/reset camera controls and `Labels` / `Pathways` / `Agent IDs` toggles.
- Implemented **3D Human Simulation** (`ThreeDRenderer`) in **Three.js** using instanced low-poly humanoid meshes (`MAX_AGENTS = 2500`), procedural venue structures, lighting/shadows, floor-clamped `OrbitControls`, and WebGL fallback diagnostics.
- Connected all three renderers via `CrowdViewport` to the exact same C++20 simulation engine and live simulation state, verified at 100 / 500 / 1,000 agents and end-to-end in headless Chrome.

---

## Phase 5 — Heatmaps, Adaptive Routing, and Emergency Evacuation (**Implemented**)

- Implemented $O(A)$ spatial density grid, zone occupancy/flow/speed telemetry, configurable Green/Yellow/Orange/Red thresholds, and thermal overlays across Stickman 2D, Particle 2D, and 3D Low-Poly viewports.
- Implemented persistence-filtered congestion alert engine, custom `dijkstraWeighted` route-cost optimization with anti-oscillation hysteresis, manual/emergency corridor blocking (`OPEN` / `CONGESTED` / `BLOCKED` / `EMERGENCY_ONLY`), confirmed queue redistribution actions, and balanced multi-exit evacuation analytics with stranded-agent tracking and **Routing & Pathways** dashboard.
- Verified with expanded C++ DSA/simulation tests, FastAPI integration tests (`13/13`), frontend Vitest checks (`12/12`), 100–2,000 agent benchmarks, and headless Chrome E2E verification.

---

## Phase 6 — Testing, Research, and Submission (**Planned**)

- Conduct stress testing, large-population benchmarks, and evacuation latency evaluations in `research/`.
- Complete end-to-end integration verification across C++ engine, FastAPI backend, and React/Three.js/Canvas frontend.
- Finalize academic/engineering documentation and release artifacts.

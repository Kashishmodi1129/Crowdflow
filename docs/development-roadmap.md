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

## Phase 3 — Professional Frontend and Interactive Venue (**Planned**)

- Scaffold **React + TypeScript + Vite** operational UI (default port `5173`).
- Design realistic top-down venue floor plans for stadiums, college festivals, concerts, religious gatherings, exhibitions, and public gatherings.
- Implement clickable venue locations (`Food Stall A`, `Ticket Counter`, `Main Entrance`, `Security Check`, `Stage`, `Washroom`, `Medical Booth`, `Emergency Exit`) with contextual panels.
- Add scenario controls (population, arrival rate, service rate, duration, seed) and playback controls (play, pause, resume, reset, simulation speed, camera controls).

---

## Phase 4 — Stickman, Particle, and 3D Simulation (**Planned**)

- Implement **Stickman 2D** and **Dot / Particle 2D** modes on HTML Canvas.
- Implement **3D Human Simulation** in **Three.js** using original low-poly human assets and an isometric/top-down GTA-inspired camera perspective.
- Connect all three visualization modes to the exact same C++20 simulation engine and live simulation state.

---

## Phase 5 — Heatmaps, Adaptive Routing, and Emergency Evacuation (**Planned**)

- Add dynamic green/yellow/orange/red occupancy heatmap and directional flow heatmap overlays.
- Implement live occupancy, crowd count, queue metrics, congestion detection, and queue optimization analytics.
- Implement adaptive congestion-aware routing that dynamically weighs corridor load/capacity and handles blocked exits and emergency evacuation rerouting.
- Add side-by-side scenario comparison analytics.

---

## Phase 6 — Testing, Research, and Submission (**Planned**)

- Conduct stress testing, large-population benchmarks, and evacuation latency evaluations in `research/`.
- Complete end-to-end integration verification across C++ engine, FastAPI backend, and React/Three.js/Canvas frontend.
- Finalize academic/engineering documentation and release artifacts.

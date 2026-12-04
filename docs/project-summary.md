# Crowdflow Project Summary & Executive Overview

---

## 1. One-Line Pitch

**Crowdflow** is a deterministic **C++20**, **FastAPI**, and **React + Three.js** crowd-management and emergency-evacuation simulation platform featuring zero-STL custom data structures, real-time spatial heatmaps, anti-oscillating adaptive routing, operator-confirmed queue optimization, and synchronized 2D/3D crowd visualization.

---

## 2. 100-Word Abstract

**Crowdflow** solves congestion forecasting and emergency egress decision-support for high-density public venues through a strict single-source-of-truth three-tier architecture. At its core lies an STL-container-free **C++20** engine (`crowdflow_sim_server`) implementing custom `Graph`, `CircularQueue`, `MinHeap`/`MaxHeap`, `HashTable`, and weighted `dijkstraWeighted` routing across six validated venue templates. A **Python FastAPI** layer (`:8010`, `16 MiB` pipe IPC) streams authoritative snapshots to a **React + TypeScript** console (`:5173`) driving **Stickman 2D**, **Particle 2D**, and **3D Low-Poly** WebGL views simultaneously. Tested from `100` to `3,000` agents, Crowdflow executes native steps in `18.5–249.9 ms` (`2.65–8.41 MB` RSS) with zero stranded evacuees across all six venues.

---

## 3. 250-Word Comprehensive Project Overview

Large public gatherings routinely face cascading crowd bottlenecks triggered by queue spillovers, sudden localized surges, corridor obstructions, and unbalanced exit usage during emergencies. Static occupancy estimates miss temporal back-propagation across connected pathways, while browser-only animations frequently separate visual motion from real graph routing logic.

**Crowdflow** bridges algorithmic rigor and operational usability across six engineering phases. Its **Phase 1–2 C++20 core** forbids high-level STL containers (`std::vector`, `std::map`, `std::unordered_map`, `std::queue`, `std::priority_queue`, `std::set`) in favor of hand-crafted contiguous `Graph` adjacency slots, SplitMix64/FNV-1a tombstone-aware `HashTable` indices, bounded `CircularQueue` service buffers, Floyd-$O(n)$ `BinaryHeap` structures, and deterministic `Xorshift64*` discrete-time stepping.

Built atop this substrate, **Phase 3–5 intelligence and visualization modules** compute single-pass $O(A)$ density heatmaps, 9-rule persistence- and hysteresis-filtered congestion alerts, dynamic weighted Dijkstra rerouting guarded by a `12%` improvement gate and `4`-tick anti-oscillation cooldown, live corridor block/emergency-only enforcement, operator-confirmed queue redirections, and balanced multi-exit evacuation demand allocation. Every frontend viewport (**Overview**, **Venue Explorer**, **Simulation Studio**, **Heatmaps**, **Routing & Pathways**, **Queue Management**, **Analytics & Reports**, and **Emergency Control**) consumes one versioned `2.0.0` backend snapshot stream, switching seamlessly between Stickman 2D, Particle 2D, and 6-layer `InstancedMesh` 3D humanoids (`MAX_AGENTS = 2500`). Across full Phase 6 verification—covering CTest, Pytest, Vitest, Chrome E2E, six multi-venue drills, and `100–3,000` agent benchmarks—Crowdflow achieves linear C++ memory compactness (`<= 8.41 MB` RSS) while explicitly flagging modeling boundaries and decision-support disclaimers.

---

## 4. Key Technical Contributions

1. **Zero-STL Custom C++20 DSA Suite (`crowdflow::dsa`):** Complete from-scratch `Graph` (intrusive free-list + hash lookup), `CircularQueue`, `MinHeap`/`MaxHeap`, `HashTable` (linear probing, tombstones, load-factor purge/rehash), `DynamicArray`, `bfs`, `dfs`, `dijkstra`, and `dijkstraWeighted`.
2. **Isolated Subprocess JSON Lines IPC (`16 MiB` Pipe):** Per-session `crowdflow_sim_server` child lifecycle managed safely by FastAPI `EngineProcessManager` (`:8010`, port `8000` strictly rejected).
3. **Single-Source-of-Truth 2D/3D Renderers:** `normalizeSimulationState` + `AgentInterpolator` powering Canvas **Stickman 2D**, **Particle 2D**, and GPU-instanced Three.js **3D Low-Poly** without client-side pathfinding divergence.
4. **Anti-Oscillating Routing & Balanced Evacuation:** `12%` hysteresis gate + `4`-tick cooldown preventing route ping-ponging, paired with exit-occupancy and demand-weighted multi-exit evacuation.
5. **Verified Empirical Benchmarks (`100–3,000` Agents):** Full reproducible evaluation across native C++, HTTP API, Chrome rendering, six venue templates, and operational scenarios `Tests A–E`.

---

## 5. Differentiators & Engineering Honesty

- **Epistemic Transparency:** Reports physical `density_per_sqm` as `Unavailable` (`null`) rather than inventing floor $m^2$ geometry; labels unmodeled staffing suggestions `ADVISORY ONLY`; flags disconnected evacuees as `stranded = true`; marks `EvacuationReport` metrics explicitly as simulation decision-support outputs.
- **Human-in-the-Loop Controls:** Queue redirects and arrival throttles require explicit operator confirmation (`Apply Optimization` -> `Confirm Execute`) before modifying live routing weights.

---

## 6. Known Limitations & Future Scope

| Limitation | Future Upgrade |
|---|---|
| Full-snapshot JSON IPC (`~734 KB` at `3,000` agents) raises HTTP `/step` to `351 ms` mean / `614 ms` p95 | Switch to incremental delta snapshots or binary WebSocket/FlatBuffers framing |
| Venue templates store `(x, y)` points & nominal capacities rather than $m^2$ polygons | Import GeoJSON/CAD venue polygons for true Fruin $\text{persons/m}^2$ LOS grading |
| Mesoscopic speed attenuation without rigid-body contact forces | Hybridize localized Social Force / collision separation at narrow exit choke points |
| `ThreeDRenderer` caps visible 3D instanced agents at `MAX_AGENTS = 2500` | Dynamic chunked instancing or GPU LOD clustering for `5,000–20,000` visitors |

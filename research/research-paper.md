# Crowdflow: A Deterministic C++20 Graph Simulation, Adaptive Routing, and Multi-Mode Visualization Platform for High-Density Crowd Management and Emergency Evacuation

**Author:** KashishModi1129 (`Kashishmodi1129`)  
**Repository:** [https://github.com/Kashishmodi1129/Crowdflow](https://github.com/Kashishmodi1129/Crowdflow)  
**Target Branch:** `main` · **Release Milestone:** Phase 6 Capstone Completion  

---

## 1. Abstract

High-density public gatherings—spanning stadiums, campus festivals, live concerts, religious processions, exhibitions, and temporary event grounds—face nonlinear crowd bottlenecks, queue spillovers, obstructed corridors, and delayed emergency evacuations. Existing academic and operational tools frequently separate custom graph data structures, live congestion intelligence, and multi-mode operator visualization, or force discrete-event simulators to duplicate state on the client side.

This paper presents **Crowdflow**, an end-to-end deterministic crowd management and emergency evacuation decision-support platform built on a strict **single-source-of-truth** three-tier architecture: (1) a custom, STL-container-free **C++20** simulation and data-structures engine (`crowdflow_sim_server`) communicating via JSON Lines over OS pipes; (2) a **Python FastAPI** orchestration layer (`:8010`) with Pydantic validation, process isolation, and a 16 MiB pipe `StreamReader` buffer; and (3) a **React + TypeScript + Vite** operational command console (`:5173`) driving three synchronized renderers—**Stickman 2D** (Canvas), **Particle 2D** (Canvas), and **3D Low-Poly Instanced Humanoids** (Three.js WebGL)—from a single versioned `2.0.0` snapshot schema.

On top of custom `Graph`, `CircularQueue<T>`, `MinHeap`/`MaxHeap`, open-addressed `HashTable<K,V>`, `bfs`, `dfs`, and `dijkstraWeighted` implementations, Crowdflow executes $O(A)$ coordinate-space density aggregation, persistence- and hysteresis-filtered congestion alerts, anti-oscillating weighted rerouting (`12%` improvement gate, `4`-tick cooldown), operator-confirmed queue redistribution, and load-balanced multi-exit emergency evacuation with explicit stranded-agent detection. Across systematic benchmarks from `100` to `3,000` active agents on an Intel Core i5-5350U (1.80 GHz, 8 GB RAM), native C++ 1-tick step times scale linearly from `18.49 ms` (`100` agents, `2.65 MB` RSS) to `249.85 ms` (`3,000` agents, `8.41 MB` RSS), FastAPI end-to-end step latency spans `24.38 ms` to `350.86 ms`, and all six venue topologies (`10`–`14` zones) achieve `0` stranded agents under simulated multi-exit evacuation once corridors are unobstructed. We document concrete scalability bounds, physical area metric honesty (`density_per_sqm` reported unavailable where template $m^2$ geometry is unmodeled), and software-WebGL rendering ceilings to guide reproducible academic extension and safe operational interpretation.

---

## 2. Keywords

Crowd Simulation · Pedestrian Dynamics · Emergency Evacuation · Custom Data Structures (C++20) · Weighted Dijkstra Routing · Spatial Density Heatmaps · Queue Optimization · Multi-Exit Load Balancing · Single-Source-of-Truth Architecture · Three.js Instanced Rendering

---

## 3. Introduction & Problem Statement

Large-scale public venues operate near capacity thresholds where minor local disruptions trigger global congestion cascades. When an exhibition walkway narrows, a food court queue spills into a concourse, or an exit gate closes during a hazard, static capacity spreadsheets fail to capture dynamic feedback loops: stalled arrivals back-propagate along feeder corridors, travelers choose myopic greedy paths that overload secondary hubs, and operators lack a unified view linking live spatial heatmaps, corridor loads, queue dwell pressures, and remaining exit headroom.

Conversely, purely microscopic physics simulations (e.g., high-frequency continuous force integration over thousands of interacting body ellipses) can demand specialized desktop clusters, whereas standalone frontend animations frequently fabricate client-side trajectories divorced from validated routing graphs. For engineering education, operations research, and pre-event planning tabletop exercises, there is a distinct need for a transparent, reproducible platform that unites:

1. **First-principles graph algorithms and memory-safe custom containers** without opaque black-box solver dependencies.
2. **Deterministic, seed-reproducible discrete-time crowd dynamics** executing in a compiled native engine.
3. **Interpretable operational intelligence** (persistence-filtered congestion detection, hysteresis-damped adaptive routing, operator-confirmed interventions, and balanced multi-exit evacuation).
4. **Honest metric boundaries** that distinguish modeled coordinate-grid occupancy from unmodeled physical floor-area density ($\text{persons/m}^2$) and clearly label emergency reports as decision-support simulations rather than real-world life-safety certifications.

---

## 4. Research Objectives & Scope

Crowdflow was architected and verified across six incremental engineering phases to achieve five concrete research objectives:

- **RO1 — Zero-STL Custom DSA Foundation:** Implement manually managed `Graph`, `CircularQueue<T>`, `MinHeap<T>`/`MaxHeap<T>`, `HashTable<K,V>`, and `DynamicArray<T>` in C++20 alongside `bfs`, `dfs`, `dijkstra`, and `dijkstraWeighted`, verifying memory safety under sanitizers and automated unit tests.
- **RO2 — Multi-Template Deterministic Venue Engine:** Model six domain-distinct event topologies (`STADIUM`, `COLLEGE_FEST`, `CONCERT`, `RELIGIOUS_GATHERING`, `EXHIBITION_CONVENTION`, `LARGE_PUBLIC_EVENT`) and eight operational scenarios with deterministic PRNG state.
- **RO3 — Real-Time Decision-Support Intelligence:** Provide $O(A)$ density gridding, 9-condition congestion detection, composite cost adaptive routing, manual/emergency corridor blocking, service-point queue optimization, and balanced multi-exit evacuation allocation inside the C++ engine.
- **RO4 — Single-Source-of-Truth 2D/3D Visualization:** Render identical backend snapshots live in Stickman 2D, Particle 2D, and 3D Low-Poly WebGL without client-side pathfinding divergence or session resets during live renderer switching.
- **RO5 — Empirical Scalability & Verification:** Quantify native C++, HTTP/JSON IPC, and headless Chromium rendering latencies across `100` to `3,000` agents, alongside end-to-end multi-venue behavioral verification (`Tests A–F`).

---

## 5. Literature Review & Comparative Related Work

Pedestrian and evacuation modeling spans three major mathematical traditions: continuous microscopic force models, continuum macroscopic models, and graph-based network/mesoscopic models.

1. **Microscopic Social Force & Panic Models:** Helbing and Molnár (1995) formulated the *Social Force Model*, representing pedestrian motion via continuous acceleration toward desired velocities coupled with repulsive interaction forces from borders and neighboring individuals (`10.1103/PhysRevE.51.4282`). Helbing, Farkas, and Vicsek (2000) extended this framework to escape panic (`10.1038/35035023`), demonstrating *"faster-is-slower"* arching at narrow exits and herding phenomena under reduced visibility. While physically rich, pairwise continuous collision integration scales quadratically ($O(A^2)$ without spatial hashing) and requires calibrated physical wall geometries.
2. **Macroscopic Continuum & Fundamental Diagrams:** Fruin (1971) established empirical Pedestrian Level of Service (LOS A–F) standards mapping walkway area per person, speed, and flow volume for transit engineering. Weidmann (1993) synthesized pedestrian transport characteristics (`10.3929/ethz-a-000687810`), formalizing empirical speed–density fundamental diagrams where walking speeds decay nonlinearly with crowd density. Hughes (2002) cast high-density crowd movement as a continuum PDE coupled to dynamic potential fields (`10.1016/S0191-2615(01)00015-7`), modeling crowds thinking ahead about congested regions rather than reacting purely locally.
3. **Network Flow, Cellular Automata & Evacuation Optimization:** Dijkstra (1959) introduced $O((V+E)\log V)$ shortest-path computation on weighted graphs (`10.1007/BF01386390`). Hamacher and Tjandra (2001/2002) surveyed mathematical network optimization formulations for evacuation—including dynamic maximum flow, earliest-arrival flow, and quickest transshipment models. Lu, George, and Shekhar (2005) introduced the *Capacity Constrained Route Planner (CCRP)* (`10.1007/11535331_17`), scheduling evacuees incrementally across shortest capacity-available time-expanded paths rather than static unweighted shortest paths. Broader comparative reviews by Gwynne et al. (1999, `10.1016/S0360-1323(98)00057-2`), Pelechano and Malkawi (2008, `10.1016/j.autcon.2007.06.005`), Schadschneider et al. (2009, `10.1007/978-0-387-30440-3_187`), and Vermuyten et al. (2016, `10.1016/j.ssci.2016.04.001`) highlight persistent trade-offs between microscopic fidelity, route adaptivity, and computational tractability for real-time interactive control.

| Methodology | Representative Works | Spatial Granularity | Routing Adaptivity | Real-Time Operational Suitability | Primary Trade-off vs. Crowdflow |
|---|---|---|---|---|---|
| **Social Force (Microscopic)** | Helbing & Molnár (1995); Helbing et al. (2000) | Continuous 2D forces + body contact | Local steering; weak global graph awareness | Moderate (costly above $10^3$ without spatial grids) | High physical contact realism; lacks built-in graph queue optimization & command API |
| **Continuum / Fluid PDE** | Hughes (2002); Fruin (1971); Weidmann (1993) | Eulerian density grid $\rho(x,y)$ | Eikonal potential field | High for aggregate macro-flow | Loses individual queue identities, agent states, and discrete stall service rates |
| **Cellular Automata (CA)** | Pelechano & Malkawi (2008); Schadschneider et al. (2009) | Discrete lattice cells | Static or dynamic floor fields | High | Grid anisotropy limits smooth corridor directionality vs. graph + progress interpolation |
| **Dynamic / CCRP Network Flow** | Dijkstra (1959); Hamacher & Tjandra (2002); Lu et al. (2005); Vermuyten et al. (2016) | Nodes & capacity-limited arcs | Time- or load-dependent shortest/feasible paths | Very High ($O((V+E)\log V)$ graph scale) | Optimal macro-egress scheduling; often offline without live 2D/3D visual operator loop |
| **Crowdflow Hybrid Graph-Agent** | **This Work (Phases 1–6)** | Directed spatial graph + continuous $(x, y)$ edge/queue projection | Composite-cost `dijkstraWeighted` + `12%` hysteresis + multi-exit balancing | High (`18–250 ms` C++ tick for `100–3,000` agents) | Mesoscopic edge traversal & template capacities without physical m² floor polygons or rigid-body collisions |

---

## 6. Research Gaps & Design Motivation

Comparative inspection reveals three recurring gaps in crowd simulation tools built for interactive engineering and operations command:

1. **Client-Server State Divergence:** Web visualization demos frequently animate dummy particles in JavaScript while computing analytics separately on a backend, yielding misleading congestion displays. Crowdflow eliminates client divergence by generating authoritative `(x, y, heading)` coordinates, edge traversal progress, queue states, and intelligence alerts solely in C++.
2. **Route Oscillation ("Route Flip-Flopping"):** Naive dynamic shortest-path rerouting reacts every tick to marginal edge-load fluctuations, causing crowds to oscillate back and forth between competing corridors. Crowdflow incorporates a `12%` minimum composite cost reduction gate paired with a `4`-tick per-agent reroute cooldown (`batch` interval `3` ticks) to preserve corridor stability.
3. **Unvalidated Metric Extrapolation:** Many dashboards synthesize `persons/m²` heatmaps even when input schematics lack area geometry, or silently count trapped agents as evacuated. Crowdflow enforces strict epistemic boundaries: physical $\text{persons/m}^2$ is flagged `density_available: false` (`Unavailable`), unstaffed counter-addition suggestions remain `ADVISORY ONLY`, and unreachable evacuees are explicitly marked `stranded = true`.

---

## 7. System Architecture & Single-Source-of-Truth Separation

Crowdflow implements a decoupled three-process pipeline designed for deterministic execution, memory isolation, and live multi-modal inspection:

```text
+-------------------------------------------------------------------------------+
| REACT + TYPESCRIPT + VITE OPERATIONAL CONSOLE (Port 5173)                     |
|  - Pages: Overview, Venue Explorer, Simulation Studio, Heatmaps,              |
|           Routing & Pathways, Queue Management, Analytics & Reports,          |
|           Emergency Control                                                   |
|  - State Store: SimulationContext (REST polling + live controls)              |
|  - Shared Visualization Pipeline:                                             |
|      SimulationStateSnapshot -> normalizeSimulationState -> AgentInterpolator |
|        ├── StickmanRenderer (Canvas 2D articulated figures + heatmap tiles)    |
|        ├── ParticleRenderer (Canvas 2D motion trails + directional dots)      |
|        └── ThreeDRenderer   (Three.js WebGL 6x InstancedMesh MAX_AGENTS=2500) |
+---------------------------------------▲---------------------------------------+
                                        │ HTTP REST + JSON (schema_version 2.0.0)
+---------------------------------------▼---------------------------------------+
| PYTHON FASTAPI ORCHESTRATION LAYER (Port 8010; Port 8000 Explicitly Blocked) |
|  - Pydantic Schemas: CreateSimulationRequest (pop<=50k, arrival_rate<=5k),    |
|    BlockPathwayRequest, ApplyQueueRecommendationRequest, TriggerEmergency     |
|  - EngineProcessManager: per-session asyncio.Lock + isolated child process    |
|  - Large-Snapshot IPC: asyncio StreamReader limit = 16 MiB (16 * 1024 * 1024) |
+---------------------------------------▲---------------------------------------+
                                        │ stdin / stdout JSON Lines (compact)
+---------------------------------------▼---------------------------------------+
| C++20 NATIVE ENGINE (`crowdflow_sim_server`)                                  |
|  - Custom STL-Free DSA (`crowdflow::dsa`): Graph, CircularQueue, BinaryHeap,  |
|    HashTable, DynamicArray, bfs, dfs, dijkstra, dijkstraWeighted              |
|  - Simulation Core (`crowdflow::sim`): SimulationEngine, Agent, ZoneState,    |
|    PathwayState, DeterministicRng (SplitMix64 + Xorshift64*)                  |
|  - Intelligence Module (`simulation_intelligence.cpp`): Density Grid, 9-Rule  |
|    Congestion Detector, Weighted Routing, Queue Opt, Multi-Exit Evacuation    |
+-------------------------------------------------------------------------------+
```

**Design Rationale for Port and IPC Policy:**
- Port `8000` is rejected programmatically at both shell wrapper (`scripts/run_backend.sh`) and FastAPI startup validation (`backend/app/config.py`, `FORBIDDEN_PORT = 8000`) to avoid host collisions; the backend defaults to `127.0.0.1:8010` with CORS scoped exclusively to `localhost:5173` and `127.0.0.1:5173`.
- Because serialized `state`/`step` JSON Lines for `2,000`–`3,000` agents exceed Python `asyncio`'s default 64 KiB `StreamReader` limit (reaching `511 KB`–`734 KB` raw JSON per snapshot), Phase 4 raised `EngineProcessManager` child pipe `limit` to **16 MiB** (`16 * 1024 * 1024` bytes), preventing `LimitOverrunError` without weakening framing checks.

---

## 8. Custom C++20 Data Structures & Complexity Foundations

All core algorithms and state indices inside `engine/` forbid `std::vector`, `std::list`, `std::map`, `std::unordered_map`, `std::queue`, `std::priority_queue`, and `std::set`.

| Custom Structure / Algorithm | Backing Implementation | Key Engineering Guarantees | Time Complexity | Space Complexity |
|---|---|---|---|---|
| `Graph` (`graph.hpp`) | Raw `VertexSlot*` array + intrusive free-list (`free_head_`) + singly-linked `EdgeNode*` adjacency lists + `HashTable<int, size_t>` (`id_to_slot_`) | Deterministic edge order, atomic undirected insert duplicate-prevention, $O(1)$ slot reuse after deletion | `addVertex`: $O(1)$ amort.<br>`hasVertex`: $O(1)$ exp.<br>`addEdge`/`setEdgeBlocked`: $O(\deg^+(u))$<br>`removeVertex`: $O(V + E)$ | $O(V + E)$ |
| `CircularQueue<T>` (`circular_queue.hpp`) | Raw heap buffer `T* data_`, modular `(head_ + 1) % cap_`, optional `allow_resize_` | Bounded `tryEnqueue` rejects overflow cleanly; dynamic mode unrolls wrapped ring seamlessly on `2x` growth | `enqueue` / `dequeue` / `front`: $O(1)$ (amort. if resizable) | $O(n)$ |
| `MinHeap<T>` / `MaxHeap<T>` (`binary_heap.hpp`) | Raw binary-tree array `T* data_`, strict priority comparator, Floyd bottom-up `heapify` | Strict `<` / `>` avoids needless ties swaps; supports move semantics cleanly | `insert` / `extract`: $O(\log n)$<br>`peek`: $O(1)$<br>`heapify`: $O(n)$ | $O(n)$ |
| `HashTable<K,V,Hash>` (`hash_table.hpp`) | Power-of-two capacity ($m \ge 8$), linear probing, aligned placement storage (`Empty`/`Occupied`/`Tombstone`), SplitMix64 (ints) + FNV-1a (`string`) | Tracks `effectiveLoadFactor = (size + tombstones) / cap`; purges tombstones or doubles when $> 0.70$ | `insert` / `search` / `remove`: $O(1)$ expected amort. | $O(m)$ |
| `DynamicArray<T>` (`dynamic_array.hpp`) | Geometric doubling raw buffer `T*` | Value container & explicit iterative DFS stack replacement for `std::vector` | `pushBack` / `popBack`: $O(1)$ amort.<br>`reverse`: $O(n)$ | $O(n)$ |
| `bfs` / `dfs` (`graph_algorithms.hpp`) | `CircularQueue<int>` (BFS), `DynamicArray<int>` explicit reverse-neighbor stack (DFS), `HashTable<int,bool>` | Respects `edge.blocked` flag; validates venue reachability without recursion stack overflow | $O(V + E)$ expected | $O(V)$ |
| `dijkstra` / `dijkstraWeighted` | Shared `dijkstraCore` using `MinHeap<DijkstraNode>` + `HashTable` (`dist`, `parent`, `settled`) + custom `EdgeCostFn` | Early termination on `target_id`; skips blocked or restricted edges dynamically in $O(1)$ cost callback | $O((V + E)\log V)$ expected | $O(V + E)$ |

---

## 9. Venue Graph Modeling & Multi-Template Validation

Crowdflow ships six parameterized venue topologies (`engine/src/simulation/venue_template.cpp`), each validated at startup via `validateVenueTopology()` using Phase 1 `dsa::bfs()` to guarantee positive capacities, valid endpoint indices, at least one `ENTRANCE` and one `EXIT`/`EMERGENCY_EXIT`, and full graph reachability.

| Template Identifier | Display Name | Zones ($V$) | Directed Pathways ($E$) | Entrances | Exits / Egress | Default Arrivals / Service / Pop |
|---|---|---:|---:|---:|---:|---|
| `STADIUM` | Stadium and Sports Arena | 14 | 44 | 3 | 2 | Configurable via preset / API |
| `COLLEGE_FEST` | College Festival and Campus Event | 12 | 38 | 1 | 2 | Food stalls, Registration, Main Stage, East/West Exits |
| `CONCERT` | Music Concert and Live Performance | 12 | 36 | 2 | 2 | Front Pit, Main Stage, Merch/Food, Security |
| `RELIGIOUS_GATHERING` | Religious Gathering and Procession | 10 | 30 | 2 | 3 | Sanctum, Procession Corridor, North/South/Emergency Exits |
| `EXHIBITION_CONVENTION` | Exhibition and Convention Centre | 12 | 36 | 1 | 2 | Exhibition Halls, Keynote Hall, Booth Concourses |
| `LARGE_PUBLIC_EVENT` | Large Public Event and Temporary Venue | 11 | 34 | 2 | 2 | Temporary Arena, Public Plazas, Medical & Staging Gates |

---

## 10. Deterministic Crowd Simulation & Movement Dynamics

### 10.1 Deterministic PRNG & Discrete Tick Sequence

Reproducibility is guaranteed via `DeterministicRng`, which initializes state through a SplitMix64 mixer and advances via `Xorshift64*`. Identical `(venue_template, scenario, arrival_rate, service_rate, total_population, random_seed)` tuples produce bit-identical snapshots across runs and platforms. Every `advanceOneTick()` (`dt = 1.0 s`) executes strictly in order:

1. **Scheduled Arrivals:** Accumulates $\text{effective\_arrival\_rate} \cdot (\Delta t / 60)$ and spawns new `Agent` instances at active `ENTRANCE` zones up to `total_population`.
2. **Corridor Movement:** Advances `movement_progress` along edge `(pathway_from -> pathway_to)` using congestion-attenuated walking speed:
   $$\text{congestion\_factor} = \max\left(0.35,\ 1.0 - 0.55 \cdot \max\left(0.0,\ \text{load\_ratio} - 0.35\right)\right)$$
   $$v_{\text{eff}} = v_{\text{desired}} \cdot \text{congestion\_factor}$$
   where baseline $v_{\text{desired}} \in [1.25, 1.60]\ \text{m/s}$ and $v_{\text{desired}} = 2.20\ \text{m/s}$ during active `EMERGENCY_EVACUATION`.
3. **Zone Entry & Dispatch:** Moves finished traversals into target zones when occupancy headroom permits (exits and emergency evacuees bypass capacity locks to avoid artificial exit-gate deadlocks), enqueues service-bound visitors in bounded `CircularQueue<int>`, dwells non-service visitors briefly, and dispatches ready visitors onto `load < capacity` edges.
4. **Queue Service Accumulators:** Each active booth accumulates $\text{service\_rate} \cdot (\Delta t / 60)$, dequeuing queued agent IDs at threshold $\ge 1.0$, recording empirical wait time $t_{\text{now}} - t_{\text{wait\_start}}$, and routing onward.
5. **Scenario & Intelligence Pass:** Evaluates `STALL_CLOSURE` redirection, `EMERGENCY_EVACUATION` wave triggers, $O(A)$ density gridding, 9-rule congestion scoring, adaptive rerouting, queue recommendations, and multi-exit allocation.
6. **Status, Conservation & Metrics:** Updates `OPEN` / `CONGESTED` / `OVERLOADED` / `CLOSED` zone labels and conservation counters (`active + completed == spawned`).

### 10.2 Deterministic World Coordinate Projection

To prevent agents inside the same corridor or queue from overlapping at identical `(x, y)` coordinates across renderers, `getStateSnapshot()` deterministically projects spatial positions in C++:
- **Moving Agents:** Linearly interpolate edge `(u -> v)` plus a deterministic lateral lane offset orthogonal to edge direction, separating bidirectional flows cleanly.
- **Queued / Dwelling Agents:** Arrange along serpentine outdoor waiting lanes or Vogel-spiral indoor cluster rings around zone `(x, y)` centers, computing tangent/goal `heading` in radians.

---

## 11. Real-Time Density Heatmaps & Honest Metric Distinctions

In `updateDensityHeatmap()` (`engine/src/simulation/simulation_intelligence.cpp`), Crowdflow partitions the venue bounding box (with spatial padding) into a $10 \times 7$ grid (`70` cells) and counts active agents in a single **$O(A)$ linear pass** rather than $O(A^2)$ pairwise neighbor kernels.

Zone density severity classifies cleanly via centrally configurable percentages (`thresholds`: default Normal $< 50\%$, Elevated $\ge 50\%$, High $\ge 75\%$, Critical $\ge 90\%$ occupancy; mutable live via `POST /intelligence/thresholds`). Crucially, because Crowdflow's topological templates store zone coordinates `(x, y)` and discrete capacity (`max_capacity`) rather than architectural polygon areas in $m^2$, the engine explicitly sets `density_available: false` and `density_per_sqm: null` per zone while exposing modeled occupancy percentage and coordinate-grid cell density—eliminating fabricated $\text{persons/m}^2$ readings.

---

## 12. Persistence-Filtered Congestion Detection Engine

Raw single-tick threshold checks create noisy alert storms in interactive operations consoles. Crowdflow calculates a bounded composite zone congestion score:
$$\text{score}_{\text{zone}} = \min\left(100.0,\ 65.0 \cdot \text{occ\_ratio} + 35.0 \cdot \text{queue\_ratio}\right)$$
where $\text{queue\_ratio} = \text{queue\_length} / \max(1,\ \text{queue\_capacity})$.

Across nine detector classes—`OVER_CAPACITY`, `QUEUE_SPILLOVER`, `HIGH_DENSITY`, `ENTRANCE_EXIT_BOTTLENECK`, `PATHWAY_BOTTLENECK`, `IMBALANCED_FLOW`, `STATIONARY_ACCUMULATION`, `RAPID_OCCUPANCY_GROWTH`, and `SLOW_MOVING_CROWD`—alerts enforce:
- **Consecutive-Tick Persistence:** Non-critical alerts require `2` consecutive elevated ticks before emission; `CRITICAL` alerts escalate immediately at `1` tick.
- **Recovery Hysteresis:** Active alerts remain open until metrics drop at least `10%` below trigger thresholds (`-10%` recovery band), suppressing edge-chatter toggling.
- **Cooldown Windows & Audit History:** Re-trigger cooldowns bound alert churn while retaining timestamped resolution history.

---

## 13. Adaptive Congestion-Aware Routing & Anti-Oscillation Control

When congestion, high occupancy, or manual/emergency pathway obstructions occur, `dijkstraWeighted` evaluates every active non-blocked edge $e = (u \to v)$ using a composite dynamic route-cost model:
$$\text{route\_cost}(e) = w_d \cdot d_e + w_c \cdot d_e \cdot 0.04 \cdot \left(\frac{\text{load}_e}{\text{cap}_e}\right)^2 + P_{\text{cap}}(e, v) + P_{\text{safety}}(e, v)$$
where:
- $d_e$ is physical corridor distance in meters (`w_d` weight),
- the quadratic load penalty penalizes saturated corridors nonlinearly as `load_ratio` approaches `1.0`,
- $P_{\text{cap}}$ adds occupancy pressure from destination zone $v$ (`occ_ratio_v`) and capacity-exhaustion guards,
- $P_{\text{safety}}$ excludes `BLOCKED` corridors, restricts `EMERGENCY_ONLY` edges to `EVACUATING`/emergency-priority agents, and steers evacuees around flagged hazard zones.

To eliminate oscillation between near-equal routes, dynamic rerouting enforces:
1. A **`12%` minimum composite cost improvement gate** before overwriting an unobstructed agent's current next-hop path.
2. A **`4`-tick per-agent reroute cooldown** unless the currently assigned corridor becomes `BLOCKED` or enters a newly declared hazard.
3. Unreachable destination detection that avoids invalid hops and logs explicit blocked-pathway obstruction records (`OE-*`).

---

## 14. Service-Point Queue Monitoring & Operator-Confirmed Interventions

Each service zone (`FOOD_STALL`, `TICKET_COUNTER`, `SECURITY_CHECK`, `MEDICAL`, `WASHROOM`) reports queue length, arrival rate, empirical service rate, average/estimated wait time, growth slope, overflow count, and corridor interference warnings. Rather than mutating venue layouts silently behind the operator's back, `updateQueueOptimization()` emits structured recommendations (`QR-REDIR-*` `REDIRECT_TO_LESS_CONGESTED_POINT`, `QR-THROT-*` `RESTRICT_NEW_ARRIVALS`) that execute **only upon explicit UI/API confirmation** (`POST /queues/recommendations/apply`). Counter-staffing suggestions remain strictly labeled **`ADVISORY ONLY`**, preventing false capacity inflation when physical server counts are fixed.

---

## 15. Multi-Exit Emergency Evacuation Allocation & Decision-Support Disclaimers

During an operator-triggered emergency (`FIRE_HAZARD`, `CROWD_SURGE`, `CRITICAL_OVERCROWDING`, `BLOCKED_PRIMARY_EXIT`, `MULTIPLE_BLOCKED_PATHWAYS`, `CUSTOM`), Crowdflow elevates agent priority (`priority = 10`, $v_{\text{desired}} = 2.20\ \text{m/s}$), opens emergency-only egress links, disables non-essential booth stops, and runs `chooseBalancedEmergencyExit()` across non-closed, non-hazardous exits:
$$\text{exit\_score}(x) = C_{\text{dijkstraWeighted}}(u \to x) + 35.0 \cdot \text{occ\_ratio}_x + 45.0 \cdot \text{assigned\_ratio}_x$$
This formulation prevents "nearest-exit stampedes" by balancing shortest weighted travel distance against exit gate congestion and cumulative evacuee demand already routed toward $x$. Agents disconnected behind completely blocked cuts are explicitly flagged `stranded = true` in snapshots and reported as `stranded_agents` in `EvacuationReport`. Until at least one evacuee reaches safety, `avg_evacuation_time` and `max_evacuation_time` report `Unavailable` (`null`), and every generated report displays a formal simulation decision-support disclaimer.

---

## 16. Unified 2D/3D Visualization Architecture

Because all client renderers subscribe to the same `SimulationStateSnapshot` (`frontend/src/renderers/`):
- **`normalizeSimulationState()`** computes common world bounds, corridor segments, zone metadata, and agent states once.
- **`AgentInterpolator`** smoothly interpolates between consecutive 1-tick simulation positions using exact movement vectors and phase angles without altering ground-truth metrics.
- **`StickmanRenderer` (Canvas 2D):** renders articulated stick figures (head, torso, swinging legs/arms proportional to speed, heading lean) with status color coding, corridor status strokes (`OPEN`/`CONGESTED`/`BLOCKED`/`EMERGENCY_ONLY`), and toggleable heatmap grid tiles.
- **`ParticleRenderer` (Canvas 2D):** draws translucent density halos, trailing motion tails, velocity vectors, and concentric rings for queued visitors.
- **`ThreeDRenderer` (Three.js WebGL):** constructs a procedural 3D architectural stage (perimeter walls, elevated walkway beams, entrance arches, exit beacons, stalls, medical signage) and allocates **six GPU `InstancedMesh` buffers (`MAX_AGENTS = 2500`)**—torso, head, left/right arms, left/right legs—updated via per-instance transform and color matrices alongside dynamic thermal floor tiles and floor-clamped `OrbitControls`, falling back gracefully with diagnostics if WebGL initialization fails.

---

## 17. Experimental Methodology & Hardware/Software Testbed

All verification scenarios and performance benchmarks were executed on the physical target machine without artificial cloud-scale exaggeration:

| Component | Observed Specification |
|---|---|
| **Operating System** | macOS 12.7.6 (`macOS-10.16-x86_64-i386-64bit`) |
| **Processor** | Intel(R) Core(TM) i5-5350U CPU @ 1.80 GHz (`4` logical cores, `x86_64`) |
| **System Memory** | 8.0 GB RAM |
| **C++ Toolchain** | Apple Clang 14.0.0 (`clang-1400.0.29.202`), CMake + C++20 (`crowdflow_sim_server`), `nlohmann/json` v3.11.3 |
| **Backend Runtime** | Python `3.11.7` / `3.13` (`.venv`), FastAPI + Uvicorn + Pydantic (`:8010`) |
| **Frontend & Browser** | React `^19.0.0`, TypeScript `^5.7.3`, Three.js `^0.187.0`, Vite `^6.1.0` (`:5173`), Headless Google Chrome (`ANGLE SwiftShader` software WebGL) |

Two benchmark harnesses were created and executed in Phase 6:
1. `research/run_benchmarks.py` — automated `Tests A–F`, direct native `crowdflow_sim_server` stdin/stdout timing + OS `ps -o rss=` memory sampling, and live HTTP FastAPI `:8010` timing across `100`, `500`, `1,000`, `2,000`, and `3,000` agents (`arrival_rate` clamped to valid `5000.0 agents/min` Pydantic ceiling, random seed `42`, `STADIUM`, `NORMAL_CROWD`).
2. `verify_phase6_e2e.py` (CDP headless Chromium script) — live full-stack E2E verification + real `requestAnimationFrame` delta measurement (`24` frames/mode) across `Stickman 2D`, `Particle 2D`, and `3D Low-Poly` at `100`, `500`, and `1,000` agents.

---

## 18. Empirical Evaluation & Results

### 18.1 Functional Validation Matrix (Tests A–F)

| Test Case | Venue & Scenario | Verified Assertion / Behavior | Key Observed Output | Status |
|---|---|---|---|---|
| **Test A** | `COLLEGE_FEST` (`NORMAL_CROWD`) | Baseline balanced flow without spurious critical alerts | `6` active agents sampled, `0` critical alerts | **PASSED** |
| **Test B** | `STADIUM` (`QUEUE_OVERLOAD`) | Detects queue bottlenecks, generates actionable redirects, executes confirmation | `6` recommendations, applied `QR-REDIR-2-3` | **PASSED** |
| **Test C** | `COLLEGE_FEST` (`BLOCKED_PATHWAY`) | Blocking primary corridor triggers `OE-*` obstruction & zero blocked-edge traversal | `18` affected, `18` rerouted, `0` blocked violations | **PASSED** |
| **Test D** | `COLLEGE_FEST` (`SUDDEN_CROWD_SURGE`) | Surge raises local zone occupancy & triggers adaptive batch reroutes | Hotspot `Medical Booth` (`45.71%` occ), `3` routing decisions | **PASSED** |
| **Test E** | `COLLEGE_FEST` (`BLOCKED_PRIMARY_EXIT` -> Evac) | Evacuees avoid closed exit and complete balanced egress with zero stranded | `69` evacuated, `0` assigned to blocked exit, `avg = 32.26 s`, `0` stranded | **PASSED** |
| **Test F (All 6 Venues)** | `STADIUM`, `COLLEGE_FEST`, `CONCERT`, `RELIGIOUS_GATHERING`, `EXHIBITION_CONVENTION`, `LARGE_PUBLIC_EVENT` | Graph connectivity validation + multi-exit `FIRE_HAZARD` evacuation completion | All `6` `valid = true`; evacuated `[31, 71, 23, 76, 29, 62]`; **`0` stranded** across all templates | **PASSED** |

### 18.2 Native C++20 Engine Scalability (`crowdflow_sim_server`)

| Active Agents | Create (ms) | Step 1t Mean (ms) | Step 1t p95 (ms) | Intelligence Update (ms) | Route Recalc (ms) | Emergency Trigger (ms) | Evac Report (ms) | Snapshot Size (B) | Resident Memory (MB) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **100** | 11.02 | 18.49 | 19.53 | 7.63 | 18.51 | 20.47 | 0.90 | 59,060 (~58 KB) | 2.65 |
| **500** | 10.02 | 48.27 | 50.14 | 9.69 | 48.97 | 63.40 | 1.46 | 151,854 (~148 KB) | 3.40 |
| **1,000** | 9.96 | 83.73 | 87.92 | 10.90 | 82.28 | 101.94 | 2.51 | 270,783 (~264 KB) | 4.43 |
| **2,000** | 10.12 | 190.28 | 460.18 | 15.44 | 222.15 | 329.87 | 2.91 | 511,173 (~499 KB) | 6.55 |
| **3,000** | 8.58 | 249.85 | 310.63 | 14.58 | 251.19 | 338.72 | 3.81 | 734,320 (~717 KB) | 8.41 |

### 18.3 FastAPI End-to-End HTTP Latency (`127.0.0.1:8010`)

| Active Agents | Create (ms) | `POST /step` Mean (ms) | `POST /step` p95 (ms) | HTTP Snapshot (B) | `GET /heatmap` (ms) | `GET /congestion` (ms) | `GET /queues` (ms) | `POST /routing/recalculate` (ms) | `POST /emergency/trigger` (ms) | `GET /emergency/report` (ms) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **100** | 22.53 | 24.38 | 26.76 | 58,843 | 23.05 | 10.28 | 21.06 | 21.52 | 25.91 | 3.63 |
| **500** | 21.40 | 90.86 | 200.93 | 151,975 | 54.64 | 12.11 | 56.98 | 54.27 | 110.63 | 3.07 |
| **1,000** | 14.94 | 118.71 | 170.05 | 271,747 | 88.32 | 13.92 | 96.52 | 96.30 | 115.75 | 7.15 |
| **2,000** | 15.13 | 183.18 | 207.88 | 509,485 | 165.45 | 37.87 | 180.54 | 181.39 | 224.08 | 4.90 |
| **3,000** | 15.20 | 350.86 | 613.80 | 730,836 | 248.29 | 23.07 | 254.24 | 268.62 | 328.14 | 5.13 |

**Key Scaling Finding:** Notice `intelligence_mean_ms` in native C++ remains nearly flat (`7.63 ms` at `100` agents vs. `14.58 ms` at `3,000` agents) because the spatial grid runs in $O(A)$ single-pass time and graph operations stay bounded by $V \le 14, E \le 44$. By contrast, full `step` latency scales from `18.49 ms` to `249.85 ms` predominantly due to per-tick JSON serialization of all `A` agent objects (`59 KB` -> `734 KB`) over the IPC stdout pipe. Resident memory stays remarkably compact (`2.65 MB` to `8.41 MB` at `3,000` agents).

### 18.4 Headless Chrome Visualization Frame Timing (SwiftShader Software WebGL)

Measured live inside Simulation Studio (`requestAnimationFrame` deltas on Intel i5-5350U CPU using headless Chrome `--use-angle=swiftshader` without discrete GPU acceleration):

| Active Agents | Stickman 2D Mean (`p95`, ~FPS) | Particle 2D Mean (`p95`, ~FPS) | 3D Low-Poly Instanced Mean (`p95`, ~FPS) |
|---:|---|---|---|
| **100** | `117.35 ms` (`100.0 ms`, `8.5 FPS`) | `68.05 ms` (`100.0 ms`, `14.7 FPS`) | `130.55 ms` (`166.6 ms`, `7.7 FPS`) |
| **500** | `262.49 ms` (`316.6 ms`, `3.8 FPS`) | `143.74 ms` (`233.4 ms`, `7.0 FPS`) | `234.02 ms` (`283.3 ms`, `4.3 FPS`) |
| **1,000** | `488.88 ms` (`550.0 ms`, `2.0 FPS`) | `271.52 ms` (`483.4 ms`, `3.7 FPS`) | `383.32 ms` (`466.7 ms`, `2.6 FPS`) |

Notably, **3D Low-Poly Instanced WebGL (`383.32 ms`) outperforms Stickman Canvas 2D (`488.88 ms`) at 1,000 agents** even under software SwiftShader rasterization because GPU instancing collapses 6,000 humanoid sub-parts into six draw calls, whereas Stickman 2D issues thousands of sequential Canvas 2D vector path strokes per frame. `Particle 2D` remains fastest overall (`68–272 ms`).

---

## 19. Threats to Validity, Known Limitations & Safety Boundaries

1. **Mesoscopic Graph Flow vs. Microscopic Collision Mechanics:** Agents navigate directed weighted corridors and bounded `CircularQueue` structures with speed-load attenuation; physical body-to-body pushing, crowd crushes, and counter-flow lane friction (Helbing et al., 2000) are not simulated at the rigid-body level.
2. **Unavailable Physical Zone Area ($\text{m}^2$):** Because venue templates encode abstract `(x, y)` coordinates and maximum crowd limits without architectural CAD square-meter polygons, `density_per_sqm` is explicitly marked unavailable; Fruin LOS thresholds cannot be claimed directly as calibrated real-world $\text{persons/m}^2$ readings.
3. **Full-Snapshot IPC Serialization Ceiling:** Sending the complete `agents` array on every tick (`~734 KB` at `3,000` agents) makes JSON string serialization and FastAPI JSON parsing the dominant bottleneck above `1,000` agents (~`351 ms` mean API step at `3,000` agents, `p95 = 613.8 ms`), bounding interactive 1-second real-time step pacing to roughly `1,000`–`2,000` agents on dual-core CPUs.
4. **Frontend 3D Instancing Cap & Headless GPU Context:** `ThreeDRenderer` pre-allocates `MAX_AGENTS = 2500` matrix instances; populations beyond `2,500` active simultaneous visible agents require raising that constant or applying level-of-detail culling. Chrome render measurements reflect CPU-bound `SwiftShader` software rasterization on headless macOS rather than hardware GPU frame rates.
5. **Decision-Support Simulation Disclaimer:** Emergency evacuation completion rates and clearance latencies assume parameterized template capacities and immediate corridor compliance; Crowdflow is an engineering simulation and operational decision-support tool, **not** a certified fire-code compliance instrument.

---

## 20. Conclusion, Future Work & Verified Academic References

### 20.1 Summary Conclusion

Crowdflow demonstrates that a deterministic, STL-free C++20 graph engine can drive FastAPI orchestration and unified Canvas 2D + Three.js WebGL crowd visualization from one authoritative state snapshot without sacrificing memory efficiency (`< 9 MB` C++ RSS at `3,000` agents), anti-oscillating route stability, or zero-defect operational safety honesty. Every custom data structure, intelligence detector, multi-venue emergency behavior, and UI view passed end-to-end validation with zero uncaught browser errors.

### 20.2 Future Research Directions

- **Delta-Encoded / Binary IPC & WebSocket Streaming:** Replace per-tick full JSON snapshots (`734 KB` at `3k` agents) with compact delta frames or binary FlatBuffers/MessagePack over WebSockets to push interactive stepping beyond `10,000` agents.
- **Architectural Polygon Import & Hybrid Social Forces:** Ingest GeoJSON/CAD venue polygons with verified $m^2$ floor areas to activate calibrated Fruin LOS $\text{persons/m}^2$ metrics and localized microscopic bottleneck forces near exits.
- **Time-Expanded CCRP Scheduling & Predictive Surges:** Extend `dijkstraWeighted` toward multi-interval time-expanded capacity reservation (Lu et al., 2005) and historical surge forecasting.

### 20.3 Verified Academic & Engineering References

1. Dijkstra, E. W. (1959). A Note on Two Problems in Connexion with Graphs. *Numerische Mathematik*, 1, 269–271. DOI: [`10.1007/BF01386390`](https://doi.org/10.1007/BF01386390)
2. Fruin, J. J. (1971). *Pedestrian Planning and Design*. Metropolitan Association of Urban Designers and Environmental Planners (MAUDEP), New York.
3. Gwynne, S., Galea, E. R., Owen, M., Lawrence, P. J., & Filippidis, L. (1999). A review of the methodologies used in the computer simulation of evacuation from the built environment. *Building and Environment*, 34(6), 741–749. DOI: [`10.1016/S0360-1323(98)00057-2`](https://doi.org/10.1016/S0360-1323(98)00057-2)
4. Hamacher, H. W., & Tjandra, S. A. (2001/2002). Mathematical Modelling of Evacuation Problems: A State of Art. *Berichte des Fraunhofer ITWM*, No. 24 (2001); also in *Pedestrian and Evacuation Dynamics*, Springer, pp. 227–266 (2002).
5. Helbing, D., & Molnár, P. (1995). Social force model for pedestrian dynamics. *Physical Review E*, 51(5), 4282–4286. DOI: [`10.1103/PhysRevE.51.4282`](https://doi.org/10.1103/PhysRevE.51.4282)
6. Helbing, D., Farkas, I., & Vicsek, T. (2000). Simulating dynamical features of escape panic. *Nature*, 407, 487–490. DOI: [`10.1038/35035023`](https://doi.org/10.1038/35035023)
7. Hughes, R. L. (2002). A continuum theory for the flow of pedestrians. *Transportation Research Part B: Methodological*, 36(6), 507–535. DOI: [`10.1016/S0191-2615(01)00015-7`](https://doi.org/10.1016/S0191-2615(01)00015-7)
8. Lu, Q., George, B., & Shekhar, S. (2005). Capacity Constrained Routing Algorithms for Evacuation Planning: A Summary of Results. *Advances in Spatial and Temporal Databases (SSTD 2005)*, Lecture Notes in Computer Science, vol. 3633, Springer, pp. 291–307. DOI: [`10.1007/11535331_17`](https://doi.org/10.1007/11535331_17)
9. Pelechano, N., & Malkawi, A. (2008). Evacuation simulation models: Challenges in modeling high rise building evacuation with cellular automata approaches. *Automation in Construction*, 17(4), 377–385. DOI: [`10.1016/j.autcon.2007.06.005`](https://doi.org/10.1016/j.autcon.2007.06.005)
10. Schadschneider, A., Klingsch, W., Klüpfel, H., Kretz, T., Rogsch, C., & Seyfried, A. (2009). Evacuation Dynamics: Empirical Results, Modeling and Applications. *Encyclopedia of Complexity and Systems Science*, Springer. DOI: [`10.1007/978-0-387-30440-3_187`](https://doi.org/10.1007/978-0-387-30440-3_187)
11. Vermuyten, H., Beliën, J., De Boeck, L., Reniers, G., & Wauters, T. (2016). A review of optimisation models for pedestrian evacuation and design problems. *Safety Science*, 87, 167–178. DOI: [`10.1016/j.ssci.2016.04.001`](https://doi.org/10.1016/j.ssci.2016.04.001)
12. Weidmann, U. (1993). *Transporttechnik der Fußgänger: Transporttechnische Eigenschaften des Fußgängerverkehrs (Literaturauswertung)*. Schriftenreihe des IVT Nr. 90, ETH Zürich. DOI: [`10.3929/ethz-a-000687810`](https://doi.org/10.3929/ethz-a-000687810)

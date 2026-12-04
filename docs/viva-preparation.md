# Crowdflow Technical Viva & Defense Preparation (44 Questions & Answers)

Organized from core project concepts and custom DSA internals through distributed IPC, rendering, intelligence algorithms, benchmarking, and system limitations.

---

## Section A — Project Architecture & Core Design (Q1–Q10)

### Q1. What real-world problem does Crowdflow solve?
**Answer:** High-density events (stadiums, campus fests, concerts, processions, exhibitions) suffer cascading bottlenecks when queue spillovers, blocked walkways, or surge spikes propagate across interconnected corridors. Crowdflow models venues as capacity-constrained spatial graphs in C++20 so operators can test congestion triggers, corridor blockages, queue redirects, and multi-exit evacuations deterministically before or during operations.

### Q2. Why separate Crowdflow into C++20, Python FastAPI, and React/TypeScript instead of writing everything in Python or JavaScript?
**Answer:** C++20 executes custom STL-free graph algorithms, deterministic crowd steps, and $O(A)$ spatial grids with predictable latency (`18.49 ms` at `100` agents, `< 9 MB` RSS at `3,000` agents). Python FastAPI provides rapid Pydantic request/response validation, REST ergonomics, and isolated child process management. React + TypeScript delivers responsive command dashboards, SVG floor plans, and Canvas/Three.js WebGL rendering without mixing simulation logic into UI state.

### Q3. What does "single source of truth" mean in Crowdflow?
**Answer:** All simulation math—agent positions `(x, y, heading)`, corridor loads, bounded waiting queues, congestion alerts, dynamic Dijkstra paths, and evacuation assignments—runs strictly inside the C++20 `crowdflow_sim_server` binary. FastAPI proxies validated JSON commands, and all three visualizers (`StickmanRenderer`, `ParticleRenderer`, `ThreeDRenderer`) consume the identical versioned `2.0.0` `SimulationStateSnapshot`. Switching from Stickman 2D to 3D Low-Poly mid-run changes zero backend ticks or agent positions.

### Q4. How do Python and C++ communicate? Why JSON Lines over stdin/stdout instead of a C++ Python extension?
**Answer:** Each active simulation session launches an isolated `crowdflow_sim_server` subprocess managed by `EngineProcessManager` using per-session `asyncio.Lock` synchronization and compact newline-delimited JSON (`stdin`/`stdout`, diagnostics isolated to `stderr`). Subprocess isolation ensures one corrupted simulation never crashes the FastAPI server, preserves independent OS resident memory tracking (`2.65–8.41 MB`), and eliminates ABI/GIL binding fragility across compilers.

### Q5. Why did Phase 4 have to increase Python's `StreamReader` pipe limit to 16 MiB?
**Answer:** Python `asyncio.create_subprocess_exec` defaults `stdout` `StreamReader` `limit` to `64 KiB` (`65,536` bytes). High-density snapshots (`1,000` agents = `~271 KB`, `2,000` agents = `~511 KB`, `3,000` agents = `~734 KB`) exceed `64 KiB` on a single JSON line and raise `LimitOverrunError` / `ValueError: Separator is found, but chunk is longer than limit`. Raising `limit` to `16 MiB` (`16 * 1024 * 1024` bytes) gives over `20x` headroom for `3,000+` agents cleanly.

### Q6. Why is port `8000` explicitly rejected across Crowdflow?
**Answer:** Port `8000` is reserved/occupied in the deployment environment. Both `scripts/run_backend.sh` and `backend/app/config.py` (`FORBIDDEN_PORT = 8000`) fail loudly if port `8000` is configured, enforcing `127.0.0.1:8010` for FastAPI and `127.0.0.1:5173` for Vite with explicit CORS origin validation.

### Q7. How is simulation reproducibility achieved across operating systems?
**Answer:** `DeterministicRng` replaces `std::random_device` or platform-dependent LCG behavior with fixed SplitMix64 seed initialization driving a deterministic `Xorshift64*` state engine inside a fixed 6-stage `advanceOneTick()` loop (`dt = 1.0 s`). Given identical template, scenario, arrival/service rates, population, and `random_seed`, runs match bit-for-bit.

### Q8. How are agent `(x, y)` world coordinates computed without a physics engine?
**Answer:** Inside `getStateSnapshot()`, moving agents linearly interpolate between source zone `(x1, y1)` and target zone `(x2, y2)` by `movement_progress`, plus an orthogonal directional lane offset separating oncoming traffic. Queued/waiting agents arrange cleanly along serpentine outdoor lanes or Vogel-spiral indoor cluster rings around zone centers so waiting agents never collapse onto a single overlapping point.

### Q9. How are all 6 venue templates validated against topology bugs?
**Answer:** `validateVenueTopology()` in `venue_template.cpp` verifies positive zone/edge capacities, unique IDs, valid endpoint references, presence of at least one `ENTRANCE` and one `EXIT`/`EMERGENCY_EXIT`, and full graph reachability from entrances via Phase 1 `dsa::bfs()`.

### Q10. Why does Crowdflow track zone occupancy percentage (`occupancy_ratio`) rather than $\text{persons/m}^2$?
**Answer:** Crowdflow's venue templates encode node coordinates `(x, y)` and nominal capacities (`max_capacity`), not architectural floor-polygon surface areas in square meters. Rather than inventing fake areas, the C++ engine explicitly returns `density_available: false` and `density_per_sqm: null` per zone while computing exact occupancy ratios and a $10 \times 7$ coordinate-space density grid (`density_grid`).

---

## Section B — Custom C++20 DSA Internals (Q11–Q22)

### Q11. Which STL containers are forbidden in `engine/` and why?
**Answer:** `std::vector`, `std::list`, `std::map`, `std::unordered_map`, `std::queue`, `std::priority_queue`, and `std::set` are strictly excluded from Crowdflow's core DSA and engine containers so all memory management, hashing, probing, ring indexing, adjacency links, and heap invariants are authored from first principles.

### Q12. How does `crowdflow::dsa::Graph` achieve $O(1)$ average vertex lookup while supporting vertex deletion?
**Answer:** Vertices live in a manually resized array `slots_` paired with an intrusive free-list (`free_head_`) for deleted slot indices and a custom `HashTable<int, std::size_t>` (`id_to_slot_`) mapping external vertex IDs to internal slot positions in $O(1)$ expected time. Deleted slots push onto the free list for $O(1)$ reuse without shifting slot indices.

### Q13. What is the complexity of `addDirectedEdge`, `addUndirectedEdge`, and `removeVertex` in `Graph`?
**Answer:** `addDirectedEdge(u, v)` walks `slots_[u].head` to prevent duplicate edges in $O(\deg^+(u))$. `addUndirectedEdge(u, v)` checks both directions atomically before inserting in $O(\deg^+(u) + \deg^+(v))$ so duplicate detection never leaves a half-added edge. `removeVertex(id)` takes $O(V + E)$ because it must unlink incoming edges referencing `id` across active slots in addition to freeing outgoing arcs.

### Q14. How does `CircularQueue<T>` handle full buffers in bounded vs. resizable mode?
**Answer:** Fixed-capacity service-zone waiting queues (`allow_resize_ = false`) reject overflow cleanly via `tryEnqueue() == false` (or throw `std::overflow_error` in `enqueue()`), letting the engine detect and log `queue_overflow_count`. When `allow_resize_ = true` (such as BFS traversal), `resize(capacity_ * 2)` unrolls wrapped elements `(head_ + i) % capacity_` linearly into indices `0 .. size_ - 1` of the new array.

### Q15. How does `HashTable<K, V>` prevent primary clustering and deleted-slot lookup breaks?
**Answer:** Integral keys (like sequential agent/zone IDs) pass through a SplitMix64 integer finalizer (strings use 64-bit FNV-1a) before linear probing $h(k, i) = (\text{hash}(k) + i) \bmod m$ over power-of-two capacity $m \ge 8$. Deleted entries use `SlotState::Tombstone` with explicit placement `std::destroy_at` / `std::construct_at` so search probes continue past deleted keys while `insert` records the first tombstone yet finishes probing for duplicates before reusing it.

### Q16. When does `HashTable<K, V>` decide between doubling capacity vs. same-size rehash?
**Answer:** It monitors `effectiveLoadFactor = (size_ + tombstone_count_) / capacity_`. When adding an entry would exceed `max_load_factor_` (`0.70`), if live `size_` exceeds `0.75 * max_load_factor_ * capacity_`, it doubles capacity; otherwise excessive tombstones triggered the limit, so it rehashes into the same capacity to purge tombstones cleanly.

### Q17. Why does `BinaryHeap<T>` implement Floyd's bottom-up `heapify` instead of repeated `insert`?
**Answer:** Repeated `insert` builds a heap in $O(n \log n)$ time, whereas Floyd's bottom-up `siftDown` starting from index `(size_ / 2) - 1` down to `0` builds the heap in strict linear time $O(n)$ because most nodes reside near the bottom leaves with short downward swap distances.

### Q18. How does `dfs()` avoid call-stack overflow on deep graphs?
**Answer:** `dfs()` is implemented iteratively using an explicit `DynamicArray<int>` stack rather than C++ recursion. To match standard recursive DFS ordering, outgoing neighbors are pushed onto the explicit stack in reverse adjacency order.

### Q19. Why does `dijkstra` / `dijkstraWeighted` use lazy deletion in `MinHeap` instead of `decreaseKey`?
**Answer:** Tracking external heap indices for `decreaseKey` couples `MinHeap` tightly to `DijkstraNode` positions. Instead, Crowdflow inserts updated `(dist, node)` entries into `MinHeap` and skips stale entries upon extraction when a node is already marked in `settled` (`HashTable<int, bool>`), achieving clean modularity with $O((V + E)\log V)$ time.

### Q20. What does `dijkstraWeighted` add over canonical Phase 1 `dijkstra`?
**Answer:** Both share `dijkstraCore`, but `dijkstraWeighted` takes an `EdgeCostFn` callback `(const EdgeInfo&, void* context, double& out_cost) -> bool`. Returning `false` prunes unusable edges (`BLOCKED`, saturated, hazard-adjacent, or `EMERGENCY_ONLY` for non-evacuees) in $O(1)$ per relaxed edge, while returning composite dynamic costs without duplicating Dijkstra graph code.

### Q21. How is C++ DSA memory safety verified?
**Answer:** All custom destructors, copy/move constructors, and assignment operators follow the Rule of Five (`DynamicArray`, `CircularQueue`, `BinaryHeap`, `HashTable`, `Graph`), and `./scripts/build_engine.sh --asan` builds with AddressSanitizer and UndefinedBehaviorSanitizer enabled across `ctest`.

### Q22. Why was `HashTable` chosen over binary search trees for `agent_index_` and `zone_index_`?
**Answer:** Inside every tick and snapshot extraction, the simulation repeatedly resolves `agent_id` (`A <= 3,000+`) and `zone_id`. Open-addressed `HashTable` provides $O(1)$ expected lookup with cache-friendly contiguous probing instead of $O(\log n)$ pointer chasing.

---

## Section C — Intelligence, Routing, Queues & Evacuation (Q23–Q34)

### Q23. How does the spatial density grid achieve $O(A)$ scaling?
**Answer:** Instead of comparing every agent against every other agent ($O(A^2)$), `updateDensityHeatmap()` computes venue min/max bounds with margin padding, subdivides them into a $10 \times 7$ uniform grid (`70` cells), and increments `cell_counts[row * 10 + col]` once per active agent in a single $O(A)$ pass.

### Q24. Explain the congestion score formula and all 9 congestion detectors.
**Answer:** Each zone calculates $\text{score} = \min(100.0,\ 65 \cdot \text{occ\_ratio} + 35 \cdot \text{queue\_ratio})$. Nine branches monitor: `OVER_CAPACITY`, `QUEUE_SPILLOVER`, `HIGH_DENSITY`, `ENTRANCE_EXIT_BOTTLENECK`, `PATHWAY_BOTTLENECK`, `IMBALANCED_FLOW`, `STATIONARY_ACCUMULATION`, `RAPID_OCCUPANCY_GROWTH`, and `SLOW_MOVING_CROWD`.

### Q25. Why do congestion alerts enforce consecutive persistence and `-10%` recovery hysteresis?
**Answer:** Single-tick spikes from transient arrivals would spam operators with flashing alerts every second. Non-critical alerts require `2` consecutive elevated ticks (`CRITICAL` fires at `1` tick), enforce re-alert cooldowns, and resolve only once metrics fall at least `10%` below the trigger threshold.

### Q26. Write and explain the adaptive `route_cost` equation used by `dijkstraWeighted`.
**Answer:**
$$\text{route\_cost} = w_d \cdot d + w_c \cdot d \cdot 0.04 \cdot \left(\frac{\text{load}}{\text{cap}}\right)^2 + P_{\text{capacity}} + P_{\text{safety}}$$
Base distance preserves geographic efficiency; quadratic load weighting penalizes nearly full corridors (`load/cap -> 1.0`) sharply while letting lightly loaded corridors (`< 0.35`) flow freely; $P_{\text{capacity}}$ avoids overflowing destination zones; $P_{\text{safety}}$ prunes blocked edges and steers around hazards.

### Q27. How does Crowdflow stop dynamic routing from oscillating ("ping-ponging") between two corridors?
**Answer:** Two safeguards: (1) an unobstructed agent switches its route only if the new composite path improves total remaining route cost by at least **`12%`**; (2) per-agent reroute timestamps enforce a **`4`-tick cooldown** (with batch evaluation every `3` ticks when corridors remain saturated). Immediate overrides happen only if an agent's active edge is `BLOCKED` or enters an emergency hazard.

### Q28. What happens when an operator clicks "Block" on an active corridor?
**Answer:** `POST /pathways/block` toggles `edge.blocked = true` inside C++ `dsa::Graph`, emits an obstruction audit record (`OE-*`), marks affected agents whose current edge just blocked, runs `dijkstraWeighted` avoiding blocked edges (verified in Test C: `18` affected -> `18` rerouted, `0` blocked-path violations), or marks completely isolated agents unreachable/stranded.

### Q29. What happens to walking speed on heavily loaded corridors?
**Answer:** `congestion_factor = max(0.35, 1.0 - 0.55 * max(0.0, load_ratio - 0.35))`, linearly scaling effective walking speed from `1.0x` below `35%` corridor load down to `0.35x` at extreme saturation.

### Q30. Why do Queue Management actions require an explicit "Confirm Execute" step?
**Answer:** Automatically overriding operational queue policies or redirecting visitors mid-event without supervisor consent violates command safety principles. `updateQueueOptimization()` proposes scoped recommendations (`REDIRECT_TO_LESS_CONGESTED_POINT`, `RESTRICT_NEW_ARRIVALS`) executed only via `POST /queues/recommendations/apply`, while counter additions stay explicitly labeled `ADVISORY ONLY`.

### Q31. Why doesn't Crowdflow evacuate everyone simply to the geometrically nearest exit?
**Answer:** Shortest-path-only egress (`nearest exit`) causes fatal bottlenecking at the gate closest to a main hall while secondary exits sit empty. `chooseBalancedEmergencyExit()` scores candidate open, non-hazardous exits by:
$$\text{exit\_score}(x) = C_{\text{dijkstraWeighted}}(u \to x) + 35 \cdot \text{occ\_ratio}_x + 45 \cdot \text{assigned\_ratio}_x$$
distributing evacuees proportionally across remaining exits.

### Q32. How does Crowdflow handle an evacuation when every corridor to all exits is blocked?
**Answer:** Rather than silently discarding trapped agents or fabricating completion times, agents with no valid non-blocked exit path are flagged `stranded = true`, reported under `stranded_agents` in `EvacuationReport`, and average/max clearance times return `null` (`Unavailable`) until at least one agent completes egress.

### Q33. Notice during the Phase 5 audit: what defect did `resetEmergency()` have and how was it fixed?
**Answer:** Prior to the Phase 5 audit, `triggerEmergency()` boosted arrival behavior for `CROWD_SURGE` scenarios without storing `pre_emergency_arrival_rate_`, so `resetEmergency()` restored the scenario name while leaving the elevated arrival rate intact. Storing and restoring both `pre_emergency_scenario_` and `pre_emergency_arrival_rate_` resolved the bug and passed `crowdflow_sim_tests`.

### Q34. What distinguishes `EMERGENCY_ONLY` pathways from `BLOCKED` pathways?
**Answer:** `BLOCKED` corridors reject all traffic unconditionally (`blocked = true`). `EMERGENCY_ONLY` corridors deny normal visitors during standard operations (preserving crowd separation) but dynamically unlock for priority-10 `EVACUATING` agents inside `dijkstraWeighted` once `beginEvacuation()` is active.

---

## Section D — Frontend Visualization, Benchmarks & Limitations (Q35–Q44)

### Q35. How do Stickman 2D, Particle 2D, and 3D Low-Poly avoid duplicating transformation or normalization math?
**Answer:** All three implement `ISimulationRenderer` and share `normalizeSimulationState()` (world bounds + zone/pathway lookup), `AgentInterpolator` (smooth inter-tick easing & gait phases), and `ViewportCamera2D` (canvas pan/zoom/fit). `CrowdViewport` routes snapshots to whichever mode is selected without resetting engine state.

### Q36. How can ThreeDRenderer display up to `2,500` articulated humanoids efficiently in WebGL?
**Answer:** Creating `2,500 * 6 = 15,000` individual `THREE.Mesh` scene nodes would overwhelm WebGL draw-call overhead. Instead, `ThreeDRenderer` allocates **six shared `THREE.InstancedMesh` layers** (`torso`, `head`, `leftArm`, `rightArm`, `leftLeg`, `rightLeg`, `MAX_AGENTS = 2500`), updating transformation matrices (`setMatrixAt`) and agent-state colors (`setColorAt`) in a tight loop into just **6 GPU draw calls per frame**.

### Q37. What happens if WebGL is unavailable on a user's machine?
**Answer:** `ThreeDRenderer.init()` wraps `THREE.WebGLRenderer` creation in safe detection and surfaces an informative WebGL fallback error state inside the viewport rather than crashing React, letting the user switch instantly to Canvas **Stickman 2D** or **Particle 2D**.

### Q38. Summarize Crowdflow's benchmark results from `100` to `3,000` agents.
**Answer:** On `macOS 12.7.6` (`Intel Core i5-5350U @ 1.80 GHz`, `8 GB RAM`):
- Native C++ 1-tick step mean latency spans `18.49 ms` (`100` agents) -> `83.73 ms` (`1,000` agents) -> `249.85 ms` (`3,000` agents).
- Native C++ `intelligence` sub-pass stays nearly constant: `7.63 ms` (`100`) to `14.58 ms` (`3,000`).
- Resident memory (`RSS`) ranges from `2.65 MB` (`100`) to `8.41 MB` (`3,000`).
- FastAPI HTTP `:8010` `POST /step` mean spans `24.38 ms` (`100`) to `350.86 ms` (`3,000`), with JSON snapshot payloads growing from `58.8 KB` to `730.8 KB`.

### Q39. Why does `intelligence_mean_ms` stay flat (`7.6 -> 14.6 ms`) while full `step_mean_ms` rises (`18.5 -> 249.9 ms`) at `3,000` agents?
**Answer:** Because the spatial density grid runs in lightweight integer arithmetic $O(A)$ and the venue topology graph is compact ($V=14, E=44$ for `STADIUM`). Meanwhile, serializing `3,000` agent JSON objects cleanly into a `734 KB` string every single `step` tick dominates both C++ JSON building and Python FastAPI JSON decoding.

### Q40. Why did ThreeDRenderer outperform Stickman 2D at `1,000` agents even in CPU-bound headless Chromium (`SwiftShader`)?
**Answer:** At `1,000` active agents in headless Chrome (`--use-angle=swiftshader`), `ThreeDRenderer` averaged `383.32 ms/frame` (`p95 = 466.7 ms`), faster than `StickmanRenderer` at `488.88 ms/frame` (`p95 = 550.0 ms`), because Canvas 2D issues thousands of individual `beginPath`/`moveTo`/`lineTo`/`stroke`/`arc` state transitions per tick while WebGL batch-draws 6 `InstancedMesh` buffers. `ParticleRenderer` remained fastest at `271.52 ms`.

### Q41. What prevented HTTP benchmarking `3,000` agents on the very first run, and how was it caught?
**Answer:** FastAPI's Pydantic schema (`CreateSimulationRequest` in `backend/app/schemas.py`) strictly caps `arrival_rate <= 5000.0` agents/min. Using `pop * 2 = 6000.0` initially triggered a clean HTTP `422 Unprocessable Entity`. Clamping the benchmark harness request to `min(5000.0, max(pop * 2, 400))` passed cleanly while spawning all `3,000` agents.

### Q42. Why can't Crowdflow claim NFPA/fire-safety regulatory certification?
**Answer:** Crowdflow is a mesoscopic discrete-time graph simulation model using parameterized template capacities (`max_capacity`, corridor `capacity`), uniform 1-second steps, and abstract `(x, y)` coordinates—not a calibrated structural CAD + microscopic panic contact solver or validated physical building egress audit.

### Q43. What happens if someone runs Crowdflow at `2,800` agents in `3D Low-Poly` mode right now?
**Answer:** The C++ engine and FastAPI (`16 MiB` pipe buffer) simulate and return all `2,800` agents cleanly, while `ThreeDRenderer` caps visible 3D instanced humanoids at `MAX_AGENTS = 2500` so GPU buffer bounds stay statically bounded without runtime reallocation.

### Q44. What are the highest-impact Phase 7+ upgrades if continuing Crowdflow?
**Answer:** (1) Replace full-snapshot JSON serialization with delta frames or binary FlatBuffers over WebSockets to scale past `10,000` agents; (2) import CAD/GeoJSON floor polygons to unlock exact `persons/m²` Fruin Level-of-Service analytics; (3) upgrade `dijkstraWeighted` toward multi-interval Capacity Constrained Route Planning (CCRP) time-expanded reservations.

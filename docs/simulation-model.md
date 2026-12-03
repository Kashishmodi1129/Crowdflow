# Crowdflow Simulation Model (Phase 2)

## 1. Design Philosophy

Crowdflow uses a **deterministic discrete-time simulation** written in **C++20** directly on top of Phase 1's custom data structures (`Graph`, `CircularQueue<int>`, `HashTable<K, V>`, `DynamicArray<T>`, and `dijkstra`).

- **Single source of truth:** All agent state, zone occupancy, queue lengths, pathway loads, wait times, and metrics are computed in C++.
- **Explicit physical units:**
  - Spatial coordinates & pathway distances: **meters (`m`)**
  - Simulation time & wait times: **seconds (`s`)**
  - Walking speed: **meters per second (`m/s`)**
  - Arrival & service rates: **agents per simulation minute (`agents/min`)**
- **Cross-platform determinism:** `DeterministicRng` combines SplitMix64 seeding with Xorshift64* state updates, guaranteeing identical simulation runs given the same venue template, scenario, configuration, and `random_seed`.

---

## 2. Agent Model (`crowdflow::sim::Agent`)

Each simulated visitor has:
- `id`: unique positive integer ID.
- `current_zone_id`, `destination_zone_id`, `final_goal_zone_id`.
- `pathway_from`, `pathway_to`, `movement_progress` ($\in [0.0, 1.0]$): tracks edge traversal so 2D/3D renderers interpolate positions along pathways smoothly.
- `x`, `y`, `heading` (added in Phase 4 snapshot projection): deterministic world-space coordinates in meters (`m`) and orientation in radians (`rad`) computed in `SimulationEngine::getStateSnapshot()`:
  - **Moving agents:** linear interpolation along the active edge `(pathway_from -> pathway_to)` with directional perpendicular lane offset so opposite streams separate cleanly.
  - **Queued / waiting / servicing agents:** arranged along serpentine queue slots outside congested service zones or inside Vogel-spiral indoor rings so stationary crowds never collapse onto one pixel.
- `desired_speed`: normal walking speed (`1.25–1.60 m/s`), increased to `2.20 m/s` during `EMERGENCY_EVACUATION`.
- `priority`: `0` for standard visitors, `10` for evacuating visitors.
- `state`: `ARRIVING`, `WAITING`, `QUEUED`, `MOVING`, `SERVICING`, `EXITING`, `EVACUATING`, `COMPLETED`.

Agents are stored in a custom `DynamicArray<Agent>` with $O(1)$ ID lookup via `HashTable<int, std::size_t>`.

---

## 3. Venue Zone & Queue Model (`crowdflow::sim::ZoneState`)

Each zone stores:
- Unique `id`, `name`, `zone_type` (`ENTRANCE`, `EXIT`, `EMERGENCY_EXIT`, `FOOD_STALL`, `TICKET_COUNTER`, `SECURITY_CHECK`, `STAGE`, `ARENA`, `WASHROOM`, `MEDICAL`, `CORRIDOR`, `GENERAL`, `RELIGIOUS_CONGREGATION`, `EXHIBITION_BOOTH`), `(x, y)` coordinates, `max_capacity`, `current_occupancy`, `service_rate`, and `status` (`OPEN`, `CONGESTED`, `OVERLOADED`, `CLOSED`).
- **Deterministic Queueing:** Waiting agents are held in a bounded `CircularQueue<int>`. Each tick, active service zones accumulate `service_rate * (dt / 60.0)`. Whenever `service_accumulator >= 1.0`, one agent is dequeued, wait time `simulation_time - wait_start_time` is recorded, and the agent is routed onward toward an open exit.

---

## 4. Pathway Model & Baseline Routing

- Pathways reuse Phase 1 `dsa::Graph` edges (`distance`, `capacity`, `load`, `blocked`).
- Edge `load` increments when an agent steps onto `(u, v)` and decrements when the agent enters `v` (or returns cleanly if `(u, v)` becomes blocked early).
- Route planning uses **Phase 1 baseline Dijkstra** (`dsa::dijkstra`), respecting blocked edges (`edge.blocked == true`).
- *Note:* Phase 5's adaptive congestion-aware routing algorithm is intentionally **not** implemented yet.

---

## 5. Discrete Simulation Tick Sequence

Every `advanceOneTick()` executes in deterministic order:
1. **Scheduled Arrivals:** Accumulate `effective_arrival_rate * (dt / 60.0)` and spawn agents up to `total_population` at valid `ENTRANCE` zones.
2. **Moving Agents:** Advance `movement_progress` along active pathways; transition finished agents into destination zones if zone capacity allows (exits/evacuations always permit entry).
3. **Zone Dispatch:** Enqueue agents arriving at service zones, dwell briefly at non-service gathering zones, complete agents at exits, and dispatch travelling agents onto valid next-hop edges if `load < capacity`.
4. **Service Processing:** Advance service counters and dequeue served agents.
5. **Scenario Rules:** Handle `STALL_CLOSURE` redirection and `EMERGENCY_EVACUATION` exit reassignment.
6. **Status, Conservation & Time:** Update zone statuses (`OPEN` / `CONGESTED` / `OVERLOADED` / `CLOSED`), increment `simulation_time` and `elapsed_ticks`, and check completion.

---

## 6. Six Reusable Venue Templates

1. `STADIUM` — Stadium and Sports Arena (14 zones)
2. `COLLEGE_FEST` — College Festival and Campus Event (12 zones)
3. `CONCERT` — Music Concert and Live Performance (12 zones)
4. `RELIGIOUS_GATHERING` — Religious Gathering and Procession (10 zones)
5. `EXHIBITION_CONVENTION` — Exhibition and Convention Centre (12 zones)
6. `LARGE_PUBLIC_EVENT` — Large Public Event and Temporary Venue (11 zones)

Every template is validated via `validateVenueTopology()` using Phase 1 `dsa::bfs()` to verify non-negative capacities, valid endpoints, presence of entrances and exits, and full graph connectivity.

---

## 7. Scenarios

- `NORMAL_CROWD`
- `PEAK_HOUR_RUSH`
- `QUEUE_OVERLOAD`
- `STALL_CLOSURE`
- `SUDDEN_CROWD_SURGE`
- `BLOCKED_PATHWAY`
- `EMERGENCY_EVACUATION`
- `CUSTOM`

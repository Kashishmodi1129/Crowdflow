# Crowdflow API & Protocol Contract (Phases 2–6)

## 1. JSON Lines Native Engine Protocol (`crowdflow_sim_server`)

The Python backend communicates with each isolated C++20 `crowdflow_sim_server` child process over `stdin`/`stdout` pipes using one compact JSON object per line. Diagnostics are restricted to `stderr`.

### Request Envelope

```json
{
  "command": "create | start | pause | resume | step | reset | state | results | venues | venue | shutdown",
  "request_id": "optional-correlation-id",
  "simulation_id": "sim-abc123",
  "params": { }
}
```

### Response Envelope

Success:
```json
{
  "ok": true,
  "command": "step",
  "request_id": "optional-correlation-id",
  "data": { }
}
```

Error:
```json
{
  "ok": false,
  "command": "step",
  "request_id": "optional-correlation-id",
  "error": {
    "code": "INVALID_STATE | INVALID_CONFIG | INVALID_JSON | MISSING_COMMAND | UNKNOWN_COMMAND | SESSION_NOT_FOUND | SESSION_MISMATCH | EMPTY_INPUT",
    "message": "Human-readable reason"
  }
}
```

---

## 2. State Snapshot Schema (`schema_version: "2.0.0"`)

```json
{
  "schema_version": "2.0.0",
  "simulation_id": "sim-123",
  "simulation_status": "RUNNING",
  "simulation_time": 25.0,
  "elapsed_ticks": 25,
  "venue_template": "COLLEGE_FEST",
  "scenario": "NORMAL_CROWD",
  "random_seed": 42,
  "agents": [
    {
      "id": 1,
      "current_zone_id": 1,
      "destination_zone_id": 3,
      "agent_state": "MOVING",
      "pathway_from": 1,
      "pathway_to": 3,
      "movement_progress": 0.45,
      "priority": 0,
      "x": 20.8,
      "y": 29.2,
      "heading": -0.71
    }
  ],
  "zones": [
    {
      "id": 3,
      "name": "Food Stall A",
      "zone_type": "FOOD_STALL",
      "x": 45.0,
      "y": 20.0,
      "capacity": 90,
      "occupancy": 4,
      "occupancy_ratio": 0.0444,
      "queue_length": 2,
      "average_wait_time": 6.5,
      "service_rate": 8.0,
      "status": "OPEN"
    }
  ],
  "pathways": [
    {
      "from": 1,
      "to": 3,
      "distance": 46.1,
      "capacity": 90,
      "current_load": 3,
      "load_ratio": 0.0333,
      "blocked": false
    }
  ],
  "metrics": {
    "total_agents": 120,
    "spawned_agents": 12,
    "active_agents": 12,
    "completed_agents": 0,
    "total_waiting": 2,
    "average_wait_time": 6.5,
    "maximum_zone_occupancy_ratio": 0.05,
    "throughput": 0.0,
    "congestion_events": 0
  }
}
```

---

## 3. FastAPI REST Endpoints (Default Port `8010`; Never `8000`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Backend health, engine availability, active session count, port |
| `GET` | `/api/v1/venues` | List all 6 venue templates with defaults |
| `GET` | `/api/v1/venues/{venue_type}` | Full venue topology (zones & pathways) |
| `POST` | `/api/v1/simulations` | Create isolated C++ simulation session (`201 Created`) |
| `GET` | `/api/v1/simulations/{simulation_id}` | Session summary and current state |
| `POST` | `/api/v1/simulations/{simulation_id}/start` | Start simulation (`CREATED -> RUNNING`) |
| `POST` | `/api/v1/simulations/{simulation_id}/pause` | Pause simulation (`RUNNING -> PAUSED`) |
| `POST` | `/api/v1/simulations/{simulation_id}/resume` | Resume simulation (`PAUSED -> RUNNING`) |
| `POST` | `/api/v1/simulations/{simulation_id}/step` | Advance by `ticks` (`1..10000`) |
| `POST` | `/api/v1/simulations/{simulation_id}/reset` | Reset simulation to initial scenario & seed |
| `GET` | `/api/v1/simulations/{simulation_id}/state` | Retrieve current state snapshot |
| `GET` | `/api/v1/simulations/{simulation_id}/results` | Retrieve final or in-progress results summary |
| `DELETE` | `/api/v1/simulations/{simulation_id}` | Shut down C++ child process and destroy session |
| `GET` | `/api/v1/simulations/{simulation_id}/intelligence` | Retrieve full Phase 5 intelligence snapshot |
| `GET` | `/api/v1/simulations/{simulation_id}/heatmap` | Retrieve density thresholds, zone analytics, grid cells, trends & alerts |
| `GET` | `/api/v1/simulations/{simulation_id}/congestion` | Retrieve active and resolved congestion alert records |
| `GET` | `/api/v1/simulations/{simulation_id}/routing` | Retrieve pathway statuses, cost model, reroutes, and obstructions |
| `POST` | `/api/v1/simulations/{simulation_id}/routing/recalculate` | Force adaptive weighted-Dijkstra route recalculation |
| `POST` | `/api/v1/simulations/{simulation_id}/pathways/block` | Block, unblock, or mark corridor emergency-only (`422` on invalid IDs) |
| `GET` | `/api/v1/simulations/{simulation_id}/queues` | Retrieve service-point queue analytics and optimization recommendations |
| `POST` | `/api/v1/simulations/{simulation_id}/queues/recommendations/apply` | Execute operator-confirmed queue redistribution or arrival throttle |
| `POST` | `/api/v1/simulations/{simulation_id}/emergency/trigger` | Trigger emergency scenario (`FIRE_HAZARD`, `BLOCKED_PRIMARY_EXIT`, etc.) |
| `POST` | `/api/v1/simulations/{simulation_id}/emergency/begin` | Activate balanced multi-exit evacuation wave |
| `POST` | `/api/v1/simulations/{simulation_id}/emergency/pause` | Pause active emergency evacuation |
| `POST` | `/api/v1/simulations/{simulation_id}/emergency/resume` | Resume paused emergency evacuation |
| `POST` | `/api/v1/simulations/{simulation_id}/emergency/reset` | Restore simulation to pre-emergency configuration & seed |
| `GET` | `/api/v1/simulations/{simulation_id}/emergency/report` | Generate structured `EvacuationReport` with disclaimer & clearance times |
| `POST` | `/api/v1/simulations/{simulation_id}/intelligence/thresholds` | Update central density threshold percentages |

---

## 4. Dependency & Offline Build Notes

- C++ JSON serialization uses **nlohmann/json** pinned at `v3.11.3`.
- CMake first checks `find_package(nlohmann_json 3.11.3 QUIET)`; if absent locally, it downloads `json.tar.xz` via `FetchContent`.
- **Offline limitation:** On an offline machine without `nlohmann_json` pre-installed, pass `-DFETCHCONTENT_SOURCE_DIR_NLOHMANN_JSON=/path/to/json` after priming `engine/build/_deps/nlohmann_json-src`.

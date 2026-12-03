# Crowdflow Backend (Phase 2 — Implemented)

This directory contains the Python **FastAPI** backend service bridging HTTP clients and the native **C++20** Crowdflow simulation engine over a JSON Lines stdin/stdout protocol.

---

## 1. Setup & Installation

From the repository root (`Crowdflow/`):

```bash
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
```

Ensure the C++20 engine binary (`engine/build/crowdflow_sim_server`) is built:

```bash
./scripts/build_engine.sh
```

---

## 2. Port Policy & Environment Variables

- **Default Host:** `127.0.0.1` (`CROWDFLOW_BACKEND_HOST`)
- **Default Port:** **`8010`** (`CROWDFLOW_BACKEND_PORT`)
- **Reserved Conflict:** Port **`8000`** is occupied on the target machine and is **strictly rejected** by configuration validation.
- **Port Conflict Handling:** Startup checks socket availability before binding. Set `CROWDFLOW_ALLOW_PORT_FALLBACK=true` to scan upward from `8010` (skipping `8000`) if `8010` is occupied.
- **CORS Origins:** Restricted to `http://localhost:5173` and `http://127.0.0.1:5173` for Phase 3 Vite development.

---

## 3. Starting the Backend

```bash
./scripts/run_backend.sh
```

Or manually from `backend/`:

```bash
CROWDFLOW_BACKEND_HOST=127.0.0.1 CROWDFLOW_BACKEND_PORT=8010 ./backend/.venv/bin/python -m app.main
```

OpenAPI interactive docs are served at `http://127.0.0.1:8010/docs` once running.

---

## 4. Running Backend & Integration Tests

```bash
cd backend
./.venv/bin/python -m pytest -v
```

---

## 5. Sample API Requests & Responses

### Health Check

```bash
curl -s http://127.0.0.1:8010/health
```

```json
{
  "status": "ok",
  "phase": "phase-2",
  "engine_available": true,
  "active_sessions": 0,
  "configured_port": 8010
}
```

### List Venue Templates

```bash
curl -s http://127.0.0.1:8010/api/v1/venues
```

### Create a Simulation Session

```bash
curl -s -X POST http://127.0.0.1:8010/api/v1/simulations \
  -H "Content-Type: application/json" \
  -d '{
    "venue_template": "COLLEGE_FEST",
    "scenario": "QUEUE_OVERLOAD",
    "total_population": 120,
    "arrival_rate": 40.0,
    "duration_seconds": 300.0,
    "random_seed": 42
  }'
```

### Start, Step, and Inspect State

```bash
curl -s -X POST http://127.0.0.1:8010/api/v1/simulations/<SIM_ID>/start
curl -s -X POST http://127.0.0.1:8010/api/v1/simulations/<SIM_ID>/step \
  -H "Content-Type: application/json" \
  -d '{"ticks": 30}'
curl -s http://127.0.0.1:8010/api/v1/simulations/<SIM_ID>/state
curl -s -X DELETE http://127.0.0.1:8010/api/v1/simulations/<SIM_ID>
```

# Crowdflow Testing & Verification Guide

Crowdflow maintains multi-layer verification covering custom C++20 DSA memory safety, deterministic simulation mechanics, FastAPI HTTP/subprocess integration, TypeScript static typing, Vitest UI unit/component checks, headless Chromium E2E testing, and `100–3,000` agent scaling benchmarks.

---

## 1. Master Test Suite (`./scripts/test_all.sh`)

Run every build and automated test layer from the repository root:

```bash
./scripts/test_all.sh
```

`scripts/test_all.sh` executes strictly in order:
1. `./scripts/build_engine.sh` (CMake + C++20 compilation)
2. `ctest --test-dir engine/build --output-on-failure`
3. `pytest -v` in `backend/`
4. `npm run typecheck && npm test && npm run build` in `frontend/`

---

## 2. Layer-by-Layer Test Commands

### 2.1 C++20 Custom DSA & Simulation Unit Tests (`CTest`)

```bash
./scripts/build_engine.sh
ctest --test-dir engine/build --output-on-failure
```

To verify custom heap allocations and probe arrays under **AddressSanitizer + UndefinedBehaviorSanitizer**:

```bash
./scripts/build_engine.sh --asan
ctest --test-dir engine/build --output-on-failure
```

Test targets defined in [`engine/CMakeLists.txt`](../engine/CMakeLists.txt):
- `crowdflow_dsa_tests`: tests `Graph`, `CircularQueue<T>`, `BinaryHeap<T>` (`MinHeap`/`MaxHeap`), `HashTable<K,V>`, `bfs`, `dfs`, `dijkstra`, and `dijkstraWeighted`.
- `crowdflow_sim_tests`: tests `Agent`, `VenueTemplate` validation (`validateVenueTopology`), `SimulationEngine` scenarios/conservation/phase-5 intelligence, and `SimulationProtocol` JSON Lines error handling.

### 2.2 Python FastAPI & Live C++ Integration Tests (`pytest`)

```bash
cd backend
.venv/bin/python -m pytest -v
```

Suites in [`backend/tests/`](../backend/tests/):
- `test_config_and_cors.py`: validates port `8000` rejection, `8010` default, and strict `:5173` CORS.
- `test_health_and_venues.py`: validates `/health`, all 6 `/api/v1/venues` templates, and unknown venue errors.
- `test_simulations_integration.py`: end-to-end child C++ subprocess spawn, lifecycle commands, deterministic seed parity, and cleanup.
- `test_intelligence_api.py`: tests Phase 5 endpoints (`/heatmap`, `/congestion`, `/routing`, `/pathways/block` including `422` validation, `/queues`, `/queues/recommendations/apply`, `/emergency/*`, `/intelligence/thresholds`).

### 2.3 Frontend TypeScript, Vitest & Production Bundle

```bash
cd frontend
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run build       # tsc --noEmit && vite build
```

Test files in [`frontend/src/tests/`](../frontend/src/tests/):
- `apiClient.test.ts` — API client request/error mapping checks
- `renderers.test.ts` — `normalizeSimulationState`, `AgentInterpolator`, and mode factory tests
- `venueExplorer.test.tsx` — Venue Explorer UI & zone selection interaction
- `simulationWorkflow.test.tsx` — Simulation Studio controls & mode switching
- `phase5Intelligence.test.tsx` — Heatmaps, Routing, Queue confirmation, and Emergency control panels

### 2.4 C++ -> FastAPI Integration Smoke Script

```bash
./scripts/run_integration_demo.sh
```

Runs `crowdflow_phase2_demo` and automated FastAPI smoke assertions against the compiled engine.

### 2.5 Full Benchmark & Multi-Venue E2E Suite (`Tests A–F`)

Start `./scripts/run_backend.sh` in Terminal 1, then run:

```bash
python3 research/run_benchmarks.py
```

This runs Scenarios A–E, validates all 6 venue templates under `FIRE_HAZARD` evacuation (`Test F`), benchmarks native C++ `crowdflow_sim_server` (`100`–`3,000` agents + RSS memory), benchmarks live FastAPI HTTP `:8010` endpoints (`100`–`3,000` agents), and writes fresh results to [`research/benchmark_results.json`](../research/benchmark_results.json).

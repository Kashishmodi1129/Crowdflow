# Crowdflow Systematic Benchmark & Multi-Venue Verification Report

This report documents the reproducible Phase 6 experimental benchmarks across **functional scenarios (`Tests A–E`)**, **all six venue templates (`Test F`)**, **direct C++20 engine scaling (`100–3,000` agents)**, **FastAPI HTTP endpoint latency (`:8010`)**, **C++ resident memory (`RSS`)**, and **headless Chromium Canvas/WebGL frame render timing**.

All raw measurements are stored in [`research/benchmark_results.json`](benchmark_results.json) and generated via [`research/run_benchmarks.py`](run_benchmarks.py) (reproducible standalone script).

---

## 1. Hardware, OS & Toolchain Environment

| Parameter | Observed Value |
|---|---|
| **Operating System** | `macOS-10.16-x86_64-i386-64bit` (`macOS 12.7.6`) |
| **Processor** | `Intel(R) Core(TM) i5-5350U CPU @ 1.80GHz` (`4` logical cores) |
| **Memory** | `8.0 GB` RAM |
| **C++ Compiler** | `Apple clang version 14.0.0 (clang-1400.0.29.202)` (`C++20`) |
| **Python Runtime** | `3.11.7` (benchmark client runner) / `3.13` (FastAPI `.venv`) |
| **Browser Render Testbed** | Headless Google Chrome (`--use-gl=angle --use-angle=swiftshader --enable-webgl`, `1520x980`) |

---

## 2. End-to-End Functional Verification (`Tests A–E`)

| Scenario ID | Venue & Scenario | Verified Check | Observed Outcome | Status |
|---|---|---|---|---|
| **Test A** | `COLLEGE_FEST` (`NORMAL_CROWD`) | Balanced steady state without false-positive critical congestion alerts | `active_agents: 6`, `critical_alerts: 0`, `peak_occupancy_pct: 0.0` | **PASSED** |
| **Test B** | `STADIUM` (`QUEUE_OVERLOAD`) | High arrival rate builds queues and produces operator-confirmed redirect actions | `recommendations_count: 6`, applied `QR-REDIR-2-3` | **PASSED** |
| **Test C** | `COLLEGE_FEST` (`BLOCKED_PATHWAY`) | Blocking an active corridor fires `OE-*` obstruction & reroutes all agents safely | `affected_agents: 18`, `rerouted_agents: 18`, `blocked_path_violations: 0` | **PASSED** |
| **Test D** | `COLLEGE_FEST` (`SUDDEN_CROWD_SURGE`) | Surge spikes local occupancy & initiates bounded adaptive routing changes | `hotspot_zone: Medical Booth`, `peak_occupancy_pct: 45.71%`, `routing_decisions: 3` | **PASSED** |
| **Test E** | `COLLEGE_FEST` (`BLOCKED_PRIMARY_EXIT` -> Evac) | Primary exit closure diverts all evacuees cleanly to backup exits | `evacuated_agents: 69`, `blocked_exit_assigned: 0`, `avg_evac_time_s: 32.26`, `stranded_agents: 0` | **PASSED** |

---

## 3. Multi-Venue Validation (`Test F` — All Six Venue Templates)

Every template passed `validateVenueTopology()` (`bfs()` graph reachability) and `FIRE_HAZARD` evacuation verification:

| Template Key | Name | Zones | Pathways | Entrances | Exits | Topology Valid | Evacuated After Emergency | Stranded Agents |
|---|---|---:|---:|---:|---:|---|---:|---:|
| `STADIUM` | Stadium and Sports Arena | 14 | 44 | 3 | 2 | `true` | 31 | **0** |
| `COLLEGE_FEST` | College Festival and Campus Event | 12 | 38 | 1 | 2 | `true` | 71 | **0** |
| `CONCERT` | Music Concert and Live Performance | 12 | 36 | 2 | 2 | `true` | 23 | **0** |
| `RELIGIOUS_GATHERING` | Religious Gathering and Procession | 10 | 30 | 2 | 3 | `true` | 76 | **0** |
| `EXHIBITION_CONVENTION` | Exhibition and Convention Centre | 12 | 36 | 1 | 2 | `true` | 29 | **0** |
| `LARGE_PUBLIC_EVENT` | Large Public Event and Temporary Venue | 11 | 34 | 2 | 2 | `true` | 62 | **0** |

---

## 4. Native C++20 Engine Benchmarks (`crowdflow_sim_server`)

Measured directly over JSON Lines stdin/stdout IPC on `STADIUM` (`NORMAL_CROWD`, `seed=42`, `arrival_rate = min(5000.0, max(pop*2, 400))` so all `pop` agents spawn cleanly):

| Target Pop | Active Agents | Create (ms) | Step 1t Mean (ms) | Step 1t p95 (ms) | Intelligence Mean (ms) | Route Recalc Mean (ms) | Emergency Trigger (ms) | Evac Report (ms) | Snapshot Size (Bytes) | Resident Memory (MB) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `100` | `100` | 11.02 | 18.49 | 19.53 | 7.63 | 18.51 | 20.47 | 0.90 | 59,060 | 2.65 |
| `500` | `500` | 10.02 | 48.27 | 50.14 | 9.69 | 48.97 | 63.40 | 1.46 | 151,854 | 3.40 |
| `1,000` | `1,000` | 9.96 | 83.73 | 87.92 | 10.90 | 82.28 | 101.94 | 2.51 | 270,783 | 4.43 |
| `2,000` | `2,000` | 10.12 | 190.28 | 460.18 | 15.44 | 222.15 | 329.87 | 2.91 | 511,173 | 6.55 |
| `3,000` | `3,000` | 8.58 | 249.85 | 310.63 | 14.58 | 251.19 | 338.72 | 3.81 | 734,320 | 8.41 |

### Scaling Visualization (ASCII Profile)

```text
Native C++ Step 1-Tick Mean Latency vs Active Agents:
  100 agents | ██ 18.49 ms (2.65 MB RSS)
  500 agents | █████ 48.27 ms (3.40 MB RSS)
1,000 agents | ████████ 83.73 ms (4.43 MB RSS)
2,000 agents | ███████████████████ 190.28 ms (6.55 MB RSS)
3,000 agents | █████████████████████████ 249.85 ms (8.41 MB RSS)

Native C++ Intelligence Sub-Pass Mean Latency (Spatial Grid + Congestion + Queues):
  100 agents | ███████▌ 7.63 ms
  500 agents | █████████▋ 9.69 ms
1,000 agents | ██████████▉ 10.90 ms
2,000 agents | ███████████████▍ 15.44 ms
3,000 agents | ██████████████▌ 14.58 ms
```

---

## 5. FastAPI REST API End-to-End Benchmarks (`http://127.0.0.1:8010`)

| Active Agents | Create (ms) | `/step` Mean (ms) | `/step` p95 (ms) | Snapshot (Bytes) | `/heatmap` (ms / Bytes) | `/congestion` (ms) | `/queues` (ms) | `/routing/recalculate` (ms) | `/emergency/trigger` (ms) | `/emergency/report` (ms / Bytes) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `100` | 22.53 | 24.38 | 26.76 | 58,843 | 23.05 / 25,877 | 10.28 | 21.06 | 21.52 | 25.91 | 3.63 / 2,585 |
| `500` | 21.40 | 90.86 | 200.93 | 151,975 | 54.64 / 28,101 | 12.11 | 56.98 | 54.27 | 110.63 | 3.07 / 2,616 |
| `1,000` | 14.94 | 118.71 | 170.05 | 271,747 | 88.32 / 35,391 | 13.92 | 96.52 | 96.30 | 115.75 | 7.15 / 3,205 |
| `2,000` | 15.13 | 183.18 | 207.88 | 509,485 | 165.45 / 36,294 | 37.87 | 180.54 | 181.39 | 224.08 | 4.90 / 5,542 |
| `3,000` | 15.20 | 350.86 | 613.80 | 730,836 | 248.29 / 36,405 | 23.07 | 254.24 | 268.62 | 328.14 | 5.13 / 7,283 |

---

## 6. Headless Chrome Canvas & WebGL Frame Render Benchmarks (`SwiftShader` Software Rasterizer)

Measured live during continuous simulation playback inside the redesigned Simulation view via `requestAnimationFrame` callback deltas (`30` sampled frame intervals per mode on macOS Intel i5-5350U running headless Chromium `--use-angle=swiftshader` without hardware GPU acceleration):

| Active Agents | 3D Low-Poly Instanced (`FPS / mean / p50 / p95 / heap`) | Stickman 2D (`FPS / mean / p50 / p95 / heap`) | Particle 2D (`FPS / mean / p50 / p95 / heap`) |
|---:|---|---|---|
| `100` | `7.3 FPS` · `137.77 ms` · `133.3 ms` · `183.3 ms` · `42 MB` | `8.2 FPS` · `122.22 ms` · `116.7 ms` · `199.9 ms` · `24.5 MB` | `10.2 FPS` · `98.33 ms` · `83.4 ms` · `149.9 ms` · `40.9 MB` |
| `500` | `4.6 FPS` · `216.66 ms` · `200.0 ms` · `400.0 ms` · `43.3 MB` | `3.1 FPS` · `321.66 ms` · `316.6 ms` · `516.6 ms` · `17.8 MB` | `3.7 FPS` · `268.88 ms` · `266.7 ms` · `349.9 ms` · `32.7 MB` |
| `1,000` | `4.6 FPS` · `218.88 ms` · `216.6 ms` · `283.4 ms` · `47.3 MB` | `2.5 FPS` · `396.65 ms` · `416.7 ms` · `616.6 ms` · `47.3 MB` | `1.8 FPS` · `542.20 ms` · `483.3 ms` · `783.2 ms` · `34.7 MB` |

> **Hardware vs Software Rendering Distinction:** Headless Chromium's CPU-emulated SwiftShader rasterizer shares CPU cores with FastAPI + C++ JSON stepping during live play and is substantially slower than desktop hardware OpenGL/Metal WebGL (`100` and `500` agent 30 FPS targets require hardware GPU acceleration). Under adaptive LOD (`shadowMap` disabled `>250`, DPR `1.0` `>350`, compact arms `>750`), `ThreeDRenderer` improved from `383.32 ms` (`2.6 FPS`) to `218.88 ms` (`4.6 FPS`) at `1,000` agents even on SwiftShader.

---

## 7. Observations & Limitations Identified

1. **Primary Scaling Bottleneck:** Native C++ `intelligence` updates stay under `15.5 ms` even at `3,000` agents, whereas full-snapshot JSON serialization (`734 KB` per tick at `3,000` agents) dominates both C++ `step` (`249.85 ms`) and FastAPI `/step` (`350.86 ms`). Switching to delta updates or binary framing is the clearest path beyond `3,000` agents.
2. **Pipe Buffer Capacity:** The Phase 4 `16 MiB` `StreamReader` limit in `EngineProcessManager` cleanly accommodates `3,000`-agent payloads (`~734 KB`) with over `20x` safety margin.
3. **Memory Footprint:** Native `crowdflow_sim_server` consumes only `2.65 MB` (`100` agents) to `8.41 MB` (`3,000` agents) RSS, demonstrating high memory compactness from custom flat arrays and open-addressed hash tables.
4. **Software WebGL Context Caveat:** Headless Chrome benchmarks ran on CPU-emulated SwiftShader WebGL alongside dual-core headless throttling; discrete/integrated hardware GPUs will materially improve Three.js `ThreeDRenderer` frame pacing (`6` instanced draw calls) relative to Canvas 2D path drawing. Note also `ThreeDRenderer` caps visible 3D instanced agents at `MAX_AGENTS = 2500`.

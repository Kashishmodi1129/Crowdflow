# Crowdflow 5–7 Minute Capstone Demo Walkthrough

**Target Audience:** Capstone Evaluators, Technical Reviewers, Event Operations Stakeholders  
**Live Stack:** FastAPI Backend on `http://127.0.0.1:8010` + React/Vite UI on `http://127.0.0.1:5173`

---

## Pre-Demo Checklist (Before Presenting)

1. Terminal 1: `./scripts/run_backend.sh` (confirm `Uvicorn running on http://127.0.0.1:8010`).
2. Terminal 2: `cd frontend && npm run dev` (confirm `http://127.0.0.1:5173/`).
3. Open `http://127.0.0.1:5173` in Chrome; confirm sidebar status badge displays **`CONNECTED :8010`** and **`Crowdflow Command v1.0`**.

---

## Minute-by-Minute Walkthrough

### Minute 0:00 – 1:00 · Problem Context & Operational Overview

- **Screen:** `Overview` ([`docs/screenshots/phase6_overview.png`](screenshots/phase6_overview.png))
- **Talking Points:**
  - Introduce Crowdflow: real-time crowd management, adaptive routing, queue optimization, and emergency evacuation decision-support platform.
  - Emphasize the **three-tier single-source-of-truth architecture**: zero-STL **C++20** DSA & simulation engine -> **Python FastAPI** (`:8010`, 16 MiB IPC pipe) -> **React + TypeScript** operational UI (`:5173`). Point out the live health indicator verifying C++ engine readiness.

### Minute 1:00 – 2:00 · Interactive Venue Explorer (6 Real-World Topologies)

- **Screen:** `Venue Explorer`
- **Live Actions:**
  1. Switch between **Stadium and Sports Arena (`14z`)**, **College Festival (`12z`)**, **Music Concert (`12z`)**, and **Religious Gathering (`10z`)**.
  2. Click a bottleneck zone (e.g., `Food Stall A` or `Main Stage`) to open the **Zone Detail Drawer** showing capacity, zone type, connected directed corridors, and quick-configure buttons.
- **Talking Points:**
  - Every topology is validated at creation by Phase 1 custom `bfs()` for positive capacities and graph reachability.

### Minute 2:00 – 3:30 · Simulation Studio & Seamless 2D/3D Live Mode Switching

- **Screen:** `Simulation Studio` ([`docs/screenshots/phase4_stickman_2d.png`](screenshots/phase4_stickman_2d.png), [`docs/screenshots/phase4_3d_lowpoly.png`](screenshots/phase4_3d_lowpoly.png))
- **Live Actions:**
  1. Select `COLLEGE_FEST`, scenario `QUEUE_OVERLOAD`, population `260`, arrival rate `240/min`, service rate `3/min`, seed `42`.
  2. Click **Create Simulation Session** -> **Start** -> **Step +30** (or toggle continuous auto-step).
  3. Switch live between **Stickman 2D**, **Particle 2D**, and **3D Low-Poly**, toggling **Heatmap** and **Labels** overlays. Orbit/pan smoothly in 3D.
- **Talking Points:**
  - Notice switching renderers never resets ticks, agents, or queues—all three read the exact same deterministic C++20 `SimulationStateSnapshot` coordinates (`x, y, heading`).
  - Point out Three.js GPU instancing (`6` `InstancedMesh` layers up to `2,500` humanoids).

### Minute 3:30 – 4:30 · Density Heatmaps & Adaptive Pathway Blocking

- **Screen:** `Heatmaps` ([`docs/screenshots/phase5_heatmap.png`](screenshots/phase5_heatmap.png)) -> `Routing & Pathways` ([`docs/screenshots/phase5_routing.png`](screenshots/phase5_routing.png))
- **Live Actions:**
  1. Show live zone utilization severity cards (`Normal` / `Elevated` / `High` / `Critical`), 120-point peak occupancy chart, and persistence-filtered congestion alerts. Highlight explicit metric honesty: occupancy % is shown alongside `Unavailable` physical $\text{persons/m}^2$ since templates lack $m^2$ floor polygons.
  2. Open **Routing & Pathways**, click **Block** on an active corridor. Observe immediate `BLOCKED` pathway status, `OE-*` obstruction audit entry, and C++ `dijkstraWeighted` reroute batches (`12%` hysteresis gate + `4`-tick anti-oscillation cooldown).

### Minute 4:30 – 5:30 · Service Queue Optimization (Human-in-the-Loop Control)

- **Screen:** `Queue Management` ([`docs/screenshots/phase5_queues.png`](screenshots/phase5_queues.png))
- **Live Actions:**
  1. Inspect active queue waiting counts, wait time trends, and system-generated optimization cards (`QR-REDIR-*` redirect / arrival throttling).
  2. Click **Apply Optimization** -> **Confirm Execute**, proving no silent routing mutations occur without explicit operator sign-off, while staffing cards stay transparently tagged **`ADVISORY ONLY`**.

### Minute 5:30 – 6:30 · Emergency Evacuation, Multi-Exit Allocation & Analytics

- **Screen:** `Emergency Control` ([`docs/screenshots/phase5_emergency.png`](screenshots/phase5_emergency.png)) -> `Analytics & Reports` ([`docs/screenshots/phase6_analytics.png`](screenshots/phase6_analytics.png))
- **Live Actions:**
  1. Arm and confirm **Trigger Emergency** (`BLOCKED_PRIMARY_EXIT` or `FIRE_HAZARD`) -> **Begin Evacuation** -> **Step Evacuation +15**.
  2. Click **View Evacuation Report** to display balanced multi-exit allocation (`Emergency Exit East` / `West`), clearance progress, stranded-agent count (`0`), and the explicit simulation decision-support disclaimer.
  3. Open **Analytics & Reports** -> **Fetch/Refresh Results** to review complete zone & corridor utilization breakdowns.

---

## Wrap-Up Talking Points

- All automated layers pass cleanly (`ctest` C++ DSA + Simulation, `pytest` FastAPI integration, TypeScript `tsc`, `vitest`, production `vite build`).
- Summarize empirical scaling: `2.65 MB` to `8.41 MB` C++ RSS across `100–3,000` agents, `14.58 ms` native intelligence pass at `3,000` agents, and `0` stranded agents across all 6 venue templates.

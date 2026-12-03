# Crowdflow Frontend (Phase 4 — Implemented)

Operational command interface and real-time crowd visualization engine built with **React**, **TypeScript**, **Vite**, **HTML Canvas 2D**, and **Three.js** (`three`, `@types/three`), connecting directly to the Python FastAPI backend (`http://127.0.0.1:8010`).

---

## 1. Setup & Environment Configuration

From `frontend/`:

```bash
npm install
cp .env.example .env
```

Default environment configuration (`.env.example`):

```env
VITE_API_BASE_URL=http://127.0.0.1:8010
```

- **Frontend Port:** `5173` (`http://127.0.0.1:5173`)
- **Backend Port:** `8010` (port `8000` is occupied and strictly rejected by `src/config/env.ts`)

---

## 2. Running & Testing

```bash
# Development server on port 5173
npm run dev

# TypeScript typecheck
npm run typecheck

# Unit & component tests (Vitest)
npm test

# Production build
npm run build
```

---

## 3. Implemented Pages & Capabilities (Phases 3 & 4)

- **Overview:** Active simulation metrics, venue capacity, live occupancy, queue waiting totals, congestion status, simulation progress, and real action activity log.
- **Venue Explorer:** Interactive top-down SVG floor plans for all six backend venue templates (`STADIUM`, `COLLEGE_FEST`, `CONCERT`, `RELIGIOUS_GATHERING`, `EXHIBITION_CONVENTION`, `LARGE_PUBLIC_EVENT`) with clickable zones, clickable pathways, contextual inspector drawer, and `Configure Simulation` pre-fill.
- **Simulation Studio & CrowdViewport:** Full FastAPI lifecycle (`create`, `start`, `pause`, `resume`, `step`, `reset`, `state`, `results`, `delete`), auto-stepping with live speed control (`1x`–`10x`), and unified multi-mode visualization:
  - **Stickman 2D (`StickmanRenderer`):** articulated Canvas 2D walking stick figures with gait phase animation, facing orientation, state coloring, pan/zoom, and `Agent IDs` / `Labels` / `Pathways` toggles.
  - **Particle / Dot 2D (`ParticleRenderer`):** high-density Canvas 2D particles with cluster glow halos, trajectory trails, velocity needles, and stationary queue rings.
  - **3D Low-Poly (`ThreeDRenderer`):** instanced Three.js low-poly humanoid crowd (`MAX_AGENTS = 2500`) inside a procedurally constructed 3D venue with floor-clamped `OrbitControls`, projected HTML zone labels, `Zoom In`/`Zoom Out`/`Fit`/`Reset View`, resource disposal, and graceful diagnostic fallback when WebGL is unavailable.
- **Heatmaps:** Zone-level occupancy intensity map (`Low`, `Moderate`, `High`, `Critical`) from live occupancy/capacity ratios.
- **Queue Management:** Service zone queue lengths, service rates, and completed wait times.
- **Analytics & Reports:** Zone utilization charts and multi-run scenario comparison table from real backend results.
- **Emergency Control:** Armed `EMERGENCY_EVACUATION` launcher, exit gate readiness, and blocked pathway overview.

---

## 4. Known Scope & Planned Future Work

- **Instanced 3D Cap:** `ThreeDRenderer` pre-allocates `MAX_AGENTS = 2500` instanced humanoid transforms per scene for steady-frame performance.
- **WebGL Fallback:** Headless environments without GPU/SwiftShader WebGL render a non-crashing diagnostic message inside the 3D host while `Stickman 2D` and `Particle 2D` continue normally.
- **Phase 5 (Planned):** Directional flow heatmaps and adaptive congestion-aware evacuation routing.

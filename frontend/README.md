# Crowdflow Frontend (Phase 3 — Implemented)

Operational command interface built with **React**, **TypeScript**, and **Vite**, connecting directly to the Python FastAPI backend (`http://127.0.0.1:8010`).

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

## 3. Implemented Pages & Capabilities (Phase 3)

- **Overview:** Active simulation metrics, venue capacity, live occupancy, queue waiting totals, congestion status, simulation progress, and real action activity log.
- **Venue Explorer:** Interactive top-down SVG floor plans for all six backend venue templates (`STADIUM`, `COLLEGE_FEST`, `CONCERT`, `RELIGIOUS_GATHERING`, `EXHIBITION_CONVENTION`, `LARGE_PUBLIC_EVENT`) with clickable zones, clickable pathways, contextual inspector drawer, and `Configure Simulation` pre-fill.
- **Simulation Studio:** Full FastAPI lifecycle (`create`, `start`, `pause`, `resume`, `step`, `reset`, `state`, `results`, `delete`), Pydantic-aligned configuration form, live zone/agent state tables, and Phase 4 visualization mode preference selector.
- **Heatmaps:** Zone-level occupancy intensity map (`Low`, `Moderate`, `High`, `Critical`) from live occupancy/capacity ratios.
- **Queue Management:** Service zone queue lengths, service rates, and completed wait times.
- **Analytics & Reports:** Zone utilization charts and multi-run scenario comparison table from real backend results.
- **Emergency Control:** Armed `EMERGENCY_EVACUATION` launcher, exit gate readiness, and blocked pathway overview.

---

## 4. Phase 3 Scope & Planned Future Work

- **Phase 4 (Planned):** Live agent animation renderers (`StickmanRenderer`, `ParticleRenderer`, `ThreeDRenderer`) consuming `SimulationStateSnapshot`.
- **Phase 5 (Planned):** Directional flow heatmaps and adaptive congestion-aware evacuation routing.

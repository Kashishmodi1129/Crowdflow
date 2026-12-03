# Crowdflow Backend (Planned — Phase 2)

This directory will house the Python **FastAPI** service introduced in **Phase 2**.

## Planned Responsibilities

- Expose REST and WebSocket endpoints for scenario configuration, venue loading, and live simulation state streaming.
- Bridge the React + TypeScript frontend and the C++20 Crowdflow simulation engine.
- Manage simulation lifecycle commands (`play`, `pause`, `resume`, `reset`, `step`, `speed`).

## Port Configuration Policy

- **Preferred backend port:** `8010` (configurable via environment variables such as `CROWDFLOW_BACKEND_PORT`).
- **Reserved conflict:** Port `8000` is occupied on the target development machine and must **never** be configured as the default backend port.
- Startup scripts will detect port conflicts before binding.

> **Status:** Placeholder directory for Phase 1. No backend server code is implemented or running in Phase 1.

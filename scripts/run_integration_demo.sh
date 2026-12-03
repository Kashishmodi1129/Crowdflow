#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

"${ROOT_DIR}/scripts/build_engine.sh"

echo "--- Running C++ Phase 2 Simulation Demo ---"
"${ROOT_DIR}/engine/build/crowdflow_phase2_demo"

echo ""
echo "--- Running FastAPI -> C++ Integration Smoke Check ---"
PYTHON_BIN="${ROOT_DIR}/backend/.venv/bin/python"
if [[ ! -x "${PYTHON_BIN}" ]]; then
  PYTHON_BIN="python3"
fi

(cd "${ROOT_DIR}/backend" && "${PYTHON_BIN}" - <<'PY'
import asyncio
from httpx import ASGITransport, AsyncClient
from app.main import create_app

async def main() -> None:
    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            health = (await client.get("/health")).json()
            print("Health:", health)
            sim = (await client.post("/api/v1/simulations", json={
                "venue_template": "COLLEGE_FEST",
                "scenario": "BLOCKED_PATHWAY",
                "total_population": 40,
                "arrival_rate": 30.0,
                "duration_seconds": 180.0,
                "random_seed": 42,
            })).json()
            sim_id = sim["simulation_id"]
            await client.post(f"/api/v1/simulations/{sim_id}/start")
            snap = (await client.post(f"/api/v1/simulations/{sim_id}/step", json={"ticks": 25})).json()
            print("Snapshot metrics after 25 ticks:", snap["metrics"])
            await client.delete(f"/api/v1/simulations/{sim_id}")

asyncio.run(main())
PY
)

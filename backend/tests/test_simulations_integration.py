from __future__ import annotations

import asyncio

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app


@pytest.mark.anyio
async def test_full_simulation_lifecycle_with_real_cpp_engine() -> None:
    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            # Create simulation.
            create_resp = await client.post(
                "/api/v1/simulations",
                json={
                    "venue_template": "COLLEGE_FEST",
                    "scenario": "NORMAL_CROWD",
                    "total_population": 40,
                    "arrival_rate": 30.0,
                    "duration_seconds": 180.0,
                    "random_seed": 42,
                    "simulation_speed": 2.0,
                },
            )
            assert create_resp.status_code == 201
            created = create_resp.json()
            sim_id = created["simulation_id"]
            assert created["simulation_status"] == "CREATED"
            assert created["snapshot"]["schema_version"] == "2.0.0"

            # Start & step.
            start_resp = await client.post(f"/api/v1/simulations/{sim_id}/start")
            assert start_resp.status_code == 200
            assert start_resp.json()["simulation_status"] == "RUNNING"

            step_resp = await client.post(
                f"/api/v1/simulations/{sim_id}/step",
                json={"ticks": 20},
            )
            assert step_resp.status_code == 200
            snap = step_resp.json()
            assert snap["elapsed_ticks"] == 20
            assert snap["metrics"]["spawned_agents"] > 0
            assert len(snap["agents"]) > 0
            first_agent = snap["agents"][0]
            assert isinstance(first_agent["x"], (int, float))
            assert isinstance(first_agent["y"], (int, float))
            assert isinstance(first_agent["heading"], (int, float))

            # Pause prevents stepping.
            pause_resp = await client.post(f"/api/v1/simulations/{sim_id}/pause")
            assert pause_resp.status_code == 200
            assert pause_resp.json()["simulation_status"] == "PAUSED"

            blocked_step = await client.post(
                f"/api/v1/simulations/{sim_id}/step",
                json={"ticks": 5},
            )
            assert blocked_step.status_code == 409

            # Resume & step again.
            resume_resp = await client.post(f"/api/v1/simulations/{sim_id}/resume")
            assert resume_resp.status_code == 200
            assert resume_resp.json()["simulation_status"] == "RUNNING"

            step2 = await client.post(
                f"/api/v1/simulations/{sim_id}/step",
                json={"ticks": 10},
            )
            assert step2.status_code == 200
            assert step2.json()["elapsed_ticks"] == 30

            # State & results.
            state_resp = await client.get(f"/api/v1/simulations/{sim_id}/state")
            assert state_resp.status_code == 200
            assert state_resp.json()["elapsed_ticks"] == 30

            results_resp = await client.get(f"/api/v1/simulations/{sim_id}/results")
            assert results_resp.status_code == 200
            assert results_resp.json()["elapsed_ticks"] == 30

            # Reset restores seed & initial state.
            reset_resp = await client.post(f"/api/v1/simulations/{sim_id}/reset")
            assert reset_resp.status_code == 200
            assert reset_resp.json()["elapsed_ticks"] == 0
            assert reset_resp.json()["simulation_status"] == "CREATED"
            assert reset_resp.json()["random_seed"] == 42

            # Delete session & confirm 404 afterward.
            del_resp = await client.delete(f"/api/v1/simulations/{sim_id}")
            assert del_resp.status_code == 200
            assert del_resp.json()["deleted"] is True

            missing = await client.get(f"/api/v1/simulations/{sim_id}/state")
            assert missing.status_code == 404


@pytest.mark.anyio
async def test_validation_unknown_session_and_concurrency() -> None:
    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            # Invalid Pydantic payload.
            bad_pop = await client.post(
                "/api/v1/simulations",
                json={"total_population": -10},
            )
            assert bad_pop.status_code == 422

            # Invalid zone ID caught by C++ engine.
            bad_zone = await client.post(
                "/api/v1/simulations",
                json={"venue_template": "STADIUM", "selected_zone_id": 9999},
            )
            assert bad_zone.status_code == 422

            # Unknown session.
            unknown = await client.get("/api/v1/simulations/sim-missing/state")
            assert unknown.status_code == 404

            # Concurrent sessions & concurrent step locking.
            r1 = await client.post(
                "/api/v1/simulations",
                json={"venue_template": "CONCERT", "scenario": "PEAK_HOUR_RUSH", "random_seed": 11},
            )
            r2 = await client.post(
                "/api/v1/simulations",
                json={"venue_template": "STADIUM", "scenario": "BLOCKED_PATHWAY", "random_seed": 22},
            )
            id1 = r1.json()["simulation_id"]
            id2 = r2.json()["simulation_id"]
            await client.post(f"/api/v1/simulations/{id1}/start")
            await client.post(f"/api/v1/simulations/{id2}/start")

            # Send parallel steps across both sessions and within the same session.
            responses = await asyncio.gather(
                client.post(f"/api/v1/simulations/{id1}/step", json={"ticks": 5}),
                client.post(f"/api/v1/simulations/{id1}/step", json={"ticks": 5}),
                client.post(f"/api/v1/simulations/{id2}/step", json={"ticks": 7}),
            )
            for resp in responses:
                assert resp.status_code == 200

            s1 = (await client.get(f"/api/v1/simulations/{id1}/state")).json()
            s2 = (await client.get(f"/api/v1/simulations/{id2}/state")).json()
            assert s1["elapsed_ticks"] == 10
            assert s1["venue_template"] == "CONCERT"
            assert s2["elapsed_ticks"] == 7
            assert s2["venue_template"] == "STADIUM"

            await client.delete(f"/api/v1/simulations/{id1}")
            await client.delete(f"/api/v1/simulations/{id2}")


@pytest.mark.anyio
async def test_all_eight_scenarios_via_fastapi() -> None:
    scenarios = [
        "NORMAL_CROWD",
        "PEAK_HOUR_RUSH",
        "QUEUE_OVERLOAD",
        "STALL_CLOSURE",
        "SUDDEN_CROWD_SURGE",
        "BLOCKED_PATHWAY",
        "EMERGENCY_EVACUATION",
        "CUSTOM",
    ]
    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            for scenario in scenarios:
                resp = await client.post(
                    "/api/v1/simulations",
                    json={
                        "venue_template": "STADIUM",
                        "scenario": scenario,
                        "total_population": 30,
                        "arrival_rate": 24.0,
                        "duration_seconds": 120.0,
                        "random_seed": 42,
                    },
                )
                assert resp.status_code == 201, f"Failed creating {scenario}: {resp.text}"
                sim_id = resp.json()["simulation_id"]
                step = await client.post(
                    f"/api/v1/simulations/{sim_id}/step",
                    json={"ticks": 15},
                )
                assert step.status_code == 200
                data = step.json()
                assert data["scenario"] == scenario
                assert data["elapsed_ticks"] == 15
                await client.delete(f"/api/v1/simulations/{sim_id}")


@pytest.mark.anyio
async def test_high_density_thousand_agent_snapshot() -> None:
    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            create_resp = await client.post(
                "/api/v1/simulations",
                json={
                    "venue_template": "STADIUM",
                    "scenario": "NORMAL_CROWD",
                    "total_population": 1000,
                    "arrival_rate": 1000.0,
                    "duration_seconds": 300.0,
                    "random_seed": 7,
                    "simulation_speed": 2.0,
                },
            )
            assert create_resp.status_code == 201
            sim_id = create_resp.json()["simulation_id"]
            try:
                step_resp = await client.post(
                    f"/api/v1/simulations/{sim_id}/step",
                    json={"ticks": 60},
                )
                assert step_resp.status_code == 200
                snap = step_resp.json()
                assert len(snap["agents"]) >= 500
                assert all(
                    isinstance(a["x"], (int, float))
                    and isinstance(a["y"], (int, float))
                    and isinstance(a["heading"], (int, float))
                    for a in snap["agents"]
                )
            finally:
                await client.delete(f"/api/v1/simulations/{sim_id}")

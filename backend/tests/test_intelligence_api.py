from __future__ import annotations

import asyncio

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app


@pytest.mark.anyio
async def test_phase5_intelligence_heatmap_routing_and_emergency_api() -> None:
    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            # Scenario A / baseline session
            create = await client.post(
                "/api/v1/simulations",
                json={
                    "venue_template": "COLLEGE_FEST",
                    "scenario": "NORMAL_CROWD",
                    "total_population": 80,
                    "arrival_rate": 160.0,
                    "duration_seconds": 240.0,
                    "random_seed": 42,
                },
            )
            assert create.status_code == 201
            sim_id = create.json()["simulation_id"]
            try:
                assert (await client.post(f"/api/v1/simulations/{sim_id}/start")).status_code == 200
                assert (
                    await client.post(f"/api/v1/simulations/{sim_id}/step", json={"ticks": 15})
                ).status_code == 200

                # Concurrent read queries across heatmap, congestion, routing, queues
                h_resp, c_resp, r_resp, q_resp = await asyncio.gather(
                    client.get(f"/api/v1/simulations/{sim_id}/heatmap"),
                    client.get(f"/api/v1/simulations/{sim_id}/congestion"),
                    client.get(f"/api/v1/simulations/{sim_id}/routing"),
                    client.get(f"/api/v1/simulations/{sim_id}/queues"),
                )
                assert h_resp.status_code == 200
                assert c_resp.status_code == 200
                assert r_resp.status_code == 200
                assert q_resp.status_code == 200

                heatmap = h_resp.json()
                assert len(heatmap["zone_analytics"]) == 12
                assert len(heatmap["density_grid"]) > 0
                assert heatmap["zone_analytics"][0]["density_available"] is False
                assert heatmap["zone_analytics"][0]["density_per_sqm"] is None

                # Block & unblock pathway + invalid inputs
                bad_block = await client.post(
                    f"/api/v1/simulations/{sim_id}/pathways/block",
                    json={"from_zone": 1, "to_zone": 1, "blocked": True},
                )
                assert bad_block.status_code == 422

                missing_edge = await client.post(
                    f"/api/v1/simulations/{sim_id}/pathways/block",
                    json={"from_zone": 1, "to_zone": 999, "blocked": True},
                )
                assert missing_edge.status_code == 422

                good_block = await client.post(
                    f"/api/v1/simulations/{sim_id}/pathways/block",
                    json={"from_zone": 1, "to_zone": 2, "blocked": True, "bidirectional": True},
                )
                assert good_block.status_code == 200
                blocked_paths = [p for p in good_block.json()["pathways"] if p["from"] == 1 and p["to"] == 2]
                assert blocked_paths and blocked_paths[0]["blocked"] is True

                recalc = await client.post(
                    f"/api/v1/simulations/{sim_id}/routing/recalculate",
                    json={"reason": "API_TEST"},
                )
                assert recalc.status_code == 200

                # Threshold validation & update
                bad_thresh = await client.post(
                    f"/api/v1/simulations/{sim_id}/intelligence/thresholds",
                    json={"elevated_ratio": 0.8, "high_ratio": 0.5, "critical_ratio": 0.9, "pathway_congested_ratio": 0.65},
                )
                assert bad_thresh.status_code == 422

                good_thresh = await client.post(
                    f"/api/v1/simulations/{sim_id}/intelligence/thresholds",
                    json={"elevated_ratio": 0.35, "high_ratio": 0.70, "critical_ratio": 0.95, "pathway_congested_ratio": 0.60},
                )
                assert good_thresh.status_code == 200

                # Invalid emergency config rejected; valid trigger + begin + pause/resume + report + reset
                bad_emg = await client.post(
                    f"/api/v1/simulations/{sim_id}/emergency/trigger",
                    json={"emergency_type": "FIRE_HAZARD", "affected_zone_id": 9999, "begin_immediately": True},
                )
                assert bad_emg.status_code == 422

                trig = await client.post(
                    f"/api/v1/simulations/{sim_id}/emergency/trigger",
                    json={"emergency_type": "FIRE_HAZARD", "affected_zone_id": 3, "begin_immediately": False},
                )
                assert trig.status_code == 200
                assert trig.json()["intelligence"]["emergency"]["triggered"] is True
                assert trig.json()["intelligence"]["emergency"]["active"] is False

                begin = await client.post(f"/api/v1/simulations/{sim_id}/emergency/begin")
                assert begin.status_code == 200
                assert begin.json()["intelligence"]["emergency"]["active"] is True

                assert (await client.post(f"/api/v1/simulations/{sim_id}/emergency/pause")).status_code == 200
                assert (await client.post(f"/api/v1/simulations/{sim_id}/emergency/resume")).status_code == 200
                assert (
                    await client.post(f"/api/v1/simulations/{sim_id}/step", json={"ticks": 40})
                ).status_code == 200

                rep_resp = await client.get(f"/api/v1/simulations/{sim_id}/emergency/report")
                assert rep_resp.status_code == 200
                rep = rep_resp.json()
                assert rep["evacuated_agents"] > 0
                assert rep["average_evacuation_time_s"] is not None
                assert "decision-support" in rep["disclaimer"].lower()
                assert len(rep["exit_distribution"]) >= 2

                reset_emg = await client.post(f"/api/v1/simulations/{sim_id}/emergency/reset")
                assert reset_emg.status_code == 200
                assert reset_emg.json()["elapsed_ticks"] == 0
                assert reset_emg.json()["intelligence"]["emergency"]["triggered"] is False
            finally:
                await client.delete(f"/api/v1/simulations/{sim_id}")


@pytest.mark.anyio
async def test_phase5_queue_overload_and_recommendation_application() -> None:
    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            create = await client.post(
                "/api/v1/simulations",
                json={
                    "venue_template": "COLLEGE_FEST",
                    "scenario": "QUEUE_OVERLOAD",
                    "total_population": 300,
                    "arrival_rate": 280.0,
                    "service_rate": 3.0,
                    "duration_seconds": 300.0,
                    "random_seed": 7,
                },
            )
            assert create.status_code == 201
            sim_id = create.json()["simulation_id"]
            try:
                await client.post(f"/api/v1/simulations/{sim_id}/start")
                await client.post(f"/api/v1/simulations/{sim_id}/step", json={"ticks": 40})

                q_resp = await client.get(f"/api/v1/simulations/{sim_id}/queues")
                assert q_resp.status_code == 200
                recs = q_resp.json()["recommendations"]
                assert len(recs) > 0

                actionable = next(r for r in recs if r["actionable_in_engine"])
                advisory = next(r for r in recs if not r["actionable_in_engine"])

                # Applying advisory-only must fail loudly
                adv_apply = await client.post(
                    f"/api/v1/simulations/{sim_id}/queues/recommendations/apply",
                    json={"recommendation_id": advisory["recommendation_id"]},
                )
                assert adv_apply.status_code == 422

                # Applying confirmed engine action succeeds
                ok_apply = await client.post(
                    f"/api/v1/simulations/{sim_id}/queues/recommendations/apply",
                    json={"recommendation_id": actionable["recommendation_id"]},
                )
                assert ok_apply.status_code == 200
                updated_recs = ok_apply.json()["intelligence"]["queue_recommendations"]
                matched = [r for r in updated_recs if r["recommendation_id"] == actionable["recommendation_id"]]
                assert matched and matched[0]["applied"] is True
            finally:
                await client.delete(f"/api/v1/simulations/{sim_id}")

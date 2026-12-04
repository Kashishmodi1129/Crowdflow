#!/usr/bin/env python3
"""
Reproducible Crowdflow Phase 6 Benchmark & Multi-Venue E2E Validator.

Measures:
  1. Direct C++20 `crowdflow_sim_server` execution latency and RSS memory across
     100, 500, 1000, 2000, and 3000 agents.
  2. Live FastAPI HTTP API response latency and JSON payload sizes on port 8010.
  3. Complete E2E verification for Scenarios A-E and all six venue templates (Test F).
"""

from __future__ import annotations

import json
import os
import platform
import statistics
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENGINE_BIN = ROOT / "engine" / "build" / "crowdflow_sim_server"
BASE_URL = os.environ.get("CROWDFLOW_API_URL", "http://127.0.0.1:8010")
OUT_JSON = Path(__file__).resolve().parent / "benchmark_results.json"

OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def http_req(method: str, path: str, body: dict | None = None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        method=method,
        headers={"Content-Type": "application/json"} if data else {},
    )
    t0 = time.perf_counter()
    with OPENER.open(req, timeout=60) as resp:
        raw = resp.read()
        dt_ms = (time.perf_counter() - t0) * 1000.0
        return resp.status, json.loads(raw.decode("utf-8")), len(raw), dt_ms


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(round((pct / 100.0) * (len(ordered) - 1)))))
    return ordered[idx]


def run_cmd_capture(cmd: list[str]) -> str:
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=5)
        return res.stdout.strip() if res.returncode == 0 else "Unavailable"
    except Exception:
        return "Unavailable"


def collect_environment() -> dict:
    mem_bytes_str = run_cmd_capture(["sysctl", "-n", "hw.memsize"])
    mem_gb = round(int(mem_bytes_str) / (1024**3), 1) if mem_bytes_str.isdigit() else "Unavailable"
    return {
        "os": platform.platform(),
        "macos_product": run_cmd_capture(["sw_vers", "-productVersion"]),
        "machine": platform.machine(),
        "cpu": run_cmd_capture(["sysctl", "-n", "machdep.cpu.brand_string"]),
        "logical_cores": os.cpu_count(),
        "memory_gb": mem_gb,
        "python_version": platform.python_version(),
        "cxx_compiler": run_cmd_capture(["c++", "--version"]).splitlines()[0]
        if run_cmd_capture(["c++", "--version"]) != "Unavailable"
        else "Unavailable",
    }


def engine_send(proc: subprocess.Popen[bytes], payload: dict) -> tuple[dict, int, float]:
    line = (json.dumps(payload, separators=(",", ":")) + "\n").encode("utf-8")
    assert proc.stdin is not None and proc.stdout is not None
    t0 = time.perf_counter()
    proc.stdin.write(line)
    proc.stdin.flush()
    resp_line = proc.stdout.readline()
    dt_ms = (time.perf_counter() - t0) * 1000.0
    parsed = json.loads(resp_line.decode("utf-8"))
    if not parsed.get("ok"):
        raise RuntimeError(f"Engine error: {parsed}")
    return parsed["data"], len(resp_line), dt_ms


def measure_rss_kb(pid: int) -> int:
    out = run_cmd_capture(["ps", "-o", "rss=", "-p", str(pid)])
    return int(out) if out.isdigit() else 0


def benchmark_native_cpp(scales: list[int]) -> list[dict]:
    results = []
    for pop in scales:
        proc = subprocess.Popen(
            [str(ENGINE_BIN)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        try:
            _, _, create_ms = engine_send(
                proc,
                {
                    "command": "create",
                    "simulation_id": f"native-{pop}",
                    "params": {
                        "venue_template": "STADIUM",
                        "scenario": "NORMAL_CROWD",
                        "total_population": pop,
                        "arrival_rate": min(5000.0, float(max(pop * 2, 400))),
                        "duration_seconds": 300.0,
                        "random_seed": 42,
                    },
                },
            )
            engine_send(proc, {"command": "start", "simulation_id": f"native-{pop}"})
            engine_send(
                proc, {"command": "step", "simulation_id": f"native-{pop}", "params": {"ticks": 70}}
            )

            step_times = []
            intel_times = []
            recalc_times = []
            snap_sizes = []
            active_agents = 0

            for _ in range(10):
                data, sz, dt_ms = engine_send(
                    proc, {"command": "step", "simulation_id": f"native-{pop}", "params": {"ticks": 1}}
                )
                step_times.append(dt_ms)
                snap_sizes.append(sz)
                active_agents = len(data["agents"])

                _, _, i_ms = engine_send(
                    proc, {"command": "intelligence", "simulation_id": f"native-{pop}"}
                )
                intel_times.append(i_ms)

                _, _, r_ms = engine_send(
                    proc,
                    {
                        "command": "recalculate_routing",
                        "simulation_id": f"native-{pop}",
                        "params": {"reason": "BENCH"},
                    },
                )
                recalc_times.append(r_ms)

            _, _, emerg_ms = engine_send(
                proc,
                {
                    "command": "trigger_emergency",
                    "simulation_id": f"native-{pop}",
                    "params": {"emergency_type": "FIRE_HAZARD", "affected_zone_id": 5, "begin_immediately": True},
                },
            )
            _, _, rep_ms = engine_send(
                proc, {"command": "evacuation_report", "simulation_id": f"native-{pop}"}
            )
            rss_kb = measure_rss_kb(proc.pid)
            engine_send(proc, {"command": "shutdown"})

            results.append(
                {
                    "target_population": pop,
                    "active_agents": active_agents,
                    "create_ms": round(create_ms, 2),
                    "step_mean_ms": round(statistics.mean(step_times), 2),
                    "step_p95_ms": round(percentile(step_times, 95), 2),
                    "intelligence_mean_ms": round(statistics.mean(intel_times), 2),
                    "recalc_mean_ms": round(statistics.mean(recalc_times), 2),
                    "emergency_trigger_ms": round(emerg_ms, 2),
                    "evacuation_report_ms": round(rep_ms, 2),
                    "snapshot_bytes": round(statistics.mean(snap_sizes)),
                    "rss_mb": round(rss_kb / 1024.0, 2),
                }
            )
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=3)
    return results


def benchmark_fastapi_api(scales: list[int]) -> list[dict]:
    results = []
    for pop in scales:
        _, created, _, create_ms = http_req(
            "POST",
            "/api/v1/simulations",
            {
                "venue_template": "STADIUM",
                "scenario": "NORMAL_CROWD",
                "total_population": pop,
                "arrival_rate": min(5000.0, float(max(pop * 2, 400))),
                "duration_seconds": 300.0,
                "random_seed": 42,
            },
        )
        sim_id = created["simulation_id"]
        try:
            http_req("POST", f"/api/v1/simulations/{sim_id}/start")
            http_req("POST", f"/api/v1/simulations/{sim_id}/step", {"ticks": 70})

            step_times = []
            snap_sizes = []
            active_agents = 0
            for _ in range(5):
                _, snap, sz, dt = http_req("POST", f"/api/v1/simulations/{sim_id}/step", {"ticks": 1})
                step_times.append(dt)
                snap_sizes.append(sz)
                active_agents = len(snap["agents"])

            _, _, hm_bytes, hm_ms = http_req("GET", f"/api/v1/simulations/{sim_id}/heatmap")
            _, _, cg_bytes, cg_ms = http_req("GET", f"/api/v1/simulations/{sim_id}/congestion")
            _, _, q_bytes, q_ms = http_req("GET", f"/api/v1/simulations/{sim_id}/queues")
            _, _, rec_bytes, rec_ms = http_req(
                "POST", f"/api/v1/simulations/{sim_id}/routing/recalculate", {"reason": "API_BENCH"}
            )
            _, _, _, em_ms = http_req(
                "POST",
                f"/api/v1/simulations/{sim_id}/emergency/trigger",
                {"emergency_type": "FIRE_HAZARD", "affected_zone_id": 5, "begin_immediately": True},
            )
            _, _, rep_bytes, rep_ms = http_req("GET", f"/api/v1/simulations/{sim_id}/emergency/report")

            results.append(
                {
                    "target_population": pop,
                    "active_agents": active_agents,
                    "create_ms": round(create_ms, 2),
                    "api_step_mean_ms": round(statistics.mean(step_times), 2),
                    "api_step_p95_ms": round(percentile(step_times, 95), 2),
                    "api_snapshot_bytes": round(statistics.mean(snap_sizes)),
                    "api_heatmap_ms": round(hm_ms, 2),
                    "api_heatmap_bytes": hm_bytes,
                    "api_congestion_ms": round(cg_ms, 2),
                    "api_queues_ms": round(q_ms, 2),
                    "api_recalc_ms": round(rec_ms, 2),
                    "api_emergency_trigger_ms": round(em_ms, 2),
                    "api_report_ms": round(rep_ms, 2),
                    "api_report_bytes": rep_bytes,
                }
            )
        finally:
            http_req("DELETE", f"/api/v1/simulations/{sim_id}")
    return results


def validate_all_six_venues() -> list[dict]:
    _, vlist, _, _ = http_req("GET", "/api/v1/venues")
    summaries = vlist["venues"]
    assert len(summaries) == 6
    report = []
    for v in summaries:
        vid = v["id"]
        _, detail, _, _ = http_req("GET", f"/api/v1/venues/{vid}")
        assert detail["valid"] is True
        exits = [z for z in detail["zones"] if z["zone_type"] in ("EXIT", "EMERGENCY_EXIT")]
        entrances = [z for z in detail["zones"] if z["zone_type"] == "ENTRANCE"]
        assert len(exits) >= 1 and len(entrances) >= 1

        # Create normal run -> step -> trigger emergency -> verify evacuation works cleanly on every venue
        _, created, _, _ = http_req(
            "POST",
            "/api/v1/simulations",
            {
                "venue_template": vid,
                "scenario": "NORMAL_CROWD",
                "total_population": 80,
                "arrival_rate": 160.0,
                "duration_seconds": 300.0,
                "random_seed": 42,
            },
        )
        sid = created["simulation_id"]
        try:
            http_req("POST", f"/api/v1/simulations/{sid}/start")
            _, snap, _, _ = http_req("POST", f"/api/v1/simulations/{sid}/step", {"ticks": 20})
            assert snap["metrics"]["spawned_agents"] > 0

            http_req(
                "POST",
                f"/api/v1/simulations/{sid}/emergency/trigger",
                {"emergency_type": "CROWD_SURGE", "begin_immediately": True},
            )
            http_req("POST", f"/api/v1/simulations/{sid}/step", {"ticks": 45})
            _, rep, _, _ = http_req("GET", f"/api/v1/simulations/{sid}/emergency/report")
            assert rep["evacuated_agents"] > 0

            report.append(
                {
                    "venue_template": vid,
                    "name": v["name"],
                    "zones": len(detail["zones"]),
                    "pathways": len(detail["pathways"]),
                    "entrances": len(entrances),
                    "exits": len(exits),
                    "valid": detail["valid"],
                    "evacuated_after_emergency": rep["evacuated_agents"],
                    "stranded_agents": rep["stranded_agents"],
                }
            )
        finally:
            http_req("DELETE", f"/api/v1/simulations/{sid}")
    return report


def run_scenarios_a_through_e() -> dict:
    outcomes = {}

    # Test A: College Fest Normal Crowd
    _, sA, _, _ = http_req(
        "POST",
        "/api/v1/simulations",
        {
            "venue_template": "COLLEGE_FEST",
            "scenario": "NORMAL_CROWD",
            "total_population": 40,
            "arrival_rate": 15.0,
            "random_seed": 42,
        },
    )
    idA = sA["simulation_id"]
    try:
        http_req("POST", f"/api/v1/simulations/{idA}/start")
        _, snapA, _, _ = http_req("POST", f"/api/v1/simulations/{idA}/step", {"ticks": 25})
        critical = [
            e for e in snapA["intelligence"]["congestion_events"] if e["severity"] == "CRITICAL"
        ]
        assert len(critical) == 0
        outcomes["test_a_college_fest"] = {
            "status": "PASSED",
            "active_agents": snapA["metrics"]["active_agents"],
            "critical_alerts": len(critical),
            "peak_occupancy_pct": round(snapA["intelligence"]["peak_zone_occupancy_pct"], 2),
        }
    finally:
        http_req("DELETE", f"/api/v1/simulations/{idA}")

    # Test B: Queue Overload + Operator Recommendation Apply
    _, sB, _, _ = http_req(
        "POST",
        "/api/v1/simulations",
        {
            "venue_template": "COLLEGE_FEST",
            "scenario": "QUEUE_OVERLOAD",
            "total_population": 260,
            "arrival_rate": 240.0,
            "service_rate": 3.0,
            "random_seed": 11,
        },
    )
    idB = sB["simulation_id"]
    try:
        http_req("POST", f"/api/v1/simulations/{idB}/start")
        http_req("POST", f"/api/v1/simulations/{idB}/step", {"ticks": 35})
        _, qB, _, _ = http_req("GET", f"/api/v1/simulations/{idB}/queues")
        recs = qB["recommendations"]
        actionable = next(r for r in recs if r["actionable_in_engine"])
        _, after_apply, _, _ = http_req(
            "POST",
            f"/api/v1/simulations/{idB}/queues/recommendations/apply",
            {"recommendation_id": actionable["recommendation_id"]},
        )
        applied_match = [
            r
            for r in after_apply["intelligence"]["queue_recommendations"]
            if r["recommendation_id"] == actionable["recommendation_id"] and r["applied"]
        ]
        assert len(applied_match) == 1
        outcomes["test_b_queue_overload"] = {
            "status": "PASSED",
            "recommendations_count": len(recs),
            "applied_recommendation": actionable["recommendation_id"],
        }
    finally:
        http_req("DELETE", f"/api/v1/simulations/{idB}")

    # Test C: Blocked Pathway
    _, sC, _, _ = http_req(
        "POST",
        "/api/v1/simulations",
        {
            "venue_template": "COLLEGE_FEST",
            "scenario": "NORMAL_CROWD",
            "total_population": 120,
            "arrival_rate": 180.0,
            "random_seed": 42,
        },
    )
    idC = sC["simulation_id"]
    try:
        http_req("POST", f"/api/v1/simulations/{idC}/start")
        http_req("POST", f"/api/v1/simulations/{idC}/step", {"ticks": 12})
        _, blkC, _, _ = http_req(
            "POST",
            f"/api/v1/simulations/{idC}/pathways/block",
            {"from_zone": 1, "to_zone": 2, "blocked": True, "bidirectional": True},
        )
        _, afterC, _, _ = http_req("POST", f"/api/v1/simulations/{idC}/step", {"ticks": 8})
        violations = [
            a
            for a in afterC["agents"]
            if (a["pathway_from"] == 1 and a["pathway_to"] == 2)
            or (a["pathway_from"] == 2 and a["pathway_to"] == 1)
        ]
        assert len(violations) == 0
        obs = blkC["intelligence"]["obstruction_events"][-1]
        outcomes["test_c_blocked_pathway"] = {
            "status": "PASSED",
            "affected_agents": obs["affected_agents"],
            "rerouted_agents": obs["rerouted_agents"],
            "blocked_path_violations": 0,
        }
    finally:
        http_req("DELETE", f"/api/v1/simulations/{idC}")

    # Test D: Sudden Crowd Surge
    _, sD, _, _ = http_req(
        "POST",
        "/api/v1/simulations",
        {
            "venue_template": "COLLEGE_FEST",
            "scenario": "SUDDEN_CROWD_SURGE",
            "total_population": 400,
            "arrival_rate": 160.0,
            "surge_multiplier": 3.5,
            "surge_start_time": 0.0,
            "surge_end_time": 90.0,
            "selected_zone_id": 3,
            "random_seed": 42,
        },
    )
    idD = sD["simulation_id"]
    try:
        http_req("POST", f"/api/v1/simulations/{idD}/start")
        http_req("POST", f"/api/v1/simulations/{idD}/step", {"ticks": 45})
        _, recalcD, _, _ = http_req(
            "POST", f"/api/v1/simulations/{idD}/routing/recalculate", {"reason": "SURGE_CHECK"}
        )
        intelD = recalcD["intelligence"]
        assert intelD["highest_density_zone_id"] is not None
        outcomes["test_d_crowd_surge"] = {
            "status": "PASSED",
            "hotspot_zone": intelD["highest_density_zone_name"],
            "peak_occupancy_pct": round(intelD["peak_zone_occupancy_pct"], 2),
            "routing_decisions": len(intelD["routing_decisions"]),
        }
    finally:
        http_req("DELETE", f"/api/v1/simulations/{idD}")

    # Test E: Emergency Evacuation + Blocked Exit Avoidance + Stranded Detection
    _, sE, _, _ = http_req(
        "POST",
        "/api/v1/simulations",
        {
            "venue_template": "COLLEGE_FEST",
            "scenario": "NORMAL_CROWD",
            "total_population": 120,
            "arrival_rate": 240.0,
            "random_seed": 42,
        },
    )
    idE = sE["simulation_id"]
    try:
        http_req("POST", f"/api/v1/simulations/{idE}/start")
        http_req("POST", f"/api/v1/simulations/{idE}/step", {"ticks": 20})
        http_req(
            "POST",
            f"/api/v1/simulations/{idE}/emergency/trigger",
            {"emergency_type": "BLOCKED_PRIMARY_EXIT", "affected_zone_id": 11, "begin_immediately": True},
        )
        http_req("POST", f"/api/v1/simulations/{idE}/step", {"ticks": 45})
        _, repE, _, _ = http_req("GET", f"/api/v1/simulations/{idE}/emergency/report")
        blocked_ex = next(e for e in repE["exit_distribution"] if e["exit_id"] == 11)
        assert blocked_ex["blocked"] is True and blocked_ex["assigned_agents"] == 0
        assert repE["evacuated_agents"] > 0
        outcomes["test_e_emergency_evacuation"] = {
            "status": "PASSED",
            "evacuated_agents": repE["evacuated_agents"],
            "blocked_exit_assigned": blocked_ex["assigned_agents"],
            "avg_evac_time_s": round(repE["average_evacuation_time_s"], 2)
            if repE["average_evacuation_time_s"] is not None
            else None,
            "stranded_agents": repE["stranded_agents"],
        }
    finally:
        http_req("DELETE", f"/api/v1/simulations/{idE}")

    return outcomes


def main() -> int:
    scales = [100, 500, 1000, 2000, 3000]
    env = collect_environment()
    scenarios = run_scenarios_a_through_e()
    venues = validate_all_six_venues()
    native = benchmark_native_cpp(scales)
    api = benchmark_fastapi_api(scales)

    payload = {
        "environment": env,
        "tests_a_to_e": scenarios,
        "test_f_multi_venue": venues,
        "native_cpp_benchmarks": native,
        "fastapi_http_benchmarks": api,
    }
    OUT_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote benchmark report JSON to {OUT_JSON}")
    print(json.dumps(payload, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

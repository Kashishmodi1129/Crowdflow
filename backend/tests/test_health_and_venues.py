from __future__ import annotations

import sys
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

from app.config import BackendSettings
from app.errors import EngineCrashError, EngineProtocolError, EngineTimeoutError
from app.main import create_app
from app.process_manager import EngineProcessManager


@pytest.mark.anyio
async def test_health_and_real_venues_endpoints() -> None:
    app = create_app()
    async with app.router.lifespan_context(app):
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            health = await client.get("/health")
            assert health.status_code == 200
            hdata = health.json()
            assert hdata["status"] == "ok"
            assert hdata["configured_port"] == 8010
            assert hdata["engine_available"] is True

            venues = await client.get("/api/v1/venues")
            assert venues.status_code == 200
            vlist = venues.json()["venues"]
            assert len(vlist) == 6
            ids = {v["id"] for v in vlist}
            assert ids == {
                "STADIUM",
                "COLLEGE_FEST",
                "CONCERT",
                "RELIGIOUS_GATHERING",
                "EXHIBITION_CONVENTION",
                "LARGE_PUBLIC_EVENT",
            }

            for vid in ids:
                detail = await client.get(f"/api/v1/venues/{vid}")
                assert detail.status_code == 200
                body = detail.json()
                assert body["valid"] is True
                assert len(body["zones"]) >= 10
                assert len(body["pathways"]) >= 20


@pytest.mark.anyio
async def test_process_manager_handles_crash_timeout_and_malformed_json(tmp_path: Path) -> None:
    # 1. Simulate a crashing child executable.
    crash_script = tmp_path / "crash_engine.py"
    crash_script.write_text(
        f"#!{sys.executable}\nimport sys\nsys.stderr.write('boom\\n')\nsys.exit(2)\n",
        encoding="utf-8",
    )
    crash_script.chmod(0o755)
    pm_crash = EngineProcessManager(crash_script, command_timeout_seconds=5.0)
    await pm_crash.start_session("s-crash")
    with pytest.raises(EngineCrashError):
        await pm_crash.send_command("s-crash", "state")
    await pm_crash.shutdown_all()

    # 2. Simulate an engine timeout.
    hang_script = tmp_path / "hang_engine.py"
    hang_script.write_text(
        f"#!{sys.executable}\nimport time\ntime.sleep(5)\n",
        encoding="utf-8",
    )
    hang_script.chmod(0o755)
    pm_hang = EngineProcessManager(hang_script, command_timeout_seconds=0.2)
    await pm_hang.start_session("s-hang")
    with pytest.raises(EngineTimeoutError):
        await pm_hang.send_command("s-hang", "state")
    await pm_hang.shutdown_all()

    # 3. Simulate malformed stdout JSON from child process.
    bad_json_script = tmp_path / "bad_json_engine.py"
    bad_json_script.write_text(
        f"#!{sys.executable}\nimport sys\nwhile True:\n    line = sys.stdin.readline()\n    if not line:\n        break\n    sys.stdout.write('NOT_JSON\\n')\n    sys.stdout.flush()\n",
        encoding="utf-8",
    )
    bad_json_script.chmod(0o755)
    pm_bad = EngineProcessManager(bad_json_script, command_timeout_seconds=5.0)
    await pm_bad.start_session("s-bad")
    with pytest.raises(EngineProtocolError):
        await pm_bad.send_command("s-bad", "state")
    await pm_bad.shutdown_all()


def test_real_settings_engine_binary_exists() -> None:
    settings = BackendSettings.from_env()
    assert settings.engine_binary.exists()

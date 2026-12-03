from __future__ import annotations

import os
import socket

import pytest
from fastapi.testclient import TestClient

from app.config import (
    DEFAULT_BACKEND_HOST,
    DEFAULT_BACKEND_PORT,
    FORBIDDEN_PORT,
    BackendSettings,
    PortConfigurationError,
    PortConflictError,
    resolve_bind_port,
)
from app.main import create_app


def test_default_port_is_8010_and_never_8000(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("CROWDFLOW_BACKEND_PORT", raising=False)
    monkeypatch.delenv("CROWDFLOW_BACKEND_HOST", raising=False)
    settings = BackendSettings.from_env()
    assert settings.host == DEFAULT_BACKEND_HOST
    assert settings.port == 8010
    assert settings.port != FORBIDDEN_PORT


def test_port_8000_is_strictly_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CROWDFLOW_BACKEND_PORT", "8000")
    with pytest.raises(PortConfigurationError):
        BackendSettings.from_env()

    with pytest.raises(PortConfigurationError):
        resolve_bind_port("127.0.0.1", 8000, allow_fallback=True)


def test_port_conflict_detection_and_fallback() -> None:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as blocker:
        blocker.bind(("127.0.0.1", 0))
        blocker.listen(1)
        occupied_port = blocker.getsockname()[1]

        with pytest.raises(PortConflictError):
            resolve_bind_port("127.0.0.1", occupied_port, allow_fallback=False)

        fallback_port = resolve_bind_port("127.0.0.1", occupied_port, allow_fallback=True)
        assert fallback_port != occupied_port
        assert fallback_port != 8000


def test_cors_allows_vite_origins_only() -> None:
    app = create_app()
    with TestClient(app) as client:
        ok_resp = client.options(
            "/health",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert ok_resp.status_code == 200
        assert ok_resp.headers.get("access-control-allow-origin") == "http://localhost:5173"

        ok_resp_ip = client.options(
            "/health",
            headers={
                "Origin": "http://127.0.0.1:5173",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert ok_resp_ip.status_code == 200
        assert ok_resp_ip.headers.get("access-control-allow-origin") == "http://127.0.0.1:5173"

        bad_resp = client.options(
            "/health",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert bad_resp.headers.get("access-control-allow-origin") is None

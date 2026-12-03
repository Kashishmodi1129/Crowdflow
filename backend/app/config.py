from __future__ import annotations

import os
import socket
from dataclasses import dataclass
from pathlib import Path

FORBIDDEN_PORT = 8000
DEFAULT_BACKEND_HOST = "127.0.0.1"
DEFAULT_BACKEND_PORT = 8010
ALLOWED_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


class PortConfigurationError(RuntimeError):
    """Raised when backend port configuration is invalid or uses forbidden port 8000."""


class PortConflictError(RuntimeError):
    """Raised when the configured backend port is already occupied."""


def get_repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def get_default_engine_binary() -> Path:
    return get_repo_root() / "engine" / "build" / "crowdflow_sim_server"


def validate_engine_binary(path: Path) -> Path:
    resolved = path.resolve()
    if not resolved.exists() or not resolved.is_file():
        raise FileNotFoundError(f"Crowdflow C++ engine binary not found at: {resolved}")
    if not os.access(resolved, os.X_OK):
        raise PermissionError(f"Crowdflow C++ engine binary is not executable: {resolved}")
    return resolved


def is_port_available(host: str, port: int) -> bool:
    if port == FORBIDDEN_PORT or port < 1 or port > 65535:
        return False
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        try:
            sock.bind((host, port))
            return True
        except OSError:
            return False


def resolve_bind_port(
    host: str,
    requested_port: int,
    allow_fallback: bool = False,
) -> int:
    if requested_port == FORBIDDEN_PORT:
        raise PortConfigurationError(
            "Port 8000 is occupied on the target machine and is strictly forbidden. "
            f"Configure CROWDFLOW_BACKEND_PORT={DEFAULT_BACKEND_PORT}."
        )
    if requested_port < 1 or requested_port > 65535:
        raise PortConfigurationError(f"Invalid port number: {requested_port}")

    if is_port_available(host, requested_port):
        return requested_port

    if not allow_fallback:
        raise PortConflictError(
            f"Port {requested_port} on {host} is already in use. "
            "Free the port, choose another CROWDFLOW_BACKEND_PORT (not 8000), "
            "or set CROWDFLOW_ALLOW_PORT_FALLBACK=true."
        )

    start_port = max(DEFAULT_BACKEND_PORT, requested_port + 1)
    end_port = min(65536, start_port + 90)
    for candidate in range(start_port, end_port):
        if candidate == FORBIDDEN_PORT:
            continue
        if is_port_available(host, candidate):
            return candidate

    raise PortConflictError(
        f"No available backend ports found in fallback range near {requested_port}."
    )


@dataclass(frozen=True)
class BackendSettings:
    host: str
    port: int
    allow_port_fallback: bool
    engine_binary: Path
    command_timeout_seconds: float
    cors_origins: list[str]

    @classmethod
    def from_env(cls) -> "BackendSettings":
        host = os.environ.get("CROWDFLOW_BACKEND_HOST", DEFAULT_BACKEND_HOST).strip() or DEFAULT_BACKEND_HOST
        raw_port = os.environ.get("CROWDFLOW_BACKEND_PORT", str(DEFAULT_BACKEND_PORT)).strip()
        try:
            port = int(raw_port)
        except ValueError as exc:
            raise PortConfigurationError(f"CROWDFLOW_BACKEND_PORT must be an integer, got: {raw_port!r}") from exc

        if port == FORBIDDEN_PORT:
            raise PortConfigurationError(
                "Port 8000 is strictly forbidden for Crowdflow backend. Use 8010."
            )

        allow_fallback = os.environ.get("CROWDFLOW_ALLOW_PORT_FALLBACK", "false").lower() in {
            "1",
            "true",
            "yes",
        }
        raw_bin = os.environ.get("CROWDFLOW_ENGINE_BIN", "").strip()
        engine_binary = Path(raw_bin) if raw_bin else get_default_engine_binary()

        raw_timeout = os.environ.get("CROWDFLOW_COMMAND_TIMEOUT_SECONDS", "10.0").strip()
        timeout = float(raw_timeout)
        if timeout <= 0:
            raise ValueError("CROWDFLOW_COMMAND_TIMEOUT_SECONDS must be positive")

        return cls(
            host=host,
            port=port,
            allow_port_fallback=allow_fallback,
            engine_binary=engine_binary,
            command_timeout_seconds=timeout,
            cors_origins=list(ALLOWED_CORS_ORIGINS),
        )

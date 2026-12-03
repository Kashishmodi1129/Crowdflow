from __future__ import annotations

from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse


class CrowdflowError(Exception):
    def __init__(
        self,
        message: str,
        *,
        status_code: int = 400,
        code: str = "CROWDFLOW_ERROR",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or {}


class SessionNotFoundError(CrowdflowError):
    def __init__(self, simulation_id: str) -> None:
        super().__init__(
            f"Simulation session '{simulation_id}' not found",
            status_code=404,
            code="SESSION_NOT_FOUND",
            details={"simulation_id": simulation_id},
        )


class InvalidSimulationStateError(CrowdflowError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(
            message,
            status_code=409,
            code="INVALID_STATE",
            details=details,
        )


class InvalidSimulationConfigError(CrowdflowError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(
            message,
            status_code=422,
            code="INVALID_CONFIG",
            details=details,
        )


class EngineTimeoutError(CrowdflowError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(
            message,
            status_code=504,
            code="ENGINE_TIMEOUT",
            details=details,
        )


class EngineCrashError(CrowdflowError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(
            message,
            status_code=502,
            code="ENGINE_CRASHED",
            details=details,
        )


class EngineProtocolError(CrowdflowError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(
            message,
            status_code=502,
            code="ENGINE_PROTOCOL_ERROR",
            details=details,
        )


async def crowdflow_error_handler(_: Request, exc: CrowdflowError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            }
        },
    )

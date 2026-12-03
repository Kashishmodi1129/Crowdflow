from __future__ import annotations

from fastapi import APIRouter, Request

from app.schemas import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse, summary="Backend and engine health check")
async def health_check(request: Request) -> HealthResponse:
    service = request.app.state.simulation_service
    settings = request.app.state.settings
    return HealthResponse(
        status="ok",
        phase="phase-2",
        engine_available=service.is_engine_available(),
        active_sessions=service.active_sessions,
        configured_port=settings.port,
    )

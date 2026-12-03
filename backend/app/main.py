from __future__ import annotations

from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import BackendSettings, resolve_bind_port
from app.errors import CrowdflowError, crowdflow_error_handler
from app.process_manager import EngineProcessManager
from app.routes.health import router as health_router
from app.routes.simulations import router as simulations_router
from app.routes.venues import router as venues_router
from app.services.simulation_service import SimulationService


def create_app(settings: BackendSettings | None = None) -> FastAPI:
    resolved_settings = settings or BackendSettings.from_env()
    process_manager = EngineProcessManager(
        engine_binary=resolved_settings.engine_binary,
        command_timeout_seconds=resolved_settings.command_timeout_seconds,
    )
    simulation_service = SimulationService(process_manager)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = resolved_settings
        app.state.process_manager = process_manager
        app.state.simulation_service = simulation_service
        try:
            yield
        finally:
            await process_manager.shutdown_all()

    app = FastAPI(
        title="Crowdflow Simulation Backend API",
        version="0.2.0",
        description=(
            "Phase 2 FastAPI orchestration layer bridging HTTP clients with the "
            "native C++20 Crowdflow simulation engine over JSON Lines."
        ),
        lifespan=lifespan,
    )

    app.state.settings = resolved_settings
    app.state.process_manager = process_manager
    app.state.simulation_service = simulation_service

    app.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Accept"],
    )

    app.add_exception_handler(CrowdflowError, crowdflow_error_handler)
    app.include_router(health_router)
    app.include_router(venues_router)
    app.include_router(simulations_router)
    return app


app = create_app()


def run_server() -> None:
    settings = BackendSettings.from_env()
    bind_port = resolve_bind_port(
        settings.host,
        settings.port,
        allow_fallback=settings.allow_port_fallback,
    )
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=bind_port,
        reload=False,
    )


if __name__ == "__main__":
    run_server()

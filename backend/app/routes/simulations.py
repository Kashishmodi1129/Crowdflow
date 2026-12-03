from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request, status

from app.schemas import (
    CreateSimulationRequest,
    SimulationSessionSummary,
    StepSimulationRequest,
)

router = APIRouter(prefix="/api/v1/simulations", tags=["simulations"])


@router.post(
    "",
    response_model=SimulationSessionSummary,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new isolated C++ simulation session",
)
async def create_simulation(
    payload: CreateSimulationRequest,
    request: Request,
) -> SimulationSessionSummary:
    service = request.app.state.simulation_service
    return await service.create_simulation(payload)


@router.get(
    "/{simulation_id}",
    response_model=SimulationSessionSummary,
    summary="Get simulation session summary and state",
)
async def get_simulation(simulation_id: str, request: Request) -> SimulationSessionSummary:
    service = request.app.state.simulation_service
    return await service.get_simulation(simulation_id)


@router.post("/{simulation_id}/start", summary="Start a created simulation")
async def start_simulation(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.start_simulation(simulation_id)


@router.post("/{simulation_id}/pause", summary="Pause a running simulation")
async def pause_simulation(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.pause_simulation(simulation_id)


@router.post("/{simulation_id}/resume", summary="Resume a paused simulation")
async def resume_simulation(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.resume_simulation(simulation_id)


@router.post("/{simulation_id}/step", summary="Advance simulation by N discrete ticks")
async def step_simulation(
    simulation_id: str,
    payload: StepSimulationRequest,
    request: Request,
) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.step_simulation(simulation_id, payload.ticks)


@router.post("/{simulation_id}/reset", summary="Reset simulation to initial scenario and seed")
async def reset_simulation(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.reset_simulation(simulation_id)


@router.get("/{simulation_id}/state", summary="Retrieve latest simulation state snapshot")
async def get_simulation_state(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.get_state(simulation_id)


@router.get("/{simulation_id}/results", summary="Retrieve final or current simulation metrics")
async def get_simulation_results(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.get_results(simulation_id)


@router.delete("/{simulation_id}", summary="Shut down and destroy simulation session")
async def delete_simulation(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.delete_simulation(simulation_id)

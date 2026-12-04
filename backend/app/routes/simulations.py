from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request, status

from app.schemas import (
    ApplyQueueRecommendationRequest,
    BlockPathwayRequest,
    ConfigureIntelligenceRequest,
    CreateSimulationRequest,
    RecalculateRoutingRequest,
    SimulationSessionSummary,
    StepSimulationRequest,
    TriggerEmergencyRequest,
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


@router.get("/{simulation_id}/intelligence", summary="Retrieve full Phase 5 intelligence state")
async def get_simulation_intelligence(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.get_intelligence(simulation_id)


@router.get("/{simulation_id}/heatmap", summary="Retrieve crowd density and heatmap telemetry")
async def get_simulation_heatmap(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.get_heatmap(simulation_id)


@router.get("/{simulation_id}/congestion", summary="Retrieve congestion alert events")
async def get_simulation_congestion(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.get_congestion(simulation_id)


@router.get("/{simulation_id}/routing", summary="Retrieve adaptive routing decisions and pathway statuses")
async def get_simulation_routing(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.get_routing(simulation_id)


@router.post("/{simulation_id}/routing/recalculate", summary="Trigger adaptive route recalculation")
async def recalculate_simulation_routing(
    simulation_id: str,
    payload: RecalculateRoutingRequest,
    request: Request,
) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.recalculate_routing(simulation_id, payload.reason)


@router.post("/{simulation_id}/pathways/block", summary="Block, unblock, or restrict a pathway")
async def block_simulation_pathway(
    simulation_id: str,
    payload: BlockPathwayRequest,
    request: Request,
) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.block_pathway(simulation_id, payload)


@router.get("/{simulation_id}/queues", summary="Retrieve queue analytics and optimization recommendations")
async def get_simulation_queues(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.get_queues(simulation_id)


@router.post(
    "/{simulation_id}/queues/recommendations/apply",
    summary="Apply an operator-confirmed queue optimization action",
)
async def apply_queue_recommendation(
    simulation_id: str,
    payload: ApplyQueueRecommendationRequest,
    request: Request,
) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.apply_queue_recommendation(simulation_id, payload.recommendation_id)


@router.post("/{simulation_id}/emergency/trigger", summary="Trigger an emergency incident")
async def trigger_emergency(
    simulation_id: str,
    payload: TriggerEmergencyRequest,
    request: Request,
) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.trigger_emergency(simulation_id, payload)


@router.post("/{simulation_id}/emergency/begin", summary="Begin coordinated multi-exit evacuation")
async def begin_evacuation(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.begin_evacuation(simulation_id)


@router.post("/{simulation_id}/emergency/pause", summary="Pause emergency evacuation simulation")
async def pause_emergency(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.pause_simulation(simulation_id)


@router.post("/{simulation_id}/emergency/resume", summary="Resume emergency evacuation simulation")
async def resume_emergency(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.resume_simulation(simulation_id)


@router.post("/{simulation_id}/emergency/reset", summary="Reset emergency state to baseline config")
async def reset_emergency(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.reset_emergency(simulation_id)


@router.get("/{simulation_id}/emergency/report", summary="Retrieve structured evacuation analytics report")
async def get_evacuation_report(simulation_id: str, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.get_evacuation_report(simulation_id)


@router.post("/{simulation_id}/intelligence/thresholds", summary="Update density threshold configuration")
async def configure_intelligence_thresholds(
    simulation_id: str,
    payload: ConfigureIntelligenceRequest,
    request: Request,
) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.configure_intelligence(simulation_id, payload)

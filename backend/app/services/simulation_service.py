from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any

from app.errors import SessionNotFoundError
from app.process_manager import EngineProcessManager
from app.schemas import CreateSimulationRequest, SimulationSessionSummary


@dataclass
class SessionMetadata:
    simulation_id: str
    simulation_speed: float


class SimulationService:
    """
    Application service coordinating simulation session lifecycle, venue template queries,
    and isolated C++ engine processes.
    """

    def __init__(self, process_manager: EngineProcessManager) -> None:
        self._pm = process_manager
        self._metadata: dict[str, SessionMetadata] = {}

    @property
    def active_sessions(self) -> int:
        return self._pm.active_session_count

    def is_engine_available(self) -> bool:
        return self._pm.is_engine_available()

    async def list_venues(self) -> list[dict[str, Any]]:
        data = await self._pm.run_ephemeral_command("venues")
        return list(data.get("venues", []))

    async def get_venue(self, venue_type: str) -> dict[str, Any]:
        return await self._pm.run_ephemeral_command(
            "venue",
            {"venue_template": venue_type},
        )

    async def create_simulation(self, req: CreateSimulationRequest) -> SimulationSessionSummary:
        simulation_id = f"sim-{uuid.uuid4().hex[:12]}"
        await self._pm.start_session(simulation_id)
        try:
            params: dict[str, Any] = {
                "simulation_id": simulation_id,
                "venue_template": req.venue_template.value,
                "scenario": req.scenario.value,
                "total_population": req.total_population,
                "arrival_rate": req.arrival_rate,
                "service_rate": req.service_rate,
                "duration_seconds": req.duration_seconds,
                "tick_interval_seconds": req.tick_interval_seconds,
                "random_seed": req.random_seed,
                "surge_multiplier": req.surge_multiplier,
                "surge_start_time": req.surge_start_time,
                "surge_end_time": req.surge_end_time,
                "simulation_speed": req.simulation_speed,
            }
            if req.selected_zone_id is not None:
                params["selected_zone_id"] = req.selected_zone_id
            if req.blocked_pathway_from is not None:
                params["blocked_pathway_from"] = req.blocked_pathway_from
            if req.blocked_pathway_to is not None:
                params["blocked_pathway_to"] = req.blocked_pathway_to

            snapshot = await self._pm.send_command(simulation_id, "create", params)
        except Exception:
            try:
                await self._pm.close_session(simulation_id)
            except Exception:
                pass
            raise

        self._metadata[simulation_id] = SessionMetadata(
            simulation_id=simulation_id,
            simulation_speed=req.simulation_speed,
        )
        return self._to_summary(snapshot, req.simulation_speed)

    async def get_simulation(self, simulation_id: str) -> SimulationSessionSummary:
        meta = self._require_metadata(simulation_id)
        snapshot = await self._pm.send_command(simulation_id, "state")
        return self._to_summary(snapshot, meta.simulation_speed)

    async def start_simulation(self, simulation_id: str) -> dict[str, Any]:
        self._require_metadata(simulation_id)
        return await self._pm.send_command(simulation_id, "start")

    async def pause_simulation(self, simulation_id: str) -> dict[str, Any]:
        self._require_metadata(simulation_id)
        return await self._pm.send_command(simulation_id, "pause")

    async def resume_simulation(self, simulation_id: str) -> dict[str, Any]:
        self._require_metadata(simulation_id)
        return await self._pm.send_command(simulation_id, "resume")

    async def step_simulation(self, simulation_id: str, ticks: int) -> dict[str, Any]:
        self._require_metadata(simulation_id)
        return await self._pm.send_command(simulation_id, "step", {"ticks": ticks})

    async def reset_simulation(self, simulation_id: str) -> dict[str, Any]:
        self._require_metadata(simulation_id)
        return await self._pm.send_command(simulation_id, "reset")

    async def get_state(self, simulation_id: str) -> dict[str, Any]:
        self._require_metadata(simulation_id)
        return await self._pm.send_command(simulation_id, "state")

    async def get_results(self, simulation_id: str) -> dict[str, Any]:
        self._require_metadata(simulation_id)
        return await self._pm.send_command(simulation_id, "results")

    async def delete_simulation(self, simulation_id: str) -> dict[str, Any]:
        if not self._pm.has_session(simulation_id):
            self._metadata.pop(simulation_id, None)
            raise SessionNotFoundError(simulation_id)
        await self._pm.close_session(simulation_id)
        self._metadata.pop(simulation_id, None)
        return {"simulation_id": simulation_id, "deleted": True}

    def _require_metadata(self, simulation_id: str) -> SessionMetadata:
        meta = self._metadata.get(simulation_id)
        if meta is None or not self._pm.has_session(simulation_id):
            raise SessionNotFoundError(simulation_id)
        return meta

    @staticmethod
    def _to_summary(snapshot: dict[str, Any], speed: float) -> SimulationSessionSummary:
        return SimulationSessionSummary(
            simulation_id=snapshot["simulation_id"],
            venue_template=snapshot["venue_template"],
            scenario=snapshot["scenario"],
            simulation_status=snapshot["simulation_status"],
            simulation_time=snapshot["simulation_time"],
            elapsed_ticks=snapshot["elapsed_ticks"],
            simulation_speed=speed,
            random_seed=snapshot["random_seed"],
            snapshot=snapshot,
        )

from __future__ import annotations

from enum import Enum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator


class VenueTemplateName(str, Enum):
    STADIUM = "STADIUM"
    COLLEGE_FEST = "COLLEGE_FEST"
    CONCERT = "CONCERT"
    RELIGIOUS_GATHERING = "RELIGIOUS_GATHERING"
    EXHIBITION_CONVENTION = "EXHIBITION_CONVENTION"
    LARGE_PUBLIC_EVENT = "LARGE_PUBLIC_EVENT"


class ScenarioName(str, Enum):
    NORMAL_CROWD = "NORMAL_CROWD"
    PEAK_HOUR_RUSH = "PEAK_HOUR_RUSH"
    QUEUE_OVERLOAD = "QUEUE_OVERLOAD"
    STALL_CLOSURE = "STALL_CLOSURE"
    SUDDEN_CROWD_SURGE = "SUDDEN_CROWD_SURGE"
    BLOCKED_PATHWAY = "BLOCKED_PATHWAY"
    EMERGENCY_EVACUATION = "EMERGENCY_EVACUATION"
    CUSTOM = "CUSTOM"


class CreateSimulationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    venue_template: VenueTemplateName = VenueTemplateName.COLLEGE_FEST
    scenario: ScenarioName = ScenarioName.NORMAL_CROWD
    total_population: int = Field(default=120, ge=0, le=50000)
    arrival_rate: float = Field(default=18.0, ge=0.0, le=5000.0)
    service_rate: float = Field(default=0.0, ge=0.0, le=5000.0)
    duration_seconds: float = Field(default=300.0, gt=0.0, le=86400.0)
    tick_interval_seconds: float = Field(default=1.0, gt=0.0, le=60.0)
    random_seed: int = Field(default=42, ge=0, le=2**63 - 1)

    selected_zone_id: int | None = Field(default=None, ge=0)
    blocked_pathway_from: int | None = Field(default=None, ge=0)
    blocked_pathway_to: int | None = Field(default=None, ge=0)

    surge_multiplier: float = Field(default=2.5, gt=0.0, le=50.0)
    surge_start_time: float = Field(default=20.0, ge=0.0)
    surge_end_time: float = Field(default=80.0, ge=0.0)
    simulation_speed: float = Field(default=1.0, gt=0.0, le=100.0)

    @model_validator(mode="after")
    def validate_pathway_pair_and_surge(self) -> "CreateSimulationRequest":
        has_from = self.blocked_pathway_from is not None
        has_to = self.blocked_pathway_to is not None
        if has_from != has_to:
            raise ValueError(
                "blocked_pathway_from and blocked_pathway_to must either both be set or both be null"
            )
        if has_from and self.blocked_pathway_from == self.blocked_pathway_to:
            raise ValueError("blocked_pathway_from and blocked_pathway_to cannot be identical")
        if self.surge_end_time < self.surge_start_time:
            raise ValueError("surge_end_time must be >= surge_start_time")
        return self


class StepSimulationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ticks: int = Field(default=1, ge=1, le=10000)


class HealthResponse(BaseModel):
    status: str
    phase: str
    engine_available: bool
    active_sessions: int
    configured_port: int


class SimulationSessionSummary(BaseModel):
    simulation_id: str
    venue_template: str
    scenario: str
    simulation_status: str
    simulation_time: float
    elapsed_ticks: int
    simulation_speed: float
    random_seed: int
    snapshot: dict[str, Any]

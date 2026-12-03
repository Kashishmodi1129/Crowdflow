from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Request

from app.schemas import VenueTemplateName

router = APIRouter(prefix="/api/v1/venues", tags=["venues"])


@router.get("", summary="List all six supported venue templates")
async def list_venues(request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    venues = await service.list_venues()
    return {"venues": venues}


@router.get("/{venue_type}", summary="Retrieve full topology and default settings for a venue")
async def get_venue(venue_type: VenueTemplateName, request: Request) -> dict[str, Any]:
    service = request.app.state.simulation_service
    return await service.get_venue(venue_type.value)

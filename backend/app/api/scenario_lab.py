from __future__ import annotations
from typing import List
from fastapi import APIRouter, HTTPException

from ..models.schemas import (
    ScenarioLabRequest,
    ScenarioLabResult,
    ScenarioPreset,
)
from ..scenario_lab.service import (
    get_scenario_presets,
    run_hypothetical_scenario,
    list_stored_scenarios,
)

router = APIRouter(tags=["scenario-lab"])


@router.get("/scenario-lab/presets", response_model=List[ScenarioPreset])
@router.get("/api/scenario-lab/presets", response_model=List[ScenarioPreset])
async def scenario_lab_presets() -> List[ScenarioPreset]:
    """Returns curated hypothetical breakup presets for quick experimentation and comparison."""
    return get_scenario_presets()


@router.post("/scenario-lab/run", response_model=ScenarioLabResult)
@router.post("/api/scenario-lab/run", response_model=ScenarioLabResult)
async def scenario_lab_run(req: ScenarioLabRequest) -> ScenarioLabResult:
    """
    Runs a hypothetical breakup simulation using custom impact energy, mass,
    altitude, velocity, inclination, and fragment count. Computes NASA SBM fragment cloud,
    SGP4 multi-day propagation, cKDTree screening, risk ranking, and mitigation outcomes.
    """
    try:
        return run_hypothetical_scenario(req)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Scenario Lab run failed: {str(e)}")


@router.get("/scenario-lab/scenarios", response_model=List[ScenarioLabResult])
@router.get("/api/scenario-lab/scenarios", response_model=List[ScenarioLabResult])
async def scenario_lab_list() -> List[ScenarioLabResult]:
    """Lists previously generated Scenario Lab runs stored in the active worker."""
    return list_stored_scenarios()

from __future__ import annotations
from fastapi import APIRouter, Query

from ..models.schemas import (
    ModelCardResponse,
    ObjectRiskResponse,
    TopRiskObjectsResponse,
)
from ..ml.service import (
    get_model_card,
    get_object_risk,
    get_top_risk_objects,
)

router = APIRouter(tags=["ml-risk"])


@router.get("/api/risk/top", response_model=TopRiskObjectsResponse)
async def api_risk_top(
    limit: int = Query(default=20, ge=1, le=100),
    sort_by: str = Query(default="risk", pattern="^(risk|anomaly|adr)$"),
) -> TopRiskObjectsResponse:
    """Returns highest-risk or most-anomalous objects ranked by the ML engine (cached 10 minutes)."""
    return get_top_risk_objects(limit=limit, sort_by=sort_by)


@router.get("/api/risk/{norad_id}", response_model=ObjectRiskResponse)
async def api_risk_by_norad(norad_id: int) -> ObjectRiskResponse:
    """Returns 90-day breakup probability, anomaly flag, SHAP top reasons, and ADR priority for a NORAD ID."""
    return get_object_risk(norad_id=norad_id)


@router.get("/api/model-card", response_model=ModelCardResponse)
async def api_model_card() -> ModelCardResponse:
    """Returns ML training metrics, data sources, split details, and model limitations."""
    return get_model_card()

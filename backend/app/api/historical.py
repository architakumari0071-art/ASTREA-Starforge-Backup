from fastapi import APIRouter, HTTPException, Query

from ..services.historical_service import (
    get_historical_summary,
    get_top_fragmentation_records,
    get_orbit_distribution,
    get_launch_year_distribution,
    search_historical_records,
    get_historical_analytics,
)

router = APIRouter(
    prefix="/api/historical",
    tags=["historical-analytics"],
)


def handle_dataset_error(operation):
    try:
        return operation()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Historical analytics error: {str(exc)}",
        )


@router.get("/summary")
async def historical_summary():
    return handle_dataset_error(get_historical_summary)


@router.get("/top")
async def historical_top(
    limit: int = Query(default=10, ge=1, le=100),
):
    return handle_dataset_error(
        lambda: get_top_fragmentation_records(limit)
    )


@router.get("/orbits")
async def historical_orbits():
    return handle_dataset_error(get_orbit_distribution)


@router.get("/launch-years")
async def historical_launch_years():
    return handle_dataset_error(get_launch_year_distribution)


@router.get("/records")
async def historical_records(
    search: str = Query(default="", max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
):
    return handle_dataset_error(
        lambda: search_historical_records(search, limit)
    )


@router.get("/analytics")
async def historical_analytics():
    return handle_dataset_error(get_historical_analytics)

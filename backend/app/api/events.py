from __future__ import annotations
import uuid
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from ..models.schemas import BreakupEvent, CustomEventCreate, BreakupType
from ..core.celestrak import HISTORICAL_SEEDS, CelesTrakClient
from ..db.database import get_db

router = APIRouter(prefix="/events", tags=["events"])
celestrak_client = CelesTrakClient()

def get_seed_events() -> List[BreakupEvent]:
    events = []
    for ev_id, s in HISTORICAL_SEEDS.items():
        etype_str = s.get("event_type", "asat_kinetic")
        try:
            etype = BreakupType(etype_str)
        except ValueError:
            etype = BreakupType.EXPLOSION

        events.append(BreakupEvent(
            id=ev_id,
            name=s["name"],
            year=s.get("year", 2021),
            norad_id=s["norad_id"],
            intl_designator=s["intl_designator"],
            event_type=etype,
            epoch_utc=s["epoch_utc"],
            altitude_km=s["altitude_km"],
            inclination_deg=s["inclination_deg"],
            estimated_mass_kg=s.get("mass_kg", 1000.0),
            parent_tle_line1=s["line1"],
            parent_tle_line2=s["line2"],
            default_fragments=s.get("default_fragments", 500),
            description=s["description"],
            is_historical=bool(s.get("is_historical", True)),
            is_custom=bool(s.get("is_custom", False))
        ))
    return events

@router.get("", response_model=List[BreakupEvent])
async def list_events():
    deleted_seed_ids = set()
    custom_rows = []
    async for db in get_db():
        async with db.execute("SELECT event_id FROM deleted_seed_events") as cursor:
            deleted_seed_ids = {r["event_id"] for r in await cursor.fetchall()}
        async with db.execute("SELECT * FROM events WHERE is_custom = 1") as cursor:
            custom_rows = await cursor.fetchall()

    events = [ev for ev in get_seed_events() if ev.id not in deleted_seed_ids]
    seen_ids = {e.id for e in events}
    for r in custom_rows:
        if r["id"] in seen_ids:
            continue
        seen_ids.add(r["id"])
        events.append(BreakupEvent(
            id=r["id"],
            name=r["name"],
            year=r["year"],
            norad_id=r["norad_id"],
            intl_designator=r["intl_designator"],
            event_type=BreakupType(r["event_type"]),
            epoch_utc=r["epoch_utc"],
            altitude_km=r["altitude_km"],
            inclination_deg=r["inclination_deg"],
            estimated_mass_kg=r["estimated_mass_kg"],
            parent_tle_line1=r["parent_tle_line1"],
            parent_tle_line2=r["parent_tle_line2"],
            default_fragments=r["default_fragments"],
            description=r["description"],
            is_historical=bool(r["is_historical"]),
            is_custom=bool(r["is_custom"])
        ))
    return events

@router.get("/{event_id}", response_model=BreakupEvent)
async def get_event(event_id: str):
    all_evs = await list_events()
    for ev in all_evs:
        if ev.id == event_id:
            return ev
    raise HTTPException(status_code=404, detail=f"Breakup event '{event_id}' not found")

@router.post("/custom", response_model=BreakupEvent, status_code=201)
async def create_custom_event(payload: CustomEventCreate):
    event_id = f"custom-{uuid.uuid4().hex[:8]}"
    line1 = payload.parent_tle_line1
    line2 = payload.parent_tle_line2
    norad_id = payload.parent_norad_id or 99999

    # If NORAD ID was provided without explicit TLE lines, attempt CelesTrak fetch
    if payload.parent_norad_id and (not line1 or not line2):
        fetched = await celestrak_client.get_parent_tle(payload.parent_norad_id)
        if fetched:
            line1, line2 = fetched

    # Fallback synthetic TLE lines if none could be resolved
    if not line1 or not line2:
        line1 = f"1 {norad_id:05d}U 24001A   24001.00000000  .00000100  00000-0  10000-4 0  9999"
        line2 = f"2 {norad_id:05d}  55.0000  45.0000 0010000  90.0000 270.0000 15.0000000000001"

    ev = BreakupEvent(
        id=event_id,
        name=payload.name,
        year=int(payload.epoch_utc[:4]) if len(payload.epoch_utc) >= 4 and payload.epoch_utc[:4].isdigit() else 2024,
        norad_id=norad_id,
        intl_designator="CUSTOM-001",
        event_type=payload.event_type,
        epoch_utc=payload.epoch_utc,
        altitude_km=500.0,
        inclination_deg=55.0,
        estimated_mass_kg=payload.estimated_mass_kg,
        parent_tle_line1=line1,
        parent_tle_line2=line2,
        default_fragments=payload.num_fragments,
        description=payload.description or "User custom breakup event",
        is_historical=False,
        is_custom=True
    )

    async for db in get_db():
        await db.execute(
            """INSERT INTO events (
                id, name, year, norad_id, intl_designator, event_type,
                epoch_utc, altitude_km, inclination_deg, estimated_mass_kg,
                parent_tle_line1, parent_tle_line2, default_fragments, description,
                is_historical, is_custom
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                ev.id, ev.name, ev.year, ev.norad_id, ev.intl_designator, ev.event_type.value,
                ev.epoch_utc, ev.altitude_km, ev.inclination_deg, ev.estimated_mass_kg,
                ev.parent_tle_line1, ev.parent_tle_line2, ev.default_fragments, ev.description,
                0, 1
            )
        )
        await db.commit()

    return ev


@router.delete("/{event_id}")
async def delete_custom_event(event_id: str):
    """Remove a user-created or seeded custom breakup event and its cached runs."""
    seed = HISTORICAL_SEEDS.get(event_id)
    async for db in get_db():
        async with db.execute("SELECT is_custom FROM events WHERE id = ?", (event_id,)) as cursor:
            db_row = await cursor.fetchone()

        if db_row is None and seed is None:
            raise HTTPException(status_code=404, detail=f"Breakup event '{event_id}' not found")

        is_custom_db = bool(db_row["is_custom"]) if db_row is not None else False
        is_custom_seed = bool(seed.get("is_custom", False)) if seed is not None else False

        if not (is_custom_db or is_custom_seed):
            raise HTTPException(
                status_code=400,
                detail=f"Cannot remove built-in historical baseline event '{event_id}'"
            )

        await db.execute("DELETE FROM events WHERE id = ? AND is_custom = 1", (event_id,))
        await db.execute(
            "DELETE FROM run_rankings WHERE run_id IN (SELECT run_id FROM runs WHERE event_id = ?)",
            (event_id,)
        )
        await db.execute("DELETE FROM run_clouds WHERE event_id = ?", (event_id,))
        await db.execute("DELETE FROM runs WHERE event_id = ?", (event_id,))
        if seed is not None:
            await db.execute(
                "INSERT OR IGNORE INTO deleted_seed_events (event_id) VALUES (?)",
                (event_id,)
            )
        await db.commit()
        return {"deleted_id": event_id, "status": "deleted"}
    raise HTTPException(status_code=500, detail="Database unavailable")


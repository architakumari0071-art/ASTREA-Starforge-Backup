from __future__ import annotations
import aiosqlite
import json
from typing import Optional, Dict, Any, List
from ..core.config import DB_PATH

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS tle_cache (
    query_key TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    fetched_at REAL NOT NULL,
    expires_at REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    year INTEGER NOT NULL,
    norad_id INTEGER NOT NULL,
    intl_designator TEXT NOT NULL,
    event_type TEXT NOT NULL,
    epoch_utc TEXT NOT NULL,
    altitude_km REAL NOT NULL,
    inclination_deg REAL NOT NULL,
    estimated_mass_kg REAL NOT NULL,
    parent_tle_line1 TEXT NOT NULL,
    parent_tle_line2 TEXT NOT NULL,
    default_fragments INTEGER NOT NULL,
    description TEXT NOT NULL,
    is_historical INTEGER NOT NULL DEFAULT 1,
    is_custom INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS runs (
    run_id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at_utc TEXT NOT NULL,
    completed_at_utc TEXT,
    duration_seconds REAL,
    fragment_count INTEGER NOT NULL,
    active_satellites_screened INTEGER NOT NULL,
    at_risk_count INTEGER NOT NULL,
    baseline_flagged_count INTEGER NOT NULL,
    params_json TEXT NOT NULL,
    model_used TEXT NOT NULL,
    is_standin INTEGER NOT NULL,
    error_message TEXT
);

CREATE TABLE IF NOT EXISTS run_rankings (
    run_id TEXT NOT NULL,
    rank INTEGER NOT NULL,
    norad_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    intl_designator TEXT,
    orbit_type TEXT NOT NULL,
    min_distance_km REAL NOT NULL,
    tca_utc TEXT NOT NULL,
    hours_from_epoch REAL NOT NULL,
    fragments_in_proximity INTEGER NOT NULL,
    risk_score REAL NOT NULL,
    baseline_flagged INTEGER NOT NULL,
    threat_tier TEXT NOT NULL,
    PRIMARY KEY (run_id, norad_id)
);

CREATE TABLE IF NOT EXISTS run_clouds (
    run_id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    cloud_data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS deleted_seed_events (
    event_id TEXT PRIMARY KEY
);
"""

async def get_db():
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        yield db

async def init_db():
    async with aiosqlite.connect(DB_PATH) as db:
        await db.executescript(SCHEMA_SQL)
        await db.commit()


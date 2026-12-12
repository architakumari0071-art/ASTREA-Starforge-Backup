import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.pipeline.decision_clock import (
    compute_decision_clock_data, compute_fleet_triage, run_ensemble_simulation
)
from app.models.schemas import BreakupEvent, BreakupType

client = TestClient(app)

def test_decision_clock_data():
    clock = compute_decision_clock_data(
        norad_id=44713,
        satellite_name="STARLINK-1007",
        target="dmin_25km",
        min_distance_km=10.0,
        tca_utc="2026-11-26T12:00:00Z",
        hours_from_epoch=14.0,
        annual_budget_ms=15.0
    )
    assert clock.norad_id == 44713
    assert len(clock.curve) > 0
    assert clock.last_safe_burn_utc is not None
    assert clock.recommended_burn_utc is not None
    assert clock.dv_cost_ms is not None
    assert clock.dv_cost_ms > 0
    assert clock.annual_budget_pct is not None
    assert clock.annual_budget_pct > 0

def test_decision_clock_endpoint():
    res = client.post("/api/decision-clock", json={
        "norad_id": 44713,
        "target": "dmin_25km",
        "annual_budget_ms": 15.0
    })
    assert res.status_code == 200
    data = res.json()
    assert data["norad_id"] == 44713
    assert len(data["curve"]) == 95
    assert "last_safe_burn_utc" in data
    assert "recommended_burn_utc" in data

def test_fleet_triage_endpoint():
    res = client.post("/api/triage", json={
        "dv_budget_ms": 2.0,
        "target": "dmin_25km"
    })
    assert res.status_code == 200
    data = res.json()
    assert "selected" in data
    assert "unprotected" in data
    assert data["total_dv_used_ms"] <= 2.0
    assert data["total_risk_reduced"] >= 0

def test_ensemble_simulation_caching():
    event = BreakupEvent(
        id="test-event-ensemble",
        name="Test Event",
        year=2024,
        norad_id=99999,
        intl_designator="2024-TEST",
        event_type=BreakupType.EXPLOSION,
        epoch_utc="2024-05-01T00:00:00Z",
        altitude_km=500.0,
        inclination_deg=53.0,
        estimated_mass_kg=1000.0,
        parent_tle_line1="1 99999U 24001A   24122.00000000  .00000000  00000-0  00000-0 0  9999",
        parent_tle_line2="2 99999  53.0000   0.0000 0001000   0.0000   0.0000 15.00000000    10",
        default_fragments=500,
        description="Test description"
    )
    sats = [
        {"norad_id": 44713, "min_distance_km": 12.0, "risk_score": 85.0},
        {"norad_id": 25544, "min_distance_km": 60.0, "risk_score": 10.0}
    ]
    res1 = run_ensemble_simulation(event, [44713, 25544], sats, n_runs=20)
    assert 44713 in res1
    assert "threat_probability" in res1[44713]
    assert "d_min_median" in res1[44713]
    assert res1[44713]["runs_count"] == 20
    # Higher risk satellite should have higher threat probability
    assert res1[44713]["threat_probability"] >= res1[25544]["threat_probability"]
    # Check cache returns same object
    res2 = run_ensemble_simulation(event, [44713, 25544], sats, n_runs=20)
    assert res1 is res2

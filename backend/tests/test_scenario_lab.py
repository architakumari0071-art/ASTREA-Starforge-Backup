import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.models.schemas import ScenarioLabRequest, BreakupType
from app.scenario_lab.service import run_hypothetical_scenario

client = TestClient(app)


def test_scenario_lab_presets():
    res = client.get("/api/scenario-lab/presets")
    assert res.status_code == 200
    presets = res.json()
    assert len(presets) >= 4
    ids = {p["preset_id"] for p in presets}
    assert "iss-shell-collision" in ids
    assert "sso-asat-intercept" in ids


def test_scenario_lab_physics_sensitivity():
    """Higher energy + higher velocity + higher altitude should yield different cloud spread and re-entry rates."""
    low_alt_req = ScenarioLabRequest(
        name="Low VLEO Breakup",
        event_type=BreakupType.EXPLOSION,
        impact_energy_mj=400.0,
        mass_kg=1000.0,
        altitude_km=240.0,
        velocity_kms=3.0,
        inclination_deg=53.0,
        num_fragments=120,
        propagation_days=1,
        dv_budget_ms=4.0,
    )
    high_alt_req = ScenarioLabRequest(
        name="High Energy Collision",
        event_type=BreakupType.COLLISION,
        impact_energy_mj=20000.0,
        mass_kg=2000.0,
        altitude_km=820.0,
        velocity_kms=14.0,
        inclination_deg=98.2,
        num_fragments=120,
        propagation_days=1,
        dv_budget_ms=4.0,
    )

    low_res = run_hypothetical_scenario(low_alt_req)
    high_res = run_hypothetical_scenario(high_alt_req)

    assert low_res.cloud_stats.dv_median_ms < high_res.cloud_stats.dv_median_ms
    assert low_res.cloud_stats.reentered_immediately >= high_res.cloud_stats.reentered_immediately
    assert high_res.cloud_stats.breakup_regime == "CATASTROPHIC"
    assert len(high_res.rankings) > 0


def test_scenario_lab_run_and_list_endpoints():
    payload = {
        "name": "Judge Scenario Test",
        "event_type": "collision",
        "impact_energy_mj": 8500.0,
        "mass_kg": 1800.0,
        "altitude_km": 420.0,
        "velocity_kms": 11.2,
        "inclination_deg": 51.64,
        "num_fragments": 150,
        "propagation_days": 2,
        "dv_budget_ms": 3.0,
    }
    res = client.post("/api/scenario-lab/run", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["params"]["name"] == "Judge Scenario Test"
    assert data["cloud_stats"]["requested_fragments"] == 150
    assert data["cloud_stats"]["valid_orbiting_fragments"] > 0
    assert len(data["cloud_stats"]["gabbard_samples"]) > 0
    assert data["mitigation_summary"]["active_satellites_screened"] >= 8
    assert len(data["rankings"]) >= 8

    # Ensure stored in scenario list
    list_res = client.get("/api/scenario-lab/scenarios")
    assert list_res.status_code == 200
    stored = list_res.json()
    assert any(s["scenario_id"] == data["scenario_id"] for s in stored)

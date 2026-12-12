import pytest
import numpy as np
from datetime import datetime, timezone
from fastapi.testclient import TestClient
from app.pipeline.screener import screen_active_satellites
from app.pipeline.brief_generator import generate_plain_language_brief
from app.main import app
from app.db.database import init_db
import asyncio

@pytest.fixture(scope="module", autouse=True)
def setup_database():
    asyncio.run(init_db())

@pytest.fixture
def client():
    return TestClient(app)

def test_screener_synthetic_conjunction():
    epoch = datetime(2024, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
    # Define 1 satellite at [7000, 0, 0]
    sat_traj = {
        25544: {
            "name": "ISS",
            "intl": "1998-067A",
            "orbit": "LEO",
            "positions": np.array([[7000.0, 0.0, 0.0], [7000.0, 10.0, 0.0]])
        }
    }
    # Define 1 fragment passing at [7015, 0, 0] at step 0 (distance = 15 km)
    frag_traj = np.zeros((1, 2, 3), dtype=np.float32)
    frag_traj[0, 0, :] = [7015.0, 0.0, 0.0]  # dist = 15.0 km
    frag_traj[0, 1, :] = [7100.0, 0.0, 0.0]  # dist = 100.5 km

    ranked = screen_active_satellites(
        sat_trajectories=sat_traj,
        frag_trajectories=frag_traj,
        time_step_seconds=60.0,
        epoch_datetime=epoch,
        screening_threshold_km=50.0,
        baseline_threshold_km=25.0
    )

    assert len(ranked) == 1
    iss = ranked[0]
    assert iss["norad_id"] == 25544
    assert abs(iss["min_distance_km"] - 15.0) < 0.1
    assert iss["baseline_flagged"] is True  # 15 km <= 25 km threshold
    assert iss["risk_score"] > 30.0
    assert iss["fragments_in_proximity"] == 1

def test_brief_generation():
    sat_risk = {
        "norad_id": 25544,
        "name": "ISS",
        "intl_designator": "1998-067A",
        "orbit_type": "LEO",
        "rank": 1,
        "min_distance_km": 14.82,
        "tca_utc": "2024-01-01T00:00:00Z",
        "hours_from_epoch": 0.0,
        "fragments_in_proximity": 3,
        "risk_score": 68.4,
        "baseline_flagged": True,
        "threat_tier": "HIGH"
    }
    brief = generate_plain_language_brief(sat_risk, baseline_threshold_km=25.0)
    assert brief.satellite_name == "ISS"
    assert brief.threat_tier == "HIGH"
    assert "FLAGGED" in brief.baseline_status
    assert "14.82 km" in brief.brief_text
    assert "Illustrative simulation output" in brief.disclaimer

def test_api_run_flow(client):
    # Run a pipeline run for Cosmos 1408 with 50 fragments for fast test
    run_payload = {
        "event_id": "cosmos-1408",
        "num_fragments": 50,
        "propagation_days": 1,
        "time_step_seconds": 120,
        "baseline_threshold_km": 25.0,
        "screening_threshold_km": 100.0
    }
    resp = client.post("/events/cosmos-1408/run", json=run_payload)
    assert resp.status_code == 200
    meta = resp.json()
    assert meta["status"] == "completed"
    assert meta["fragment_count"] > 0
    run_id = meta["run_id"]

    # Check status endpoint
    status_resp = client.get(f"/runs/{run_id}")
    assert status_resp.status_code == 200
    assert status_resp.json()["run_id"] == run_id

    # Check ranking endpoint
    rank_resp = client.get(f"/runs/{run_id}/ranking")
    assert rank_resp.status_code == 200
    rankings = rank_resp.json()
    assert len(rankings) > 0
    top_sat = rankings[0]
    assert top_sat["rank"] == 1

    # Check cloud endpoint
    cloud_resp = client.get(f"/runs/{run_id}/cloud")
    assert cloud_resp.status_code == 200
    cloud = cloud_resp.json()
    assert "samples" in cloud

    # Check brief endpoint
    brief_resp = client.get(f"/runs/{run_id}/satellites/{top_sat['norad_id']}/brief")
    assert brief_resp.status_code == 200
    brief = brief_resp.json()
    assert brief["norad_id"] == top_sat["norad_id"]
    assert "OPERATIONAL CONJUNCTION BRIEF" in brief["brief_text"]


def test_chunked_numpy_screener_matches_ckdtree(monkeypatch):
    import app.pipeline.screener as screener_mod

    epoch = datetime(2024, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
    sat_traj = {
        25544: {
            "name": "ISS",
            "intl": "1998-067A",
            "orbit": "LEO",
            "positions": np.array([[7000.0, 0.0, 0.0], [7000.0, 10.0, 0.0]]),
        },
        44713: {
            "name": "STARLINK-1007",
            "intl": "2019-074A",
            "orbit": "LEO",
            "positions": np.array([[7040.0, 0.0, 0.0], [7040.0, 10.0, 0.0]]),
        },
    }
    # Create 60 fragments (> chunk_size 25) to exercise multi-chunk loop
    frag_traj = np.full((60, 2, 3), 8000.0, dtype=np.float32)
    frag_traj[0, 0, :] = [7015.0, 0.0, 0.0]   # 15 km from ISS
    frag_traj[35, 1, :] = [7040.0, 18.0, 0.0]  # 8 km from STARLINK-1007

    baseline = screen_active_satellites(
        sat_trajectories=sat_traj,
        frag_trajectories=frag_traj,
        time_step_seconds=60.0,
        epoch_datetime=epoch,
        screening_threshold_km=50.0,
        baseline_threshold_km=25.0,
    )

    monkeypatch.setattr(screener_mod, "HAS_CKDTREE", False)
    chunked = screen_active_satellites(
        sat_trajectories=sat_traj,
        frag_trajectories=frag_traj,
        time_step_seconds=60.0,
        epoch_datetime=epoch,
        screening_threshold_km=50.0,
        baseline_threshold_km=25.0,
    )

    assert len(chunked) == len(baseline) == 2
    for b, c in zip(baseline, chunked):
        assert b["norad_id"] == c["norad_id"]
        assert abs(b["min_distance_km"] - c["min_distance_km"]) < 1e-4
        assert b["fragments_in_proximity"] == c["fragments_in_proximity"]


def test_serverless_stateless_run_recovery(client):
    # Request a run_id not stored in DB yet (simulates cross-container serverless request)
    rank_resp = client.get("/runs/run--cosmos-1408--deadbeef/ranking?limit=10")
    assert rank_resp.status_code == 200
    rankings = rank_resp.json()
    assert len(rankings) > 0

    cloud_resp = client.get("/runs/run--cosmos-1408--cafebabe/cloud")
    assert cloud_resp.status_code == 200
    assert "samples" in cloud_resp.json()



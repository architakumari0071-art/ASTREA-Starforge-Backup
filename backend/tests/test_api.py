import pytest
import asyncio
from fastapi.testclient import TestClient
from app.main import app
from app.db.database import init_db

@pytest.fixture(scope="module", autouse=True)
def setup_database():
    asyncio.run(init_db())

@pytest.fixture
def client():
    return TestClient(app)

def test_root(client):
    resp = client.get("/")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "operational"
    assert "events" in data["endpoints"]

def test_list_events(client):
    resp = client.get("/events")
    assert resp.status_code == 200
    events = resp.json()
    assert len(events) >= 2
    ids = [ev["id"] for ev in events]
    assert "cosmos-1408" in ids
    assert "fengyun-1c" in ids

def test_get_event_detail(client):
    resp = client.get("/events/cosmos-1408")
    assert resp.status_code == 200
    ev = resp.json()
    assert ev["name"] == "COSMOS 1408"
    assert ev["norad_id"] == 13552
    assert ev["is_historical"] is True

def test_create_custom_event(client):
    payload = {
        "name": "TEST UPPER STAGE EXPLOSION",
        "parent_norad_id": 40000,
        "epoch_utc": "2024-05-01T12:00:00Z",
        "event_type": "explosion",
        "estimated_mass_kg": 1500.0,
        "num_fragments": 250,
        "description": "Synthetic upper stage passivation failure"
    }
    resp = client.post("/events/custom", json=payload)
    assert resp.status_code == 201
    ev = resp.json()
    assert ev["name"] == "TEST UPPER STAGE EXPLOSION"
    assert ev["is_custom"] is True
    assert ev["default_fragments"] == 250

    # Verify it appears in the events list
    list_resp = client.get("/events")
    custom_ids = [e["id"] for e in list_resp.json() if e["is_custom"]]
    assert ev["id"] in custom_ids

    # Verify built-in historical events cannot be deleted
    hist_del_resp = client.delete("/events/cosmos-1408")
    assert hist_del_resp.status_code == 400

    # Verify deleting the custom breakup event removes it cleanly
    del_resp = client.delete(f"/events/{ev['id']}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted_id"] == ev["id"]

    after_resp = client.get("/events")
    after_ids = [e["id"] for e in after_resp.json()]
    assert ev["id"] not in after_ids

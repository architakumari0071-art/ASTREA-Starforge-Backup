import pytest
import json
from fastapi.testclient import TestClient
from app.main import app
from app.copilot.service import (
    validate_grounding, check_rate_limit, detect_operator, execute_copilot_tool
)

client = TestClient(app)

def test_detect_operator():
    assert "SpaceX" in detect_operator("STARLINK-1007")
    assert "OneWeb" in detect_operator("ONEWEB-0012")
    assert "NASA" in detect_operator("ISS (ZARYA)")
    assert "Roscosmos" in detect_operator("COSMOS 1408")

def test_rate_limiter():
    ip = "192.168.1.99"
    # First request should pass
    assert check_rate_limit(ip) is True

def test_grounding_validator():
    tool_results = [
        {"satellites": [{"norad_id": 44713, "name": "STARLINK-1007", "d_min_km": 14.5, "hours_from_epoch": 24.0}]}
    ]
    # Valid answer with grounded numbers
    valid_answer = "STARLINK-1007 (NORAD 44713) has a closest miss distance of 14.5 km after 24.0 hours."
    passed, unverified = validate_grounding(valid_answer, tool_results)
    assert passed is True
    assert len(unverified) == 0

    # Answer with hallucinated / ungrounded number
    invalid_answer = "The satellite is only 1.2 km away and flying at 99.9 m/s."
    passed_inv, unverified_inv = validate_grounding(invalid_answer, tool_results)
    assert passed_inv is False
    assert len(unverified_inv) > 0

@pytest.mark.asyncio
async def test_execute_copilot_tool_event_summary():
    res, ui_event = await execute_copilot_tool("get_event_summary", {}, "cosmos-1408")
    assert "name" in res
    assert "COSMOS" in res["name"]
    assert ui_event is None

@pytest.mark.asyncio
async def test_execute_copilot_tool_at_risk():
    res, _ = await execute_copilot_tool("get_at_risk", {"limit": 3}, "cosmos-1408")
    assert "satellites" in res
    assert isinstance(res["satellites"], list)

@pytest.mark.asyncio
async def test_execute_copilot_tool_maneuver():
    res, _ = await execute_copilot_tool("simulate_maneuver", {"norad_id": 44713, "dv_ms": 1.0, "direction": "prograde"}, "cosmos-1408")
    assert "post_maneuver_distance_km" in res
    assert res["dv_cost_ms"] == 1.0

def test_copilot_chat_endpoint_stream():
    res = client.post("/api/copilot/chat", json={
        "messages": [{"role": "user", "content": "Explain the top threat in plain English"}],
        "event_id": "cosmos-1408"
    })
    assert res.status_code == 200
    assert "text/event-stream" in res.headers["content-type"]
    body = res.text
    assert "event: tool_start" in body or "event: delta" in body
    assert "event: done" in body

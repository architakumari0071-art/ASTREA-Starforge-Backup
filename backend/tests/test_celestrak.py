import pytest
from app.core.celestrak import CelesTrakClient, HISTORICAL_SEEDS

@pytest.fixture
def client():
    return CelesTrakClient()

def test_parse_tle_text(client):
    raw_tle = """
STARLINK-1007
1 44713U 19074A   21319.50000000  .00000850  00000-0  35000-4 0  9992
2 44713  53.0540 210.1234 0001500  85.1234 275.0000 15.06400000112345
"""
    sats = client.parse_tle_text(raw_tle)
    assert len(sats) == 1
    assert sats[0]["name"] == "STARLINK-1007"
    assert sats[0]["line1"].startswith("1 44713U")
    assert sats[0]["line2"].startswith("2 44713")

def test_historical_seeds():
    assert "cosmos-1408" in HISTORICAL_SEEDS
    assert "fengyun-1c" in HISTORICAL_SEEDS
    c1408 = HISTORICAL_SEEDS["cosmos-1408"]
    assert c1408["norad_id"] == 13552
    assert c1408["altitude_km"] == 485.0


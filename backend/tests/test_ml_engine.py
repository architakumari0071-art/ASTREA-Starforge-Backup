import sys
from pathlib import Path
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.build_dataset import compute_snapshot_features
from app.main import app
from app.ml.service import _STATE, load_ml_models, get_object_risk
from app.copilot.service import execute_copilot_tool

client = TestClient(app)


def test_no_feature_leakage_from_future_tles():
    """Features at snapshot_date must be identical regardless of future TLE records."""
    snap_dt = pd.Timestamp("2020-06-01T00:00:00Z")
    base_tles = pd.DataFrame([
        {
            "norad_id": 99999,
            "name": "LEAKAGE TEST SAT",
            "epoch": pd.Timestamp("2020-04-15T00:00:00Z"),
            "altitude_km": 600.0,
            "eccentricity": 0.001,
            "inclination": 97.5,
            "bstar": 2.0e-5,
            "mean_motion": 14.90,
            "object_type": "PAYLOAD",
            "rcs_size": "MEDIUM",
            "launch_year": 2015,
        },
        {
            "norad_id": 99999,
            "name": "LEAKAGE TEST SAT",
            "epoch": pd.Timestamp("2020-05-15T00:00:00Z"),
            "altitude_km": 599.5,
            "eccentricity": 0.0011,
            "inclination": 97.5,
            "bstar": 2.4e-5,
            "mean_motion": 14.902,
            "object_type": "PAYLOAD",
            "rcs_size": "MEDIUM",
            "launch_year": 2015,
        },
    ])

    future_tles = pd.concat([
        base_tles,
        pd.DataFrame([
            {
                "norad_id": 99999,
                "name": "LEAKAGE TEST SAT",
                "epoch": pd.Timestamp("2020-06-02T00:00:00Z"),
                "altitude_km": 220.0,
                "eccentricity": 0.25,
                "inclination": 50.0,
                "bstar": 0.5,
                "mean_motion": 16.5,
                "object_type": "PAYLOAD",
                "rcs_size": "MEDIUM",
                "launch_year": 2015,
            }
        ]),
    ], ignore_index=True)

    alts = np.array([590.0, 600.0, 610.0, 800.0])
    feat_clean = compute_snapshot_features(base_tles, snap_dt, catalog_snapshot_altitudes=alts)
    feat_with_future = compute_snapshot_features(future_tles, snap_dt, catalog_snapshot_altitudes=alts)

    assert feat_clean is not None
    assert feat_with_future is not None
    assert feat_clean == feat_with_future


def test_api_risk_by_norad_shape():
    load_ml_models(force_reload=True)
    res = client.get("/api/risk/25544")
    assert res.status_code == 200
    data = res.json()

    expected_keys = {
        "norad_id",
        "name",
        "breakup_probability_90d",
        "risk_level",
        "anomaly_score",
        "anomaly_flag",
        "top_reasons",
        "shap_contributions",
        "adr_priority_score",
        "model_version",
        "model_available",
    }
    assert expected_keys.issubset(set(data.keys()))
    assert data["norad_id"] == 25544
    assert 0.0 <= data["breakup_probability_90d"] <= 1.0
    assert data["risk_level"] in {"low", "medium", "high", "critical"}
    assert 0.0 <= data["anomaly_score"] <= 1.0
    assert data["anomaly_flag"] is (data["anomaly_score"] > 0.8)
    assert isinstance(data["top_reasons"], list)
    assert len(data["top_reasons"]) == 3
    expected_adr = round(data["breakup_probability_90d"] * data["mass_kg"] * data["shell_density"], 2)
    assert abs(data["adr_priority_score"] - expected_adr) <= 0.1


def test_api_risk_top_and_cache():
    res1 = client.get("/api/risk/top?limit=20")
    assert res1.status_code == 200
    d1 = res1.json()
    assert d1["count"] <= 20
    assert len(d1["objects"]) == d1["count"]
    assert d1["count"] > 0

    # Verify descending order by breakup_probability_90d
    probs = [o["breakup_probability_90d"] for o in d1["objects"]]
    assert probs == sorted(probs, reverse=True)

    # Verify second call hits 10-minute cache
    res2 = client.get("/api/risk/top?limit=20")
    assert res2.status_code == 200
    assert res2.json()["cached"] is True


def test_api_model_card():
    res = client.get("/api/model-card")
    assert res.status_code == 200
    card = res.json()
    assert "metrics" in card
    assert "pr_auc" in card["metrics"]
    assert "recall_at_top_5pct" in card["metrics"]
    assert "confusion_matrix" in card["metrics"]
    assert "accuracy" not in card["metrics"]  # Explicit constraint: no plain accuracy
    assert "Ranks objects by relative breakup risk; it does not predict individual breakups." in card["limitations"]


def test_heuristic_fallback_when_models_missing():
    orig_avail = _STATE["model_available"]
    orig_ver = _STATE["model_version"]
    try:
        _STATE["loaded"] = True
        _STATE["model_available"] = False
        _STATE["model_version"] = "heuristic-fallback-v1"
        fb = get_object_risk(25407)
        assert fb.model_available is False
        assert len(fb.top_reasons) == 3
        assert 0.0 <= fb.breakup_probability_90d <= 1.0
    finally:
        load_ml_models(force_reload=True)
        _STATE["model_available"] = orig_avail
        _STATE["model_version"] = orig_ver


@pytest.mark.asyncio
async def test_copilot_ml_tool():
    res, ui_action = await execute_copilot_tool("get_ml_breakup_risk", {"limit": 3, "sort_by": "risk"}, "cosmos-1408")
    assert ui_action is None
    assert res["count"] == 3
    assert len(res["objects"]) == 3
    assert len(res["objects"][0]["top_reasons"]) == 3

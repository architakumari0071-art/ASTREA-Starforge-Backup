from __future__ import annotations

import json
import math
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from ..models.schemas import (
    ModelCardResponse,
    ObjectRiskResponse,
    ShapContribution,
    TopRiskObjectsResponse,
)

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
MODELS_DIR = ROOT_DIR / "ml" / "models"
DATA_DIR = ROOT_DIR / "ml" / "data"

FEATURE_COLUMNS = [
    "altitude_km",
    "eccentricity",
    "inclination",
    "bstar",
    "bstar_30d_change",
    "mean_motion_drift_30d",
    "object_type",
    "age_years",
    "rcs_size",
    "shell_density",
]

FEATURE_LABELS = {
    "altitude_km": "Orbital altitude (km)",
    "eccentricity": "Orbital eccentricity",
    "inclination": "Orbital inclination (deg)",
    "bstar": "Ballistic drag term B*",
    "bstar_30d_change": "30-day B* drag shift",
    "mean_motion_drift_30d": "30-day mean motion drift",
    "object_type": "Object class (Payload/R/B/Debris)",
    "age_years": "On-orbit age (years)",
    "rcs_size": "Radar cross-section class",
    "shell_density": "Shell congestion (±25 km)",
}

OBJECT_TYPE_MAP = {"PAYLOAD": 0.0, "ROCKET BODY": 1.0, "DEBRIS": 2.0}
RCS_SIZE_MAP = {"SMALL": 0.0, "MEDIUM": 1.0, "LARGE": 2.0}

# Representative mass lookup (kg) for ADR priority scoring = P(breakup) * mass * shell_density
OBJECT_MASS_KG: Dict[int, float] = {
    25730: 958.0,
    22675: 900.0,
    24946: 560.0,
    25407: 8300.0,
    38746: 2400.0,
    28931: 830.0,
    13552: 1750.0,
    37756: 1400.0,
    49863: 2800.0,
    39186: 6500.0,
    60384: 2800.0,
    25544: 420000.0,
    44713: 260.0,
    44922: 260.0,
    44057: 147.0,
    39634: 2300.0,
    39084: 2623.0,
    25994: 4864.0,
    48900: 5.5,
    20580: 11110.0,
    22286: 8300.0,
    23704: 8300.0,
    27386: 7800.0,
    24277: 3560.0,
    31114: 18.0,
    34602: 12.0,
    43013: 2540.0,
    43689: 4085.0,
    48274: 66000.0,
    59435: 800.0,
}

# Built-in baseline snapshot catalog if dataset.parquet is unavailable at runtime
FALLBACK_OBJECT_CATALOG: List[Dict[str, Any]] = [
    {"norad_id": 25544, "name": "ISS (ZARYA)", "altitude_km": 420.0, "eccentricity": 0.0004, "inclination": 51.64, "bstar": 2.3e-4, "bstar_30d_change": 1.1e-5, "mean_motion_drift_30d": 0.0004, "object_type": "PAYLOAD", "age_years": 28.0, "rcs_size": "LARGE", "shell_density": 4},
    {"norad_id": 44713, "name": "STARLINK-1007", "altitude_km": 550.0, "eccentricity": 0.0002, "inclination": 53.05, "bstar": 3.5e-5, "bstar_30d_change": 2.0e-6, "mean_motion_drift_30d": 0.0001, "object_type": "PAYLOAD", "age_years": 7.0, "rcs_size": "MEDIUM", "shell_density": 7},
    {"norad_id": 25407, "name": "SL-16 R/B (ZENIT-2)", "altitude_km": 845.0, "eccentricity": 0.0022, "inclination": 98.80, "bstar": 9.8e-5, "bstar_30d_change": 4.2e-5, "mean_motion_drift_30d": 0.0018, "object_type": "ROCKET BODY", "age_years": 28.0, "rcs_size": "LARGE", "shell_density": 8},
    {"norad_id": 38746, "name": "BRIZ-M R/B TANK", "altitude_km": 680.0, "eccentricity": 0.2850, "inclination": 49.90, "bstar": 5.5e-4, "bstar_30d_change": 1.9e-4, "mean_motion_drift_30d": 0.0032, "object_type": "ROCKET BODY", "age_years": 14.0, "rcs_size": "LARGE", "shell_density": 4},
    {"norad_id": 22286, "name": "SL-16 R/B (COSMOS 2228)", "altitude_km": 845.0, "eccentricity": 0.0019, "inclination": 71.00, "bstar": 3.5e-5, "bstar_30d_change": 8.0e-6, "mean_motion_drift_30d": 0.0005, "object_type": "ROCKET BODY", "age_years": 34.0, "rcs_size": "LARGE", "shell_density": 8},
    {"norad_id": 27386, "name": "ENVISAT", "altitude_km": 766.0, "eccentricity": 0.0001, "inclination": 98.40, "bstar": 1.6e-5, "bstar_30d_change": 1.0e-6, "mean_motion_drift_30d": 0.0001, "object_type": "PAYLOAD", "age_years": 24.0, "rcs_size": "LARGE", "shell_density": 6},
    {"norad_id": 39634, "name": "SENTINEL-1A", "altitude_km": 693.0, "eccentricity": 0.0001, "inclination": 98.18, "bstar": 1.5e-5, "bstar_30d_change": 5.0e-7, "mean_motion_drift_30d": 0.0001, "object_type": "PAYLOAD", "age_years": 12.0, "rcs_size": "LARGE", "shell_density": 5},
    {"norad_id": 39084, "name": "LANDSAT 8", "altitude_km": 705.0, "eccentricity": 0.0001, "inclination": 98.20, "bstar": 2.0e-5, "bstar_30d_change": 1.0e-6, "mean_motion_drift_30d": 0.0001, "object_type": "PAYLOAD", "age_years": 13.0, "rcs_size": "LARGE", "shell_density": 5},
    {"norad_id": 44057, "name": "ONEWEB-0012", "altitude_km": 1200.0, "eccentricity": 0.0012, "inclination": 87.90, "bstar": 1.0e-5, "bstar_30d_change": 0.0, "mean_motion_drift_30d": 0.0, "object_type": "PAYLOAD", "age_years": 7.0, "rcs_size": "MEDIUM", "shell_density": 2},
]

_STATE: Dict[str, Any] = {
    "loaded": False,
    "model_available": False,
    "model_version": "heuristic-fallback-v1",
    "clf_bundle": None,
    "anom_bundle": None,
    "shap_bundle": None,
    "metrics": {},
    "dataset_meta": {},
    "catalog_snapshots": {},  # norad_id -> latest feature dict
}

_TOP_CACHE: Dict[str, Any] = {}
_OBJECT_RISK_CACHE: Dict[int, ObjectRiskResponse] = {}
TOP_CACHE_TTL_SECONDS = 600.0  # 10 minutes


def _classify_risk_level(prob: float) -> str:
    if prob >= 0.70:
        return "critical"
    if prob >= 0.40:
        return "high"
    if prob >= 0.15:
        return "medium"
    return "low"


def _human_reason(feature: str, value: float, shap_val: float, raw_row: Dict[str, Any]) -> str:
    positive = shap_val >= 0.0
    if feature == "bstar_30d_change":
        if positive:
            return f"Sharp B* drag increase over the last 30 days ({value:+.2e})"
        return "Stable B* drag coefficient over the last 30 days"
    if feature == "bstar":
        if positive:
            return f"Elevated ballistic drag coefficient B* ({value:.2e})"
        return f"Nominal ballistic drag coefficient B* ({value:.2e})"
    if feature == "mean_motion_drift_30d":
        if positive:
            return f"Accelerated 30-day orbital decay drift ({value:+.4f} rev/day)"
        return "Stable orbital mean motion over the last 30 days"
    if feature == "shell_density":
        dens = int(round(value))
        if positive:
            return f"Dense orbital altitude shell ({dens} tracked objects within ±25 km)"
        return f"Low orbital shell congestion ({dens} objects within ±25 km)"
    if feature == "age_years":
        if positive:
            return f"Extended on-orbit age ({value:.1f} years) increases passivation/fatigue risk"
        return f"Relatively young platform age ({value:.1f} years)"
    if feature == "object_type":
        otype = str(raw_row.get("object_type", "PAYLOAD")).title()
        if positive:
            return f"Object classification ({otype}) carries elevated historical breakup incidence"
        return f"Object classification ({otype}) aligns with lower baseline breakup risk"
    if feature == "eccentricity":
        if positive:
            return f"Elliptical eccentricity ({value:.4f}) crosses multiple altitude shells"
        return f"Near-circular orbital eccentricity ({value:.4f})"
    if feature == "altitude_km":
        if positive:
            return f"Altitude band ({value:.0f} km) overlaps high-persistence debris corridor"
        return f"Lower-persistence altitude band ({value:.0f} km)"
    if feature == "inclination":
        if positive:
            return f"High-inclination geometry ({value:.1f}°) increases crossing velocity exposure"
        return f"Orbital inclination ({value:.1f}°) mitigates crossing frequency"
    if feature == "rcs_size":
        rcs = str(raw_row.get("rcs_size", "MEDIUM")).lower()
        if positive:
            return f"Large radar cross-section class ({rcs}) increases collision target area"
        return f"Smaller radar cross-section ({rcs}) limits geometric cross-section"
    return f"{FEATURE_LABELS.get(feature, feature)} contribution ({shap_val:+.3f})"


def _encode_row(row: Dict[str, Any]) -> np.ndarray:
    otype = OBJECT_TYPE_MAP.get(str(row.get("object_type", "PAYLOAD")).upper(), 0.0)
    rcs = RCS_SIZE_MAP.get(str(row.get("rcs_size", "MEDIUM")).upper(), 1.0)
    vec = [
        float(row.get("altitude_km", 550.0)),
        float(row.get("eccentricity", 0.001)),
        float(row.get("inclination", 53.0)),
        float(row.get("bstar", 1e-5)),
        float(row.get("bstar_30d_change", 0.0)),
        float(row.get("mean_motion_drift_30d", 0.0)),
        otype,
        float(row.get("age_years", 5.0)),
        rcs,
        float(row.get("shell_density", 1)),
    ]
    return np.array([vec], dtype=np.float64)


def load_ml_models(force_reload: bool = False) -> bool:
    """
    Loads serialized XGBoost, IsolationForest, and SHAP artifacts once at startup.
    Falls back cleanly if model files or ML packages are unavailable.
    """
    if _STATE["loaded"] and not force_reload:
        return bool(_STATE["model_available"])

    _STATE["loaded"] = True
    _STATE["model_available"] = False
    _TOP_CACHE.clear()
    _OBJECT_RISK_CACHE.clear()

    # Load latest catalog snapshots from dataset.parquet (if present), else fallback seed catalog
    snapshots: Dict[int, Dict[str, Any]] = {}
    for row in FALLBACK_OBJECT_CATALOG:
        snapshots[int(row["norad_id"])] = dict(row)

    parquet_path = DATA_DIR / "dataset.parquet"
    if parquet_path.exists():
        try:
            import pandas as pd
            df = pd.read_parquet(parquet_path)
            if not df.empty:
                latest_df = df.sort_values("snapshot_date").groupby("norad_id").tail(1)
                for _, r in latest_df.iterrows():
                    nid = int(r["norad_id"])
                    snapshots[nid] = {
                        "norad_id": nid,
                        "name": str(r["name"]),
                        "altitude_km": float(r["altitude_km"]),
                        "eccentricity": float(r["eccentricity"]),
                        "inclination": float(r["inclination"]),
                        "bstar": float(r["bstar"]),
                        "bstar_30d_change": float(r["bstar_30d_change"]),
                        "mean_motion_drift_30d": float(r["mean_motion_drift_30d"]),
                        "object_type": str(r["object_type"]),
                        "age_years": float(r["age_years"]),
                        "rcs_size": str(r["rcs_size"]),
                        "shell_density": int(r["shell_density"]),
                    }
        except Exception:
            pass

    _STATE["catalog_snapshots"] = snapshots

    meta_path = DATA_DIR / "dataset_meta.json"
    if meta_path.exists():
        try:
            _STATE["dataset_meta"] = json.loads(meta_path.read_text())
        except Exception:
            _STATE["dataset_meta"] = {}

    metrics_path = MODELS_DIR / "metrics.json"
    if metrics_path.exists():
        try:
            _STATE["metrics"] = json.loads(metrics_path.read_text())
        except Exception:
            _STATE["metrics"] = {}

    clf_path = MODELS_DIR / "breakup_classifier.joblib"
    anom_path = MODELS_DIR / "anomaly_detector.joblib"
    shap_path = MODELS_DIR / "shap_explainer.joblib"
    preds_json_path = MODELS_DIR / "catalog_predictions.json"

    # Attempt loading full joblib models (available in full Python/Docker/local environments)
    if clf_path.exists() and anom_path.exists() and shap_path.exists():
        try:
            import joblib

            _STATE["clf_bundle"] = joblib.load(clf_path)
            _STATE["anom_bundle"] = joblib.load(anom_path)
            _STATE["shap_bundle"] = joblib.load(shap_path)
            _STATE["model_version"] = str(_STATE["clf_bundle"].get("model_version", "astrea-xgb-if-v1.0"))
            _STATE["model_available"] = True
            return True
        except Exception:
            _STATE["clf_bundle"] = None
            _STATE["anom_bundle"] = None
            _STATE["shap_bundle"] = None

    # Lightweight serverless path (e.g. Vercel): hydrate exact precomputed XGBoost + SHAP + IsolationForest scores
    if preds_json_path.exists():
        try:
            payload = json.loads(preds_json_path.read_text())
            for item in payload.get("objects", []):
                resp = ObjectRiskResponse(**item)
                _OBJECT_RISK_CACHE[resp.norad_id] = resp
            if _OBJECT_RISK_CACHE:
                _STATE["model_version"] = str(payload.get("model_version", "astrea-xgb-if-v1.0"))
                _STATE["model_available"] = True
                return True
        except Exception:
            pass

    _STATE["model_available"] = False
    _STATE["model_version"] = "heuristic-fallback-v1"
    return False


def _heuristic_score(row: Dict[str, Any]) -> Tuple[float, float, List[ShapContribution]]:
    """Deterministic physics-informed fallback used only when ML model artifacts are missing."""
    bstar = float(row.get("bstar", 1e-5))
    bstar_chg = abs(float(row.get("bstar_30d_change", 0.0)))
    drift = abs(float(row.get("mean_motion_drift_30d", 0.0)))
    shell_dens = float(row.get("shell_density", 1))
    age = float(row.get("age_years", 5.0))
    ecc = float(row.get("eccentricity", 0.001))
    is_rb = 1.0 if str(row.get("object_type", "")).upper() == "ROCKET BODY" else 0.0

    raw_logit = (
        -2.2
        + 0.7 * is_rb
        + 0.05 * min(age, 30.0)
        + 0.10 * min(shell_dens, 15.0)
        + 2.5 * min(ecc * 10.0, 1.5)
        + 1.8 * min(bstar * 2500.0, 2.0)
        + 1.5 * min(bstar_chg * 10000.0, 2.0)
    )
    prob = float(np.clip(1.0 / (1.0 + math.exp(-raw_logit)), 0.01, 0.99))
    anom = float(np.clip(0.15 + 0.35 * min(bstar_chg * 15000.0, 1.5) + 0.25 * min(drift * 400.0, 1.2) + 0.2 * min(ecc * 4.0, 1.0), 0.0, 1.0))

    raw_vals = _encode_row(row)[0]
    pseudo_shaps = [
        0.04 if float(row.get("altitude_km", 500.0)) > 700 else -0.02,
        0.18 * min(ecc * 10.0, 1.5),
        0.02,
        0.25 * min(bstar * 2500.0, 2.0),
        0.38 * min(bstar_chg * 10000.0, 2.0),
        0.22 * min(drift * 400.0, 1.5),
        0.28 * is_rb,
        0.15 * min(age / 25.0, 1.2),
        0.05,
        0.24 * min(shell_dens / 10.0, 1.5),
    ]
    contribs = [
        ShapContribution(
            feature=col,
            label=FEATURE_LABELS[col],
            value=round(float(val), 6),
            shap_value=round(float(sv), 4),
        )
        for col, val, sv in zip(FEATURE_COLUMNS, raw_vals, pseudo_shaps)
    ]
    contribs.sort(key=lambda c: -abs(c.shap_value))
    return prob, anom, contribs


def score_object_features(row: Dict[str, Any]) -> ObjectRiskResponse:
    """Computes breakup risk probability, anomaly score, SHAP reasons, and ADR score for one object."""
    if not _STATE["loaded"]:
        load_ml_models()

    nid = int(row.get("norad_id", 0))
    if _STATE["model_available"] and _STATE["clf_bundle"] is None and nid in _OBJECT_RISK_CACHE:
        return _OBJECT_RISK_CACHE[nid]

    name = str(row.get("name", f"SAT-{nid}"))
    mass_kg = float(OBJECT_MASS_KG.get(nid, 1200.0 if str(row.get("rcs_size", "MEDIUM")).upper() == "MEDIUM" else 3500.0))
    shell_density = max(1, int(row.get("shell_density", 1)))
    alt_km = float(row.get("altitude_km", 550.0))
    inc = float(row.get("inclination", 53.0))
    obj_type = str(row.get("object_type", "PAYLOAD"))

    X_vec = _encode_row(row)

    if _STATE["model_available"] and _STATE["clf_bundle"] is not None:
        clf = _STATE["clf_bundle"]["model"]
        anom_bundle = _STATE["anom_bundle"]
        explainer = _STATE["shap_bundle"]["explainer"]

        prob = float(clf.predict_proba(X_vec)[0, 1])

        X_scaled = anom_bundle["scaler"].transform(X_vec)
        raw_anom = float(-anom_bundle["model"].score_samples(X_scaled)[0])
        low = float(anom_bundle["raw_low"])
        high = float(anom_bundle["raw_high"])
        anom_score = float(np.clip((raw_anom - low) / max(high - low, 1e-6), 0.0, 1.0))

        shap_vals = explainer.shap_values(X_vec)
        if isinstance(shap_vals, list):
            shap_vals = shap_vals[-1]
        sv_arr = np.asarray(shap_vals, dtype=np.float64).reshape(-1)

        contribs = [
            ShapContribution(
                feature=col,
                label=FEATURE_LABELS[col],
                value=round(float(X_vec[0, idx]), 6),
                shap_value=round(float(sv_arr[idx]), 4),
            )
            for idx, col in enumerate(FEATURE_COLUMNS)
        ]
        contribs.sort(key=lambda c: -abs(c.shap_value))
    else:
        prob, anom_score, contribs = _heuristic_score(row)

    prob = round(float(np.clip(prob, 0.0, 1.0)), 4)
    anom_score = round(float(np.clip(anom_score, 0.0, 1.0)), 4)
    anomaly_flag = bool(anom_score > 0.8)
    risk_level = _classify_risk_level(prob)

    top_reasons = [_human_reason(c.feature, c.value, c.shap_value, row) for c in contribs[:3]]
    adr_priority_score = round(prob * mass_kg * shell_density, 2)

    return ObjectRiskResponse(
        norad_id=nid,
        name=name,
        breakup_probability_90d=prob,
        risk_level=risk_level,
        anomaly_score=anom_score,
        anomaly_flag=anomaly_flag,
        top_reasons=top_reasons,
        shap_contributions=contribs,
        adr_priority_score=adr_priority_score,
        mass_kg=round(mass_kg, 1),
        shell_density=shell_density,
        altitude_km=round(alt_km, 2),
        inclination=round(inc, 2),
        object_type=obj_type,
        model_version=_STATE["model_version"],
        model_available=bool(_STATE["model_available"]),
    )


def _default_feature_row(norad_id: int, fallback_name: Optional[str] = None) -> Dict[str, Any]:
    nid = int(norad_id)
    alt_km = 420.0 + (nid % 450)
    return {
        "norad_id": nid,
        "name": fallback_name or f"SAT-{nid}",
        "altitude_km": alt_km,
        "eccentricity": round(0.0005 + (nid % 50) * 0.0001, 5),
        "inclination": round(51.6 + (nid % 46), 2),
        "bstar": 2.5e-5,
        "bstar_30d_change": 1.5e-6,
        "mean_motion_drift_30d": 0.00015,
        "object_type": "PAYLOAD",
        "age_years": float(3 + (nid % 15)),
        "rcs_size": "MEDIUM",
        "shell_density": 4,
    }


def get_objects_risk_batch(items: List[Tuple[int, Optional[str]]]) -> Dict[int, ObjectRiskResponse]:
    """
    Scores a batch of NORAD IDs in ONE vectorized XGBoost + IsolationForest + SHAP call,
    caching all results so Console ranking responses return in milliseconds.
    """
    if not _STATE["loaded"]:
        load_ml_models()

    out: Dict[int, ObjectRiskResponse] = {}
    to_compute: List[Dict[str, Any]] = []
    snapshots: Dict[int, Dict[str, Any]] = _STATE["catalog_snapshots"]

    for norad_id, fallback_name in items:
        nid = int(norad_id)
        if _STATE["model_available"] and nid in _OBJECT_RISK_CACHE:
            out[nid] = _OBJECT_RISK_CACHE[nid]
            continue
        row = snapshots.get(nid)
        if row is None:
            row = _default_feature_row(nid, fallback_name)
        elif fallback_name and not row.get("name"):
            row = {**row, "name": fallback_name}
        to_compute.append(row)

    if not to_compute:
        return out

    if not _STATE["model_available"] or _STATE["clf_bundle"] is None:
        for row in to_compute:
            res = score_object_features(row)
            out[res.norad_id] = res
        return out

    X_batch = np.vstack([_encode_row(r) for r in to_compute])
    clf = _STATE["clf_bundle"]["model"]
    anom_bundle = _STATE["anom_bundle"]
    explainer = _STATE["shap_bundle"]["explainer"]

    probs = clf.predict_proba(X_batch)[:, 1]
    X_scaled = anom_bundle["scaler"].transform(X_batch)
    raw_anoms = -anom_bundle["model"].score_samples(X_scaled)
    low = float(anom_bundle["raw_low"])
    high = float(anom_bundle["raw_high"])
    anom_scores = np.clip((raw_anoms - low) / max(high - low, 1e-6), 0.0, 1.0)

    shap_vals = explainer.shap_values(X_batch)
    if isinstance(shap_vals, list):
        shap_vals = shap_vals[-1]
    sv_matrix = np.asarray(shap_vals, dtype=np.float64)

    for i, row in enumerate(to_compute):
        nid = int(row["norad_id"])
        name = str(row.get("name", f"SAT-{nid}"))
        mass_kg = float(OBJECT_MASS_KG.get(nid, 1200.0 if str(row.get("rcs_size", "MEDIUM")).upper() == "MEDIUM" else 3500.0))
        shell_density = max(1, int(row.get("shell_density", 1)))
        prob = round(float(np.clip(probs[i], 0.0, 1.0)), 4)
        anom_score = round(float(anom_scores[i]), 4)
        anomaly_flag = bool(anom_score > 0.8)
        risk_level = _classify_risk_level(prob)

        contribs = [
            ShapContribution(
                feature=col,
                label=FEATURE_LABELS[col],
                value=round(float(X_batch[i, idx]), 6),
                shap_value=round(float(sv_matrix[i, idx]), 4),
            )
            for idx, col in enumerate(FEATURE_COLUMNS)
        ]
        contribs.sort(key=lambda c: -abs(c.shap_value))
        top_reasons = [_human_reason(c.feature, c.value, c.shap_value, row) for c in contribs[:3]]
        adr_priority_score = round(prob * mass_kg * shell_density, 2)

        res = ObjectRiskResponse(
            norad_id=nid,
            name=name,
            breakup_probability_90d=prob,
            risk_level=risk_level,
            anomaly_score=anom_score,
            anomaly_flag=anomaly_flag,
            top_reasons=top_reasons,
            shap_contributions=contribs,
            adr_priority_score=adr_priority_score,
            mass_kg=round(mass_kg, 1),
            shell_density=shell_density,
            altitude_km=round(float(row.get("altitude_km", 550.0)), 2),
            inclination=round(float(row.get("inclination", 53.0)), 2),
            object_type=str(row.get("object_type", "PAYLOAD")),
            model_version=_STATE["model_version"],
            model_available=True,
        )
        _OBJECT_RISK_CACHE[nid] = res
        out[nid] = res

    return out


def get_object_risk(norad_id: int, fallback_name: Optional[str] = None) -> ObjectRiskResponse:
    """Scores a cataloged NORAD ID, caching results for instant Console ranking lookups."""
    if not _STATE["loaded"]:
        load_ml_models()

    nid = int(norad_id)
    if _STATE["model_available"] and nid in _OBJECT_RISK_CACHE:
        return _OBJECT_RISK_CACHE[nid]

    snapshots: Dict[int, Dict[str, Any]] = _STATE["catalog_snapshots"]
    row = snapshots.get(nid)
    if row is None:
        row = _default_feature_row(nid, fallback_name)
    elif fallback_name and not row.get("name"):
        row = {**row, "name": fallback_name}

    scored = score_object_features(row)
    if _STATE["model_available"]:
        _OBJECT_RISK_CACHE[nid] = scored
    return scored


def get_top_risk_objects(limit: int = 20, sort_by: str = "risk") -> TopRiskObjectsResponse:
    """
    Scores all catalog objects and returns the top `limit` sorted by risk, anomaly, or ADR score.
    Cached in-memory for 10 minutes (600 seconds).
    """
    if not _STATE["loaded"]:
        load_ml_models()

    now = time.time()
    cached_entry = _TOP_CACHE.get("all_scored")
    cached_hit = False

    if cached_entry and (now - cached_entry["ts"]) < TOP_CACHE_TTL_SECONDS:
        scored_all: List[ObjectRiskResponse] = cached_entry["items"]
        cached_hit = True
    elif _STATE["model_available"] and _STATE["clf_bundle"] is None and _OBJECT_RISK_CACHE:
        scored_all = list(_OBJECT_RISK_CACHE.values())
        _TOP_CACHE["all_scored"] = {"ts": now, "items": scored_all}
    else:
        snapshots: Dict[int, Dict[str, Any]] = _STATE["catalog_snapshots"]
        scored_all = [score_object_features(row) for row in snapshots.values()]
        _TOP_CACHE["all_scored"] = {"ts": now, "items": scored_all}

    if sort_by == "anomaly":
        ordered = sorted(scored_all, key=lambda o: (-o.anomaly_score, -o.breakup_probability_90d))
    elif sort_by == "adr":
        ordered = sorted(scored_all, key=lambda o: (-o.adr_priority_score, -o.breakup_probability_90d))
    else:
        ordered = sorted(scored_all, key=lambda o: (-o.breakup_probability_90d, -o.anomaly_score))

    bounded = ordered[: max(1, min(limit, len(ordered)))]
    return TopRiskObjectsResponse(
        count=len(bounded),
        sort_by=sort_by,
        model_version=_STATE["model_version"],
        model_available=bool(_STATE["model_available"]),
        cached=cached_hit,
        objects=bounded,
    )


def get_model_card() -> ModelCardResponse:
    """Returns trained model evaluation metrics, dataset metadata, data sources, and limitations."""
    if not _STATE["loaded"]:
        load_ml_models()

    return ModelCardResponse(
        model_available=bool(_STATE["model_available"]),
        model_version=_STATE["model_version"],
        metrics=_STATE["metrics"],
        dataset_meta=_STATE["dataset_meta"],
        data_sources=[
            "Space-Track GP History API (cached locally in ml/data/raw/ when credentials are configured)",
            "CelesTrak Public GP Catalog (fallback current-state ephemeris when Space-Track is unavailable)",
            "Historical Fragmentation Events CSV (ml/data/breakup_events.csv: Fengyun-1C 2007, Cosmos 2251 / Iridium 33 2009, Cosmos 1408 2021, rocket-body breakups)",
        ],
        limitations="Ranks objects by relative breakup risk; it does not predict individual breakups. Trained on a small number of historical events.",
    )

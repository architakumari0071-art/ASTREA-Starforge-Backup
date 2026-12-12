"""
ml/train.py
-----------
Trains:
  - Model A: XGBoost breakup-risk classifier (with scale_pos_weight)
  - Model B: IsolationForest TLE anomaly detector (trained on non-breakup snapshots)
  - SHAP TreeExplainer for Model A explainability

Strictly enforces chronological time-based split:
  - Train: snapshot_date < 2020-01-01
  - Test:  snapshot_date >= 2020-01-01

Usage:
    python ml/train.py
"""
from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

import joblib
import numpy as np
import pandas as pd
import shap
from sklearn.ensemble import IsolationForest
from sklearn.metrics import average_precision_score, confusion_matrix, roc_auc_score
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_PARQUET = ROOT_DIR / "ml" / "data" / "dataset.parquet"
DATA_META = ROOT_DIR / "ml" / "data" / "dataset_meta.json"
MODELS_DIR = ROOT_DIR / "ml" / "models"

MODEL_VERSION = "astrea-xgb-if-v1.0"
SPLIT_DATE = "2020-01-01"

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

OBJECT_TYPE_MAP = {"PAYLOAD": 0.0, "ROCKET BODY": 1.0, "DEBRIS": 2.0}
RCS_SIZE_MAP = {"SMALL": 0.0, "MEDIUM": 1.0, "LARGE": 2.0}


def encode_features(df: pd.DataFrame) -> np.ndarray:
    """Encodes raw feature DataFrame into numeric matrix matching FEATURE_COLUMNS order."""
    out = pd.DataFrame(index=df.index)
    for col in FEATURE_COLUMNS:
        if col == "object_type":
            out[col] = (
                df[col].astype(str).str.upper().map(lambda v: OBJECT_TYPE_MAP.get(v, 0.0)).astype(float)
            )
        elif col == "rcs_size":
            out[col] = (
                df[col].astype(str).str.upper().map(lambda v: RCS_SIZE_MAP.get(v, 1.0)).astype(float)
            )
        else:
            out[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0).astype(float)
    return out[FEATURE_COLUMNS].to_numpy(dtype=np.float64)


def compute_recall_at_top_k_pct(y_true: np.ndarray, y_scores: np.ndarray, pct: float = 0.05) -> float:
    total_pos = int((y_true == 1).sum())
    if total_pos == 0 or len(y_true) == 0:
        return 0.0
    k = max(1, int(math.ceil(pct * len(y_true))))
    top_idx = np.argsort(y_scores)[::-1][:k]
    tp_at_k = int((y_true[top_idx] == 1).sum())
    return round(tp_at_k / total_pos, 4)


def train_models(
    dataset_path: Path = DATA_PARQUET,
    models_dir: Path = MODELS_DIR,
) -> Dict[str, Any]:
    if not dataset_path.exists():
        raise FileNotFoundError(f"Dataset not found at {dataset_path}. Run `python ml/build_dataset.py` first.")

    df = pd.read_parquet(dataset_path)
    df["snapshot_date"] = pd.to_datetime(df["snapshot_date"], utc=True)
    split_ts = pd.Timestamp(SPLIT_DATE, tz="UTC")

    # Strict chronological split (NO random splitting)
    train_df = df[df["snapshot_date"] < split_ts].copy()
    test_df = df[df["snapshot_date"] >= split_ts].copy()

    if train_df.empty or test_df.empty:
        raise ValueError("Chronological split produced empty train or test set.")

    X_train = encode_features(train_df)
    y_train = train_df["label"].to_numpy(dtype=int)

    X_test = encode_features(test_df)
    y_test = test_df["label"].to_numpy(dtype=int)

    pos_train = int((y_train == 1).sum())
    neg_train = int((y_train == 0).sum())
    pos_test = int((y_test == 1).sum())
    neg_test = int((y_test == 0).sum())

    scale_pos_weight = float(neg_train / max(pos_train, 1))

    # ------------------------------------------------------------------
    # Model A: XGBoost Breakup-Risk Classifier
    # ------------------------------------------------------------------
    clf = XGBClassifier(
        n_estimators=160,
        max_depth=4,
        learning_rate=0.06,
        subsample=0.85,
        colsample_bytree=0.85,
        scale_pos_weight=scale_pos_weight,
        eval_metric="aucpr",
        random_state=42,
        n_jobs=2,
    )
    clf.fit(X_train, y_train)

    y_prob_test = clf.predict_proba(X_test)[:, 1]
    pr_auc = float(average_precision_score(y_test, y_prob_test))
    roc_auc = float(roc_auc_score(y_test, y_prob_test))
    recall_top5 = compute_recall_at_top_k_pct(y_test, y_prob_test, pct=0.05)

    # Chosen alert threshold: 95th percentile score or 0.50 floor calibrated for high recall
    threshold = round(float(np.clip(np.quantile(y_prob_test, 0.95), 0.25, 0.85)), 4)
    y_pred_test = (y_prob_test >= threshold).astype(int)
    cm = confusion_matrix(y_test, y_pred_test, labels=[0, 1]).tolist()

    # ------------------------------------------------------------------
    # Model B: IsolationForest Anomaly Detector (Non-breakup train only)
    # ------------------------------------------------------------------
    X_train_normal = X_train[y_train == 0]
    scaler = StandardScaler()
    X_train_normal_scaled = scaler.fit_transform(X_train_normal)

    iso_forest = IsolationForest(
        n_estimators=150,
        contamination=0.03,
        random_state=42,
        n_jobs=2,
    )
    iso_forest.fit(X_train_normal_scaled)

    # Invert score_samples so higher values mean stronger anomaly, then calibrate [0, 1]
    raw_normal_scores = -iso_forest.score_samples(X_train_normal_scaled)
    raw_low = float(np.percentile(raw_normal_scores, 5))
    raw_high = float(np.percentile(raw_normal_scores, 99.5))

    X_test_scaled = scaler.transform(X_test)
    raw_test_anom = -iso_forest.score_samples(X_test_scaled)
    norm_test_anom = np.clip((raw_test_anom - raw_low) / max(raw_high - raw_low, 1e-6), 0.0, 1.0)
    anomaly_flagged_test = int((norm_test_anom > 0.8).sum())

    # ------------------------------------------------------------------
    # SHAP Explainer for Model A
    # ------------------------------------------------------------------
    explainer = shap.TreeExplainer(clf)
    shap_vals = explainer.shap_values(X_test)
    if isinstance(shap_vals, list):
        shap_vals = shap_vals[-1]
    mean_abs_shap = np.mean(np.abs(shap_vals), axis=0)
    global_importance = [
        {"feature": col, "mean_abs_shap": round(float(val), 5)}
        for col, val in sorted(zip(FEATURE_COLUMNS, mean_abs_shap), key=lambda x: -x[1])
    ]

    # ------------------------------------------------------------------
    # Persist Artifacts & Metrics
    # ------------------------------------------------------------------
    models_dir.mkdir(parents=True, exist_ok=True)

    joblib.dump(
        {
            "model": clf,
            "feature_columns": FEATURE_COLUMNS,
            "object_type_map": OBJECT_TYPE_MAP,
            "rcs_size_map": RCS_SIZE_MAP,
            "threshold": threshold,
            "model_version": MODEL_VERSION,
        },
        models_dir / "breakup_classifier.joblib",
    )

    joblib.dump(
        {
            "model": iso_forest,
            "scaler": scaler,
            "raw_low": raw_low,
            "raw_high": raw_high,
            "feature_columns": FEATURE_COLUMNS,
            "object_type_map": OBJECT_TYPE_MAP,
            "rcs_size_map": RCS_SIZE_MAP,
            "model_version": MODEL_VERSION,
        },
        models_dir / "anomaly_detector.joblib",
    )

    joblib.dump(
        {
            "explainer": explainer,
            "feature_columns": FEATURE_COLUMNS,
            "object_type_map": OBJECT_TYPE_MAP,
            "rcs_size_map": RCS_SIZE_MAP,
            "model_version": MODEL_VERSION,
        },
        models_dir / "shap_explainer.joblib",
    )

    metrics = {
        "model_version": MODEL_VERSION,
        "trained_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "split_strategy": f"chronological (train < {SPLIT_DATE}, test >= {SPLIT_DATE})",
        "train_date_range": {
            "min": train_df["snapshot_date"].min().isoformat(),
            "max": train_df["snapshot_date"].max().isoformat(),
        },
        "test_date_range": {
            "min": test_df["snapshot_date"].min().isoformat(),
            "max": test_df["snapshot_date"].max().isoformat(),
        },
        "train_rows": int(len(train_df)),
        "test_rows": int(len(test_df)),
        "train_positives": pos_train,
        "train_negatives": neg_train,
        "test_positives": pos_test,
        "test_negatives": neg_test,
        "scale_pos_weight": round(scale_pos_weight, 3),
        "pr_auc": round(pr_auc, 4),
        "roc_auc": round(roc_auc, 4),
        "recall_at_top_5pct": recall_top5,
        "chosen_threshold": threshold,
        "confusion_matrix": {
            "labels": ["no_breakup_90d (0)", "breakup_90d (1)"],
            "matrix": cm,
            "tn": int(cm[0][0]),
            "fp": int(cm[0][1]),
            "fn": int(cm[1][0]),
            "tp": int(cm[1][1]),
        },
        "anomaly_detector": {
            "algorithm": "IsolationForest",
            "trained_on": "non-breakup train snapshots (label == 0)",
            "test_flagged_gt_0_8": anomaly_flagged_test,
        },
        "features": FEATURE_COLUMNS,
        "global_shap_importance": global_importance,
    }

    (models_dir / "metrics.json").write_text(json.dumps(metrics, indent=2))

    # Export lightweight JSON catalog predictions for serverless environments (e.g. Vercel <500MB limit)
    import sys as _sys
    if str(ROOT_DIR / "backend") not in _sys.path:
        _sys.path.insert(0, str(ROOT_DIR / "backend"))
    try:
        from app.ml.service import load_ml_models, get_top_risk_objects
        load_ml_models(force_reload=True)
        top_all = get_top_risk_objects(limit=100, sort_by="risk")
        (models_dir / "catalog_predictions.json").write_text(
            json.dumps(
                {
                    "model_version": MODEL_VERSION,
                    "generated_at_utc": metrics["trained_at_utc"],
                    "objects": [o.model_dump() for o in top_all.objects],
                },
                indent=2,
            )
        )
    except Exception as ex:
        print(f"[train] Note: skipped catalog_predictions.json export: {ex}")

    print(
        f"[train] PR-AUC={metrics['pr_auc']} | ROC-AUC={metrics['roc_auc']} | "
        f"Recall@Top5%={metrics['recall_at_top_5pct']} | Train+={pos_train} | Test+={pos_test}"
    )
    return metrics


if __name__ == "__main__":
    train_models()

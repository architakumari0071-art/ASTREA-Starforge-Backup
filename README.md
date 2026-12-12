# Orbital Debris Breakup Risk Monitor

An open, end-to-end mission control web platform and astrodynamics pipeline designed to transform satellite breakup parameters into real-time, ranked threat lists and plain-language operational briefs for active constellation operators.

Built in the **Fold Line paper-craft design system**: near-black navy tactical table (`#070B16`), warm cream paper sheets (`#EDE9E0`), vermilion active indicators (`#D95247`), mustard gold tags (`#DCAC58`), and wide-tracked monospace telemetry.

---

## Architecture & End-to-End Pipeline

$$\text{CelesTrak TLE Ingest} \longrightarrow \text{NASA SBM Simulation} \longrightarrow \text{SGP4 Multi-Day Propagation} \longrightarrow \text{cKDTree Spatial Screening} \longrightarrow \text{Risk Ranking} \longrightarrow \text{Mission Console}$$

1. **INPUT**: Pulls the latest public Two-Line Elements (TLEs) from CelesTrak with SQLite TTL caching and bundled offline seeds for **Cosmos 1408 (2021)** and **Fengyun 1C (2007)**, with support for user-defined custom breakup events.
2. **SIMULATE**: Calculates fragment size, area-to-mass ($A/M$), and delta-v distributions using the **NASA Standard Breakup Model (SBM 2001)** via an extensible `BreakupModel` interface.
3. **PROPAGATE**: Converts Cartesian osculating state vectors $(\mathbf{r}, \mathbf{v} + \Delta\mathbf{v})$ into valid Keplerian and SGP4 mean elements with ballistic drag $B^*$ estimation, propagating fragments over a multi-day time grid.
4. **SCREEN & RANK**: Executes vectorized spatial proximity queries via `scipy.spatial.cKDTree` at each discrete time step, scoring active satellites using a transparent multi-factor conjunction formula alongside a simple baseline comparison rule (*"flag anything within 25 km"*).
5. **SHOW**: Interactive 3D Earth globe with tumbling instanced paper-shard particles, timeline scrubbing controller (T+0h to T+120h), ranked satellite threat list, and automated template-synthesized plain-language operational briefs.

---

## Transparent Scoring Formula

$$\text{Risk Score} = 100 \cdot \left( w_d \cdot \exp\left(-\frac{d_{min}}{d_0}\right) + w_n \cdot \frac{\log_{10}(1 + N_{enc})}{\log_{10}(1 + N_{max})} \right)$$

- $d_{min}$: Minimum conjunction miss distance (km)
- $N_{enc}$: Cumulative count of unique fragments penetrating the 100 km screening shell
- Defaults: $d_0 = 25\text{ km}$, $w_d = 0.7$, $w_n = 0.3$

---

## Technical Decisions & Documentation

- [DECISIONS.md](DECISIONS.md): Full documentation on the NASA SBM breakup model, osculating-to-mean SGP4 conversions, cKDTree spatial complexity, and deterministic brief templating.
- [SETUP.md](SETUP.md): Environment prerequisites, CelesTrak rate-limiting rules, and local launch instructions.
- [THEME_NOTES.md](THEME_NOTES.md): Exact pixel sampling, color tokens, and UI component anatomy reverse-engineered from the Fold Line design system.

---

## Quickstart

### 1. Using Docker Compose (Recommended)
```bash
docker-compose up --build
```
- **Mission Control Web App**: `http://localhost:5173`
- **FastAPI Documentation**: `http://localhost:8000/docs`

### 2. Manual Development Setup

#### Backend (Python 3.11+)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

#### Frontend (React + Vite)
```bash
npm install
npm run dev
```

---

## Evaluation & Benchmarks

Navigate to the **Evaluation & Benchmarks** tab in the top navigation:
1. **Cloud Accuracy**: Compares simulated fragment Gabbard altitude distributions, mean inclination spread, and delta-v distributions against cataloged fragments for **Cosmos 1408**.
2. **Ranking Benchmark**: Evaluates the multi-factor risk score against the simple binary distance baseline ($d \le 25\text{ km}$), distinguishing high-density orbital shell crossings from isolated glancing passes.

---

## Quality & Test Suite

Run unit and integration tests covering TLE parsing, NASA SBM delta-v sampling, SGP4 orbital propagation, synthetic conjunction screening, REST endpoints, and ML leakage / API shapes:
```bash
pytest backend/tests -v
```

---

## ML Methodology

Astrea replaces hand-weighted breakup scoring with an explainable machine-learning risk engine combining a **Breakup-Risk Classifier (Model A)** and a **TLE Anomaly Detector (Model B)**.

### Reproducibility
```bash
pip install -r ml/requirements.txt
python ml/build_dataset.py && python ml/train.py
```
*(ML training libraries are pinned in `ml/requirements.txt` and `backend/requirements.txt`; root `requirements.txt` stays lightweight for Vercel serverless deployment under the 500 MB Lambda limit, with precomputed catalog predictions served from `ml/models/catalog_predictions.json`.)*

### Features & Leakage Prevention
Monthly object snapshots are constructed in `ml/build_dataset.py` using Space-Track GP history (cached to `ml/data/raw/`, with a reduced CelesTrak GP + historical seed fallback). Every feature at `snapshot_date` uses **strictly TLEs with `epoch <= snapshot_date`** (zero future data leakage):
- `altitude_km`, `eccentricity`, `inclination`
- `bstar`, `bstar_30d_change`, `mean_motion_drift_30d`
- `object_type` (`PAYLOAD` / `ROCKET BODY` / `DEBRIS`), `age_years`, `rcs_size`
- `shell_density` (active catalog objects within $\pm 25\text{ km}$ altitude)

### Labels & Time-Based Split
- **Label:** `1` if a breakup occurs within 90 days after the snapshot (`ml/data/breakup_events.csv`), else `0`.
- **Chronological Split:** Training `< 2020-01-01`, Testing `>= 2020-01-01` (no random splits).

### Models & Metrics
- **Model A (XGBoost Classifier):** Trained with `scale_pos_weight` for severe class imbalance. Evaluated using **PR-AUC**, **ROC-AUC**, **Recall@Top-5%**, and a thresholded **confusion matrix** (no plain accuracy). Top-3 plain-language drivers are extracted per object via **TreeSHAP** (`ml/models/shap_explainer.joblib`).
- **Model B (IsolationForest Anomaly Detector):** Trained exclusively on non-breakup training snapshots (`label == 0`), outputting a normalized `anomaly_score` in `[0, 1]` and flagging `anomaly_flag = true` when `anomaly_score > 0.8`.
- **ADR Priority Integration:** Active Debris Removal candidates are prioritized via `breakup_probability_90d × mass × shell_density`.

> **Limitations Note:** Ranks objects by relative breakup risk; it does not predict individual breakups. Trained on a small number of historical events.



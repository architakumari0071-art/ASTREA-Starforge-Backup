from __future__ import annotations
import math
import numpy as np
from datetime import datetime, timedelta, timezone
from typing import List, Dict, Any, Tuple
try:
    from scipy.spatial import cKDTree
    HAS_CKDTREE = True
except ImportError:
    HAS_CKDTREE = False

def screen_active_satellites(
    sat_trajectories: Dict[int, Dict[str, Any]],
    # sat_trajectories format: {norad_id: {"name": str, "intl": str, "orbit": str, "positions": np.ndarray (K, 3)}}
    frag_trajectories: np.ndarray, # Shape: (M_fragments, K_timesteps, 3)
    time_step_seconds: float,
    epoch_datetime: datetime,
    screening_threshold_km: float = 100.0,
    baseline_threshold_km: float = 25.0,
    d0_km: float = 25.0,
    weight_distance: float = 0.7,
    weight_encounters: float = 0.3
) -> List[Dict[str, Any]]:
    """
    Vectorized close-approach screening of active satellites against simulated debris fragments.
    Uses spatial cKDTree at each time step.
    """
    num_frags, num_steps, _ = frag_trajectories.shape
    results = []

    # Map norad_id to satellite tracking stats
    sat_stats: Dict[int, Dict[str, Any]] = {}
    for norad_id, sat in sat_trajectories.items():
        sat_stats[norad_id] = {
            "norad_id": norad_id,
            "name": sat["name"],
            "intl_designator": sat.get("intl", "N/A"),
            "orbit_type": sat.get("orbit", "LEO"),
            "min_distance_km": float("inf"),
            "tca_step": 0,
            "tca_seconds": 0.0,
            "fragments_in_proximity": set(),  # Unique fragment IDs that penetrated screening radius
            "baseline_flagged": False
        }

    sat_norad_list = list(sat_trajectories.keys())
    if not sat_norad_list or num_frags == 0 or num_steps == 0:
        return []

    # Pre-stack (N_sats, K_steps, 3) once instead of rebuilding arrays on every step
    all_sat_positions = np.stack(
        [sat_trajectories[nid]["positions"] for nid in sat_norad_list], axis=0
    )

    # Iterate over time grid
    for k in range(num_steps):
        sat_positions_k = all_sat_positions[:, k, :]  # (N_sats, 3)
        frag_positions_k = frag_trajectories[:, k, :]  # (M_frags, 3)

        if HAS_CKDTREE:
            # C++ sparse_distance_matrix computes exact Euclidean distances for all pairs <= screening_threshold_km
            sat_tree = cKDTree(sat_positions_k)
            frag_tree = cKDTree(frag_positions_k)
            dist_coo = sat_tree.sparse_distance_matrix(
                frag_tree, max_distance=screening_threshold_km, output_type="coo_matrix"
            )
            if dist_coo.nnz == 0:
                continue

            for s_idx, frag_idx, dist in zip(dist_coo.row, dist_coo.col, dist_coo.data):
                norad_id = sat_norad_list[int(s_idx)]
                d_val = float(dist)
                stats = sat_stats[norad_id]
                stats["fragments_in_proximity"].add(int(frag_idx))

                if d_val < stats["min_distance_km"]:
                    stats["min_distance_km"] = d_val
                    stats["tca_step"] = k
                    stats["tca_seconds"] = k * time_step_seconds

                if d_val <= baseline_threshold_km:
                    stats["baseline_flagged"] = True
        else:
            # Memory-safe chunked vectorized NumPy spatial screening (used in lightweight serverless runtimes)
            chunk_size = 25
            thresh_sq = screening_threshold_km * screening_threshold_km
            for start in range(0, num_frags, chunk_size):
                f_chunk = frag_positions_k[start : start + chunk_size]
                diffs = f_chunk[:, np.newaxis, :] - sat_positions_k[np.newaxis, :, :]  # (C, N, 3)
                dist_sq = np.sum(diffs * diffs, axis=-1)  # (C, N)
                close_indices = np.argwhere(dist_sq <= thresh_sq)

                for local_idx, s_idx in close_indices:
                    frag_idx = start + int(local_idx)
                    norad_id = sat_norad_list[int(s_idx)]
                    dist = float(math.sqrt(float(dist_sq[local_idx, s_idx])))
                    stats = sat_stats[norad_id]
                    stats["fragments_in_proximity"].add(frag_idx)

                    if dist < stats["min_distance_km"]:
                        stats["min_distance_km"] = dist
                        stats["tca_step"] = k
                        stats["tca_seconds"] = k * time_step_seconds

                    if dist <= baseline_threshold_km:
                        stats["baseline_flagged"] = True

    # Compute risk score for each active satellite
    scored_list = []
    max_encounters = max([len(s["fragments_in_proximity"]) for s in sat_stats.values()] + [1])

    for norad_id, stats in sat_stats.items():
        num_enc = len(stats["fragments_in_proximity"])
        min_dist = stats["min_distance_km"]

        if math.isinf(min_dist):
            min_dist = screening_threshold_km * 2.0
            tca_dt = epoch_datetime
            hours_from_epoch = 0.0
        else:
            tca_dt = epoch_datetime + timedelta(seconds=stats["tca_seconds"])
            hours_from_epoch = round(stats["tca_seconds"] / 3600.0, 2)

        # Transparent scoring formula:
        # Score = 100 * [ wd * exp(-d_min / d0) + wn * (log10(1 + N_enc) / log10(1 + N_max)) ]
        term_dist = math.exp(-min(min_dist, 500.0) / d0_km)
        term_enc = math.log10(1.0 + num_enc) / math.log10(1.0 + max_encounters)
        raw_score = 100.0 * (weight_distance * term_dist + weight_encounters * term_enc)
        score = round(float(np.clip(raw_score, 0.0, 100.0)), 1)

        # Threat classification tier
        if score >= 75.0 or min_dist <= 10.0:
            tier = "CRITICAL"
        elif score >= 50.0 or min_dist <= 25.0:
            tier = "HIGH"
        elif score >= 25.0 or num_enc > 0:
            tier = "MODERATE"
        else:
            tier = "NOMINAL"

        scored_list.append({
            "norad_id": norad_id,
            "name": stats["name"],
            "intl_designator": stats["intl_designator"],
            "orbit_type": stats["orbit_type"],
            "min_distance_km": round(min_dist, 2),
            "tca_utc": tca_dt.isoformat().replace("+00:00", "Z"),
            "hours_from_epoch": hours_from_epoch,
            "fragments_in_proximity": num_enc,
            "risk_score": score,
            "baseline_flagged": stats["baseline_flagged"],
            "threat_tier": tier
        })

    # Sort descending by risk score, then ascending by min_distance_km
    scored_list.sort(key=lambda s: (-s["risk_score"], s["min_distance_km"]))

    # Assign rank 1..N
    for i, s in enumerate(scored_list):
        s["rank"] = i + 1

    return scored_list


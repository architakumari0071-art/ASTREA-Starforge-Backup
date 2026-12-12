from __future__ import annotations
import math
import numpy as np
from datetime import datetime, timezone
from typing import Dict, Any, Optional, Tuple
from sgp4.api import Satrec, WGS72

MU_EARTH = 398600.4418  # km^3 / s^2 (Earth gravitational parameter)
R_EARTH_KM = 6378.137    # Earth equatorial radius in km

def cartesian_to_keplerian(
    r_vec_km: np.ndarray,
    v_vec_kms: np.ndarray
) -> Optional[Dict[str, float]]:
    """
    Converts Cartesian state vectors (r, v) in ECI frame to classical Keplerian orbital elements.
    Returns None if the orbit is parabolic or hyperbolic (e >= 1.0).
    """
    r = float(np.linalg.norm(r_vec_km))
    v = float(np.linalg.norm(v_vec_kms))

    if r <= 0 or v <= 0:
        return None

    h_vec = np.cross(r_vec_km, v_vec_kms)
    h = float(np.linalg.norm(h_vec))

    if h <= 1e-6:
        return None

    # Eccentricity vector
    e_vec = (1.0 / MU_EARTH) * np.cross(v_vec_kms, h_vec) - (r_vec_km / r)
    e = float(np.linalg.norm(e_vec))

    if e >= 0.999:  # Filter near-parabolic and hyperbolic escape orbits
        return None

    # Semi-major axis from vis-viva equation: v^2 = mu * (2/r - 1/a)
    energy = (v**2) / 2.0 - MU_EARTH / r
    if energy >= 0:
        return None
    a = -MU_EARTH / (2.0 * energy)

    # Perigee check (filter if perigee enters dense atmosphere < 120 km)
    perigee_altitude_km = a * (1.0 - e) - R_EARTH_KM
    if perigee_altitude_km < 120.0:
        return None

    # Inclination
    inc_rad = math.acos(np.clip(h_vec[2] / h, -1.0, 1.0))

    # Node line vector n = k x h = [-h_y, h_x, 0]
    n_vec = np.array([-h_vec[1], h_vec[0], 0.0])
    n = float(np.linalg.norm(n_vec))

    # Right Ascension of Ascending Node (RAAN / Omega)
    if n > 1e-6:
        raan_rad = math.acos(np.clip(n_vec[0] / n, -1.0, 1.0))
        if n_vec[1] < 0:
            raan_rad = 2.0 * math.pi - raan_rad
    else:
        raan_rad = 0.0

    # Argument of Perigee (omega)
    if n > 1e-6 and e > 1e-6:
        arg_p_rad = math.acos(np.clip(np.dot(n_vec, e_vec) / (n * e), -1.0, 1.0))
        if e_vec[2] < 0:
            arg_p_rad = 2.0 * math.pi - arg_p_rad
    else:
        arg_p_rad = 0.0

    # True anomaly (nu)
    if e > 1e-6:
        cos_nu = np.clip(np.dot(e_vec, r_vec_km) / (e * r), -1.0, 1.0)
        nu_rad = math.acos(cos_nu)
        if np.dot(r_vec_km, v_vec_kms) < 0:
            nu_rad = 2.0 * math.pi - nu_rad
    else:
        nu_rad = 0.0

    # Eccentric anomaly (E)
    cos_E = (e + math.cos(nu_rad)) / (1.0 + e * math.cos(nu_rad))
    sin_E = (math.sqrt(1.0 - e**2) * math.sin(nu_rad)) / (1.0 + e * math.cos(nu_rad))
    E_rad = math.atan2(sin_E, cos_E)
    if E_rad < 0:
        E_rad += 2.0 * math.pi

    # Mean anomaly (M) via Kepler's equation: M = E - e*sin(E)
    M_rad = E_rad - e * math.sin(E_rad)
    M_rad = M_rad % (2.0 * math.pi)

    # Mean motion (n0 in radians per minute for SGP4, and rev/day)
    n_rad_per_sec = math.sqrt(MU_EARTH / (a**3))
    n0_rad_per_min = n_rad_per_sec * 60.0
    n0_rev_per_day = n_rad_per_sec * 86400.0 / (2.0 * math.pi)

    return {
        "a_km": a,
        "e": e,
        "inc_rad": inc_rad,
        "raan_rad": raan_rad,
        "arg_p_rad": arg_p_rad,
        "mean_anomaly_rad": M_rad,
        "mean_motion_rad_min": n0_rad_per_min,
        "mean_motion_rev_day": n0_rev_per_day,
        "perigee_altitude_km": perigee_altitude_km
    }

def create_fragment_satrec(
    keplerian: Dict[str, float],
    satnum: int,
    bstar: float,
    epoch: datetime
) -> Satrec:
    """
    Constructs an initialized SGP4 Satrec instance from Keplerian orbital parameters.
    """
    satrec = Satrec()

    # Calculate Julian date for epoch
    year = epoch.year
    month = epoch.month
    day = epoch.day
    hour = epoch.hour
    minute = epoch.minute
    second = epoch.second + epoch.microsecond / 1e6

    # Convert to Julian date
    if month <= 2:
        year -= 1
        month += 12
    A = math.floor(year / 100)
    B = 2 - A + math.floor(A / 4)
    jd = math.floor(365.25 * (year + 4716)) + math.floor(30.6001 * (month + 1)) + day + B - 1524.5
    jd_frac = (hour + minute / 60.0 + second / 3600.0) / 24.0

    jdsatepoch = jd
    jdsatepochF = jd_frac

    satrec.sgp4init(
        WGS72,
        'i',  # 'i' for improved SGP4
        satnum,
        jdsatepoch + jdsatepochF - 2433281.5,  # days since 1949 Dec 31
        bstar,
        0.0,  # ndot (drag second derivative)
        0.0,  # nddot (drag third derivative)
        keplerian["e"],
        keplerian["arg_p_rad"],
        keplerian["inc_rad"],
        keplerian["mean_anomaly_rad"],
        keplerian["mean_motion_rad_min"],
        keplerian["raan_rad"]
    )
    return satrec

def propagate_satrec(
    satrec: Satrec,
    minutes_from_epoch: float
) -> Tuple[bool, Optional[np.ndarray]]:
    """
    Propagates a Satrec object by minutes_from_epoch.
    Returns (success, position_eci_km).
    """
    error_code, r, v = satrec.sgp4(satrec.jdsatepoch, satrec.jdsatepochF + minutes_from_epoch / 1440.0)
    if error_code == 0:
        return True, np.array(r, dtype=np.float64)
    return False, None


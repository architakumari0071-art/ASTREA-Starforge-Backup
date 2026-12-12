from __future__ import annotations
import math
import numpy as np
from abc import ABC, abstractmethod
from typing import List, Dict, Any, Optional
from pydantic import BaseModel
from .schemas import BreakupType

class Fragment(BaseModel):
    id: int
    char_length_m: float
    area_m2: float
    mass_kg: float
    area_to_mass: float
    delta_v_mag_kms: float
    delta_v_vector_kms: List[float]  # [dv_x, dv_y, dv_z] in ECI/RIC
    pos_eci_km: List[float]
    vel_eci_kms: List[float]

class BreakupModel(ABC):
    @abstractmethod
    def simulate(
        self,
        parent_r_eci_km: np.ndarray,
        parent_v_eci_kms: np.ndarray,
        mass_kg: float,
        num_fragments: int,
        event_type: BreakupType = BreakupType.EXPLOSION
    ) -> List[Fragment]:
        pass

class NASABreakupModel(BreakupModel):
    """
    NASA Standard Breakup Model (SBM 1998/2001 revision).
    Simulates fragment size, area-to-mass ratio, and delta-v distributions.
    """
    def __init__(self, min_char_length_m: float = 0.05, seed: Optional[int] = 42):
        self.min_char_length = min_char_length_m
        self.rng = np.random.default_rng(seed)

    def sample_area_to_mass(self, lc_m: float, is_soc: bool = False) -> float:
        # log10(A/M) bimodal distribution
        log_lc = math.log10(max(lc_m, 0.005))
        if log_lc <= -0.5:
            alpha = 1.0
        elif log_lc < 0.0:
            alpha = 1.0 - 2.0 * (log_lc + 0.5)
        else:
            alpha = 0.0

        # Mean and sigma for first component
        mu1 = -0.6 - 0.31 * log_lc
        sigma1 = 0.4
        # Mean and sigma for second component
        mu2 = -1.2
        sigma2 = 0.5

        if self.rng.random() < alpha:
            val = self.rng.normal(mu1, sigma1)
        else:
            val = self.rng.normal(mu2, sigma2)

        am = 10.0 ** val
        return float(np.clip(am, 0.001, 50.0))

    def sample_delta_v(
        self,
        am: float,
        event_type: BreakupType = BreakupType.EXPLOSION,
        dv_scale: float = 1.0
    ) -> float:
        # NASA SBM delta-v distribution: explosions vs hypervelocity collisions
        log_am = math.log10(max(am, 0.001))
        if event_type in (BreakupType.COLLISION, BreakupType.ASAT_KINETIC):
            # Collisions impart steeper area-to-mass velocity dispersion
            mu_dv = 0.25 * log_am + 2.05
            sigma_dv = 0.42
        else:
            # Explosions follow NASA SBM: log10(dv m/s) = 0.2 * log10(A/M) + 1.85
            mu_dv = 0.2 * log_am + 1.85
            sigma_dv = 0.40

        dv_ms = (10.0 ** self.rng.normal(mu_dv, sigma_dv)) * dv_scale
        dv_kms = dv_ms / 1000.0
        return float(np.clip(dv_kms, 0.005, 3.5))

    def simulate(
        self,
        parent_r_eci_km: np.ndarray,
        parent_v_eci_kms: np.ndarray,
        mass_kg: float,
        num_fragments: int,
        event_type: BreakupType = BreakupType.EXPLOSION,
        impact_energy_mj: Optional[float] = None,
        velocity_kms: Optional[float] = None
    ) -> List[Fragment]:
        fragments: List[Fragment] = []

        # Construct local orbital frame (Radial, In-track, Cross-track)
        r_unit = parent_r_eci_km / np.linalg.norm(parent_r_eci_km)
        h_vec = np.cross(parent_r_eci_km, parent_v_eci_kms)
        c_unit = h_vec / np.linalg.norm(h_vec)
        i_unit = np.cross(c_unit, r_unit)

        # Compute physics scaling when Scenario Lab provides explicit energy / impact velocity
        dv_scale = 1.0
        if impact_energy_mj is not None or velocity_kms is not None:
            safe_mass = max(float(mass_kg), 10.0)
            v_imp = float(velocity_kms) if velocity_kms is not None else 7.6
            if impact_energy_mj is not None:
                emr_jg = (float(impact_energy_mj) * 1000.0) / safe_mass
            else:
                # Specific kinetic energy proxy from impact velocity
                emr_jg = 0.5 * (v_imp * 1000.0) ** 2 / 1000.0 * 0.1
            energy_term = (max(emr_jg, 1.0) / 40.0) ** 0.18
            vel_term = (max(v_imp, 0.2) / 7.6) ** 0.35
            dv_scale = float(np.clip(energy_term * vel_term, 0.30, 2.80))

        # Power law sampling for characteristic length: N(Lc) ~ Lc^(-1.71 for collisions, -1.6 for explosions)
        exponent = -1.71 if event_type in (BreakupType.COLLISION, BreakupType.ASAT_KINETIC) else -1.60
        u = self.rng.uniform(0.01, 1.0, size=num_fragments)
        lc_samples = self.min_char_length * (u ** (1.0 / exponent))
        lc_samples = np.clip(lc_samples, self.min_char_length, 2.5)

        for i in range(num_fragments):
            lc = float(lc_samples[i])
            # Area approximation for random facets
            area = 0.55 * (lc ** 2)
            am = self.sample_area_to_mass(lc)
            frag_mass = max(0.001, area / am)
            dv_mag = self.sample_delta_v(am, event_type=event_type, dv_scale=dv_scale)

            # Uniform random direction on unit sphere
            phi = self.rng.uniform(0, 2 * math.pi)
            costheta = self.rng.uniform(-1, 1)
            sintheta = math.sqrt(max(0.0, 1 - costheta ** 2))
            dir_r = sintheta * math.cos(phi)
            dir_i = sintheta * math.sin(phi)
            dir_c = costheta

            # Delta-v in ECI frame
            dv_eci = dv_mag * (dir_r * r_unit + dir_i * i_unit + dir_c * c_unit)
            v_frag_eci = parent_v_eci_kms + dv_eci

            fragments.append(Fragment(
                id=i + 1,
                char_length_m=round(lc, 4),
                area_m2=round(area, 6),
                mass_kg=round(frag_mass, 4),
                area_to_mass=round(am, 4),
                delta_v_mag_kms=round(dv_mag, 5),
                delta_v_vector_kms=[float(dv_eci[0]), float(dv_eci[1]), float(dv_eci[2])],
                pos_eci_km=[float(parent_r_eci_km[0]), float(parent_r_eci_km[1]), float(parent_r_eci_km[2])],
                vel_eci_kms=[float(v_frag_eci[0]), float(v_frag_eci[1]), float(v_frag_eci[2])]
            ))

        return fragments

class StandinBreakupModel(BreakupModel):
    """
    Simplified isotropic delta-v stand-in model for testing or unconstrained events.
    """
    def __init__(self, mean_dv_kms: float = 0.15, sigma_dv_kms: float = 0.05, seed: int = 42):
        self.mean_dv = mean_dv_kms
        self.sigma_dv = sigma_dv_kms
        self.rng = np.random.default_rng(seed)

    def simulate(
        self,
        parent_r_eci_km: np.ndarray,
        parent_v_eci_kms: np.ndarray,
        mass_kg: float,
        num_fragments: int,
        event_type: BreakupType = BreakupType.EXPLOSION
    ) -> List[Fragment]:
        fragments = []
        for i in range(num_fragments):
            dv_mag = float(np.clip(self.rng.normal(self.mean_dv, self.sigma_dv), 0.01, 1.0))
            # Random direction
            vec = self.rng.normal(size=3)
            unit_vec = vec / np.linalg.norm(vec)
            dv_eci = dv_mag * unit_vec
            v_frag = parent_v_eci_kms + dv_eci

            lc = 0.1 + self.rng.exponential(0.1)
            area = 0.55 * (lc ** 2)
            am = 0.05 + self.rng.exponential(0.05)
            frag_mass = area / am

            fragments.append(Fragment(
                id=i + 1,
                char_length_m=round(lc, 4),
                area_m2=round(area, 6),
                mass_kg=round(frag_mass, 4),
                area_to_mass=round(am, 4),
                delta_v_mag_kms=round(dv_mag, 5),
                delta_v_vector_kms=[float(dv_eci[0]), float(dv_eci[1]), float(dv_eci[2])],
                pos_eci_km=[float(parent_r_eci_km[0]), float(parent_r_eci_km[1]), float(parent_r_eci_km[2])],
                vel_eci_kms=[float(v_frag[0]), float(v_frag[1]), float(v_frag[2])]
            ))
        return fragments


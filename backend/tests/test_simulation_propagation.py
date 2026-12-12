import numpy as np
from datetime import datetime, timezone
from sgp4.api import Satrec
from app.models.breakup import NASABreakupModel, StandinBreakupModel
from app.models.sgp4_converter import cartesian_to_keplerian, create_fragment_satrec, propagate_satrec, R_EARTH_KM

def test_nasa_breakup_model():
    model = NASABreakupModel(min_char_length_m=0.05, seed=123)
    # LEO parent state vector (approx 500 km circular orbit)
    r_parent = np.array([6878.0, 0.0, 0.0])  # radius = 6878 km (500 km altitude)
    v_parent = np.array([0.0, 7.61, 0.0])    # circular orbital speed ~7.61 km/s

    fragments = model.simulate(
        parent_r_eci_km=r_parent,
        parent_v_eci_kms=v_parent,
        mass_kg=1500.0,
        num_fragments=50
    )

    assert len(fragments) == 50
    for frag in fragments:
        assert frag.char_length_m >= 0.05
        assert frag.area_to_mass > 0
        assert 0.005 <= frag.delta_v_mag_kms <= 3.5
        assert len(frag.pos_eci_km) == 3
        assert len(frag.vel_eci_kms) == 3

def test_cartesian_to_keplerian_circular():
    r_vec = np.array([6878.137, 0.0, 0.0])
    v_vec = np.array([0.0, 7.6126, 0.0])

    kep = cartesian_to_keplerian(r_vec, v_vec)
    assert kep is not None
    assert abs(kep["a_km"] - 6878.0) < 50.0
    assert kep["e"] < 0.05  # Near circular
    assert abs(kep["perigee_altitude_km"] - 500.0) < 50.0
    assert 14.0 < kep["mean_motion_rev_day"] < 16.0

def test_sgp4_propagation_known_orbit():
    # Cosmos 1408 parent TLE
    line1 = "1 13552U 82092A   21319.26189950  .00000411  00000-0  18239-4 0  9997"
    line2 = "2 13552  82.5694 191.1398 0039757 325.7516  34.1953 15.30825310168393"

    satrec = Satrec.twoline2rv(line1, line2)
    # Propagate 0 minutes
    success0, pos0 = propagate_satrec(satrec, 0.0)
    assert success0 is True
    assert pos0 is not None
    r0 = np.linalg.norm(pos0)
    alt0 = r0 - R_EARTH_KM
    assert 450.0 < alt0 < 520.0  # Cosmos 1408 LEO altitude range

    # Propagate 90 minutes (approx 1 full orbit)
    success90, pos90 = propagate_satrec(satrec, 94.0)
    assert success90 is True
    assert pos90 is not None
    r90 = np.linalg.norm(pos90)
    alt90 = r90 - R_EARTH_KM
    assert 450.0 < alt90 < 520.0

def test_create_fragment_satrec_and_propagate():
    r_vec = np.array([6878.137, 0.0, 0.0])
    v_vec = np.array([0.0, 7.6126, 0.0])
    kep = cartesian_to_keplerian(r_vec, v_vec)
    assert kep is not None

    satrec = create_fragment_satrec(
        keplerian=kep,
        satnum=99001,
        bstar=0.0001,
        epoch=datetime(2021, 11, 15, 2, 50, 0, tzinfo=timezone.utc)
    )

    success, pos = propagate_satrec(satrec, 30.0)
    assert success is True
    assert pos is not None
    assert len(pos) == 3


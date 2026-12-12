# Technical Decisions & Astrodynamics Architecture: Orbital Debris Breakup Risk Monitor

This document records the architectural and scientific choices for the **Orbital Debris Breakup Risk Monitor**, detailing the physical models, mathematical approximations, and software contracts.

---

## 1. Breakup Model Choice & Implementation Contract

### Problem
When a parent space object experiences a catastrophic breakup (kinetic ASAT, hypervelocity collision, or explosive passivation failure), mass is distributed into fragments with velocity impulses ($\Delta\mathbf{v}$). The model must determine fragment count, size distribution, area-to-mass ratio ($A/M$), and velocity distribution.

### Decision
1. **Interface Abstraction (`backend/app/models/breakup.py`)**:
   Every breakup generator implements a unified interface:
   ```python
   class BreakupModel(ABC):
       @abstractmethod
       def simulate(
           self,
           parent_state: StateVector,
           event_type: BreakupType,
           mass_kg: float,
           num_fragments: int,
           min_characteristic_length_m: float = 0.05
       ) -> List[FragmentState]:
           ...
   ```
2. **NASA Standard Breakup Model (NASA SBM 2001 revision)**:
   - Fragment size distribution follows power-law cumulative count:
     $$N(L_c) = 0.1 M^{0.75} L_c^{-1.71}$$
   - Area-to-mass ratio $\log_{10}(A/M)$ is sampled from bimodal normal distributions dependent on $L_c$.
   - Delta-velocity magnitude $\Delta v$ is sampled from a log-normal distribution conditioned on $A/M$:
     $$\log_{10}(\Delta v) \sim \mathcal{N}\left(\mu(A/M), \sigma\right)$$
   - Direction vectors are sampled uniformly isotropically on the unit sphere $S^2$ in the parent local orbital frame (radial, in-track, cross-track).
3. **Stand-in Model Policy**:
   If an event's physical parameters (e.g. explosive yield, impact energy) are unconstrained, the system employs a calibrated isotropic Gaussian $\Delta v$ dispersion stand-in behind the exact same interface. The UI prominently displays a `[STAND-IN MODEL]` badge whenever the stand-in is invoked.

---

## 2. Converting Fragment State Vectors to SGP4 Propagation Elements

### Problem
SGP4 propagates mean Keplerian elements (Brouwer mean elements formatted as Two-Line Elements). The breakup model produces osculating Cartesian position and velocity vectors $(\mathbf{r}, \mathbf{v}_{parent} + \Delta\mathbf{v})$ at the breakup epoch $t_0$.

### Decision & Approximations
1. **Osculating Keplerian Calculation**:
   Given $\mathbf{r}$ and $\mathbf{v}_{frag}$ in ECI (Earth-Centered Inertial, J2000 / TEME):
   - Angular momentum $\mathbf{h} = \mathbf{r} \times \mathbf{v}_{frag}$, node line $\mathbf{n} = \mathbf{k} \times \mathbf{h}$.
   - Eccentricity vector: $\mathbf{e} = \frac{1}{\mu} \left( (v^2 - \frac{\mu}{r})\mathbf{r} - (\mathbf{r} \cdot \mathbf{v})\mathbf{v} \right)$.
   - Semi-major axis: $a = \left(\frac{2}{r} - \frac{v^2}{\mu}\right)^{-1}$.
   - Inclination $i$, RAAN $\Omega$, Argument of Perigee $\omega$, and True Anomaly $\nu$.
   - Mean Anomaly $M$ via Kepler's equation.
2. **Physical Validity Filtering**:
   - Fragments with $e \ge 1.0$ (hyperbolic escape) are flagged and excluded from multi-day orbital screening.
   - Fragments with perigee altitude $r_p = a(1 - e) < R_E + 120\text{ km}$ are marked as immediately de-orbiting / atmospheric burning within half a revolution.
3. **SGP4 Mean Element Approximation**:
   - For short-to-medium duration screening (1–5 days in LEO), the osculating elements are converted to initial mean elements with first-order $J_2$ secular corrections.
   - Mean motion: $n_0 = \sqrt{\frac{\mu}{a^3}} \cdot \frac{86400}{2\pi}\text{ rev/day}$.
   - Ballistic coefficient $B^*$ is estimated from each fragment's area-to-mass ratio $A/M$:
     $$B^* = \frac{1}{2} \rho_0 C_D \left(\frac{A}{m}\right)$$
     with nominal $C_D = 2.2$ and reference density $\rho_0 = 0.157\text{ kg}/(\text{m}^2 \cdot R_E)$.
4. **Limits & Caveats**:
   - Third-body lunar/solar perturbations are secondary over 5-day LEO timelines compared to $J_2$ nodal regression.
   - Atmospheric density variations (solar flux fluctuations) affect drag uncertainty; this is clearly documented in the UI's methodology modal.

---

## 3. Vectorized Screening & Ranking Architecture

### Spatial Partitioning (`cKDTree`)
- Propagation is executed across a synchronized time grid:
  $$t_k = t_0 + k \cdot \Delta t, \quad k \in [0, K], \quad \Delta t = 60\text{ s}$$
- At each time step $t_k$, active satellite Cartesian coordinates are indexed into `scipy.spatial.cKDTree`.
- Fragment coordinates are queried against the KD-Tree with screening radius $R_{screen} = 100\text{ km}$.
- Time complexity drops from naive $O(N_{sat} \times N_{frag} \times K)$ to $O(K \cdot N_{frag} \log N_{sat})$.

### Transparent Ranking Formula
$$\text{Risk Score} = 100 \cdot \left( w_d \cdot \exp\left(-\frac{d_{min}}{d_0}\right) + w_n \cdot \frac{\log_{10}(1 + N_{enc})}{\log_{10}(1 + N_{max})} \right)$$
- $d_{min}$: Minimum distance observed across all time steps and fragments.
- $N_{enc}$: Cumulative count of fragment encounters within $R_{screen}$.
- Calibration defaults: $d_0 = 25\text{ km}$, $w_d = 0.7$, $w_n = 0.3$.
- Satellites are sorted descending by Risk Score.

---

## 4. Baseline Rule for Validation Comparison
- **Baseline Definition**: Flag all active satellites that pass within $X\text{ km}$ ($X = 25\text{ km}$ default, configurable) of any fragment at any point in the time window.
- **Evaluation Metric**: Compare the baseline binary classification against the continuous multi-factor risk score.
- The UI displays both metrics side-by-side.

---

## 5. Plain-Language Operational Brief Specification
- Template-driven synthesizer:
  ```text
  TARGET SATELLITE: {satellite_name} ({norad_id})
  ORBITAL REGIME: {orbit_regime} ({altitude_km} km, {inclination}°)
  CONJUNCTION WINDOW: {tca_timestamp} (T + {hours_since_breakup:.1f}h)
  MINIMUM MISS DISTANCE: {min_distance_km:.2f} km
  FRAGMENT CLOUD ENCOUNTERS: {encounter_count} fragments within 100 km threshold
  OVERALL RISK LEVEL: {risk_tier} (Score: {risk_score:.1f}/100)
  BASELINE STATUS: {baseline_status} (Threshold: {baseline_distance_km} km)
  OPERATIONAL RECOMMENDATION: {recommended_posture}
  CAVEAT: Illustrative screening based on SGP4 propagation. Not for operational maneuvering.
  ```
- Guaranteed zero hallucination.


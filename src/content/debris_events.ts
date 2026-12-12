/**
 * Debris test events for the Hero carousel & 3D globe visualization.
 * All numbers and parameters are clearly labeled as illustrative representations.
 */

export interface DebrisEvent {
  id: string;
  index: string;
  name: string;
  year: string;
  catalogId: string;
  tag: string;
  altitudeKm: string;
  inclination: string;
  simulatedFragments: number;
  initialLat: number;
  initialLon: number;
  description: string;
  illustrativeSummary: string;
}

export const debrisEvents: DebrisEvent[] = [
  {
    id: "cosmos-1408",
    index: "01",
    name: "Cosmos 1408",
    year: "2021",
    catalogId: "NORAD 13552",
    tag: "ASAT BREAKUP TEST",
    altitudeKm: "485 km",
    inclination: "82.6°",
    simulatedFragments: 1500,
    initialLat: 64.5,
    initialLon: 40.5,
    description: "Russian electronic intelligence satellite destroyed in an anti-satellite weapon test in November 2021, generating a widespread orbital debris cloud in Low Earth Orbit.",
    illustrativeSummary: "Illustrative simulation showing fragment dispersion across intersecting LEO operational planes."
  },
  {
    id: "fengyun-1c",
    index: "02",
    name: "Fengyun 1C",
    year: "2007",
    catalogId: "NORAD 25730",
    tag: "HYPERVELOCITY IMPACT",
    altitudeKm: "865 km",
    inclination: "98.6°",
    simulatedFragments: 2200,
    initialLat: 28.2,
    initialLon: 102.0,
    description: "Chinese polar-orbiting meteorological satellite destroyed in a kinetic anti-satellite test in January 2007 at high LEO altitude, persisting for decades across Sun-synchronous orbits.",
    illustrativeSummary: "Illustrative simulation demonstrating extensive longitudinal drift and nodal regression."
  }
];


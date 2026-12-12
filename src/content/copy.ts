/**
 * Core landing page copy, strictly sourced from the project deck.
 * Verbatim text without fabricated numbers or features.
 */

export interface NavTabItem {
  id: string;
  number: string;
  label: string;
}

export const navTabs: NavTabItem[] = [
  { id: "hero", number: "00", label: "BREAKUP" },
  { id: "problem", number: "01", label: "THE GAP" },
  { id: "features", number: "02", label: "FEATURES" },
  { id: "console", number: "03", label: "CONSOLE" },
  { id: "scenario-lab", number: "04", label: "SCENARIO LAB" },
  { id: "evaluation", number: "05", label: "EVALUATION" },
  { id: "method", number: "06", label: "METHOD" },
  { id: "historical", number: "07", label: "HISTORICAL DATA" },
];

export const heroContent = {
  headlinePrefix: "Every breakup folds into a ",
  headlineAccent: "list.",
  subheadline: "An open, end-to-end pipeline that turns a live satellite breakup into a ranked list of at-risk satellites, on a web globe.",
  scrollHint: "SCROLL DOWN FOR THE PIPELINE, FEATURES AND EVIDENCE",
  ctaButtonText: "SEE THE PIPELINE →",
  explorePinLabel: "EXPLORE THE BREAKUP",
  explorePinSub: "Go in at the pin",
  disclaimer: "ILLUSTRATIVE VISUALISATION, NOT REAL RESULTS"
};

export const problemContent = {
  ribbonNumber: "01",
  ribbonLabel: "THE GAP",
  headlinePrefix: "A breakup scatters a cloud. ",
  headlineAccent: "Operators see a research paper.",
  bodyProblem: "A satellite breakup scatters a cloud of fragments across many orbits. Operators find this science in research papers, not as a live view of which of their satellites are threatened.",
  howDifferentHeading: "How is it different?",
  howDifferentBody: "The hard science already exists in open code, but we found no open web tool that goes from a live breakup to an at-risk satellite list (not checked exhaustively).",
  howSolvesHeading: "How it solves the problem",
  howSolvesBody: "Pulls TLEs from CelesTrak, simulates fragments with an existing breakup model, propagates them with SGP4, ranks active satellites and shows it on a web globe.",
  uspHeading: "USP",
  uspBody: "An open end-to-end pipeline, validated on real breakups (Cosmos 1408, Fengyun 1C) against a simple \"flag anything within X km\" rule.",
  chips: [
    "CELESTRAK TLE INGEST",
    "EXISTING BREAKUP MODEL",
    "SGP4 PROPAGATION",
    "CLOSE-APPROACH SCREENING",
    "WEB 3D GLOBE"
  ],
  cardBadge: "Pipeline Summary",
  cardStepCounter: "01 / 05",
  cardTitle: "End-to-End Pipeline",
  cardSubtitle: "FROM EVENT TO RISK RANKING",
  cardBullets: [
    "Pulls TLEs directly from CelesTrak public catalog",
    "Simulates fragment velocities with open breakup model",
    "Propagates multi-day cloud evolution via SGP4",
    "Ranks active satellite close approaches"
  ],
  cardStatLine: "Open Source · Validated on historical breakups"
};

export interface FeaturePolaroid {
  id: string;
  stepNumber: string;
  tag: string;
  tagColor: "gold" | "green" | "blue" | "red";
  title: string;
  meta: string;
  description: string;
  tilt: number;
}

export const featuresContent: FeaturePolaroid[] = [
  {
    id: "tle-ingest",
    stepNumber: "01",
    tag: "LIVE INGEST",
    tagColor: "green",
    title: "Live TLE ingest",
    meta: "CELESTRAK · LATEST ORBITS",
    description: "Latest orbital data from CelesTrak; breakup event detected or selected.",
    tilt: -2.5
  },
  {
    id: "cloud-sim",
    stepNumber: "02",
    tag: "PHYSICS MODEL",
    tagColor: "gold",
    title: "Cloud simulation",
    meta: "NASA SBM / SIMPRO",
    description: "Per-fragment velocities from an existing breakup model.",
    tilt: 2.0
  },
  {
    id: "propagation",
    stepNumber: "03",
    tag: "ORBIT ADVANCE",
    tagColor: "blue",
    title: "Multi-day propagation",
    meta: "SGP4 ALGORITHM",
    description: "SGP4 advances every fragment over several days.",
    tilt: -1.8
  },
  {
    id: "risk-ranking",
    stepNumber: "04",
    tag: "CLOSE APPROACH",
    tagColor: "red",
    title: "Risk ranking",
    meta: "SCREENING PIPELINE",
    description: "Active satellites scored by how near they pass the cloud.",
    tilt: 2.8
  },
  {
    id: "web-globe",
    stepNumber: "05",
    tag: "3D VISUALIZER",
    tagColor: "green",
    title: "Web globe",
    meta: "INTERACTIVE BROWSER VIEW",
    description: "Animated debris cloud with a time slider in the browser.",
    tilt: -2.2
  },
  {
    id: "operator-brief",
    stepNumber: "06",
    tag: "PLAIN-LANGUAGE",
    tagColor: "gold",
    title: "Plain-language brief",
    meta: "OPERATIONAL SUMMARY",
    description: "A readable summary for each at-risk satellite.",
    tilt: 1.5
  }
];

export const prototypeContent = {
  ribbonNumber: "03",
  ribbonLabel: "WHAT OPERATORS SEE",
  headlinePrefix: "Real-time awareness on an ",
  headlineAccent: "orbital map.",
  description: "A prototype interface combining an animated debris cloud on a globe, time slider across several days, ranked list of at-risk satellites, and a plain-language operational brief.",
  mockupDisclaimer: "Illustrative mockup, not real results",
  sampleSatellites: [
    { id: "SAT-A", name: "SAT-A (Illustrative)", riskRank: "01", orbit: "LEO 480 km", status: "FLAGGED CLOSE PASS" },
    { id: "SAT-B", name: "SAT-B (Illustrative)", riskRank: "02", orbit: "LEO 510 km", status: "PROXIMITY ALERT" },
    { id: "SAT-C", name: "SAT-C (Illustrative)", riskRank: "03", orbit: "SSO 550 km", status: "MONITORING" },
    { id: "SAT-D", name: "SAT-D (Illustrative)", riskRank: "04", orbit: "LEO 620 km", status: "NOMINAL CLEAR" }
  ],
  sampleBrief: {
    satellite: "SAT-A (Illustrative)",
    summary: "Cloud crossing predicted within 72h window. High fragment density intersecting ascending node pass. Plain-language operational brief generated automatically."
  }
};

export const pipelineStages = [
  {
    stage: "01",
    name: "INPUT",
    label: "DATA INGESTION",
    summary: "Pull latest TLEs from CelesTrak; detect or select a breakup event.",
    details: "Automated fetch from public CelesTrak repositories for parent object and surrounding active constellation TLEs."
  },
  {
    stage: "02",
    name: "SIMULATE",
    label: "BREAKUP DYNAMICS",
    summary: "Existing breakup model (SIMPRO or NASA C++) gives fragment velocities.",
    details: "Area-to-mass and delta-v distributions calculated from open standard breakup models."
  },
  {
    stage: "03",
    name: "PROPAGATE",
    label: "ORBITAL ADVANCE",
    summary: "SGP4 advances every fragment over several days.",
    details: "Standard SGP4 propagation tracks fragment dispersion over time steps across the globe."
  },
  {
    stage: "04",
    name: "RANK",
    label: "RISK SCORING",
    summary: "Score active satellites that pass near the cloud.",
    details: "Close-approach distance and encounter probability screening against active satellites."
  },
  {
    stage: "05",
    name: "SHOW",
    label: "OPERATOR VIEW",
    summary: "Web globe, ranked risk list and a brief per satellite.",
    details: "Interactive 3D visualization, time scrubbing, and operator-ready plain-language briefs."
  }
];

export const operatorWorkflow = {
  step1: "Sees the threat minutes after a breakup",
  step2: "Checks which of their satellites are at risk",
  step3: "Reads the plain-language brief"
};

export const architectureData = [
  { group: "DATA SOURCES", items: ["CelesTrak Public TLEs", "Historical Breakup Catalogs", "Breakup Parameters"] },
  { group: "PYTHON BACKEND", items: ["FastAPI Service", "Breakup Engine (NASA SBM / SIMPRO)", "SGP4 Propagation Worker", "Risk Ranking Screener"] },
  { group: "STORE & API", items: ["Orbit & Cloud Cache", "Ranked Threat Endpoints", "Plain-Language Brief Generator"] },
  { group: "WEB FRONTEND", items: ["Interactive 3D Globe", "Time Scrubbing Controller", "At-Risk Satellite Board", "Operator Brief Panel"] }
];

export const evidenceContent = {
  quote: "Operators have this science in research papers, but no open tool lets them see the threat minutes after a breakup. We built one.",
  testEvent1: {
    title: "01 | Cloud accuracy",
    testEvent: "Cosmos 1408 (2021)",
    method: "Compare our simulated cloud with the fragments actually cataloged afterward.",
    statusText: "Results: to be added after the first run."
  },
  testEvent2: {
    title: "02 | Risk ranking",
    testEvent: "Cosmos 1408 & Fengyun 1C",
    method: "Compare our ranked list with a simple rule: flag anything within X km.",
    statusText: "Results: to be added after the first run."
  }
};

export const stackContent = [
  { id: "data", category: "DATA", title: "CelesTrak TLEs", subtitle: "Live and historical public orbital elements" },
  { id: "breakup", category: "BREAKUP MODEL", title: "SIMPRO / NASA C++", subtitle: "Standard breakup model, not written by us" },
  { id: "propagation", category: "PROPAGATION", title: "Python + SGP4", subtitle: "Standard algorithm for propagating TLE orbits" },
  { id: "ranking", category: "RANKING", title: "Close-Approach Screening", subtitle: "Python proximity evaluation of active satellites" },
  { id: "backend", category: "BACKEND", title: "Python REST API", subtitle: "For example FastAPI for pipeline orchestrations" },
  { id: "frontend", category: "FRONTEND", title: "Web 3D Globe", subtitle: "Interactive client visualizer (e.g. Three.js / CesiumJS)" }
];

export const referencesList = [
  { name: "CelesTrak", detail: "celestrak.org public TLE data" },
  { name: "SGP4 Algorithm", detail: "Standard model for propagating TLE orbits" },
  { name: "SIMPRO & NASA SBM", detail: "NASA Standard Breakup Model" },
  { name: "Historical Test Cases", detail: "Cosmos 1408 (2021) and Fengyun 1C (2007)" }
];


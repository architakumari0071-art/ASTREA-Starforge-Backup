export interface FAQItem {
  id: string;
  number: string;
  question: string;
  answer: string;
}

export const faqList: FAQItem[] = [
  {
    id: "faq-01",
    number: "01",
    question: "Where does the data come from?",
    answer: "Public orbital two-line element sets (TLEs) from CelesTrak (celestrak.org), covering both live operational constellations and historical cataloged objects."
  },
  {
    id: "faq-02",
    number: "02",
    question: "Which breakup model do you use?",
    answer: "An existing open-source breakup model (SIMPRO or the NASA C++ Standard Breakup Model). The physics model is open science and not written from scratch by us."
  },
  {
    id: "faq-03",
    number: "03",
    question: "How are fragments moved forward in time?",
    answer: "The Python implementation of the standard SGP4 algorithm advances every simulated fragment along its Keplerian orbital elements over multiple days."
  },
  {
    id: "faq-04",
    number: "04",
    question: "How is risk ranked?",
    answer: "Python screening evaluates close approaches between active operational satellites and the evolving debris cloud, scoring candidates by encounter proximity."
  },
  {
    id: "faq-05",
    number: "05",
    question: "How will you prove it works?",
    answer: "Through two historical validation test cases (Cosmos 1408 and Fengyun 1C): comparing simulated clouds with actual cataloged fragments, and evaluating ranked risk lists against a baseline 'flag anything within X km' rule. Results will be added after the initial test runs."
  },
  {
    id: "faq-06",
    number: "06",
    question: "Is this real data on the page?",
    answer: "No. The visual scenes, 3D orbits, numbers, and sample tables on this page are strictly illustrative mockups designed to demonstrate the pipeline architecture and operator interface."
  },
  {
    id: "faq-07",
    number: "07",
    question: "What is open and what is built by us?",
    answer: "CelesTrak TLE data, the breakup models (SIMPRO/NASA), and SGP4 are open third-party scientific foundations. We build the end-to-end automated orchestration pipeline: automated ingest, propagation screening, risk ranking algorithms, REST API, web 3D visualizer, and plain-language operator summaries."
  }
];


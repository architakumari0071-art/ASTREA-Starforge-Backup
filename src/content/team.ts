/**
 * Team and project configuration placeholders.
 * Edit these values as needed for your specific team and hackathon / submission details.
 */
export interface TeamConfig {
  teamName: string;
  teamLeader: string;
  track: string;
  problemStatementCode: string;
  projectTitle: string;
  repositoryUrl?: string;
  contactEmail?: string;
}

export const teamConfig: TeamConfig = {
  teamName: "[EDITABLE: TEAM NAME HERE]",
  teamLeader: "[EDITABLE: TEAM LEADER HERE]",
  track: "[EDITABLE: TRACK NAME HERE]",
  problemStatementCode: "[EDITABLE: PROBLEM STATEMENT CODE HERE]",
  projectTitle: "Orbital Debris Breakup Risk Tool",
  repositoryUrl: "https://github.com/example/orbital-debris-risk",
  contactEmail: "contact@example.org"
};


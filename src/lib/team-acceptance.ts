// Approval requires acceptance from all five distinct current roster members.
export const REQUIRED_TEAM_ACCEPTANCES = 5;

type Roster = {
  id: string;
  createdAt: number;
  rosterRevision?: string | undefined;
  members: readonly { email: string; offerId: string }[];
};

export function teamRosterKey(team: Roster): string {
  const members = team.members
    .map(({ email, offerId }) => JSON.stringify([email.trim().toLowerCase(), offerId.trim()]))
    .sort();
  return JSON.stringify([team.id, team.createdAt, team.rosterRevision ?? "", members]);
}

export function nextRosterRevision(previous: Roster | null, next: Roster): string | undefined {
  if (previous && teamRosterKey(previous) === teamRosterKey({ ...next, rosterRevision: previous.rosterRevision })) {
    return previous.rosterRevision;
  }
  return crypto.randomUUID();
}

export type TeamAcceptance = {
  rosterKey: string;
  count: number;
  approved: boolean;
  accepted?: boolean;
};

export function summarizeTeamAcceptance(team: Roster, votes: readonly string[], caller?: string): TeamAcceptance {
  const emails = team.members.map(({ email }) => email.trim().toLowerCase());
  const distinct = new Set(emails.filter(Boolean));
  const matchingVotes = new Set(votes.filter((email) => distinct.has(email)));
  return {
    rosterKey: teamRosterKey(team),
    count: matchingVotes.size,
    approved: emails.length === REQUIRED_TEAM_ACCEPTANCES &&
      distinct.size === REQUIRED_TEAM_ACCEPTANCES && matchingVotes.size === REQUIRED_TEAM_ACCEPTANCES,
    ...(caller ? { accepted: matchingVotes.has(caller) } : {}),
  };
}

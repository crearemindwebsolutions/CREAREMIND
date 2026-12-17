import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AdminInternTeamsView } from "../components/admin/AdminInternTeamsView";
import { teamRosterKey } from "../lib/team-acceptance";
import type { InternTeam } from "../lib/intern-teams";

const api = vi.hoisted(() => ({ requestAdminTeamAcceptance: vi.fn() }));
vi.mock("../lib/team-acceptance-client", () => api);
vi.mock("../lib/intern-cloud", () => ({ fetchInternWorkspaceSnapshot: async () => ({ tasks: [] }) }));
afterEach(() => {
  cleanup();
  api.requestAdminTeamAcceptance.mockReset();
});

it("shows approval beside the team name after the fifth acceptance, and never for a stale roster", async () => {
  const team: InternTeam = {
    id: "TEAM-14", name: "Team 14", createdAt: 1, updatedAt: 2,
    members: Array.from({ length: 5 }, (_, i) => ({
      email: `intern${i}@example.invalid`, offerId: `OFR-${i}`, name: `Intern ${i}`,
      roleTitle: "Engineering Intern", domain: "Frontend",
    })),
  };
  const response = (count: number) => ({
    teams: { [team.id]: { rosterKey: teamRosterKey(team), count, approved: count === 5 } },
  });
  api.requestAdminTeamAcceptance.mockResolvedValueOnce(response(4)).mockResolvedValue(response(5));
  const onTeamsChange = vi.fn();
  const view = render(<AdminInternTeamsView teams={[team]} offerLetters={[]} onTeamsChange={onTeamsChange} />);
  expect(await screen.findByText("4/5 accepted")).toBeTruthy();
  expect(screen.queryByText("Approved", { exact: true })).toBeNull();
  fireEvent.focus(window);
  const approved = await screen.findByText("Approved", { exact: true });
  expect(approved.parentElement?.querySelector("h3")?.textContent).toBe("Team 14");

  const changed = { ...team, rosterRevision: "new-roster" };
  view.rerender(<AdminInternTeamsView teams={[changed]} offerLetters={[]} onTeamsChange={onTeamsChange} />);
  expect(screen.queryByText("Approved", { exact: true })).toBeNull();
});

it("finds the right team by pasted ID or numeric PDF filename stem", () => {
  const makeTeam = (id: string, projectTitle: string): InternTeam => ({
    id, projectTitle, name: "Team 31", createdAt: 1, updatedAt: 2, members: [],
  });
  api.requestAdminTeamAcceptance.mockResolvedValue({ teams: {} });
  render(
    <AdminInternTeamsView
      teams={[makeTeam("TEAM-62799", "Social Media Assistant"), makeTeam("TEAM-23296", "Other Project")]}
      offerLetters={[]}
      onTeamsChange={vi.fn()}
    />,
  );
  const search = screen.getByPlaceholderText(/Search by team ID/);
  for (const query of ["TEAM-62799", "62799", "  team-62799  ", "Social Media"]) {
    fireEvent.change(search, { target: { value: query } });
    expect(screen.getByText("TEAM-62799")).toBeTruthy();
    expect(screen.queryByText("TEAM-23296")).toBeNull();
  }
  fireEvent.change(search, { target: { value: "23296" } });
  expect(screen.queryByText("TEAM-62799")).toBeNull();
  expect(screen.getByText("TEAM-23296")).toBeTruthy();
  fireEvent.change(search, { target: { value: "Team 31" } });
  expect(screen.getAllByRole("heading", { name: "Team 31" })).toHaveLength(2);
});

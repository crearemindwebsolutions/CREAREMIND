import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { InternTeam } from "@/lib/intern-teams";
import type { InternProject } from "@/lib/intern-data";
import { InternProjectsView } from "@/components/intern/InternProjectsView";
import server from "../server";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  getSession: vi.fn(),
  authListener: vi.fn(),
  unsubscribe: vi.fn(),
}));
vi.mock("../lib/server-gcp-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/server-gcp-db")>()),
  getCloudSqlPool: () => ({ query: mocks.query }),
}));
vi.mock("../lib/server-email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/server-email")>()),
  verifySessionUser: async (request: Request) => {
    const email = request.headers.get("authorization")?.replace(/^Bearer /, "");
    return email ? { user: { email } } : { status: 401 };
  },
  verifyAdminRequest: async (request: Request) =>
    request.headers.get("authorization") === "Bearer admin@example.test"
      ? { authorized: true, email: "admin@example.test" }
      : { status: 403, authorized: false },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: mocks.authListener,
    },
  },
}));

const owner = "member@example.test";
const team = (id: string, email: string, title?: string): InternTeam => ({
  id,
  name: "Team " + id,
  ...(title !== undefined ? { projectTitle: title } : {}),
  members: [
    { email, offerId: "offer-" + id, name: "Member", roleTitle: "Intern", domain: "Frontend" },
  ],
  notes: "Private roster note",
  createdAt: 1,
  updatedAt: 1,
});
const assignedTeam = team(
  "TEAM-50313",
  owner.toUpperCase(),
  "CM-PROJ-014 | Hotel Booking Platform",
);
const row = (value: unknown) => ({ url: JSON.stringify(value) });
const card = {
  teamId: assignedTeam.id,
  teamName: assignedTeam.name,
  projectTitle: assignedTeam.projectTitle!,
};
const workspace: InternProject = {
  id: "PRJ-1",
  name: "Genuine workspace",
  description: "Actual workspace description",
  mentor: "",
  progress: 45,
  deadline: "27 Dec",
  status: "In Progress",
  teamMembers: [],
  milestones: [{ title: "Actual milestone", completed: false, dueDate: "26 Dec" }],
  resources: [{ name: "Actual docs", url: "https://example.test/docs", type: "API Docs" }],
};
const request = (email?: string, targetEmail?: string) =>
  new Request("https://www.crearemind.in/api/intern-team-projects", {
    method: targetEmail ? "POST" : "GET",
    headers: email ? { authorization: "Bearer " + email } : {},
    ...(targetEmail ? { body: JSON.stringify({ targetEmail }) } : {}),
  });

beforeEach(() => {
  mocks.query.mockReset().mockResolvedValue({
    rows: [
      row(assignedTeam),
      row({ ...assignedTeam, projectTitle: "Old title" }),
      row(team("TEAM-888", "other@example.test", "Other team secret")),
      row(team("TEAM-456", owner)), // assigned team but no project
      row({ id: "TEAM-999", isDeleted: true }),
      row(team("TEAM-999", owner, "Deleted project")),
    ],
  });
  mocks.getSession
    .mockReset()
    .mockResolvedValue({ data: { session: { access_token: owner, user: { email: owner } } } });
  mocks.authListener
    .mockReset()
    .mockReturnValue({ data: { subscription: { unsubscribe: mocks.unsubscribe } } });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("server entry /api/intern-team-projects", () => {
  it("returns only current project title and team identity for its member", async () => {
    const response = await server.fetch(request(owner), undefined, undefined);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual({ teamProjects: [card] });
    expect(mocks.query).toHaveBeenCalledTimes(1);
    expect(mocks.query.mock.calls[0]![0]).toMatch(/^SELECT/);
  });
  it("requires a session and prevents regular interns previewing another intern", async () => {
    expect((await server.fetch(request(), undefined, undefined)).status).toBe(401);
    expect(
      (await server.fetch(request(owner, "other@example.test"), undefined, undefined)).status,
    ).toBe(403);
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it("allows an authenticated admin to preview the target, without returning roster details", async () => {
    const response = await server.fetch(request("admin@example.test", owner), undefined, undefined);
    expect(await response.json()).toEqual({ teamProjects: [card] });
  });
  it("matches the latest roster; an old roster must not grant access after removal", async () => {
    mocks.query.mockResolvedValue({
      rows: [row(team(assignedTeam.id, "new@example.test", "Updated")), row(assignedTeam)],
    });
    const response = await server.fetch(request(owner), undefined, undefined);
    expect(await response.json()).toEqual({ teamProjects: [] });
  });
});

describe("Projects tab", () => {
  it("shows the team project when there is no workspace, without invented progress or deadline", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ teamProjects: [card] })));
    vi.stubGlobal("fetch", fetcher);
    const goToTeam = vi.fn();
    render(<InternProjectsView projects={[]} accountEmail={owner} onGoToTeam={goToTeam} />);
    expect(screen.queryByText("No Projects Assigned Yet")).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: card.projectTitle })).toBeVisible();
    expect(screen.getByText(assignedTeam.id)).toBeVisible();
    expect(screen.getByText("1 Team Project Assigned")).toBeVisible();
    expect(screen.queryByText("Production Completion")).not.toBeInTheDocument();
    expect(screen.queryByText("TARGET LAUNCH")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View My Team" }));
    expect(goToTeam).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith(
      "/api/intern-team-projects",
      expect.objectContaining({
        method: "GET",
        headers: { Authorization: "Bearer " + owner },
        cache: "no-store",
      }),
    );
  });
  it("preserves real workspace details and removes stale workspace selection", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ teamProjects: [card] }))),
    );
    const props = { accountEmail: owner, onGoToTeam: vi.fn() };
    const view = render(<InternProjectsView {...props} projects={[workspace]} />);
    expect(await screen.findByRole("heading", { name: card.projectTitle })).toBeVisible();
    expect(screen.getByText("Actual milestone")).toBeVisible();
    expect(screen.getByText("Actual docs")).toBeVisible();
    expect(screen.getByText("27 Dec")).toBeVisible();
    view.rerender(<InternProjectsView {...props} projects={[]} />);
    expect(screen.queryByText("Actual milestone")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: card.projectTitle })).toBeVisible();
  });
  it("displays no assigned projects only after a successful empty response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ teamProjects: [] }))),
    );
    render(<InternProjectsView projects={[]} accountEmail={owner} onGoToTeam={vi.fn()} />);
    expect(await screen.findByText("No Projects Assigned Yet")).toBeVisible();
  });
  it("gives a retriable error rather than a false empty-project status", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("", { status: 503 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ teamProjects: [card] }))),
    );
    render(<InternProjectsView projects={[]} accountEmail={owner} onGoToTeam={vi.fn()} />);
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.queryByText("No Projects Assigned Yet")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: card.projectTitle })).toBeVisible();
  });
  it("does not leak assignments across account changes; admin preview uses POST", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ teamProjects: [card] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ teamProjects: [] })));
    vi.stubGlobal("fetch", fetcher);
    const view = render(
      <InternProjectsView projects={[]} accountEmail={owner} onGoToTeam={vi.fn()} />,
    );
    expect(await screen.findByRole("heading", { name: card.projectTitle })).toBeVisible();
    view.rerender(
      <InternProjectsView
        projects={[]}
        accountEmail="other@example.test"
        readOnlyPreview
        onGoToTeam={vi.fn()}
      />,
    );
    expect(screen.queryByRole("heading", { name: card.projectTitle })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("No Projects Assigned Yet")).toBeVisible());
    expect(fetcher).toHaveBeenLastCalledWith(
      "/api/intern-team-projects",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ targetEmail: "other@example.test" }),
      }),
    );
  });
  it("keeps the administrator sandbox at zero data", () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(
      <InternProjectsView
        projects={[]}
        accountEmail={owner}
        showTeamProjects={false}
        onGoToTeam={vi.fn()}
      />,
    );
    expect(screen.getByText("No Projects Assigned Yet")).toBeVisible();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("project PDF download permissions", () => {
  const briefRequest = (email?: string, teamId = "TEAM-50313", targetEmail?: string) =>
    new Request("https://www.crearemind.in/api/intern-team-project-brief?teamId=" + teamId, {
      method: targetEmail ? "POST" : "GET",
      headers: email ? { authorization: "Bearer " + email } : {},
      ...(targetEmail ? { body: JSON.stringify({ targetEmail }) } : {}),
    });
  it("requires verified current membership and exact project match", async () => {
    expect((await server.fetch(briefRequest(), undefined, undefined)).status).toBe(401);
    expect((await server.fetch(briefRequest("unassigned@example.test"), undefined, undefined)).status).toBe(404);
    expect((await server.fetch(briefRequest(owner, "TEAM-14683"), undefined, undefined)).status).toBe(404);
    expect((await server.fetch(briefRequest(owner, "TEAM-50313", "other@example.test"), undefined, undefined)).status).toBe(403);
    mocks.query.mockResolvedValue({ rows: [row({...assignedTeam, projectTitle: "CM-PROJ-999 | Changed assignment"})] });
    expect((await server.fetch(briefRequest(owner), undefined, undefined)).status).toBe(404);
  });
  it("fails closed with wrong key and returns exact authorized PDF only with configured key", async () => {
    const key = process.env["INTERN_PROJECT_BRIEF_KEY_TEST"];
    expect((await server.fetch(briefRequest(owner), {INTERN_PROJECT_BRIEF_KEY: "wrong"}, undefined)).status).toBe(503);
    if (!key) return;
    const response = await server.fetch(briefRequest(owner), {INTERN_PROJECT_BRIEF_KEY: key}, undefined);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain("50313.pdf");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(Buffer.from(await response.arrayBuffer()).subarray(0,5).toString()).toBe("%PDF-");
    expect((await server.fetch(briefRequest("admin@example.test", "TEAM-50313", owner), {INTERN_PROJECT_BRIEF_KEY: key}, undefined)).status).toBe(200);
  });
  it("shows all matching members even with legacy missing unrelated metadata, without stale roster fallback", async () => {
    const members = ["Frontend", "Backend", "AI/ML", "Data Analysis", "Flutter"].map((domain,i) => ({email: `member${i}@example.test`, domain}));
    mocks.query.mockResolvedValue({rows:[row({...assignedTeam, members, createdAt: undefined})]});
    for (const member of members) {
      const result = await server.fetch(request(member.email), undefined, undefined);
      expect(await result.json()).toEqual({teamProjects:[card]});
    }
    mocks.query.mockResolvedValue({rows:[row({...assignedTeam,members:null}),row(assignedTeam)]});
    expect(await (await server.fetch(request(owner),undefined,undefined)).json()).toEqual({teamProjects:[]});
  });
  it("renders download only on assigned project card and requests it only on click", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({teamProjects:[card]}))).mockResolvedValueOnce(new Response("",{status:404}));
    vi.stubGlobal("fetch",fetcher);
    render(<InternProjectsView projects={[]} accountEmail={owner} onGoToTeam={vi.fn()} />);
    const button = await screen.findByRole("button",{name:"Download Project PDF"});
    expect(fetcher).toHaveBeenCalledTimes(1);
    fireEvent.click(button);
    expect(await screen.findByText("No PDF is available for your current project.")).toBeVisible();
    expect(fetcher).toHaveBeenLastCalledWith("/api/intern-team-project-brief?teamId=TEAM-50313",expect.objectContaining({method:"GET",cache:"no-store",headers:{Authorization:"Bearer "+owner}}));
  });
});

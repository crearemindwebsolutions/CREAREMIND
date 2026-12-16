import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextRosterRevision, summarizeTeamAcceptance, teamRosterKey } from "../lib/team-acceptance";
import { handleInternTeamAcceptance } from "../lib/server-intern-team-acceptance";
import server from "../server";

const mock = vi.hoisted(() => ({ query: vi.fn(), connect: vi.fn() }));
vi.mock("../lib/server-gcp-db", async (importOriginal) => ({
  ...await importOriginal<typeof import("../lib/server-gcp-db")>(),
  getCloudSqlPool: () => mock,
}));
vi.mock("../lib/server-email", async (importOriginal) => ({
  ...await importOriginal<typeof import("../lib/server-email")>(),
  verifySessionUser: async (request: Request) => {
    const email = request.headers.get("authorization")?.replace(/^Bearer /, "");
    return email ? { user: { email } } : { status: 401, reason: "Sign in" };
  },
  verifyAdminRequest: async (request: Request) => request.headers.get("authorization") === "Bearer test-admin"
    ? { authorized: true, email: "admin@example.invalid" }
    : { authorized: false, status: 403, reason: "Administrator required" },
}));
const email = (i: number) => `intern${i}@example.invalid`;
const team = {
  id: "TEAM-90001", createdAt: 123,
  members: Array.from({ length: 5 }, (_, i) => ({ email: email(i), offerId: `offer-${i}` })),
};
let liveRows: unknown[];
let votes: Map<string, Set<string>>;
beforeEach(() => {
  liveRows = [team];
  votes = new Map();
  mock.query.mockReset().mockImplementation(async (sql: string, values: string[]) => {
    if (sql.includes("FROM public.media")) return { rows: liveRows.map((value) => ({ url: JSON.stringify(value) })) };
    if (sql.startsWith("INSERT")) {
      expect(sql).toContain("ON CONFLICT DO NOTHING");
      const [hash, voter] = values;
      if (!hash || !voter) throw new Error("Expected hash and voter");
      const set = votes.get(hash) ?? new Set();
      set.add(voter);
      votes.set(hash, set);
      return { rows: [] };
    }
    if (sql.includes("WHERE roster_hash = ANY")) {
      return { rows: (values[0] as unknown as string[]).flatMap((hash) =>
        [...(votes.get(hash) ?? [])].map((voter) => ({ roster_hash: hash, email: voter }))) };
    }
    throw new Error("Unexpected query: " + sql);
  });
  mock.connect.mockResolvedValue({
    query: vi.fn().mockResolvedValue({ rows: [{ name: "intern_team_acceptances" }] }),
    release: vi.fn(),
  });
});

const request = (actor?: string, rosterKey?: string, admin = false, forgedEmail?: string) => new Request(
  "https://www.crearemind.in/api/intern-team-acceptance?" + (admin ? "admin=1" : `teamId=${team.id}`),
  {
    method: rosterKey === undefined ? "GET" : "POST",
    headers: actor ? { authorization: "Bearer " + actor } : {},
    ...(rosterKey === undefined ? {} : { body: JSON.stringify({ rosterKey, email: forgedEmail }) }),
  },
);

describe("team acceptance", () => {
  it("routes the request and requires an authenticated current member", async () => {
    expect((await server.fetch(request(), undefined, undefined)).status).toBe(401);
    expect((await handleInternTeamAcceptance(request(email(9), teamRosterKey(team), false, email(0)))).status).toBe(403);
    expect((await handleInternTeamAcceptance(request(email(0), undefined, true))).status).toBe(403);
    expect(votes.size).toBe(0);
  });

  it("shows 4/5, then Approved only after all five distinct members submit", async () => {
    const key = teamRosterKey(team);
    const adminStatus = async () => (await (await handleInternTeamAcceptance(request("test-admin", undefined, true))).json()).teams[team.id];
    expect(await adminStatus()).toMatchObject({ count: 0, approved: false });
    await Promise.all([0, 1, 2, 3, 3].map(async (i) => {
      const result = await handleInternTeamAcceptance(request(email(i), key, false, email(4)));
      expect(await result.json()).toMatchObject({ accepted: true });
    }));
    expect(await adminStatus()).toMatchObject({ count: 4, approved: false });
    expect(await (await handleInternTeamAcceptance(request(email(3)))).json()).toMatchObject({ accepted: true });
    await handleInternTeamAcceptance(request(email(4), key));
    expect(await adminStatus()).toMatchObject({ count: 5, approved: true });
  });

  it("rejects stale or deleted rosters and resets consent on membership changes, including a later reversal", async () => {
    const key = teamRosterKey(team);
    const first = await handleInternTeamAcceptance(request(email(0), key));
    expect(first.status).toBe(200);
    const changed = { ...team, members: [{ email: email(5), offerId: "offer-5" }, ...team.members.slice(1)] };
    const withRevision = { ...changed, rosterRevision: nextRosterRevision(team, changed) };
    liveRows = [withRevision];
    expect((await handleInternTeamAcceptance(request(email(1), key))).status).toBe(409);
    expect((await handleInternTeamAcceptance(request(email(0)))).status).toBe(403);
    const reverted = { ...team, rosterRevision: nextRosterRevision(withRevision, team) };
    liveRows = [reverted];
    expect(await (await handleInternTeamAcceptance(request(email(0)))).json()).toMatchObject({ accepted: false, count: 0 });
    liveRows = [reverted, { id: team.id, isDeleted: true }];
    expect((await handleInternTeamAcceptance(request(email(0)))).status).toBe(403);
  });

  it("does not approve a partial, oversized or duplicate roster, and ignores order-only edits", () => {
    const all = team.members.map((m) => m.email);
    for (const members of [team.members.slice(0, 4), [...team.members, team.members[0]!], [...team.members.slice(0, 4), team.members[0]!]]) {
      expect(summarizeTeamAcceptance({ ...team, members }, all).approved).toBe(false);
    }
    expect(teamRosterKey({ ...team, members: [...team.members].reverse() })).toBe(teamRosterKey(team));
    expect(nextRosterRevision({ ...team, rosterRevision: "existing" }, team)).toBe("existing");
  });
});

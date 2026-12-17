import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TeamMemberPhoto } from "../components/intern/InternTeamView";
import { resolveTeamPhotos } from "../lib/server-intern-team-photos";
import type { InternTeam } from "../lib/intern-teams";
import server from "../server";

const mock = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../lib/server-gcp-db", async (importOriginal) => ({
  ...await importOriginal<typeof import("../lib/server-gcp-db")>(),
  getCloudSqlPool: () => mock,
}));
vi.mock("../lib/server-email", async (importOriginal) => ({
  ...await importOriginal<typeof import("../lib/server-email")>(),
  verifySessionUser: async (req: Request) => {
    const email = req.headers.get("authorization")?.replace(/^Bearer /, "");
    return email ? { user: { email } } : { status: 401 };
  },
  verifyAdminRequest: async (req: Request) => req.headers.get("authorization") === "Bearer approved-admin"
    ? { authorized: true, email: "admin@example.test" } : { status: 403, authorized: false },
}));

const members = ["ana", "bala", "chitra"].map((name, i) => ({
  name, email: name + "@example.test", domain: "Fullstack Development", offerId: "offer-" + i,
  internId: String(i), roleTitle: "Fullstack Intern",
}));
const team: InternTeam = { id: "TEAM-73125", name: "Team A", members, createdAt: 1, updatedAt: 1 };
const row = (p: unknown) => ({ url: JSON.stringify(p) });
const approvedImage = "https://example.test/cloud-profile.webp";
const profileRows = [
  row({ email: members[1]!.email, domain: "Mobile App Development", avatarUrl: "https://example.test/wrong-domain.png" }),
  row({ email: members[1]!.email.toUpperCase(), domain: members[1]!.domain, avatarUrl: approvedImage, phone: "hidden", college: "hidden" }),
  row({ email: members[1]!.email, domain: members[1]!.domain, avatarUrl: "https://example.test/older.png" }),
  row({ email: members[2]!.email, domain: members[2]!.domain, avatarUrl: "" }),
  row({ email: members[2]!.email, avatarUrl: "https://example.test/previously-deleted-photo.png" }),
  row({ email: "other@example.test", domain: members[0]!.domain, avatarUrl: "https://example.test/stranger.png" }),
];

const request = (actor?: string, preview?: string) => new Request(
  `https://www.crearemind.in/api/intern-team-photos?teamId=${team.id}`,
  { method: preview ? "POST" : "GET", headers: actor ? { authorization: "Bearer " + actor } : {},
    ...(preview ? { body: JSON.stringify({ targetEmail: preview }) } : {}) },
);

beforeEach(() => {
  mock.query.mockReset().mockImplementation(async (sql: string, args: unknown[]) => {
    if (sql.includes("'intern_team'")) {
      expect(args).toEqual(["CREARE_TEAM_" + team.id]);
      return { rows: [row(team)] };
    }
    if (sql.includes("'intern_profile'")) {
      expect(args).toEqual([members.map(m => m.email)]);
      return { rows: profileRows };
    }
    throw new Error("Unexpected query");
  });
});

describe("teammate profile photos", () => {
  it("uses the newest photo for the exact domain; never substitutes a different account", () => {
    expect(resolveTeamPhotos(members, profileRows)).toEqual({ "offer-1": approvedImage, "offer-2": null });
  });
  it("returns only avatars from the current roster and disallows shared caching", async () => {
    const response = await server.fetch(request(members[0]!.email), undefined, undefined);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toMatch(/\bno-store\b/);
    expect(await response.json()).toEqual({ photos: { "offer-1": approvedImage, "offer-2": null } });
  });
  it("denies anonymous and other-team viewers, and only trusts an authorized admin preview", async () => {
    expect((await server.fetch(request(), undefined, undefined)).status).toBe(401);
    expect((await server.fetch(request("other@example.test"), undefined, undefined)).status).toBe(403);
    expect((await server.fetch(request(members[0]!.email, members[1]!.email), undefined, undefined)).status).toBe(403);
    expect(mock.query.mock.calls).toHaveLength(1);
    expect((await server.fetch(request("approved-admin", members[1]!.email), undefined, undefined)).status).toBe(200);
  });
  it("accepts a safe inline profile image and rejects non-image inline content", () => {
    expect(resolveTeamPhotos(members, [
      row({ email: members[0]!.email, avatarUrl: "data:image/webp;base64,YWJj" }),
      row({ email: members[1]!.email, domain: members[1]!.domain, avatarUrl: "data:text/html;base64,YWJj" }),
    ])).toEqual({ "offer-0": "data:image/webp;base64,YWJj", "offer-1": null });
  });
});

it("falls back to the saved image, then initials, when the image does not load", () => {
  const backup = "https://example.test/backup.webp";
  try {
    render(<TeamMemberPhoto name="Bala Example" initials="BE" sources={[approvedImage, backup]} />);
    const photo = () => screen.getByRole("img", { name: "Bala Example" });
    expect(photo()).toHaveAttribute("src", approvedImage);
    fireEvent.error(photo());
    expect(photo()).toHaveAttribute("src", backup);
    fireEvent.error(photo());
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("BE")).toBeVisible();
  } finally {
    cleanup();
  }
});

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";

const mockRows = vi.hoisted(() => ({ current: [] as any[] }));

vi.mock("@/lib/supabase-public", () => {
  const createBuilder = () => {
    let filters: Array<(row: any) => boolean> = [];
    const applyFilters = () =>
      mockRows.current.filter((row) => filters.every((fn) => fn(row)));

    const queryBuilder: any = {
      select: () => queryBuilder,
      eq: (col: string, val: any) => {
        filters.push((row) => row[col] === val);
        return queryBuilder;
      },
      in: (col: string, vals: any[]) => {
        filters.push((row) => Array.isArray(vals) && vals.includes(row[col]));
        return queryBuilder;
      },
      or: () => queryBuilder,
      limit: () => Promise.resolve({ data: applyFilters(), error: null }),
      order: () => Promise.resolve({ data: applyFilters(), error: null }),
      insert: (payload: any) => {
        mockRows.current.unshift({
          ...payload,
          created_at: new Date().toISOString(),
        });
        return Promise.resolve({ data: payload, error: null });
      },
    };
    return queryBuilder;
  };
  return {
    supabasePublic: {
      from: () => createBuilder(),
      channel: () => ({
        on: function () {
          return this;
        },
        subscribe: () => ({}),
      }),
      removeChannel: () => {},
    },
  };
});

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: any) => ({ ...opts, options: opts }),
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }: any) => select({ location: { pathname: "/intern" } }),
  Link: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

import {
  submitInternshipApplication,
  getUserAppliedDomains,
  hasUserAppliedForDomain,
} from "@/lib/intern-applications";
import { buildInternAccountsForUser } from "@/lib/intern-data";
import { InternWorkspacePage } from "@/routes/intern";

const basePayload = {
  email: "multi.intern@example.com",
  fullName: "Multi Domain Intern",
  gender: "Male",
  contactNumber: "+91 9876543210",
  country: "India",
  collegeName: "IIT Madras",
  qualification: "B.Tech / B.E.",
  currentYear: "Final Year",
  referralSource: "LinkedIn",
  followedLinkedIn: "Yes",
  joinedWhatsApp: "Yes",
};

describe("Multi-domain internship applications & intern account selector", () => {
  beforeEach(() => {
    mockRows.current = [];
    if (typeof localStorage !== "undefined" && typeof localStorage.clear === "function") {
      localStorage.clear();
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows the same user to apply to different domains but blocks applying to the same domain again", async () => {
    const first = await submitInternshipApplication({
      ...basePayload,
      domain: "Web Development",
    });
    expect(first.success).toBe(true);

    const second = await submitInternshipApplication({
      ...basePayload,
      domain: "UI/UX Development",
    });
    expect(second.success).toBe(true);

    expect(
      getUserAppliedDomains("multi.intern@example.com", [first.application, second.application])
    ).toEqual(["Web Development", "UI/UX Development"]);
    expect(
      hasUserAppliedForDomain("MULTI.INTERN@EXAMPLE.COM", "web development", [first.application])
    ).toBe(true);

    await expect(
      submitInternshipApplication({
        ...basePayload,
        email: "MULTI.INTERN@EXAMPLE.COM",
        domain: "Web Development",
      })
    ).rejects.toThrow(/already applied for Web Development/i);
  });

  it("builds distinct intern account options per approved domain and lets the user choose after intro", async () => {
    vi.useFakeTimers();

    const user = {
      id: "uid-multi-1",
      email: "multi.intern@example.com",
      user_metadata: { full_name: "Multi Domain Intern" },
    } as unknown as User;

    const managedUser = {
      id: "88442211",
      name: "Multi Domain Intern",
      email: "multi.intern@example.com",
      phone: "9876543210",
      provider: "Google OAuth" as const,
      role: "Intern" as const,
      joinedDate: "05 Dec 2026",
    };

    const accounts = buildInternAccountsForUser({
      email: user.email,
      managedUser,
      applications: [
        {
          id: "CM-INT-10001",
          email: "multi.intern@example.com",
          domain: "Web Development",
          collegeName: "IIT Madras",
          status: "Approved as Intern",
        },
        {
          id: "CM-INT-10002",
          email: "multi.intern@example.com",
          domain: "UI/UX Development",
          collegeName: "IIT Madras",
          status: "Approved as Intern",
        },
      ],
      offerLetters: [
        {
          id: "CM-OFR-WEB001",
          internId: "88442211",
          candidateEmail: "multi.intern@example.com",
          domain: "Web Development",
          roleTitle: "Web Development Intern",
          applicationId: "CM-INT-10001",
          status: "issued",
        },
        {
          id: "CM-OFR-UIX002",
          internId: "88442211",
          candidateEmail: "multi.intern@example.com",
          domain: "UI/UX Development",
          roleTitle: "UI/UX Development Intern",
          applicationId: "CM-INT-10002",
          status: "issued",
        },
      ],
    });

    expect(accounts).toHaveLength(2);
    expect(accounts.map((a) => a.domain)).toEqual(["Web Development", "UI/UX Development"]);

    mockRows.current = [
      {
        resource_type: "intern_offer_letter",
        original_filename: "multi.intern@example.com",
        url: JSON.stringify({
          id: "CM-OFR-WEB001",
          internId: "88442211",
          candidateName: "Multi Domain Intern",
          candidateEmail: "multi.intern@example.com",
          domain: "Web Development",
          roleTitle: "Web Development Intern",
          applicationId: "CM-INT-10001",
          status: "issued",
          timestamp: 2000,
        }),
        created_at: "2026-12-05T08:00:00Z",
      },
      {
        resource_type: "intern_offer_letter",
        original_filename: "multi.intern@example.com",
        url: JSON.stringify({
          id: "CM-OFR-UIX002",
          internId: "88442211",
          candidateName: "Multi Domain Intern",
          candidateEmail: "multi.intern@example.com",
          domain: "UI/UX Development",
          roleTitle: "UI/UX Development Intern",
          applicationId: "CM-INT-10002",
          status: "issued",
          timestamp: 3000,
        }),
        created_at: "2026-12-05T09:00:00Z",
      },
    ];

    render(<InternWorkspacePage user={user} managedUser={managedUser} />);

    // Advance past the 3s intro animation
    await act(async () => {
      vi.advanceTimersByTime(3100);
      await Promise.resolve();
    });

    expect(screen.getByText(/Choose Your Intern Account/i)).toBeTruthy();
    expect(screen.getByText("Web Development Intern")).toBeTruthy();
    expect(screen.getByText("UI/UX Development Intern")).toBeTruthy();
    expect(screen.getAllByText("#88442211").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("CM-OFR-WEB001")).toBeTruthy();
    expect(screen.getByText("CM-OFR-UIX002")).toBeTruthy();

    // Select UI/UX Development account to enter its workspace
    fireEvent.click(screen.getByText("UI/UX Development Intern"));
    expect(screen.queryByText(/Choose Your Intern Account/i)).toBeNull();
  });

  it("enforces one single 8-digit intern ID per user even if offer letters have legacy CM-INT or mismatched IDs", async () => {
    const { format8DigitUserId, resolveSingleInternId } = await import("@/lib/user-id");
    const { buildInternAccountsForUser } = await import("@/lib/intern-data");

    const email = "single.id@example.com";
    const expectedId = format8DigitUserId(email);

    expect(resolveSingleInternId(email, "CM-INT-70988")).toBe(expectedId);
    expect(resolveSingleInternId(email, undefined)).toBe(expectedId);

    const accounts = buildInternAccountsForUser({
      email,
      applications: [
        { id: "CM-INT-70988", email, domain: "Flutter Development", status: "Approved as Intern" },
        { id: "CM-INT-12345", email, domain: "Frontend Development", status: "Approved as Intern" },
      ],
      offerLetters: [
        {
          id: "CM-OFR-AAA111",
          internId: "CM-INT-70988",
          candidateEmail: email,
          domain: "Flutter Development",
          status: "issued",
        },
        {
          id: "CM-OFR-BBB222",
          internId: "99999999",
          candidateEmail: email,
          domain: "Frontend Development",
          status: "issued",
        },
      ],
    });

    expect(accounts).toHaveLength(2);
    expect(accounts[0].internId).toBe(expectedId);
    expect(accounts[1].internId).toBe(expectedId);
  });
});

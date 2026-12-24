import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, renderHook, screen, fireEvent, act, within } from "@testing-library/react";
import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";

const mockRows = vi.hoisted(() => ({ current: [] as any[] }));
const coreRead = vi.hoisted(() => ({ gate: null as Promise<boolean> | null, count: 0 }));

vi.mock("@/lib/supabase-public", () => {
  const createBuilder = () => {
    let filters: Array<(row: any) => boolean> = [];
    let readsWorkspace = false;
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
        readsWorkspace = col === "resource_type" && vals.includes("intern_task");
        return queryBuilder;
      },
      or: () => queryBuilder,
      limit: () => Promise.resolve({ data: applyFilters(), error: null }),
      order: async () => {
        if (readsWorkspace) {
          coreRead.count++;
          if (coreRead.gate && !(await coreRead.gate)) return { data: null, error: new Error("Unavailable") };
        }
        return { data: applyFilters(), error: null };
      },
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

// jsdom cannot finish the dashboard's browser-driven exit animation.
vi.mock("motion/react", async (importOriginal) => ({
  ...await importOriginal<typeof import("motion/react")>(),
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
}));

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
import { useInternStore } from "@/lib/use-intern-store";
import { supabase } from "@/integrations/supabase/client";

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
    coreRead.gate = null;
    coreRead.count = 0;
    if (typeof localStorage !== "undefined" && typeof localStorage.clear === "function") {
      localStorage.clear();
    }
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("limits active dashboard refreshes and still picks up task and attendance changes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-17T08:00:00Z"));
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const user = { id: "12345678", email: basePayload.email, user_metadata: {} } as User;
    const { result, unmount } = renderHook(() => useInternStore({ user }));
    const advance = async (ms: number) => {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
        window.dispatchEvent(new Event("pointerdown"));
        window.dispatchEvent(new Event("scroll"));
      });
    };
    try {
      await advance(0);
      expect(coreRead.count).toBe(1);
      for (let i = 0; i < 4; i++) await advance(60_000);
      expect(coreRead.count).toBe(1);
      mockRows.current = [
        {
          resource_type: "intern_task",
          url: JSON.stringify({ id: "SYNC-01", assignedTo: user.email, title: "Updated task", status: "Completed" }),
          created_at: new Date().toISOString(),
        },
        {
          resource_type: "intern_attendance",
          url: JSON.stringify({ id: "SYNC-02", email: user.email, date: "2026-12-17", status: "present", checkIn: "9:00 AM" }),
          created_at: new Date().toISOString(),
        },
      ];
      await advance(60_000);
      expect(coreRead.count).toBe(2);
      expect(result.current.tasks).toEqual(expect.arrayContaining([expect.objectContaining({ id: "SYNC-01", status: "Completed" })]));
      expect(result.current.attendance).toEqual(expect.arrayContaining([expect.objectContaining({ date: "2026-12-17", status: "present" })]));
      for (let i = 0; i < 10; i++) await advance(60_000);
      expect(coreRead.count).toBe(4);

      visibility.mockReturnValue("hidden");
      await advance(10 * 60_000);
      expect(coreRead.count).toBe(4);
      visibility.mockReturnValue("visible");
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
        window.dispatchEvent(new Event("pointerdown"));
      });
      expect(coreRead.count).toBe(5);
      await act(async () => { await result.current.refreshFromCloud(true); });
      expect(coreRead.count).toBe(6);
      await advance(60_000);
      expect(coreRead.count).toBe(6);
    } finally {
      unmount();
      visibility.mockRestore();
    }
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

  it("ignores stale ghost localStorage entries from crashed DB submissions when cloud has no record", async () => {
    const store = new Map<string, string>();
    const prevStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, String(v)),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
      },
      configurable: true,
    });
    try {
      // Simulate a ghost application left in localStorage from a failed DB outage
      localStorage.setItem(
        "creare_internship_applications",
        JSON.stringify([
          {
            ...basePayload,
            id: "CM-INT-99999",
            email: "ghost@example.com",
            domain: "Web Development",
            status: "Pending Review",
            createdAt: "01 Dec 2026 at 10:00",
            timestamp: Date.now() - 100000,
          },
        ])
      );

      const res = await submitInternshipApplication({
        ...basePayload,
        email: "ghost@example.com",
        domain: "Web Development",
      });
      expect(res.success).toBe(true);
      expect(res.application.domain).toBe("Web Development");
    } finally {
      if (prevStorage) Object.defineProperty(globalThis, "localStorage", prevStorage);
    }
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

    // Selecting a domain never briefly reveals another domain's stale dashboard.
    let finish!: (ok: boolean) => void;
    coreRead.gate = new Promise<boolean>((resolve) => { finish = resolve; });
    fireEvent.click(screen.getByText("UI/UX Development Intern"));
    expect(screen.queryByText(/Choose Your Intern Account/i)).toBeNull();
    expect(screen.getByText("Loading your workspace…")).toBeTruthy();
    expect(screen.queryByText("Priority Tasks")).toBeNull();
    await act(async () => { finish(true); });
    expect(screen.getByText("Priority Tasks")).toBeTruthy();
  });

  it.each([true, false])("loads a single workspace during intro and never reveals placeholder tasks (cloud ok: %s)", async (success) => {
    vi.useFakeTimers();
    let finish!: (ok: boolean) => void;
    coreRead.gate = new Promise<boolean>((resolve) => { finish = resolve; });
    const email = "loading.intern@example.com";
    const user = { id: "12345678", email, user_metadata: { full_name: "Loading Intern" } } as User;
    const managedUser = {
      id: "12345678", email, name: "Loading Intern", role: "Intern" as const,
      phone: "-", provider: "Google OAuth" as const, joinedDate: "05 Dec 2026",
    };

    mockRows.current = [
      {
        resource_type: "intern_offer_letter", original_filename: email,
        url: JSON.stringify({
          id: "CM-OFR-LOAD1", internId: "12345678", candidateEmail: email,
          domain: "Web Development", roleTitle: "Web Development Intern",
          status: "issued", acceptedByIntern: true, timestamp: 2000,
        }),
        created_at: "2026-12-05T08:00:00Z",
      },
      {
        resource_type: "intern_task", original_filename: email,
        url: JSON.stringify({
          id: "LOAD-001", title: "Cloud assignment is ready", status: "In Progress",
          assignedTo: email, domain: "Web Development", priority: "High",
        }),
        created_at: "2026-12-05T09:00:00Z",
      },
    ];

    render(<InternWorkspacePage user={user} managedUser={managedUser} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(3500); });
    expect(coreRead.count).toBeGreaterThan(0);
    expect(screen.getByText("Loading your workspace…")).toBeTruthy();
    expect(screen.queryByText("Choose Your Intern Account")).toBeNull();
    expect(screen.queryByText("Priority Tasks")).toBeNull();

    await act(async () => { finish(success); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Web Development Intern/i })); });
    if (!success) {
      expect(screen.getByRole("alert").textContent).toContain("Couldn’t load your workspace");
      expect(screen.queryByText("Priority Tasks")).toBeNull();
      coreRead.gate = null;
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Try again" })); });
    }

    expect(screen.getByText("Cloud assignment is ready")).toBeTruthy();
    expect(screen.queryByText("No tasks assigned yet.")).toBeNull();
  });

  it("opens Projects from the intern sidebar and shows the real team assignment without a separate workspace", async () => {
    vi.useFakeTimers();
    const email = "team-project@example.test";
    const user = { id: "12345678", email, user_metadata: { full_name: "Team project intern" } } as unknown as User;
    const managedUser = {
      id: "12345678", email, name: "Team project intern", role: "Intern" as const,
      phone: "-", provider: "Google OAuth" as const, joinedDate: "05 Dec 2026",
    };
    mockRows.current = [{
      resource_type: "intern_offer_letter", original_filename: email,
      url: JSON.stringify({
        id: "CM-OFR-TEAM1", internId: "12345678", candidateEmail: email,
        domain: "Web Development", roleTitle: "Web Development Intern",
        status: "issued", acceptedByIntern: true, timestamp: 2000,
      }),
      created_at: "2026-12-05T08:00:00Z",
    }];

    const session = { access_token: "test-token", user } as NonNullable<Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"]>;
    const sessionSpy = vi.spyOn(supabase.auth, "getSession").mockResolvedValue({ data: { session }, error: null });
    const authSpy = vi.spyOn(supabase.auth, "onAuthStateChange").mockReturnValue({
      data: { subscription: { id: "test-sub", callback: vi.fn(), unsubscribe: vi.fn() } },
    });
    const fetcher = vi.fn(async (path: string) => {
      if (path !== "/api/intern-team-projects") return new Response("", { status: 503 });
      return new Response(JSON.stringify({
        teamProjects: [{ teamId: "TEAM-47159", teamName: "Team 2", projectTitle: "CM-PROJ-009 | FoodShare" }],
      }));
    });
    vi.stubGlobal("fetch", fetcher);
    try {
      render(<InternWorkspacePage user={user} managedUser={managedUser} />);
      await act(async () => { await vi.advanceTimersByTimeAsync(3500); });
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Web Development Intern/i })); });
      await act(async () => { fireEvent.click(within(screen.getAllByRole("navigation", { name: "Menu" })[0]!).getByRole("button", { name: /^Projects$/i })); });
      expect(screen.getByRole("heading", { name: "CM-PROJ-009 | FoodShare" })).toBeTruthy();
      expect(screen.getByText("TEAM-47159")).toBeTruthy();
      expect(screen.queryByText("No Projects Assigned Yet")).toBeNull();
      expect(fetcher).toHaveBeenCalledWith("/api/intern-team-projects", expect.objectContaining({
        headers: { Authorization: "Bearer test-token" },
      }));
    } finally {
      sessionSpy.mockRestore();
      authSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("shows a transferred intern's completed history without regrading or moving an assignment", async () => {
    vi.useFakeTimers();
    const email = "transferred.intern@example.com";
    const user = { id: "12345678", email, user_metadata: { full_name: "Transferred Intern" } } as User;
    const managedUser = {
      id: "12345678", email, name: "Transferred Intern", role: "Intern" as const,
      phone: "-", provider: "Google OAuth" as const, joinedDate: "05 Dec 2026",
    };
    const makeTask = (id: string, fields: Record<string, unknown>) => ({
      resource_type: "intern_task",
      original_filename: email,
      url: JSON.stringify({
        id, title: id, taskCode: id,
        assignedTo: email, domain: "Flutter Development", status: "Completed",
        project: "Initial Assignment", priority: "Medium", description: "Original brief",
        assignedDate: "2026-12-05", dueDate: "2026-12-15", attachments: [], deliverables: [],
        ...fields,
      }),
      created_at: "2026-12-05T09:00:00Z",
    });
    const historicalTask = makeTask("FL-001", {
      title: "Original Flutter project",
      assignedTo: "  TRANSFERRED.INTERN@EXAMPLE.COM ",
      feedback: { rating: 2, mentorName: "Mentor One", comment: "Original mentor feedback", date: "15 Dec 2026" },
      submission: { notes: "Original submitted notes", link: "https://example.com/flutter", submittedAt: "14 Dec 2026", fileCount: 1 },
    });
    mockRows.current = [
      {
        resource_type: "intern_offer_letter", original_filename: email,
        url: JSON.stringify({
          id: "CM-OFR-TRANSFER", internId: "12345678", candidateEmail: email,
          domain: "Web Development", roleTitle: "Web Development Intern",
          status: "issued", acceptedByIntern: true, timestamp: 2000,
        }),
        created_at: "2026-12-05T08:00:00Z",
      },
      historicalTask,
      makeTask("WEB-001", { title: "Current web assignment", domain: "Web Development", status: "In Progress" }),
      makeTask("FL-002", { title: "Uncompleted old-domain task", status: "Under Review" }),
      makeTask("FL-003", { title: "Another intern’s completed task", assignedTo: "other.intern@example.com" }),
      makeTask("FL-004", { title: "Prior-domain shared task", assignedTo: "all" }),
      makeTask("FL-005", { title: "Deleted prior-domain task", isDeleted: true }),
    ];

    render(<InternWorkspacePage user={user} managedUser={managedUser} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(3500); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Web Development Intern/i })); });

    const homeHistory = screen.getByRole("region", { name: "Previous domain completions" });
    expect(within(homeHistory).getByText("Original Flutter project")).toBeTruthy();
    expect(screen.getByText("Current web assignment")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Open Total Tasks" }));
    expect(screen.getByPlaceholderText(/Search by task title/i)).toBeTruthy();
    expect(screen.getByText(/of\s*1 assigned tasks/i)).toBeTruthy();
    const history = screen.getByRole("region", { name: "Previous domain completions" });
    expect(within(history).getAllByRole("button")).toHaveLength(1);
    expect(within(history).getByText("Flutter Development · FL-001")).toBeTruthy();
    expect(within(history).getByText("Completed · 2/5")).toBeTruthy();
    expect(screen.queryByText("Another intern’s completed task")).toBeNull();
    expect(screen.queryByText("Uncompleted old-domain task")).toBeNull();
    expect(screen.queryByText("Prior-domain shared task")).toBeNull();
    expect(screen.queryByText("Deleted prior-domain task")).toBeNull();

    const beforeOpen = JSON.stringify(mockRows.current);
    fireEvent.click(within(history).getByRole("button", { name: /Original Flutter project/ }));
    expect(screen.getByText(/Mentor Feedback.*2\/5.0/)).toBeTruthy();
    expect(screen.getByText(/Original mentor feedback/)).toBeTruthy();
    expect(screen.getByText("Original submitted notes")).toBeTruthy();
    expect(screen.getByText(/Resubmission is now closed/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Submit (work|deliverables)/i })).toBeNull();
    expect(JSON.stringify(mockRows.current)).toBe(beforeOpen);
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

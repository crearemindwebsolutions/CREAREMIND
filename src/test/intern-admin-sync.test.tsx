import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";

const mockRows = vi.hoisted(() => ({ current: [] as any[] }));
const insertedPayloads = vi.hoisted(() => [] as any[]);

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
        insertedPayloads.push(payload);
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

const mockSession = vi.hoisted(() => ({
  user: null as User | null,
  ready: true,
}));

vi.mock("@/hooks/use-session", () => ({
  useSession: () => ({
    session: mockSession.user ? { user: mockSession.user } : null,
    user: mockSession.user,
    ready: mockSession.ready,
  }),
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
  DEFAULT_INTERN_PANEL_CONFIG,
  fetchInternWorkspaceSnapshot,
  saveCloudAttendance,
  saveCloudInternActivity,
  saveCloudInternProfile,
  saveCloudLeaveRequest,
} from "@/lib/intern-cloud";
import { Route as InternRoute } from "@/routes/intern";

function makeUser(overrides: Partial<User>): User {
  return {
    id: "intern-user-1",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
    ...overrides,
  } as User;
}

describe("Intern Panel <-> Admin Panel Cloud Sync & Access Controls", () => {
  beforeEach(() => {
    mockRows.current = [];
    insertedPayloads.length = 0;
    mockSession.user = null;
    mockSession.ready = true;
    if (typeof localStorage !== "undefined" && typeof localStorage.clear === "function") {
      localStorage.clear();
    }
  });

  it("parses, deduplicates, and normalizes emails across tasks, attendance, leaves, activities, profiles, and panelConfig", async () => {
    mockRows.current = [
      // Newer task row (newest first because created_at DESC)
      {
        resource_type: "intern_task",
        url: JSON.stringify({
          id: "task-1",
          title: "Build Auth Flow",
          status: "Under Review",
          assignedToEmail: "  Intern.One@Example.COM ",
          submissionLink: "https://github.com/org/repo",
          updatedAt: 2000,
        }),
        created_at: "2026-12-04T10:00:00Z",
      },
      // Older duplicate task row (should be ignored)
      {
        resource_type: "intern_task",
        url: JSON.stringify({
          id: "task-1",
          title: "Build Auth Flow",
          status: "To Do",
          assignedToEmail: "intern.one@example.com",
          updatedAt: 1000,
        }),
        created_at: "2026-12-04T09:00:00Z",
      },
      // Deleted task tombstone (should exclude task-deleted)
      {
        resource_type: "intern_task",
        url: JSON.stringify({
          id: "task-deleted",
          title: "Old Task",
          isDeleted: true,
        }),
        created_at: "2026-12-04T10:05:00Z",
      },
      // Attendance record with uppercase email
      {
        resource_type: "intern_attendance",
        url: JSON.stringify({
          id: "att-intern.one@example.com-2026-12-04",
          email: "Intern.One@Example.COM",
          date: "2026-12-04",
          checkIn: "09:30 AM",
          status: "present",
        }),
        created_at: "2026-12-04T09:30:00Z",
      },
      // Leave request
      {
        resource_type: "intern_leave",
        url: JSON.stringify({
          id: "leave-1",
          email: "Intern.One@Example.COM",
          date: "2026-12-05",
          reason: "College Exam",
          status: "Pending",
          createdAt: "2026-12-04T08:00:00Z",
        }),
        created_at: "2026-12-04T08:00:00Z",
      },
      // Activity log
      {
        resource_type: "intern_activity",
        url: JSON.stringify({
          id: "act-1",
          email: "Intern.One@Example.COM",
          title: "Submitted task",
          type: "task_completed",
          timestamp: "10:00 AM",
          detail: "Build Auth Flow",
        }),
        created_at: "2026-12-04T10:00:00Z",
      },
      // Intern profile
      {
        resource_type: "intern_profile",
        url: JSON.stringify({
          email: "Intern.One@Example.COM",
          name: "Intern One",
          githubUrl: "https://github.com/internone",
          skills: ["React", "TypeScript"],
        }),
        created_at: "2026-12-04T07:00:00Z",
      },
      // Panel config
      {
        resource_type: "intern_panel_config",
        url: JSON.stringify({
          ...DEFAULT_INTERN_PANEL_CONFIG,
          suspendedEmails: ["Paused.User@Example.COM"],
          maintenanceMode: true,
        }),
        created_at: "2026-12-04T11:00:00Z",
      },
    ];

    const snapshot = await fetchInternWorkspaceSnapshot();

    expect(snapshot.tasks).toHaveLength(1);
    expect(snapshot.tasks[0].id).toBe("task-1");
    expect(snapshot.tasks[0].status).toBe("Under Review");
    expect(snapshot.tasks[0].submissionLink).toBe("https://github.com/org/repo");

    expect(snapshot.attendance).toHaveLength(1);
    expect(snapshot.attendance[0].checkIn).toBe("09:30 AM");

    expect(snapshot.leaveRequests).toHaveLength(1);
    expect(snapshot.leaveRequests[0].reason).toBe("College Exam");

    expect(snapshot.activities).toHaveLength(1);
    expect(snapshot.activities[0].title).toBe("Submitted task");

    expect(Object.keys(snapshot.profiles)).toHaveLength(1);
    expect(snapshot.profiles["intern.one@example.com"]?.githubUrl).toBe(
      "https://github.com/internone"
    );

    expect(snapshot.panelConfig.maintenanceMode).toBe(true);
    expect(snapshot.panelConfig.suspendedEmails).toEqual(["Paused.User@Example.COM"]);
  });

  it("normalizes email addresses to lowercase when saving attendance, leaves, profiles, and activities", async () => {
    const okAtt = await saveCloudAttendance({
      id: "att-1",
      email: "  Test.Intern@CREAREMIND.COM ",
      date: "2026-12-04",
      checkIn: "09:15 AM",
      status: "present",
    });
    const okLeave = await saveCloudLeaveRequest({
      id: "leave-1",
      email: "Test.Intern@CREAREMIND.COM",
      date: "2026-12-06",
      reason: "Medical appointment",
      status: "Pending",
      createdAt: "2026-12-04T09:00:00Z",
    });
    const okProfile = await saveCloudInternProfile({
      email: "Test.Intern@CREAREMIND.COM",
      name: "Test Intern",
      githubUrl: "https://github.com/test",
    });
    const okAct = await saveCloudInternActivity({
      id: "act-1",
      email: "Test.Intern@CREAREMIND.COM",
      title: "Checked In",
      type: "system",
      timestamp: "09:15 AM",
      detail: "Started shift",
    });

    expect(okAtt).toBe(true);
    expect(okLeave).toBe(true);
    expect(okProfile).toBe(true);
    expect(okAct).toBe(true);

    expect(insertedPayloads).toHaveLength(4);
    for (const row of insertedPayloads) {
      const parsed = JSON.parse(row.url);
      expect(parsed.email).toBe("test.intern@crearemind.com");
    }
  });

  it("blocks a suspended intern on /intern when their email is in panelConfig.suspendedEmails (case-insensitive)", async () => {
    mockSession.user = makeUser({
      email: "Suspended.Intern@Example.com",
      user_metadata: { full_name: "Suspended Intern" },
    });

    mockRows.current = [
      // Admin-managed user list giving Intern role
      {
        resource_type: "user_account",
        original_filename: "suspended.intern@example.com",
        url: JSON.stringify({
          id: "u-intern",
          email: "suspended.intern@example.com",
          name: "Suspended Intern",
          role: "Intern",
          status: "Active",
        }),
        created_at: "2026-12-04T08:00:00Z",
      },
      // Panel config suspending the intern with mixed case
      {
        resource_type: "intern_panel_config",
        url: JSON.stringify({
          ...DEFAULT_INTERN_PANEL_CONFIG,
          suspendedEmails: ["SUSPENDED.INTERN@EXAMPLE.COM"],
        }),
        created_at: "2026-12-04T10:00:00Z",
      },
    ];

    const InternPage = (InternRoute as any).component;
    render(<InternPage />);

    await waitFor(() => {
      expect(screen.getByText(/Access Paused/i)).toBeTruthy();
    });
  });

  it("blocks interns during maintenance mode while allowing Admins to preview /intern", async () => {
    mockSession.user = makeUser({
      email: "active.intern@example.com",
      user_metadata: { full_name: "Active Intern" },
    });

    mockRows.current = [
      {
        resource_type: "user_account",
        original_filename: "active.intern@example.com",
        url: JSON.stringify({
          id: "u-active",
          email: "active.intern@example.com",
          name: "Active Intern",
          role: "Intern",
          status: "Active",
        }),
        created_at: "2026-12-04T08:00:00Z",
      },
      {
        resource_type: "intern_panel_config",
        url: JSON.stringify({
          ...DEFAULT_INTERN_PANEL_CONFIG,
          maintenanceMode: true,
        }),
        created_at: "2026-12-04T10:00:00Z",
      },
    ];

    const InternPage = (InternRoute as any).component;
    const { unmount } = render(<InternPage />);

    await waitFor(() => {
      expect(screen.getByText(/Intern Workspace Maintenance/i)).toBeTruthy();
    });
    unmount();

    // Now test Admin access during maintenance mode
    mockSession.user = makeUser({
      email: "gowtham007@crearemind.com",
      user_metadata: { full_name: "Gowtham Admin" },
    });
    render(<InternPage />);

    await waitFor(() => {
      expect(screen.queryByText(/Intern Workspace Maintenance/i)).toBeNull();
    });
  });
});

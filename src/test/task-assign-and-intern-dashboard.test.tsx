import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import type { ManagedUser } from "@/lib/admin-users";

const mockRows = vi.hoisted(() => ({ current: [] as any[] }));
const savedTasks = vi.hoisted(() => [] as any[]);
const deletedTasks = vi.hoisted(() => [] as string[]);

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
      ilike: (col: string, val: any) => {
        const needle = String(val || "").replace(/%/g, "").toLowerCase();
        filters.push((row) => String(row[col] || "").toLowerCase().includes(needle));
        return queryBuilder;
      },
      neq: (col: string, val: any) => {
        filters.push((row) => row[col] !== val);
        return queryBuilder;
      },
      or: () => queryBuilder,
      limit: () => queryBuilder,
      order: () => queryBuilder,
      maybeSingle: () => Promise.resolve({ data: applyFilters()[0] ?? null, error: null }),
      single: () => Promise.resolve({ data: applyFilters()[0] ?? null, error: null }),
      then: (resolve: any, reject: any) =>
        Promise.resolve({ data: applyFilters(), error: null }).then(resolve, reject),
      insert: (payload: any) => Promise.resolve({ data: payload, error: null }),
      upsert: (payload: any) => Promise.resolve({ data: payload, error: null }),
      update: () => queryBuilder,
      delete: () => queryBuilder,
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

vi.mock("@/lib/intern-cloud", async () => {
  const actual = await vi.importActual<typeof import("@/lib/intern-cloud")>("@/lib/intern-cloud");
  return {
    ...actual,
    saveCloudInternTask: vi.fn(async (task: any) => {
      savedTasks.push(task);
      return true;
    }),
    deleteCloudInternTask: vi.fn(async (taskId: string) => {
      deletedTasks.push(taskId);
      return true;
    }),
    saveCloudTaskImage: vi.fn(async (img: any) => `https://cdn.example.com/${img.imageId}.png`),
    deleteCloudTaskImage: vi.fn(async () => true),
  };
});

const mockManagedUsers = vi.hoisted(() => ({ current: [] as ManagedUser[] }));

vi.mock("@/lib/admin-users", async () => {
  const actual = await vi.importActual<typeof import("@/lib/admin-users")>("@/lib/admin-users");
  return {
    ...actual,
    useAdminUsers: () => ({
      users: mockManagedUsers.current,
      loading: false,
      refreshUsers: vi.fn(),
    }),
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

import { AdminInternsView } from "@/components/admin/AdminInternsView";
import { InternCalendarView } from "@/components/intern/InternCalendarView";
import { InternOverviewView } from "@/components/intern/InternOverviewView";
import { InternTasksView } from "@/components/intern/InternTasksView";
import { useInternStore } from "@/lib/use-intern-store";

function makeInternUser(email: string, name: string, domain: string, id: string): ManagedUser {
  return {
    id,
    name,
    email,
    role: "Intern",
    status: "Active",
    internStatus: "Active",
    internDetails: {
      roleTitle: `${domain} Intern`,
      department: domain,
      college: "Test Institute",
      mentorName: "Gowthaman PR",
      startDate: "2026-12-01",
      endDate: "2027-02-01",
    },
    createdAt: "2026-12-01T00:00:00.000Z",
    lastSeen: "2026-12-10T00:00:00.000Z",
  } as ManagedUser;
}

describe("Task Assignment Filtering & Intern Dashboard Display", () => {
  beforeEach(() => {
    if (typeof window !== "undefined" && typeof window.localStorage?.clear === "function") {
      window.localStorage.clear();
    }
    mockRows.current = [];
    mockManagedUsers.current = [];
    savedTasks.length = 0;
    deletedTasks.length = 0;
    mockSession.user = null;
    mockSession.ready = true;
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  it("assigns tasks ONLY to interns matching the active domain filter (never hidden pre-selected interns)", async () => {
    const usersList: ManagedUser[] = [
      makeInternUser("gai1@example.com", "GAI Intern One", "Generative AI", "INT-001"),
      makeInternUser("gai2@example.com", "GAI Intern Two", "Generative AI", "INT-002"),
      makeInternUser("uiux1@example.com", "UIUX Intern One", "UI/UX Design", "INT-003"),
      makeInternUser("uiux2@example.com", "UIUX Intern Two", "UI/UX Design", "INT-004"),
    ];

    render(
      <AdminInternsView
        usersList={usersList}
        applications={[]}
        offerLetters={[]}
        adminEmail="gowtham@crearemind.in"
        adminName="Gowthaman PR"
        onUpdateUser={vi.fn()}
      />
    );

    // Open Assign Task modal (pre-selects all 4 interns)
    fireEvent.click(screen.getByRole("button", { name: /Assign Task/i }));

    // Filter the modal to ONLY Generative AI
    const domainSelect = screen.getByDisplayValue(/All Domains/i);
    fireEvent.change(domainSelect, { target: { value: "Generative AI" } });

    // Confirm the header shows filtered count (2 filtered selected · 2 of 4 shown)
    expect(screen.getByText(/2 filtered selected · 2 of 4 shown/i)).toBeTruthy();

    // Enter task title & submit
    const titleInput = screen.getByPlaceholderText(/e\.g\., Build Client Analytics Chart/i);
    fireEvent.change(titleInput, { target: { value: "Client brief extractor" } });

    const submitButtons = screen.getAllByRole("button", { name: /^Assign Task$/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(savedTasks.length).toBe(2);
    });

    const assignedEmails = savedTasks.map((t) => t.assignedTo).sort();
    expect(assignedEmails).toEqual(["gai1@example.com", "gai2@example.com"]);
    expect(assignedEmails).not.toContain("uiux1@example.com");
    expect(assignedEmails).not.toContain("uiux2@example.com");
  });

  it("refuses to assign to anyone when Clear All is clicked even if a filter is active", async () => {
    const usersList: ManagedUser[] = [
      makeInternUser("gai1@example.com", "GAI Intern One", "Generative AI", "INT-001"),
      makeInternUser("uiux1@example.com", "UIUX Intern One", "UI/UX Design", "INT-002"),
    ];

    render(
      <AdminInternsView
        usersList={usersList}
        applications={[]}
        offerLetters={[]}
        adminEmail="gowtham@crearemind.in"
        adminName="Gowthaman PR"
        onUpdateUser={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Assign Task/i }));
    fireEvent.change(screen.getByDisplayValue(/All Domains/i), {
      target: { value: "Generative AI" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Clear All/i }));

    const titleInput = screen.getByPlaceholderText(/e\.g\., Build Client Analytics Chart/i);
    fireEvent.change(titleInput, { target: { value: "Should Not Assign" } });

    const submitButtons = screen.getAllByRole("button", { name: /^Assign Task$/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(savedTasks.length).toBe(0);
    });
  });

  it("displays assigned tasks (with and without domain) in the approved intern's dashboard, My Work, and Calendar", async () => {
    const internEmail = "gai1@example.com";
    mockSession.user = {
      id: "user-gai-1",
      email: internEmail,
      user_metadata: { full_name: "GAI Intern One" },
    } as unknown as User;

    const managedIntern = makeInternUser(internEmail, "GAI Intern One", "Generative AI", "INT-001");
    mockManagedUsers.current = [managedIntern];

    mockRows.current = [
      {
        resource_type: "admin_user",
        original_filename: internEmail,
        url: JSON.stringify(managedIntern),
        created_at: "2026-12-01T00:00:00Z",
      },
      {
        resource_type: "intern_offer_letter",
        public_id: "CREARE_OFFER_OFR-GAI-001",
        original_filename: "OFR-GAI-001",
        url: JSON.stringify({
          id: "OFR-GAI-001",
          internId: "INT-001",
          candidateName: "GAI Intern One",
          candidateEmail: internEmail,
          domain: "Generative AI",
          roleTitle: "Generative AI Intern",
          status: "accepted",
          acceptedByIntern: true,
        }),
        created_at: "2026-12-02T00:00:00Z",
      },
      {
        resource_type: "intern_task",
        original_filename: internEmail,
        url: JSON.stringify({
          id: "TSK-GAI-001",
          taskCode: "GAI-001",
          title: "Client brief extractor",
          project: "Introductory Task",
          assignedDate: "2026-12-10",
          dueDate: "2026-12-13",
          priority: "Medium",
          status: "Not Started",
          description: "Extract goals and budget from sample briefs.",
          deliverables: ["GitHub Repository Link"],
          attachments: [],
          assignedTo: internEmail,
          domain: "Generative AI",
        }),
        created_at: "2026-12-10T10:00:00Z",
      },
      {
        resource_type: "intern_task",
        original_filename: internEmail,
        url: JSON.stringify({
          id: "TSK-GAI-NODOMAIN",
          title: "Domainless Direct Task",
          project: "Creare Mind",
          assignedDate: "2026-12-10",
          dueDate: "2026-12-14",
          priority: "High",
          status: "Not Started",
          description: "Should still appear for assigned intern.",
          deliverables: [],
          attachments: [],
          assignedTo: internEmail,
        }),
        created_at: "2026-12-10T10:05:00Z",
      },
      {
        resource_type: "intern_task",
        original_filename: "other@example.com",
        url: JSON.stringify({
          id: "TSK-OTHER-001",
          title: "Other Intern Secret Task",
          project: "UI/UX",
          assignedDate: "2026-12-10",
          dueDate: "2026-12-15",
          priority: "Low",
          status: "Not Started",
          description: "Should never appear for gai1.",
          deliverables: [],
          attachments: [],
          assignedTo: "other@example.com",
          domain: "UI/UX Design",
        }),
        created_at: "2026-12-10T10:10:00Z",
      },
    ];

    const { result } = renderHook(() =>
      useInternStore({
        user: mockSession.user,
        managedUser: managedIntern,
        activeAccount: {
          accountId: "OFR-GAI-001",
          internId: "INT-001",
          offerId: "OFR-GAI-001",
          domain: "Generative AI",
          roleTitle: "Generative AI Intern",
          department: "Generative AI",
          mentorName: "Gowthaman PR",
          statusLabel: "Approved · Offer Issued",
        },
      })
    );

    await waitFor(() => {
      expect(result.current.tasks.some((t) => t.id === "TSK-GAI-001")).toBe(true);
      expect(result.current.tasks.some((t) => t.id === "TSK-GAI-NODOMAIN")).toBe(true);
    });
    expect(result.current.tasks.some((t) => t.id === "TSK-OTHER-001")).toBe(false);

    render(
      <>
        <InternOverviewView
          profile={result.current.profile}
          tasks={result.current.tasks}
          projects={result.current.projects}
          schedule={result.current.schedule}
          attendance={result.current.attendance}
          activities={result.current.activities}
          onSelectTab={vi.fn()}
          onOpenTaskModal={vi.fn()}
          onOpenProjectModal={vi.fn()}
        />
        <InternTasksView
          tasks={result.current.tasks}
          onUpdateStatus={vi.fn()}
          onSubmitWork={vi.fn()}
          onOpenTaskModal={vi.fn()}
        />
        <InternCalendarView schedule={result.current.schedule} tasks={result.current.tasks} />
      </>
    );

    expect(screen.getAllByText("Client brief extractor").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Domainless Direct Task").length).toBeGreaterThan(0);
    expect(screen.queryByText("Other Intern Secret Task")).toBeNull();
  });

  it("renders tasks cleanly in My Work and displays task due dates in Calendar", () => {
    const sampleTasks = [
      {
        id: "TSK-101",
        taskCode: "GAI-001",
        title: "Client brief extractor",
        project: "Introductory Task",
        assignedDate: "2026-12-10",
        dueDate: "2026-12-13",
        priority: "Medium" as const,
        status: "Not Started" as const,
        description: "Extract client brief.",
        deliverables: [],
        attachments: [],
      },
    ];

    render(
      <>
        <InternTasksView
          tasks={sampleTasks}
          onUpdateStatus={vi.fn()}
          onSubmitWork={vi.fn()}
          onOpenTaskModal={vi.fn()}
        />
        <InternCalendarView schedule={[]} tasks={sampleTasks} />
      </>
    );

    expect(screen.getAllByText("Client brief extractor").length).toBeGreaterThan(0);
    expect(screen.getAllByText("GAI-001").length).toBeGreaterThan(0);
  });
});

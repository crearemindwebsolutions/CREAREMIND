import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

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
      delete: () => ({
        eq: (col: string, val: any) => {
          mockRows.current = mockRows.current.filter((row) => row[col] !== val);
          return Promise.resolve({ error: null });
        },
      }),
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

import { AdminInternAnnouncementsView } from "@/components/admin/AdminInternAnnouncementsView";
import { InternAnnouncementsView } from "@/components/intern/InternAnnouncementsView";
import { InternSidebar } from "@/components/intern/InternSidebar";
import { createInitialProfile } from "@/lib/intern-data";
import { fetchInternWorkspaceSnapshot } from "@/lib/intern-cloud";

describe("Intern Announcements (Admin -> All & New Interns)", () => {
  beforeEach(() => {
    mockRows.current = [];
    if (typeof localStorage !== "undefined" && typeof localStorage.clear === "function") {
      localStorage.clear();
    }
  });

  it("shows Announcements in InternSidebar menu and switches tab on click", () => {
    const onSelectTab = vi.fn();
    render(
      <InternSidebar
        currentTab="home"
        onSelectTab={onSelectTab}
        isOpenMobile={false}
        onCloseMobile={() => {}}
        profile={createInitialProfile("Existing Intern", "existing@example.com")}
        searchPageQuery=""
        onSearchPageChange={() => {}}
        unreadAnnouncementsCount={2}
      />
    );

    const annButtons = screen.getAllByRole("button", { name: /Announcements/i });
    expect(annButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(annButtons[0]);
    expect(onSelectTab).toHaveBeenCalledWith("announcements");
  });

  it("lets Admin post an announcement and delivers it to all interns including newly joined interns in read-only chat view", async () => {
    const { unmount } = render(<AdminInternAnnouncementsView adminName="Gowthaman PR" />);

    const input = screen.getByPlaceholderText(/Type an announcement message for all interns/i);
    fireEvent.change(input, {
      target: { value: "Welcome new batch! Orientation starts Monday at 10 AM." },
    });

    const sendBtn = screen.getByRole("button", { name: /^Send$/i });
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(
        screen.getByText("Welcome new batch! Orientation starts Monday at 10 AM.")
      ).toBeTruthy();
    });

    unmount();

    // Simulate a brand-new intern (clean localStorage, fetching from cloud snapshot)
    if (typeof localStorage !== "undefined" && typeof localStorage.clear === "function") {
      localStorage.clear();
    }
    const newInternSnap = await fetchInternWorkspaceSnapshot();
    expect(newInternSnap.announcements.length).toBe(1);
    expect(newInternSnap.announcements[0].content).toBe(
      "Welcome new batch! Orientation starts Monday at 10 AM."
    );

    // Render InternAnnouncementsView as the new intern
    render(
      <InternAnnouncementsView
        announcements={newInternSnap.announcements}
        onMarkRead={() => {}}
      />
    );

    expect(
      screen.getAllByText("Welcome new batch! Orientation starts Monday at 10 AM.").length
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/Only admins can send messages in Announcements\./i)
    ).toBeTruthy();
    expect(screen.queryByPlaceholderText(/Type an announcement message/i)).toBeNull();
  });

  it("renders URLs inside announcement messages as clickable links", () => {
    render(
      <InternAnnouncementsView
        announcements={[
          {
            id: "ann-link-1",
            title: "Onboarding",
            content:
              "Follow Here: https://www.linkedin.com/company/creare-mind and visit https://www.crearemind.in/intern.",
            category: "General",
            priority: "Normal",
            author: "Gowthaman PR",
            authorRole: "Admin",
            timestamp: "Just now",
            unread: true,
          },
        ]}
        onMarkRead={() => {}}
      />
    );

    const linkedinLink = screen.getByRole("link", {
      name: "https://www.linkedin.com/company/creare-mind",
    }) as HTMLAnchorElement;
    expect(linkedinLink.href).toBe("https://www.linkedin.com/company/creare-mind");
    expect(linkedinLink.target).toBe("_blank");

    const portalLink = screen.getByRole("link", {
      name: "https://www.crearemind.in/intern",
    }) as HTMLAnchorElement;
    expect(portalLink.href).toBe("https://www.crearemind.in/intern");
    expect(portalLink.target).toBe("_blank");
  });

  it("records a view when an intern opens Announcements and displays the view count to Admin", async () => {
    const { unmount: unmountAdmin1 } = render(
      <AdminInternAnnouncementsView adminName="Gowthaman PR" />
    );

    const input = screen.getByPlaceholderText(/Type an announcement message for all interns/i);
    fireEvent.change(input, { target: { value: "Standup at 11 AM sharp." } });
    fireEvent.click(screen.getByRole("button", { name: /^Send$/i }));

    await waitFor(() => {
      expect(screen.getByText("Standup at 11 AM sharp.")).toBeTruthy();
    });
    unmountAdmin1();

    const snap = await fetchInternWorkspaceSnapshot();
    const { unmount: unmountIntern } = render(
      <InternAnnouncementsView
        announcements={snap.announcements}
        onMarkRead={() => {}}
        viewerEmail="intern1@example.com"
        viewerName="Intern One"
      />
    );

    await waitFor(() => {
      expect(
        mockRows.current.some((r) => r.resource_type === "intern_announcement_view")
      ).toBe(true);
    });
    unmountIntern();

    render(<AdminInternAnnouncementsView adminName="Gowthaman PR" />);
    const viewBtn = await waitFor(() =>
      screen.getByRole("button", { name: /1 view$/i })
    );
    expect(viewBtn).toBeTruthy();

    fireEvent.click(viewBtn);
    expect(screen.getByText(/Intern One \(intern1@example\.com\)/i)).toBeTruthy();
  });
});

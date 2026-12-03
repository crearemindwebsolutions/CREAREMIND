import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { isAdmin } from "@/lib/admin";

const mockRows = vi.hoisted(() => ({ current: [] as any[] }));

vi.mock("@/lib/supabase-public", () => {
  const queryBuilder: any = {
    select: () => queryBuilder,
    eq: () => queryBuilder,
    in: () => queryBuilder,
    or: () => queryBuilder,
    limit: () => Promise.resolve({ data: [], error: null }),
    order: () => Promise.resolve({ data: mockRows.current, error: null }),
  };
  return {
    supabasePublic: {
      from: () => queryBuilder,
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
  Link: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

import { getUserRoleAsync, sanitizeAndDedupeUsers } from "@/lib/admin-users";
import { Route as AdminRoute } from "@/routes/admin";
import { Logo, LogoMark } from "@/components/site/Logo";

function makeUser(overrides: Partial<User>): User {
  return {
    id: "user-123",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-11-18T00:00:00Z",
    ...overrides,
  } as User;
}

describe("Admin access & role resolution", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    });
    if (typeof globalThis.ResizeObserver === "undefined") {
      vi.stubGlobal(
        "ResizeObserver",
        class {
          observe() {}
          unobserve() {}
          disconnect() {}
        }
      );
    }
    mockRows.current = [];
    mockSession.user = null;
    mockSession.ready = true;
  });

  it("recognizes all whitelisted ADMIN_EMAILS and normalized admin metadata roles", () => {
    expect(isAdmin(makeUser({ email: "gowthamandharshan4@gmail.com" }))).toBe(true);
    expect(isAdmin(makeUser({ email: "crearemindwebsolutions@gmail.com" }))).toBe(true);
    expect(isAdmin(makeUser({ email: "ajith2801p@gmail.com" }))).toBe(true);
    expect(isAdmin(makeUser({ email: "admin@crearemind.in" }))).toBe(true);
    expect(
      isAdmin(makeUser({ email: "custom@crearemind.in", user_metadata: { role: "super_admin" } }))
    ).toBe(true);
    expect(
      isAdmin(makeUser({ email: "custom@crearemind.in", app_metadata: { role: "Admin" } }))
    ).toBe(true);
    expect(isAdmin(makeUser({ email: "customer@example.com" }))).toBe(false);
  });

  it("resolves newest cloud role for promoted and demoted users", async () => {
    mockRows.current = [
      {
        url: JSON.stringify({
          id: "53702161",
          email: "ajithkohli028@gmail.com",
          role: "Super Admin",
        }),
        original_filename: "ajithkohli028@gmail.com",
        created_at: "2026-12-03T15:19:29Z",
      },
      {
        url: JSON.stringify({
          id: "53702161",
          email: "ajithkohli028@gmail.com",
          role: "Customer",
        }),
        original_filename: "ajithkohli028@gmail.com",
        created_at: "2026-11-18T06:02:08Z",
      },
    ];

    await expect(getUserRoleAsync("ajithkohli028@gmail.com")).resolves.toBe("Super Admin");

    // Demoted back to Customer on newer row -> Customer must win over older Admin row
    mockRows.current = [
      {
        url: JSON.stringify({
          id: "99991111",
          email: "demoted@example.com",
          role: "Customer",
        }),
        original_filename: "demoted@example.com",
        created_at: "2026-12-03T16:00:00Z",
      },
      {
        url: JSON.stringify({
          id: "99991111",
          email: "demoted@example.com",
          role: "Admin",
        }),
        original_filename: "demoted@example.com",
        created_at: "2026-11-18T06:02:08Z",
      },
    ];

    await expect(getUserRoleAsync("demoted@example.com")).resolves.toBe("Customer");
  });

  it("preserves caller order in sanitizeAndDedupeUsers so cloud updates beat stale cache", () => {
    const deduped = sanitizeAndDedupeUsers([
      {
        id: "53702161",
        name: "Ajith Kumar",
        email: "ajithkohli028@gmail.com",
        phone: "—",
        provider: "Google OAuth",
        role: "Super Admin",
        joinedDate: "18 Nov 2026",
      },
      {
        id: "53702161",
        name: "Ajith Kumar",
        email: "ajithkohli028@gmail.com",
        phone: "—",
        provider: "Google OAuth",
        role: "Customer",
        joinedDate: "18 Nov 2026",
      },
    ]);

    expect(deduped.find((u) => u.email === "ajithkohli028@gmail.com")?.role).toBe("Super Admin");
  });

  it("allows cloud-promoted Super Admin into AdminPage without flashing Access Denied", async () => {
    mockRows.current = [
      {
        url: JSON.stringify({
          id: "53702161",
          name: "Ajith Kumar",
          email: "ajithkohli028@gmail.com",
          role: "Super Admin",
        }),
        original_filename: "ajithkohli028@gmail.com",
        created_at: "2026-12-03T15:19:29Z",
      },
    ];
    mockSession.user = makeUser({
      id: "53702161",
      email: "ajithkohli028@gmail.com",
      user_metadata: { full_name: "Ajith Kumar" },
    });

    const AdminComponent = (AdminRoute as any).options.component;
    render(<AdminComponent />);

    expect(screen.queryByText("Access Denied")).toBeNull();

    await waitFor(() => {
      expect(screen.getByText("Admin Console")).toBeTruthy();
    });
    expect(screen.queryByText("Access Denied")).toBeNull();
  });

  it("denies non-admin Customer on AdminPage", async () => {
    mockRows.current = [
      {
        url: JSON.stringify({
          id: "12345678",
          name: "Regular Client",
          email: "client@example.com",
          role: "Customer",
        }),
        original_filename: "client@example.com",
        created_at: "2026-12-03T15:19:29Z",
      },
    ];
    mockSession.user = makeUser({
      id: "12345678",
      email: "client@example.com",
    });

    const AdminComponent = (AdminRoute as any).options.component;
    render(<AdminComponent />);

    await waitFor(() => {
      expect(screen.getByText("Access Denied")).toBeTruthy();
    });
  });

  it("renders white and black logo variants matching dark and light backgrounds", () => {
    const { container: darkContainer } = render(<Logo variant="white" />);
    const darkImg = darkContainer.querySelector("img");
    expect(darkImg?.getAttribute("src")).toBe("/logo-white.png");
    expect(darkContainer.textContent).toContain("CREARE MIND");

    const { container: lightContainer } = render(<LogoMark variant="black" />);
    const lightImg = lightContainer.querySelector("img");
    expect(lightImg?.getAttribute("src")).toBe("/logo-black.png");
  });
});

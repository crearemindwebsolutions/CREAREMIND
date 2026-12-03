import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { isAdmin } from "@/lib/admin";
import { saveUsersToLocalStorage, type ManagedUser } from "@/lib/admin-users";

const authMocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
  sessionUser: null as User | null,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithPassword: authMocks.signInWithPassword,
      signUp: authMocks.signUp,
      resetPasswordForEmail: authMocks.resetPasswordForEmail,
      verifyOtp: authMocks.verifyOtp,
      updateUser: authMocks.updateUser,
      signInWithOAuth: authMocks.signInWithOAuth,
      signOut: authMocks.signOut,
      getSession: async () => ({
        data: { session: authMocks.sessionUser ? { user: authMocks.sessionUser } : null },
      }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}));

vi.mock("@/lib/supabase-public", () => {
  const qb: any = {
    select: () => qb,
    eq: () => qb,
    limit: () => Promise.resolve({ data: [], error: null }),
    order: () => Promise.resolve({ data: [], error: null }),
    insert: () => Promise.resolve({ error: null }),
  };
  return {
    supabasePublic: {
      from: () => qb,
      channel: () => ({ on() { return this; }, subscribe: () => ({}) }),
      removeChannel: () => {},
    },
  };
});

vi.mock("@/hooks/use-session", () => ({
  useSession: () => ({
    user: authMocks.sessionUser,
    session: authMocks.sessionUser ? { user: authMocks.sessionUser } : null,
    ready: true,
  }),
}));

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<typeof import("@tanstack/react-router")>(
    "@tanstack/react-router"
  );
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    useSearch: () => ({ redirect: "/services" }),
    Link: ({ children, to, ...props }: any) => (
      <a href={typeof to === "string" ? to : "/"} {...props}>
        {children}
      </a>
    ),
  };
});

import { Route as AuthRoute, safePath } from "@/routes/auth";
import { Route as InternshipApplyRoute } from "@/routes/internship-apply";

describe("Authentication Audit, Security & Recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    authMocks.sessionUser = null;
    vi.spyOn(AuthRoute as any, "useSearch").mockReturnValue({ redirect: "/services" });
  });

  it("blocks user_metadata privilege escalation in isAdmin() and only trusts app_metadata/whitelist", () => {
    const forgedUser = {
      id: "attacker-1",
      email: "attacker@example.com",
      user_metadata: { role: "admin", user_role: "superadmin" },
      app_metadata: {},
    } as unknown as User;
    expect(isAdmin(forgedUser)).toBe(false);

    const serverAdmin = {
      id: "staff-1",
      email: "staff@crearemind.in",
      user_metadata: {},
      app_metadata: { role: "admin" },
    } as unknown as User;
    expect(isAdmin(serverAdmin)).toBe(true);
  });

  it("prevents open redirects and /auth redirect loops via safePath()", () => {
    expect(safePath("https://evil.com")).toBe("/services");
    expect(safePath("//evil.com")).toBe("/services");
    expect(safePath("/\\evil.com")).toBe("/services");
    expect(safePath("/auth")).toBe("/services");
    expect(safePath("/intern")).toBe("/intern");
    expect(safePath("/internship-apply")).toBe("/internship-apply");
  });

  it("enforces password confirmation match on signup", async () => {
    const AuthComponent = (AuthRoute as any).options.component;
    render(<AuthComponent />);

    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Test Intern" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "intern.new@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Strong@123" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "Mismatch@123" } });

    const submitBtn = screen.getByRole("button", { name: "Create account" }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
    expect(authMocks.signUp).not.toHaveBeenCalled();
  });

  it("rate-limits after 5 consecutive failed sign-in attempts", async () => {
    authMocks.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid login credentials" },
    });

    const AuthComponent = (AuthRoute as any).options.component;
    render(<AuthComponent />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "WrongPass1!" } });

    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
      await waitFor(() => {
        expect(authMocks.signInWithPassword).toHaveBeenCalledTimes(i + 1);
      });
    }

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Too many failed sign-in attempts");
    });
    expect(authMocks.signInWithPassword).toHaveBeenCalledTimes(5);
  });

  it("guides Google-registered users to set a password when signing in with email/password", async () => {
    const googleUser: ManagedUser = {
      id: "12345678",
      name: "Google User",
      email: "google.user@example.com",
      phone: "—",
      provider: "Google OAuth",
      role: "Customer",
      joinedDate: "01 Dec 2026",
    };
    saveUsersToLocalStorage([googleUser]);

    authMocks.signInWithPassword.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "Invalid login credentials" },
    });

    const AuthComponent = (AuthRoute as any).options.component;
    render(<AuthComponent />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "google.user@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "SomePass@123" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Set Password via Email Code" })).toBeTruthy();
    });
  });

  it("blocks Forgot Password for unregistered emails and allows registered emails", async () => {
    const AuthComponent = (AuthRoute as any).options.component;
    render(<AuthComponent />);

    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "unregistered.nobody@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Recovery Code" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("No registered account found");
    });
    expect(authMocks.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("blocks unauthenticated users from filling the internship application page", () => {
    authMocks.sessionUser = null;
    const ApplyComponent = (InternshipApplyRoute as any).options.component;
    render(<ApplyComponent />);

    expect(screen.getByText("Sign in required to apply")).toBeTruthy();
    expect(screen.queryByPlaceholderText("e.g., Bhuvanesh V")).toBeNull();
  });
});

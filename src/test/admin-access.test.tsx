import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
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

const mockEnrollment = vi.hoisted(() => ({ current: { role: "Customer", applications: [] as any[], offerLetters: [] as any[], multiDomainHold: false } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: {
    getSession: async () => ({ data: { session: mockSession.user ? { user: mockSession.user, access_token: "synthetic-test-token" } : null } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    signOut: async () => ({ error: null }),
  } },
}));
vi.mock("@/lib/intern-enrollment-client", () => ({ fetchOwnInternEnrollment: async () => mockEnrollment.current }));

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
  useRouterState: ({ select }: any) => select({ location: { pathname: "/" } }),
  Link: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

import { getUserRoleAsync, sanitizeAndDedupeUsers } from "@/lib/admin-users";
import { Route as AdminRoute } from "@/routes/admin";
import { Logo, LogoMark } from "@/components/site/Logo";
import { AdminInvoicesView } from "@/components/admin/AdminInvoicesView";
import type { AdminInvoice } from "@/lib/admin-invoices";
import { AdminOfferLettersView } from "@/components/admin/AdminOfferLettersView";
import {
  buildOfferLetterGmailUrl,
  fetchOfferLettersForIntern,
  generateUniqueOfferId,
  saveStoredOfferLetters,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import { OfferLetterDocument } from "@/components/admin/OfferLetterDocument";
import {
  formatOfferIssueDate,
  formatOfferPeriodDate,
  sanitizeOfferFilename,
  suggestEndDateIso,
} from "@/lib/offer-letter.utils";
import { handleSendOfferLetterRequest } from "@/lib/server-email";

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
    mockEnrollment.current = { role: "Customer", applications: [], offerLetters: [], multiDomainHold: false };
  });

  it("recognizes all whitelisted ADMIN_EMAILS and normalized admin metadata roles", () => {
    expect(isAdmin(makeUser({ email: "gowthamandharshan4@gmail.com" }))).toBe(true);
    expect(isAdmin(makeUser({ email: "crearemindwebsolutions@gmail.com" }))).toBe(true);
    expect(isAdmin(makeUser({ email: "ajith2801p@gmail.com" }))).toBe(true);
    expect(isAdmin(makeUser({ email: "admin@crearemind.in" }))).toBe(true);
    expect(
      isAdmin(makeUser({ email: "custom@crearemind.in", user_metadata: { role: "super_admin" } }))
    ).toBe(false);
    expect(
      isAdmin(makeUser({ email: "custom@crearemind.in", app_metadata: { role: "Admin" } }))
    ).toBe(true);
    expect(isAdmin(makeUser({ email: "customer@example.com" }))).toBe(false);
  });

  it("does not grant ordinary clients roles from the mutable legacy directory", async () => {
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

    mockSession.user = makeUser({ email: "ajithkohli028@gmail.com" });
    await expect(getUserRoleAsync("ajithkohli028@gmail.com")).resolves.toBe("Customer");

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

  it("allows a verified app-metadata administrator into AdminPage", async () => {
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
      app_metadata: { role: "Super Admin" },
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

  it("renders maroon Creare Mind invoice template in document.body portal with dynamic values", async () => {
    const sampleInvoice: AdminInvoice = {
      id: "CM-INV-2026-501",
      type: "Tax Invoice",
      invoiceNumber: "CM/2026/501",
      clientName: "Rohan Mehta",
      clientCompany: "Mehta Retail",
      clientEmail: "rohan@mehtaretail.in",
      clientPhone: "+91 98765 43210",
      issueDate: "2026-12-03",
      dueDate: "2026-12-10",
      status: "Pending",
      items: [
        { id: "1", description: "Custom POS Billing App", quantity: 2, rate: 15000, amount: 30000 },
      ],
      subtotal: 30000,
      gstPercent: 18,
      gstAmount: 5400,
      total: 35400,
      amountPaid: 0,
      currency: "INR",
      notes: "Phase 1 payment due on delivery.",
      upiId: "6382068495@upi",
      createdAt: Date.now(),
    };

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    render(
      <AdminInvoicesView
        invoices={[sampleInvoice]}
        onInvoicesChange={vi.fn()}
        adminEmail="gowthamandharshan4@gmail.com"
      />
    );

    const previewBtn = screen.getByTitle("Preview & Print Invoice");
    fireEvent.click(previewBtn);

    const portal = document.getElementById("printable-invoice-portal");
    const sheet = document.getElementById("printable-invoice-sheet");
    expect(portal).toBeTruthy();
    expect(sheet).toBeTruthy();
    expect(sheet?.textContent).toContain("INVOICE");
    expect(sheet?.textContent).toContain("Where Ideas Become Iconic Digital Products");
    expect(sheet?.textContent).toContain("CM/2026/501");
    expect(sheet?.textContent).toContain("03/12/2026");
    expect(sheet?.textContent).toContain("Rohan Mehta");
    expect(sheet?.textContent).toContain("Custom POS Billing App");
    expect(sheet?.textContent).toContain("Phase 1 payment due on delivery.");
    expect(sheet?.textContent).toContain("+91 63820 68495");
    expect(sheet?.textContent).toContain("www.crearemind.in");
    expect(sheet?.textContent).toContain("support@crearemind.in");
    expect(sheet?.textContent).not.toContain("Aaron Loeb");
    expect(sheet?.textContent).not.toContain("Studio Shodwe");
    expect(sheet?.textContent).toContain("Tax (18%)");
    expect(sheet?.textContent).toContain("₹35,400");

    // Toggle to Without Tax right inside the invoice preview
    fireEvent.click(screen.getByText("Without Tax"));
    expect(sheet?.textContent).not.toContain("Tax (18%)");
    expect(sheet?.textContent).toContain("₹30,000");

    // Toggle back to With Tax
    fireEvent.click(screen.getByText(/With Tax/i));
    expect(sheet?.textContent).toContain("Tax (18%)");
    expect(sheet?.textContent).toContain("₹35,400");

    fireEvent.click(screen.getByText("Print / Save PDF"));
    await waitFor(() => {
      expect(printSpy).toHaveBeenCalledTimes(1);
    });
    printSpy.mockRestore();
  });

  it("does not fake Email Dispatched and opens Gmail compose when server mailer is unconfigured", async () => {
    const sampleOffer: OfferLetterRecord = {
      id: "CM-OFR-90001",
      candidateName: "Karthik S",
      candidateEmail: "karthik@example.com",
      candidatePhone: "+91 98765 43210",
      collegeName: "Anna University",
      domain: "Full-Stack Web",
      roleTitle: "Full-Stack Web Intern",
      duration: "1 Month",
      startDate: "05 Dec 2026",
      endDate: "04 Jan 2027",
      stipend: "Performance-Based",
      workMode: "Remote",
      mentorName: "Gowthaman PR",
      issuedDate: "03 Dec 2026",
      emailStatus: "Sent",
      timestamp: Date.now(),
    };

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          sent: false,
          reason: "Server email provider (RESEND_API_KEY) is not configured",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const onOfferLettersChange = vi.fn();

    render(
      <AdminOfferLettersView
        offerLetters={[sampleOffer]}
        onOfferLettersChange={onOfferLettersChange}
        applications={[]}
        adminEmail="gowthamandharshan4@gmail.com"
      />
    );

    const gmailLink = screen.getByRole("link", { name: /Gmail/i });
    expect(gmailLink.getAttribute("href")).toBe(buildOfferLetterGmailUrl(sampleOffer));
    expect(gmailLink.getAttribute("href")).toContain("https://mail.google.com/mail/");

    fireEvent.click(screen.getByRole("button", { name: /Send Email/i }));

    await waitFor(() => {
      expect(onOfferLettersChange).toHaveBeenCalled();
      expect(openSpy).toHaveBeenCalledWith(
        buildOfferLetterGmailUrl(sampleOffer),
        "_blank",
        "noopener,noreferrer"
      );
    });

    const updatedList = onOfferLettersChange.mock.calls[0][0] as OfferLetterRecord[];
    expect(updatedList[0].emailStatus).toBe("Pending Activation");

    fetchMock.mockRestore();
    openSpy.mockRestore();
  });

  it("enforces admin JWT auth on /api/send-offer-letter and dispatches via Resend when RESEND_API_KEY is present", async () => {
    const reqPayload = {
      id: "CM-OFR-90002",
      candidateName: "Priya R",
      candidateEmail: "priya@example.com",
      roleTitle: "UI/UX Intern",
      domain: "Product Design",
      duration: "2 Months",
      startDate: "10 Dec 2026",
      endDate: "10 Feb 2027",
      workMode: "Hybrid",
      mentorName: "Gowthaman PR",
      offerUrl: "https://crearemind.in/offer-letter?id=CM-OFR-90002",
    };

    // Unauthenticated -> 401
    const unauthRes = await handleSendOfferLetterRequest(
      new Request("https://crearemind.in/api/send-offer-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqPayload),
      }),
      {}
    );
    expect(unauthRes.status).toBe(401);

    // Non-admin user -> 403
    const nonAdminFetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "u-cust", email: "cust@example.com" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const forbiddenRes = await handleSendOfferLetterRequest(
      new Request("https://crearemind.in/api/send-offer-letter", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer customer_jwt",
        },
        body: JSON.stringify(reqPayload),
      }),
      {}
    );
    expect(forbiddenRes.status).toBe(403);
    nonAdminFetch.mockRestore();

    // Admin without RESEND_API_KEY -> honest { sent: false }
    const adminNoKeyFetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "u-adm", email: "gowthamandharshan4@gmail.com" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const noKeyRes = await handleSendOfferLetterRequest(
      new Request("https://crearemind.in/api/send-offer-letter", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer admin_jwt",
        },
        body: JSON.stringify(reqPayload),
      }),
      {}
    );
    const noKeyData = (await noKeyRes.json()) as { sent: boolean; reason?: string };
    expect(noKeyData.sent).toBe(false);
    expect(noKeyData.reason).toContain("RESEND_API_KEY");
    adminNoKeyFetch.mockRestore();

    // Admin with API key -> posts to api.resend.com/emails
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "u-adm", email: "gowthamandharshan4@gmail.com" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "re_12345" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    const withKeyRes = await handleSendOfferLetterRequest(
      new Request("https://crearemind.in/api/send-offer-letter", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer admin_jwt",
        },
        body: JSON.stringify(reqPayload),
      }),
      { RESEND_API_KEY: "re_test_key" }
    );
    const withKeyData = (await withKeyRes.json()) as { sent: boolean; provider?: string; id?: string };
    expect(withKeyData).toEqual({ sent: true, provider: "resend", id: "re_12345" });
    fetchMock.mockRestore();
  });

  it("generates unique Offer IDs across consecutive interns", async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const id = await generateUniqueOfferId();
      expect(id).toMatch(/^CM-OFR-[0-9A-F]{6}$/);
      expect(ids.has(id)).toBe(false);
      ids.add(id);
    }
  });

  it("calculates calendar-month durations, formats dates, and sanitizes export filenames", () => {
    expect(suggestEndDateIso("2026-01-31", "1 Month")).toBe("2026-02-28");
    expect(suggestEndDateIso("2026-11-01", "1 Month")).toBe("2026-12-01");
    expect(suggestEndDateIso("2026-11-01", "15 Days")).toBe("2026-11-16");
    expect(suggestEndDateIso("2026-11-01", "3 Months")).toBe("2027-02-01");
    expect(formatOfferIssueDate("03 Dec 2026")).toBe("2026-12-03");
    expect(formatOfferPeriodDate("2026-11-01")).toBe("01-Nov-2026");
    expect(sanitizeOfferFilename("Bhuvanesh V", "pdf")).toBe(
      "CREARE_MIND_Offer_Letter_Bhuvanesh_V.pdf"
    );
    expect(sanitizeOfferFilename("A. K. / Test*Name", "png")).toBe(
      "CREARE_MIND_Offer_Letter_A_K_Test_Name.png"
    );
  });

  it("renders OfferLetterDocument with dynamic intern details and filters intern access", async () => {
    const issuedRec: OfferLetterRecord = {
      id: "CM-OFR-A7B291",
      candidateName: "Ananya Subramanian",
      candidateEmail: "ananya@example.com",
      candidatePhone: "+91 98765 00001",
      collegeName: "PSG Tech",
      domain: "Fullstack Development",
      roleTitle: "Fullstack Development Intern",
      duration: "2 Months",
      startDate: "2026-12-01",
      endDate: "2027-02-01",
      stipend: "₹8,000 / month",
      workMode: "Virtual",
      mentorName: "Gowthaman PR",
      issuedDate: "2026-12-01",
      emailStatus: "Sent",
      status: "issued",
      timestamp: Date.now(),
    };

    const { container } = render(<OfferLetterDocument record={issuedRec} />);
    expect(container.textContent).toContain("Dear Ananya Subramanian,");
    expect(container.textContent).toContain("CM-OFR-A7B291");
    expect(container.textContent).toContain("01-Dec-2026");
    expect(container.textContent).toContain("01-Feb-2027");
    expect(container.textContent).toContain("₹8,000 / month");
    expect(container.textContent).not.toContain("Bhuvanesh V");

    const records: OfferLetterRecord[] = [
      issuedRec,
      { ...issuedRec, id: "CM-OFR-DRAFT1", status: "draft" },
      { ...issuedRec, id: "CM-OFR-REVOKED1", status: "revoked" },
      { ...issuedRec, id: "CM-OFR-OTHER1", candidateEmail: "other@example.com" },
    ];
    mockRows.current = records.map((r) => ({ url: JSON.stringify(r), created_at: new Date().toISOString() }));
    mockSession.user = makeUser({ email: "ananya@example.com" });
    mockEnrollment.current = { role: "Intern", applications: [], offerLetters: [issuedRec], multiDomainHold: false };
    expect(await fetchOfferLettersForIntern("other@example.com")).toEqual([]);
    const ananyaOffers = await fetchOfferLettersForIntern("ananya@example.com");
    expect(ananyaOffers.map((o) => o.id)).toEqual(["CM-OFR-A7B291"]);
    mockRows.current = [];
  });
});

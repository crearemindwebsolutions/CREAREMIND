import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor, fireEvent } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: Record<string, unknown>) => ({
    ...opts,
    useSearch: () => ({}),
  }),
  Link: ({ children, to, ...rest }: { children: React.ReactNode; to: string; [k: string]: unknown }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/supabase-public", () => ({
  supabasePublic: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: async () => ({ data: [], error: null }),
          }),
        }),
      }),
      delete: () => ({ eq: async () => ({ error: null }) }),
      insert: async () => ({ error: null }),
    }),
    channel: () => ({
      on: () => ({
        subscribe: () => ({}),
      }),
    }),
    removeChannel: () => {},
  },
}));

import {
  getDomainAvailability,
  getStoredApplicationPortalOpen,
  getStoredMultiDomainHold,
  hasMultipleAppliedDomains,
  MANAGED_DOMAINS_EVENT,
  saveStoredApplicationPortalOpen,
  saveStoredMultiDomainHold,
  saveStoredManagedDomains,
  type ManagedInternDomain,
} from "@/lib/intern-domains";
import { CareersPage } from "@/routes/careers";
import { InstructionsPage } from "@/routes/instructions";
import { InternshipApplyPage } from "@/routes/internship-apply";
import { InternWorkspacePage } from "@/routes/intern";
import { AdminManageDomainsView } from "@/components/admin/AdminManageDomainsView";
import { AdminInternApplicationsView } from "@/components/admin/AdminInternApplicationsView";
import * as internAppsLib from "@/lib/intern-applications";
import * as offerLettersLib from "@/lib/offer-letters";

describe("Manage Domain sync to Career & Application pages", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, String(v)),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
      },
      configurable: true,
    });
  });

  it("computes slot limits and open/paused availability accurately", () => {
    const domains: ManagedInternDomain[] = [
      {
        id: "dom-1",
        name: "Generative AI",
        maxApplications: 2,
        isOpen: true,
        updatedAt: Date.now(),
      },
      {
        id: "dom-2",
        name: "Rust Systems",
        maxApplications: 5,
        isOpen: false,
        updatedAt: Date.now(),
      },
    ];

    const apps = [
      { domain: "Generative AI", isDeleted: false },
      { domain: "Generative AI", isDeleted: false },
      { domain: "Generative AI", isDeleted: true }, // deleted should not count
    ];

    const genAi = getDomainAvailability("Generative AI", domains, apps);
    expect(genAi.currentCount).toBe(2);
    expect(genAi.isFull).toBe(true);
    expect(genAi.remaining).toBe(0);

    const rust = getDomainAvailability("Rust Systems", domains, apps);
    expect(rust.isOpen).toBe(false);
    expect(rust.isFull).toBe(false);
    expect(rust.remaining).toBe(5);
  });

  it("updates CareersPage live when domains are added, edited, paused, or removed", async () => {
    const initial: ManagedInternDomain[] = [
      {
        id: "dom-ai",
        name: "Generative AI",
        description: "Build production RAG pipelines.",
        maxApplications: 3,
        isOpen: true,
        badge: "Hot",
        updatedAt: Date.now(),
      },
    ];
    saveStoredManagedDomains(initial);

    render(<CareersPage />);
    expect(screen.getByText("Generative AI Intern")).toBeTruthy();
    expect(screen.getByText("Build production RAG pipelines.")).toBeTruthy();
    expect(screen.getByText("Hot")).toBeTruthy();
    expect(screen.getByText("3 slots left")).toBeTruthy();

    // Admin adds a new paused domain and removes Generative AI
    act(() => {
      saveStoredManagedDomains([
        {
          id: "dom-cloud",
          name: "Cloud DevOps",
          description: "Manage Kubernetes & CI/CD pipelines.",
          maxApplications: 10,
          isOpen: false,
          updatedAt: Date.now(),
        },
      ]);
    });

    await waitFor(() => {
      expect(screen.queryByText("Generative AI Intern")).toBeNull();
    });
    expect(screen.getByText("Cloud DevOps Intern")).toBeTruthy();
    expect(screen.getByText("Manage Kubernetes & CI/CD pipelines.")).toBeTruthy();
    expect(screen.getByText("Applications Paused")).toBeTruthy();
  });

  it("updates InstructionsPage live when managed domains change", () => {
    const listener = vi.fn();
    window.addEventListener(MANAGED_DOMAINS_EVENT, listener);

    saveStoredManagedDomains([
      {
        id: "dom-1",
        name: "AI Automations",
        maxApplications: null,
        isOpen: true,
        updatedAt: Date.now(),
      },
      {
        id: "dom-2",
        name: "Embedded Systems",
        maxApplications: null,
        isOpen: false,
        updatedAt: Date.now(),
      },
    ]);

    render(<InstructionsPage />);
    expect(screen.getByText("AI Automations")).toBeTruthy();
    expect(screen.getByText("Embedded Systems")).toBeTruthy();
    expect(screen.getByText("Paused")).toBeTruthy();
    expect(listener).toHaveBeenCalledTimes(1);

    window.removeEventListener(MANAGED_DOMAINS_EVENT, listener);
  });

  it("disables applications on CareersPage & InternshipApplyPage with Application Closed text when Admin disables the application form", async () => {
    saveStoredManagedDomains([
      {
        id: "dom-1",
        name: "Frontend Development",
        maxApplications: 10,
        isOpen: true,
        updatedAt: Date.now(),
      },
    ]);

    render(
      <AdminManageDomainsView
        domains={[
          {
            id: "dom-1",
            name: "Frontend Development",
            maxApplications: 10,
            isOpen: true,
            updatedAt: Date.now(),
          },
        ]}
        applications={[]}
        onDomainsChange={vi.fn()}
        adminEmail="admin@crearemind.in"
      />
    );

    const disableBtn = screen.getByRole("button", { name: /Disable Application Form/i });
    fireEvent.click(disableBtn);

    await waitFor(() => {
      expect(getStoredApplicationPortalOpen()).toBe(false);
      expect(screen.getByRole("button", { name: /Enable Application Form/i })).toBeTruthy();
    });

    const { unmount } = render(<CareersPage />);
    expect(screen.getAllByText(/Application Closed/i).length).toBeGreaterThanOrEqual(3);
    unmount();

    saveStoredApplicationPortalOpen(false);
    render(<InternshipApplyPage />);
    expect(screen.getAllByText(/Application Closed/i).length).toBeGreaterThanOrEqual(2);
  });

  it("holds Intern Dashboard for multi-domain applicants and shows Admin WhatsApp contact when Hold Multi Domain Acc is enabled", async () => {
    const multiApps: internAppsLib.InternshipApplication[] = [
      {
        id: "CM-INT-1",
        email: "multi@crearemind.in",
        fullName: "Multi Intern",
        gender: "Female",
        contactNumber: "9999999999",
        country: "India",
        collegeName: "ABC Tech",
        qualification: "B.Tech",
        currentYear: "3rd Year",
        domain: "Frontend Development",
        referralSource: "LinkedIn",
        followedLinkedIn: "Yes",
        joinedWhatsApp: "Yes",
        submittedAt: Date.now(),
        status: "Approved as Intern",
      },
      {
        id: "CM-INT-2",
        email: "multi@crearemind.in",
        fullName: "Multi Intern",
        gender: "Female",
        contactNumber: "9999999999",
        country: "India",
        collegeName: "ABC Tech",
        qualification: "B.Tech",
        currentYear: "3rd Year",
        domain: "Backend Development",
        referralSource: "LinkedIn",
        followedLinkedIn: "Yes",
        joinedWhatsApp: "Yes",
        submittedAt: Date.now(),
        status: "Pending Review",
      },
    ];

    expect(hasMultipleAppliedDomains("multi@crearemind.in", multiApps)).toBe(true);
    expect(hasMultipleAppliedDomains("single@crearemind.in", multiApps)).toBe(false);

    const { unmount } = render(
      <AdminInternApplicationsView
        applications={multiApps}
        onApplicationsChange={vi.fn()}
        onAppointInternUser={vi.fn()}
        adminEmail="admin@crearemind.in"
      />
    );

    const holdBtn = screen.getByRole("button", { name: /Hold Multi Domain Acc/i });
    fireEvent.click(holdBtn);

    await waitFor(() => {
      expect(getStoredMultiDomainHold()).toBe(true);
      expect(screen.getByRole("button", { name: /Release Multi Domain Hold/i })).toBeTruthy();
    });
    unmount();

    saveStoredMultiDomainHold(true);
    vi.spyOn(internAppsLib, "getStoredApplications").mockReturnValue(multiApps);
    vi.spyOn(internAppsLib, "fetchApplicationsFromCloud").mockResolvedValue(multiApps);
    vi.spyOn(offerLettersLib, "getStoredOfferLetters").mockReturnValue([]);
    vi.spyOn(offerLettersLib, "fetchOfferLettersForIntern").mockResolvedValue([]);

    render(
      <InternWorkspacePage
        user={{ email: "multi@crearemind.in" }}
        managedUser={{
          id: "12345678",
          name: "Multi Intern",
          email: "multi@crearemind.in",
          phone: "9999999999",
          provider: "Google OAuth",
          role: "Intern",
          joinedDate: "Dec 2026",
        }}
      />
    );

    expect(screen.getByText(/Intern Dashboard On Hold/i)).toBeTruthy();
    expect(screen.getByText(/\+91 91235 99849/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Contact Admin on WhatsApp/i })).toBeTruthy();
  });
});

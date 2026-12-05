import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";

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
  },
}));

import {
  getDomainAvailability,
  MANAGED_DOMAINS_EVENT,
  saveStoredManagedDomains,
  type ManagedInternDomain,
} from "@/lib/intern-domains";
import { CareersPage } from "@/routes/careers";
import { InstructionsPage } from "@/routes/instructions";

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
});

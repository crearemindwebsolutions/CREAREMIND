import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mockState = vi.hoisted(() => ({
  rows: [] as Array<{
    id: string;
    public_id: string;
    resource_type: string;
    url: string;
    created_at: string;
  }>,
  deletedIds: [] as string[],
}));

vi.mock("@/lib/supabase-public", () => {
  const createBuilder = () => {
    const queryBuilder: any = {
      select: () => queryBuilder,
      order: () => queryBuilder,
      limit: () => Promise.resolve({ data: mockState.rows, error: null }),
      delete: () => ({
        in: (_col: string, ids: string[]) => {
          mockState.deletedIds.push(...ids);
          mockState.rows = mockState.rows.filter((r) => !ids.includes(r.id));
          return Promise.resolve({ error: null });
        },
      }),
    };
    return queryBuilder;
  };
  return {
    supabasePublic: {
      from: () => createBuilder(),
    },
  };
});

import { AdminDatabaseStatusView } from "@/components/admin/AdminDatabaseStatusView";

describe("AdminDatabaseStatusView", () => {
  beforeEach(() => {
    mockState.deletedIds = [];
    mockState.rows = [
      {
        id: "1",
        public_id: "CREARE_USER_a@example.com",
        resource_type: "user_account",
        url: '{"email":"a@example.com"}',
        created_at: "2026-12-07T10:00:00Z",
      },
      {
        id: "2",
        public_id: "CREARE_USER_a@example.com",
        resource_type: "user_account",
        url: '{"email":"a@example.com"}',
        created_at: "2026-12-06T10:00:00Z",
      },
      {
        id: "3",
        public_id: "RES_1",
        resource_type: "intern_resume",
        url: "x".repeat(2048),
        created_at: "2026-12-07T09:00:00Z",
      },
    ];
  });

  it("renders database health, usage vs max caps, breakdown, and cleans duplicates", async () => {
    render(<AdminDatabaseStatusView />);

    await waitFor(() => {
      expect(screen.getByText(/Healthy/i)).toBeTruthy();
    });

    expect(screen.getByText(/Max 500 MB/i)).toBeTruthy();
    expect(screen.getByText(/Max 50,000 MAU/i)).toBeTruthy();
    expect(screen.getByText(/Active Systems, Storage & Quotas/i)).toBeTruthy();
    expect(screen.getAllByText(/Google Cloud SQL/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Google Cloud Storage/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Resend Email Service/i)).toBeTruthy();
    expect(screen.getByText(/Cloudinary Media CDN/i)).toBeTruthy();
    expect(screen.getByText(/3 total rows in media/i)).toBeTruthy();
    expect(screen.getByText(/intern_resume/i)).toBeTruthy();

    const cleanBtn = screen.getByRole("button", { name: /Clean Duplicate Rows \(1\)/i });
    fireEvent.click(cleanBtn);

    await waitFor(() => {
      expect(mockState.deletedIds).toEqual(["2"]);
      expect(screen.getByText(/2 total rows in media/i)).toBeTruthy();
    });
  });
});

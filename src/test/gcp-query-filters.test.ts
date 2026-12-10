import { describe, expect, it, vi } from "vitest";
import { createGcpClient } from "@/lib/supabase-public";
import { buildWhereClause } from "@/lib/server-gcp-db";

describe("GCP backend query builder & SQL WHERE translation", () => {
  it("supports .or() and .ilike() on createGcpClient() without throwing", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            url: JSON.stringify({ email: "intern.user@gmail.com", role: "Intern" }),
            original_filename: "intern.user@gmail.com",
          },
        ],
        error: null,
      }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    const gcp = createGcpClient();
    const res1 = await gcp
      .from("media")
      .select("url, original_filename, created_at")
      .eq("resource_type", "user_account")
      .or("public_id.eq.CREARE_USER_intern_user_gmail_com,original_filename.ilike.%intern.user@gmail.com%")
      .order("created_at", { ascending: false });

    expect(res1.error).toBeNull();
    expect(res1.data).toHaveLength(1);
    const body1 = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(body1.filters).toEqual([
      { op: "eq", column: "resource_type", value: "user_account" },
      {
        op: "or",
        column: "",
        value: "public_id.eq.CREARE_USER_intern_user_gmail_com,original_filename.ilike.%intern.user@gmail.com%",
      },
    ]);

    const res2 = await gcp
      .from("media")
      .select("resource_type, url, public_id")
      .in("resource_type", ["intern_offer_letter", "internship_application"])
      .ilike("original_filename", "intern.user@gmail.com");

    expect(res2.error).toBeNull();
    const body2 = JSON.parse(fetchSpy.mock.calls[1][1].body);
    expect(body2.filters).toEqual([
      {
        op: "in",
        column: "resource_type",
        value: ["intern_offer_letter", "internship_application"],
      },
      { op: "ilike", column: "original_filename", value: "intern.user@gmail.com" },
    ]);

    vi.unstubAllGlobals();
  });

  it("translates .or() and .ilike() filters into parameterized SQL safely", () => {
    const where1 = buildWhereClause("media", [
      { op: "eq", column: "resource_type", value: "user_account" },
      {
        op: "or",
        column: "",
        value: "public_id.eq.CREARE_USER_intern_user_gmail_com,original_filename.ilike.%intern.user@gmail.com%",
      },
    ]);

    expect(where1.sql).toBe(
      'WHERE "resource_type" = $1 AND ("public_id" = $2 OR "original_filename"::text ILIKE $3)'
    );
    expect(where1.values).toEqual([
      "user_account",
      "CREARE_USER_intern_user_gmail_com",
      "%intern.user@gmail.com%",
    ]);

    const where2 = buildWhereClause("media", [
      { op: "in", column: "resource_type", value: ["intern_offer_letter", "internship_application"] },
      { op: "ilike", column: "original_filename", value: "intern.user@gmail.com" },
      { op: "or", column: "", value: "unknown_col.eq.bad,public_id.eq.VALID_ID" },
    ]);

    expect(where2.sql).toBe(
      'WHERE "resource_type" = ANY($1) AND "original_filename"::text ILIKE $2 AND ("public_id" = $3)'
    );
    expect(where2.values).toEqual([
      ["intern_offer_letter", "internship_application"],
      "intern.user@gmail.com",
      "VALID_ID",
    ]);
  });
});

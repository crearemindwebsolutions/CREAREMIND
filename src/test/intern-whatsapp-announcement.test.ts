
import { afterEach, describe, expect, it, vi } from "vitest";

const query = vi.hoisted(() => vi.fn());
vi.mock("./../lib/server-gcp-db", () => ({ getCloudSqlPool: () => ({ query }) }));

import { handleInternWhatsAppRequest, hasCompletedInternTask, verifiedWhatsAppInvite } from "../lib/server-intern-whatsapp";

const email = "qa-intern@example.invalid";
const invite = "https://chat.whatsapp.com/AAAAAAAAAAAAAAAAAAAAAA";
const req = (withToken = true) => new Request("https://www.crearemind.in/api/intern-whatsapp-announcements", {
  headers: withToken ? { Authorization: "Bearer valid-test-intern-token-123" } : undefined,
});
const row = (status: string, assignedTo = email, isDeleted = false) => ({
  url: JSON.stringify({ status, assignedTo, isDeleted }),
});
afterEach(() => { vi.restoreAllMocks(); query.mockReset(); });

describe("Private WhatsApp button eligibility", () => {
  it("accepts only owned, non-deleted Completed work", () => {
    expect(hasCompletedInternTask([row("Not Started"), row("In Progress"), row("Under Review"), row("Completed", "other@example.invalid"), row("Completed", email, true), { url: "bad-json" }], email)).toBe(false);
    expect(hasCompletedInternTask([row("Under Review"), row("Completed", " QA-INTERN@EXAMPLE.INVALID ")], email)).toBe(true);
  });
  it("only accepts a WhatsApp group invite URL", () => {
    expect(verifiedWhatsAppInvite(invite)).toBe(invite);
    expect(verifiedWhatsAppInvite(invite + "?next=https://external.invalid")).toBeNull();
    expect(verifiedWhatsAppInvite("https://chat.whatsapp.com.external.invalid/AAAAAAAAAAAAAAAAAAAAAA")).toBeNull();
  });
  it("does not query or reveal an invite without a session", async () => {
    const result = await handleInternWhatsAppRequest(req(false), {});
    expect(result.status).toBe(401);
    expect(await result.json()).toEqual({ invite: null });
    expect(query).not.toHaveBeenCalled();
  });
  it("makes the invite appear after a future completion without passing a client email", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ email }));
    query.mockResolvedValueOnce({ rows: [row("Under Review")] });
    const before = await handleInternWhatsAppRequest(req(), { INTERN_WHATSAPP_ANNOUNCEMENT_URL: invite });
    expect(await before.json()).toEqual({ invite: null });
    query.mockResolvedValueOnce({ rows: [row("Completed")] }).mockResolvedValueOnce({ rows: [{ value: invite }] });
    const after = await handleInternWhatsAppRequest(req(), {});
    expect(query.mock.calls[1]?.[1]).toEqual([email]);
    expect(after.headers.get("cache-control")).toContain("no-store");
    expect(await after.json()).toEqual({ invite });
  });
});

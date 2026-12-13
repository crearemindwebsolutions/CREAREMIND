
import { describe, expect, it, vi } from "vitest";
import { allowedSiteMediaSize, canonicalSiteMediaType, siteMediaMultipartRequest } from "@/lib/site-media-policy";

vi.mock("@/lib/server-email", () => ({
  verifyAdminRequest: vi.fn(async (request: Request) =>
    request.headers.get("Authorization") === "Bearer test-admin"
      ? { authorized: true, email: "admin@example.invalid" }
      : { authorized: false, reason: "Authentication required", status: 401 }
  ),
}));

import { handleSiteMediaUploadRequest, makeSiteMediaGrant, readSiteMediaReceipt } from "@/lib/server-site-media";

const CFG = { bucket: "crearemind-test-bucket", accessKey: "test-key", secret: "test-secret" };
const ENV = { GCP_BUCKET_NAME: CFG.bucket, GCP_STORAGE_ACCESS_KEY: CFG.accessKey, GCP_STORAGE_SECRET_KEY: CFG.secret };
const actor = "admin@example.invalid";
const call = (body: object, admin = true) => handleSiteMediaUploadRequest(
  new Request("https://www.crearemind.in/api/site-media-upload", {
    method: "POST",
    headers: admin ? { Authorization: "Bearer test-admin" } : {},
    body: JSON.stringify(body),
  }),
  ENV
);

describe("Google Cloud site uploads", () => {
  it("allows existing image and large video limits without allowing unsupported types", () => {
    expect(canonicalSiteMediaType({ name: "test.PNG", type: "", size: 10 })).toBe("image/png");
    expect(canonicalSiteMediaType({ name: "movie.mp4", type: "video/mp4", size: 80 * 1024 * 1024 })).toBe("video/mp4");
    expect(allowedSiteMediaSize("video/mp4", 100 * 1024 * 1024 + 1)).toBe(false);
    expect(() => canonicalSiteMediaType({ name: "movie.txt", type: "video/mp4", size: 10 })).toThrow();
    expect(() => canonicalSiteMediaType({ name: "script.svg", type: "image/svg+xml", size: 10 })).toThrow();
  });

  it("uses a browser-compatible multipart upload without cross-origin credentials", () => {
    const form = new FormData();
    form.append("key", "test");
    const request = siteMediaMultipartRequest("https://storage.googleapis.com/test-bucket", form);
    expect(request.method).toBe("POST");
    expect(request.mode).toBe("no-cors");
    expect(request.redirect).toBe("follow");
    expect(request.credentials).toBe("omit");
  });

  it("requires an admin and rejects unsafe or oversized grant requests", async () => {
    expect((await call({ action: "create", contentType: "image/png", size: 3 }, false)).status).toBe(401);
    expect((await call({ action: "create", contentType: "image/svg+xml", size: 3 })).status).toBe(400);
    expect((await call({ action: "create", contentType: "video/mp4", size: 200 * 1024 * 1024 })).status).toBe(400);
  });

  it("restricts the signed form to one object, exact content type and exact size", () => {
    const grant = makeSiteMediaGrant(CFG, "video/mp4", 6_000_000, actor);
    const policy = JSON.parse(Buffer.from(grant.fields.policy, "base64").toString());
    expect(grant.action).toBe("https://storage.googleapis.com/crearemind-test-bucket");
    expect(grant.fields.key).toMatch(/^site-media\/uploads\/[a-f0-9-]+\.mp4$/);
    expect(policy.conditions).toContainEqual({ key: grant.fields.key });
    expect(policy.conditions).toContainEqual({ "Content-Type": "video/mp4" });
    expect(policy.conditions).toContainEqual(["content-length-range", 6_000_000, 6_000_000]);
  });

  it("rejects tampered, cross-user and expired receipts", () => {
    const now = new Date();
    const g = makeSiteMediaGrant(CFG, "image/png", 7, actor, now);
    expect(readSiteMediaReceipt(g.receipt, CFG.secret, actor, now.getTime())?.size).toBe(7);
    expect(readSiteMediaReceipt(g.receipt, CFG.secret, "other@example.invalid", now.getTime())).toBeNull();
    expect(readSiteMediaReceipt(g.receipt, CFG.secret, actor, now.getTime() + 16 * 60_000)).toBeNull();
    expect(readSiteMediaReceipt("x" + g.receipt, CFG.secret, actor, now.getTime())).toBeNull();
  });

  it("will not confirm the URL before the exact object is publicly readable", async () => {
    const g = makeSiteMediaGrant(CFG, "image/png", 12, actor);
    const fetchMock = vi.spyOn(globalThis, "fetch");
    try {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
      expect((await call({ action: "verify", receipt: g.receipt })).status).toBe(409);
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 200, headers: {
        "content-length": "11", "content-type": "image/png", "x-goog-generation": "345"
      } }));
      expect((await call({ action: "verify", receipt: g.receipt })).status).toBe(409);
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 200, headers: {
        "content-length": "12", "content-type": "image/png", "x-goog-generation": "345"
      } }));
      const success = await call({ action: "verify", receipt: g.receipt });
      expect(success.status).toBe(200);
      expect(await success.json()).toMatchObject({ publicUrl: g.action + "/" + g.fields.key });
    } finally {
      fetchMock.mockRestore();
    }
  });
});

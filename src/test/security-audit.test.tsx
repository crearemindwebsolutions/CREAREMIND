import { describe, expect, it, vi } from "vitest";
import { validateMediaUploadFile } from "@/lib/cloudinary";
import { sanitizeExternalUrl } from "@/lib/url-safety";
import { handleSendOfferLetterRequest } from "@/lib/server-email";
import serverEntry from "@/server";

describe("Website Security Regression Suite", () => {
  it("blocks unsafe file extensions, SVG XSS, empty files, and oversized uploads", () => {
    const svgFile = new File(["<svg onload=alert(1)></svg>"], "xss.svg", {
      type: "image/svg+xml",
    });
    expect(() => validateMediaUploadFile(svgFile)).toThrow(/Unsupported or unsafe file type/);

    const htmlFile = new File(["<script>alert(1)</script>"], "payload.html", {
      type: "text/html",
    });
    expect(() => validateMediaUploadFile(htmlFile)).toThrow(/Unsupported or unsafe file type/);

    const jsFile = new File(["console.log(1)"], "evil.js", {
      type: "application/javascript",
    });
    expect(() => validateMediaUploadFile(jsFile)).toThrow(/Unsupported or unsafe file type/);

    const emptyFile = new File([], "empty.png", { type: "image/png" });
    expect(() => validateMediaUploadFile(emptyFile)).toThrow(/File size must be/);

    const hugeFile = {
      name: "huge.png",
      type: "image/png",
      size: 30 * 1024 * 1024,
    } as File;
    expect(() => validateMediaUploadFile(hugeFile)).toThrow(/File size must be/);

    const validPng = new File([new Uint8Array([137, 80, 78, 71])], "logo.png", {
      type: "image/png",
    });
    expect(() => validateMediaUploadFile(validPng)).not.toThrow();
  });

  it("attaches OWASP HTTP security headers and no-store cache policy on /api/* responses", async () => {
    const res = await serverEntry.fetch(
      new Request("https://www.crearemind.in/api/send-offer-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }),
      {},
      {}
    );

    expect(res.status).toBe(401);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=()");
    expect(res.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=31536000");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });

  it("rejects oversized /api/send-offer-letter payloads with 413 and escapes HTML in email body", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "u-adm", email: "gowthamandharshan4@gmail.com" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

    const oversizedRes = await handleSendOfferLetterRequest(
      new Request("https://www.crearemind.in/api/send-offer-letter", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(12 * 1024 * 1024),
          Authorization: "Bearer admin_jwt",
        },
        body: JSON.stringify({ candidateEmail: "test@example.com" }),
      }),
      {}
    );
    expect(oversizedRes.status).toBe(413);
    fetchMock.mockRestore();

    // Verify HTML escaping against XSS in candidateName / customNote
    let sentHtml = "";
    const resendSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "u-adm", email: "gowthamandharshan4@gmail.com" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockImplementationOnce(async (_url, init) => {
        const parsed = JSON.parse(String(init?.body || "{}"));
        sentHtml = parsed.html || "";
        return new Response(JSON.stringify({ id: "re_xss_test" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      });

    const xssRes = await handleSendOfferLetterRequest(
      new Request("https://www.crearemind.in/api/send-offer-letter", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer admin_jwt",
        },
        body: JSON.stringify({
          id: "CM-OFR-XSS001",
          candidateName: "<script>alert(1)</script>",
          candidateEmail: "candidate@example.com",
          roleTitle: "Intern",
          domain: "AI",
          duration: "1 Month",
          startDate: "10-Dec-2026",
          endDate: "10-Jan-2027",
          workMode: "Virtual",
          mentorName: "Gowthaman PR",
          offerUrl: "https://crearemind.in/offer-letter?id=CM-OFR-XSS001",
          customNote: "<img src=x onerror=alert(2)>",
        }),
      }),
      { RESEND_API_KEY: "re_test_key" }
    );
    expect(xssRes.status).toBe(200);
    expect(sentHtml).not.toContain("<script>");
    expect(sentHtml).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(sentHtml).not.toContain("<img src=x");
    resendSpy.mockRestore();
  });

  it("neutralizes javascript:, data:, and vbscript: URLs while allowing safe https links", () => {
    expect(sanitizeExternalUrl("javascript:alert(1)")).toBeUndefined();
    expect(sanitizeExternalUrl("  JaVaScRiPt:alert(document.cookie)")).toBeUndefined();
    expect(sanitizeExternalUrl("java\nscript:alert(1)")).toBeUndefined();
    expect(sanitizeExternalUrl("data:text/html,<script>alert(1)</script>")).toBeUndefined();
    expect(sanitizeExternalUrl("vbscript:msgbox(1)")).toBeUndefined();
    expect(sanitizeExternalUrl("https://github.com/crearemind")).toBe("https://github.com/crearemind");
    expect(sanitizeExternalUrl("github.com/crearemind")).toBe("https://github.com/crearemind");
  });
});

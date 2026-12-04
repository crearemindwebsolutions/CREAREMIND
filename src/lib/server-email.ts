import type { User } from "@supabase/supabase-js";
import { isAdmin } from "@/lib/admin";
import { getUserRoleAsync } from "@/lib/admin-users";

export interface OfferLetterEmailPayload {
  id: string;
  candidateName: string;
  candidateEmail: string;
  roleTitle: string;
  domain: string;
  collegeName?: string;
  duration: string;
  startDate: string;
  endDate: string;
  workMode: string;
  mentorName: string;
  offerUrl: string;
  workspaceUrl?: string;
  customNote?: string;
  pdfBase64?: string;
  pdfFilename?: string;
}

export interface ServerEmailResult {
  sent: boolean;
  provider?: "resend";
  id?: string;
  reason?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

let localEnvLoaded = false;

function ensureLocalEnvLoaded(): void {
  if (localEnvLoaded) return;
  localEnvLoaded = true;
  if (typeof process === "undefined" || process.env?.["VITEST"]) return;
  const loadEnvFile = (process as unknown as { loadEnvFile?: (path?: string) => void }).loadEnvFile;
  if (typeof loadEnvFile !== "function") return;
  for (const file of [".env.local", ".env"]) {
    try {
      loadEnvFile(file);
    } catch {
      // Ignore missing env files or unsupported runtimes (e.g. Cloudflare Workers).
    }
  }
}

function readEnvValue(env: unknown, key: string): string | undefined {
  if (env && typeof env === "object" && key in env) {
    const val = (env as Record<string, unknown>)[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  if (typeof process !== "undefined") {
    if (process.env?.[key]?.trim()) {
      return process.env[key]!.trim();
    }
    ensureLocalEnvLoaded();
    if (process.env?.[key]?.trim()) {
      return process.env[key]!.trim();
    }
  }
  const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  if (metaEnv && typeof metaEnv[key] === "string" && metaEnv[key].trim()) {
    return metaEnv[key].trim();
  }
  return undefined;
}

const MAX_EMAIL_BODY_BYTES = 10 * 1024 * 1024; // 10 MB (supports A4 PDF attachment)
const EMAIL_RATE_LIMIT_WINDOW_MS = 60_000;
const EMAIL_RATE_LIMIT_MAX = 20;
const emailRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkEmailRateLimit(actorEmail: string): boolean {
  const now = Date.now();
  const key = actorEmail.toLowerCase();
  const bucket = emailRateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    emailRateBuckets.set(key, { count: 1, resetAt: now + EMAIL_RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= EMAIL_RATE_LIMIT_MAX) {
    return false;
  }
  bucket.count += 1;
  return true;
}

/** Verifies the caller's Supabase Bearer JWT and ensures they have Admin / Super Admin privileges. */
async function verifyAdminRequest(
  request: Request,
  env?: unknown
): Promise<{ authorized: true; email: string } | { authorized: false; status: number; reason: string }> {
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { authorized: false, status: 401, reason: "Authentication required" };
  }

  const supabaseUrl =
    readEnvValue(env, "SUPABASE_URL") ||
    readEnvValue(env, "VITE_SUPABASE_URL") ||
    "https://lnfdtleuoyjkqmuonhnt.supabase.co";
  const supabaseKey =
    readEnvValue(env, "SUPABASE_PUBLISHABLE_KEY") ||
    readEnvValue(env, "VITE_SUPABASE_PUBLISHABLE_KEY") ||
    "sb_publishable_hkrqISIhR1AlZbklD2QWPw_k7a-0YSm";

  try {
    const userRes = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/auth/v1/user`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!userRes.ok) {
      return { authorized: false, status: 401, reason: "Invalid or expired session token" };
    }
    const authUser = (await userRes.json().catch(() => null)) as User | null;
    if (!authUser?.email) {
      return { authorized: false, status: 401, reason: "Invalid authenticated user" };
    }

    if (isAdmin(authUser)) {
      return { authorized: true, email: authUser.email };
    }
    const cloudRole = await getUserRoleAsync(authUser.email);
    if (cloudRole === "Admin" || cloudRole === "Super Admin") {
      return { authorized: true, email: authUser.email };
    }
    return { authorized: false, status: 403, reason: "Administrator privileges required" };
  } catch {
    return { authorized: false, status: 401, reason: "Unable to verify authentication token" };
  }
}

/** Handles server-side Offer Letter email delivery via Resend when RESEND_API_KEY is set. */
export async function handleSendOfferLetterRequest(
  request: Request,
  env?: unknown
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ sent: false, reason: "Method not allowed" }, { status: 405 });
  }

  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.authorized) {
    return Response.json({ sent: false, reason: authCheck.reason }, { status: authCheck.status });
  }

  if (!checkEmailRateLimit(authCheck.email)) {
    return Response.json(
      { sent: false, reason: "Rate limit exceeded. Please wait before sending more offer letters." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_EMAIL_BODY_BYTES) {
    return Response.json({ sent: false, reason: "Request payload too large" }, { status: 413 });
  }

  let body: OfferLetterEmailPayload;
  try {
    body = (await request.json()) as OfferLetterEmailPayload;
  } catch {
    return Response.json({ sent: false, reason: "Invalid request payload" }, { status: 400 });
  }

  const recipient = body?.candidateEmail?.trim().toLowerCase();
  if (!recipient || !recipient.includes("@")) {
    return Response.json({ sent: false, reason: "Valid candidate email is required" }, { status: 400 });
  }

  const resendApiKey = readEnvValue(env, "RESEND_API_KEY");
  if (!resendApiKey) {
    const result: ServerEmailResult = {
      sent: false,
      reason: "Server email provider (RESEND_API_KEY) is not configured",
    };
    return Response.json(result, { status: 200 });
  }

  const fromEmail =
    readEnvValue(env, "RESEND_FROM_EMAIL") || "Creare Mind Careers <career@crearemind.in>";
  const whatsappGroupUrl = "https://chat.whatsapp.com/DprA1Pmk3H33UIcbN9W7SO?s=cl&p=a&iam=2";
  const subject = `CREARE MIND Internship Offer Letter — ${body.roleTitle} (${body.id})`;
  const safeName = escapeHtml(body.candidateName || "Candidate");
  const safeRole = escapeHtml(body.roleTitle || "Intern");
  const safeId = escapeHtml(body.id || "");
  const safeDuration = escapeHtml(body.duration || "");
  const safeStart = escapeHtml(body.startDate || "");
  const safeEnd = escapeHtml(body.endDate || "");
  const safeWorkMode = escapeHtml(body.workMode || "Virtual");
  const safeOfferUrl = escapeHtml(body.offerUrl || "");
  const safeCustomNote = body.customNote ? escapeHtml(body.customNote) : "";

  const html = `
    <div style="margin:0;padding:24px 12px;background-color:#0b0d12;font-family:Inter,Arial,Helvetica,sans-serif;color:#f3f4f6;">
      <div style="max-width:560px;margin:0 auto;border-radius:14px;overflow:hidden;border:1px solid #262b36;background-color:#11141b;">
        <!-- Company Branded Header (Burgundy #8B122B) -->
        <div style="background-color:#8B122B;padding:28px 24px;text-align:center;">
          <h1 style="margin:0;font-size:24px;line-height:1.3;font-weight:800;color:#ffffff;letter-spacing:0.01em;">
            CREARE MIND<br />Internship Offer Letter
          </h1>
        </div>

        <!-- Main Body -->
        <div style="padding:26px 24px;font-size:15px;line-height:1.65;color:#e5e7eb;">
          <p style="margin:0 0 16px;font-size:16px;color:#ffffff;">Dear <strong>${safeName}</strong>,</p>

          <p style="margin:0 0 18px;font-size:16px;color:#ffffff;">Congratulations! 🎉</p>

          <p style="margin:0 0 16px;">
            We are pleased to inform you that you have been successfully selected for the
            <strong style="color:#ffffff;">${safeRole} Program</strong> at
            <strong style="color:#ffffff;">CREARE MIND</strong>.
          </p>

          <p style="margin:0 0 18px;">
            Your official <strong style="color:#ffffff;">Offer Letter</strong> (<span style="font-family:monospace;color:#f9a8b8;">${safeId}</span>)
            has been successfully generated for <strong style="color:#ffffff;">${safeDuration}</strong> (${safeStart} – ${safeEnd}, ${safeWorkMode}).
            Kindly review the document carefully for internship details, duration, guidelines, and responsibilities.
          </p>

          ${
            safeCustomNote
              ? `<p style="margin:0 0 18px;padding:12px 14px;border-left:3px solid #8B122B;background-color:#191d27;border-radius:6px;font-size:14px;color:#e5e7eb;">${safeCustomNote}</p>`
              : ""
          }

          <div style="margin:0 0 22px;">
            <a href="${safeOfferUrl}" style="display:inline-block;background-color:#8B122B;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:14px;font-weight:700;">
              View &amp; Download Offer Letter PDF
            </a>
          </div>

          <!-- WhatsApp Group Card -->
          <div style="margin:0 0 22px;padding:18px;border-radius:10px;border:1px solid #166534;border-left:4px solid #22c55e;background-color:#0b2618;">
            <p style="margin:0 0 10px;font-size:15px;font-weight:700;color:#22c55e;">
              Join Internship WhatsApp Group
            </p>
            <p style="margin:0 0 12px;font-size:13.5px;line-height:1.55;color:#d1fae5;">
              All internship-related updates, important announcements, tasks, and guidelines will be shared through the official WhatsApp group.
            </p>
            <p style="margin:0 0 16px;font-size:13.5px;line-height:1.55;color:#d1fae5;">
              If you have already joined the WhatsApp group, no further action is required. If you haven't joined yet, please join using the button below.
            </p>
            <div style="text-align:center;">
              <a href="${whatsappGroupUrl}" style="display:inline-block;background-color:#16a34a;color:#ffffff;text-decoration:none;padding:11px 22px;border-radius:8px;font-size:14px;font-weight:700;">
                Join WhatsApp Group
              </a>
            </div>
          </div>

          <!-- LinkedIn Post Card -->
          <div style="margin:0 0 22px;padding:18px;border-radius:10px;border:1px solid #1d4ed8;border-left:4px solid #3b82f6;background-color:#0c192c;">
            <p style="margin:0 0 8px;font-size:15px;font-weight:700;color:#60a5fa;">
              Share Your Achievement on LinkedIn
            </p>
            <p style="margin:0 0 14px;font-size:13.5px;line-height:1.55;color:#dbeafe;">
              Post about your internship selection on <strong style="color:#ffffff;">LinkedIn</strong> and mention/tag <strong style="color:#ffffff;">@CREARE MIND</strong> so our team can engage with and celebrate your milestone!
            </p>
            <div style="text-align:center;">
              <a href="https://www.linkedin.com/company/creare-mind/" style="display:inline-block;background-color:#2563eb;color:#ffffff;text-decoration:none;padding:10px 20px;border-radius:8px;font-size:13.5px;font-weight:700;">
                Tag CREARE MIND on LinkedIn
              </a>
            </div>
          </div>

          <p style="margin:0 0 14px;">
            We are excited to welcome you to the <strong style="color:#ffffff;">CREARE MIND community</strong>. We look forward to your learning, innovation, and valuable contributions throughout this internship journey.
          </p>

          <p style="margin:0 0 20px;">
            Wishing you a successful and rewarding internship experience ahead.
          </p>

          <div style="border-top:1px solid #262b36;padding-top:16px;font-size:14px;line-height:1.55;">
            <p style="margin:0;color:#e5e7eb;">Best Regards,</p>
            <p style="margin:2px 0 0;color:#9ca3af;">Human Resource Team</p>
            <p style="margin:2px 0 0;font-weight:700;color:#e11d48;">CREARE MIND</p>
          </div>
        </div>
      </div>
    </div>
  `;

  try {
    const emailBody: Record<string, unknown> = {
      from: fromEmail,
      to: [recipient],
      reply_to: "career@crearemind.in",
      subject,
      html,
    };
    if (body.pdfBase64) {
      emailBody.attachments = [
        {
          filename: body.pdfFilename || `CREARE_MIND_Offer_Letter_${safeName.replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`,
          content: body.pdfBase64,
        },
      ];
    }

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(emailBody),
    });

    const data = (await resendRes.json().catch(() => null)) as {
      id?: string;
      message?: string;
    } | null;

    if (!resendRes.ok) {
      return Response.json(
        {
          sent: false,
          reason: data?.message || `Email API rejected request (${resendRes.status})`,
        } satisfies ServerEmailResult,
        { status: 200 }
      );
    }

    return Response.json(
      {
        sent: true,
        provider: "resend",
        id: data?.id,
      } satisfies ServerEmailResult,
      { status: 200 }
    );
  } catch (err) {
    return Response.json(
      {
        sent: false,
        reason: err instanceof Error ? err.message : "Network failure calling email provider",
      } satisfies ServerEmailResult,
      { status: 200 }
    );
  }
}

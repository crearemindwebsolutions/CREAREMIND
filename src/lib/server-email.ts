import type { User } from "@supabase/supabase-js";
import { isAdmin } from "@/lib/admin";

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

export async function verifySessionUser(
  request: Request,
  env?: unknown
): Promise<{ user: User } | { status: number; reason: string }> {
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { status: 401, reason: "Authentication required" };
  }

  const supabaseUrl =
    readEnvValue(env, "SUPABASE_URL") ||
    readEnvValue(env, "VITE_SUPABASE_URL") ||
    "https://nlmzvgnaghqbfacjviyf.supabase.co";
  const supabaseKey =
    readEnvValue(env, "SUPABASE_PUBLISHABLE_KEY") ||
    readEnvValue(env, "VITE_SUPABASE_PUBLISHABLE_KEY") ||
    "sb_publishable_WRtxVxpsaL2ubSXPACevbg_cMrCYFjA";

  try {
    const userRes = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/auth/v1/user`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!userRes.ok) {
      return { status: 401, reason: "Invalid or expired session token" };
    }
    const authUser = (await userRes.json().catch(() => null)) as User | null;
    if (!authUser?.email?.trim()) {
      return { status: 401, reason: "Invalid authenticated user" };
    }
    return { user: authUser };
  } catch {
    return { status: 503, reason: "Could not verify login session" };
  }
}

/** Verifies the caller's session and ensures they have Admin / Super Admin privileges. */
export async function verifyAdminRequest(
  request: Request,
  env?: unknown
): Promise<{ authorized: true; email: string } | { authorized: false; status: number; reason: string }> {
  const session = await verifySessionUser(request, env);
  if ("status" in session) return { authorized: false, ...session };
  const authUser = session.user as User & { email: string };
  try {
    if (isAdmin(authUser)) {
      return { authorized: true, email: authUser.email };
    }
    // Never authorize from a legacy media/user_account role. Those records were
    // historically writable through the generic DB gateway by untrusted callers.
    // Only the verified Auth user, explicit administrator allowlist, and
    // server-controlled app_metadata are authoritative at this boundary.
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
    <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:transparent;opacity:0;">
      Congratulations ${safeName}! Your official ${safeRole} Offer Letter (${safeId}) is ready.
    </div>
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

          <p style="margin:0 0 18px;font-size:14px;color:#f3f4f6;">
            <strong style="color:#ffffff;">Note (Mandatory):</strong> Please share your offer letter post on <strong style="color:#ffffff;">LinkedIn</strong> and mention/tag <strong style="color:#ffffff;">@CREARE MIND</strong>.
          </p>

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

export interface TaskRejectionEmailPayload {
  internEmail: string;
  internName?: string;
  taskId: string;
  taskCode?: string;
  taskTitle: string;
  reason?: string;
}

/** Handles server-side Task Rejection email delivery via Resend when Admin undoes a submission. */
export async function handleSendTaskRejectionRequest(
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
      { sent: false, reason: "Rate limit exceeded. Please wait before sending more emails." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_EMAIL_BODY_BYTES) {
    return Response.json({ sent: false, reason: "Request payload too large" }, { status: 413 });
  }

  let body: TaskRejectionEmailPayload;
  try {
    body = (await request.json()) as TaskRejectionEmailPayload;
  } catch {
    return Response.json({ sent: false, reason: "Invalid request payload" }, { status: 400 });
  }

  const recipient = body?.internEmail?.trim().toLowerCase();
  if (!recipient || !recipient.includes("@")) {
    return Response.json({ sent: false, reason: "Valid intern email is required" }, { status: 400 });
  }

  const resendApiKey = readEnvValue(env, "RESEND_API_KEY");
  if (!resendApiKey) {
    return Response.json(
      {
        sent: false,
        reason: "Server email provider (RESEND_API_KEY) is not configured",
      } satisfies ServerEmailResult,
      { status: 200 }
    );
  }

  const fromEmail =
    readEnvValue(env, "RESEND_FROM_EMAIL") || "Creare Mind Careers <career@crearemind.in>";
  const safeName = escapeHtml(body.internName || "Intern");
  const safeTitle = escapeHtml(body.taskTitle || "Assigned Task");
  const safeTaskId = escapeHtml(body.taskId || "");
  const safeTaskCode = body.taskCode ? escapeHtml(body.taskCode) : "";
  const safeReason = body.reason ? escapeHtml(body.reason) : "";
  const subject = `Submission Rejected — Please Fix & Resubmit: ${body.taskTitle || body.taskId}`;

  const html = `
    <div style="margin:0;padding:24px 12px;background-color:#0b0d12;font-family:Inter,Arial,Helvetica,sans-serif;color:#f3f4f6;">
      <div style="max-width:560px;margin:0 auto;border-radius:14px;overflow:hidden;border:1px solid #262b36;background-color:#11141b;">
        <div style="background-color:#8B122B;padding:24px;text-align:center;">
          <h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:800;color:#ffffff;">
            CREARE MIND &bull; Submission Rejected
          </h1>
        </div>
        <div style="padding:26px 24px;font-size:14.5px;line-height:1.65;color:#e5e7eb;">
          <p style="margin:0 0 14px;font-size:15.5px;color:#ffffff;">Dear <strong>${safeName}</strong>,</p>
          <p style="margin:0 0 16px;">
            Your recent task submission for <strong style="color:#ffffff;">${safeTitle}</strong>
            (<span style="font-family:monospace;color:#f9a8b8;">${safeTaskCode || safeTaskId}</span>)
            has been <strong style="color:#fda4af;">rejected</strong> during admin review and its submission has been reset.
          </p>
          ${
            safeReason
              ? `<p style="margin:0 0 16px;padding:12px 14px;border-left:3px solid #8B122B;background-color:#191d27;border-radius:6px;font-size:13.5px;color:#e5e7eb;"><strong>Remarks:</strong> ${safeReason}</p>`
              : ""
          }
          <p style="margin:0 0 16px;">
            Please review your work, fix any missing or incomplete deliverables (<strong>GitHub Repository Link</strong>, <strong>Live Working Prototype Link</strong>, <strong>Detailed Implementation Notes</strong>, and <strong>.PPT / .PPTX / .PDF Presentation</strong>), and submit again from your Intern Dashboard.
          </p>
          <div style="margin:22px 0;text-align:center;">
            <a href="https://crearemind.in/intern" target="_blank" rel="noopener noreferrer"
               style="display:inline-block;background-color:#ffffff;color:#11141b;font-weight:700;font-size:13.5px;padding:11px 22px;border-radius:8px;text-decoration:none;">
              Open Intern Dashboard &amp; Resubmit
            </a>
          </div>
          <p style="margin:18px 0 0;font-size:12px;color:#9ca3af;">
            Regards,<br />
            <strong style="color:#e5e7eb;">Creare Mind Internship Team</strong><br />
            career@crearemind.in
          </p>
        </div>
      </div>
    </div>
  `;

  try {
    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        reply_to: "career@crearemind.in",
        to: [recipient],
        subject,
        html,
      }),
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

export interface ResendSyncResult {
  ok: boolean;
  reason?: string;
  totalResend?: number;
  totalOffers?: number;
  updated?: number;
  alreadySent?: number;
  unmatched?: number;
}

/** Syncs Offer Letter emailStatus in Supabase `media` against Resend sent/delivered email history. */
export async function handleSyncOfferEmailStatusRequest(
  request: Request,
  env?: unknown
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ ok: false, reason: "Method not allowed" } satisfies ResendSyncResult, { status: 405 });
  }

  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.authorized) {
    return Response.json({ ok: false, reason: authCheck.reason } satisfies ResendSyncResult, { status: authCheck.status });
  }

  const resendApiKey = readEnvValue(env, "RESEND_API_KEY");
  if (!resendApiKey) {
    return Response.json(
      { ok: false, reason: "RESEND_API_KEY is not configured" } satisfies ResendSyncResult,
      { status: 200 }
    );
  }

  const supabaseUrl =
    readEnvValue(env, "VITE_SUPABASE_URL") ||
    readEnvValue(env, "SUPABASE_URL") ||
    "https://nlmzvgnaghqbfacjviyf.supabase.co";
  const supabaseKey =
    readEnvValue(env, "VITE_SUPABASE_PUBLISHABLE_KEY") ||
    readEnvValue(env, "SUPABASE_PUBLISHABLE_KEY") ||
    readEnvValue(env, "VITE_SUPABASE_ANON_KEY") ||
    readEnvValue(env, "SUPABASE_ANON_KEY") ||
    "sb_publishable_WRtxVxpsaL2ubSXPACevbg_cMrCYFjA";

  if (!supabaseKey) {
    return Response.json(
      { ok: false, reason: "Supabase public key is not configured" } satisfies ResendSyncResult,
      { status: 500 }
    );
  }

  try {
    const resendEmails: Array<{
      id?: string;
      to?: string[];
      subject?: string;
      last_event?: string;
    }> = [];
    let after: string | null = null;
    for (let page = 0; page < 20; page++) {
      const url = `https://api.resend.com/emails?limit=100${after ? `&after=${encodeURIComponent(after)}` : ""}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${resendApiKey}` },
      });
      const payload = (await res.json().catch(() => null)) as {
        data?: typeof resendEmails;
        has_more?: boolean;
        message?: string;
      } | null;

      if (!res.ok) {
        return Response.json(
          {
            ok: false,
            reason: payload?.message || `Resend API error (${res.status})`,
          } satisfies ResendSyncResult,
          { status: 200 }
        );
      }

      const batch = payload?.data || [];
      resendEmails.push(...batch);
      if (!payload?.has_more || batch.length === 0) break;
      after = batch[batch.length - 1]?.id || null;
      if (!after) break;
      await new Promise((r) => setTimeout(r, 550));
    }

    const failedEvents = new Set(["bounced", "failed", "canceled", "suppressed"]);
    const sentOfferIds = new Set<string>();
    const sentRecipients = new Set<string>();
    for (const email of resendEmails) {
      const ev = String(email.last_event || "").toLowerCase();
      if (failedEvents.has(ev)) continue;
      const match = String(email.subject || "").match(/\((CM-OFR-[A-Z0-9]+)\)/i);
      if (match) sentOfferIds.add(match[1].toUpperCase());
      for (const to of email.to || []) {
        const clean = String(to).trim().toLowerCase();
        if (clean) sentRecipients.add(clean);
      }
    }

    const supaRes = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/media?resource_type=eq.intern_offer_letter&select=*&limit=1000`,
      { headers: { apikey: supabaseKey } }
    );
    const rows = (await supaRes.json().catch(() => null)) as Array<Record<string, unknown>> | null;
    if (!supaRes.ok || !Array.isArray(rows)) {
      return Response.json(
        { ok: false, reason: "Failed to load offer letters from Supabase" } satisfies ResendSyncResult,
        { status: 500 }
      );
    }

    let alreadySent = 0;
    let updated = 0;
    let unmatched = 0;

    for (const row of rows) {
      let rec: Record<string, unknown>;
      try {
        rec = JSON.parse(String(row.url || "{}")) as Record<string, unknown>;
      } catch {
        continue;
      }
      const offerId = String(rec.id || "").toUpperCase();
      const candidateEmail = String(rec.candidateEmail || "").trim().toLowerCase();
      const matched = sentOfferIds.has(offerId) || sentRecipients.has(candidateEmail);

      if (rec.emailStatus === "Sent") {
        alreadySent++;
        continue;
      }
      if (!matched) {
        unmatched++;
        continue;
      }

      const rowId = String(row.id || "");
      const patchRes = await fetch(
        `${supabaseUrl.replace(/\/$/, "")}/rest/v1/media?id=eq.${encodeURIComponent(rowId)}`,
        {
          method: "PATCH",
          headers: {
            apikey: supabaseKey,
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          },
          body: JSON.stringify({ url: JSON.stringify({ ...rec, emailStatus: "Sent" }) }),
        }
      );
      if (patchRes.ok) updated++;
    }

    return Response.json(
      {
        ok: true,
        totalResend: resendEmails.length,
        totalOffers: rows.length,
        updated,
        alreadySent,
        unmatched,
      } satisfies ResendSyncResult,
      { status: 200 }
    );
  } catch (err) {
    return Response.json(
      {
        ok: false,
        reason: err instanceof Error ? err.message : "Failed to sync from Resend",
      } satisfies ResendSyncResult,
      { status: 500 }
    );
  }
}

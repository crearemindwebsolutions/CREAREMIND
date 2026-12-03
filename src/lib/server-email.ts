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

function readEnvValue(env: unknown, key: string): string | undefined {
  if (env && typeof env === "object" && key in env) {
    const val = (env as Record<string, unknown>)[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  if (typeof process !== "undefined" && process.env?.[key]?.trim()) {
    return process.env[key]!.trim();
  }
  return undefined;
}

/** Handles server-side Offer Letter email delivery via Resend when RESEND_API_KEY is set. */
export async function handleSendOfferLetterRequest(
  request: Request,
  env?: unknown
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ sent: false, reason: "Method not allowed" }, { status: 405 });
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
    readEnvValue(env, "RESEND_FROM_EMAIL") || "Creare Mind Careers <onboarding@resend.dev>";
  const workspaceUrl = body.workspaceUrl || "https://crearemind.in/auth?redirect=/intern";
  const subject = `Official Internship Offer Letter — ${body.roleTitle} at Creare Mind (${body.id})`;
  const safeName = escapeHtml(body.candidateName || "Candidate");
  const safeRole = escapeHtml(body.roleTitle || "Intern");
  const safeDomain = escapeHtml(body.domain || "");
  const safeId = escapeHtml(body.id || "");
  const safeDuration = escapeHtml(body.duration || "");
  const safeStart = escapeHtml(body.startDate || "");
  const safeEnd = escapeHtml(body.endDate || "");
  const safeWorkMode = escapeHtml(body.workMode || "");
  const safeMentor = escapeHtml(body.mentorName || "Gowthaman PR");
  const safeOfferUrl = escapeHtml(body.offerUrl || "");
  const safeWorkspaceUrl = escapeHtml(workspaceUrl);
  const safeCustomNote = body.customNote ? escapeHtml(body.customNote) : "";

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#111827;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;">
      <p style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#6B0F24;font-weight:700;margin:0 0 8px;">Creare Mind Studio &amp; Engineering</p>
      <h1 style="font-size:22px;margin:0 0 12px;color:#111827;">Official Internship Offer Letter</h1>
      <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">Dear <strong>${safeName}</strong>,</p>
      <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">Congratulations! We are pleased to offer you the position of <strong>${safeRole}</strong> (${safeDomain}) at Creare Mind.</p>
      ${safeCustomNote ? `<p style="font-size:14px;line-height:1.6;padding:12px;background:#faf8f5;border-left:3px solid #6B0F24;margin:0 0 16px;">${safeCustomNote}</p>` : ""}
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin:0 0 20px;">
        <tr><td style="padding:6px 0;color:#6b7280;">Offer ID</td><td style="padding:6px 0;font-weight:600;">${safeId}</td></tr>
        <tr><td style="padding:6px 0;color:#6b7280;">Duration</td><td style="padding:6px 0;font-weight:600;">${safeDuration} (${safeStart} – ${safeEnd})</td></tr>
        <tr><td style="padding:6px 0;color:#6b7280;">Work Mode</td><td style="padding:6px 0;font-weight:600;">${safeWorkMode}</td></tr>
        <tr><td style="padding:6px 0;color:#6b7280;">Assigned Mentor</td><td style="padding:6px 0;font-weight:600;">${safeMentor}</td></tr>
      </table>
      <div style="margin:20px 0;">
        <a href="${safeOfferUrl}" style="display:inline-block;background:#6B0F24;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:13px;font-weight:600;margin-right:8px;">View &amp; Download Offer Letter</a>
        <a href="${safeWorkspaceUrl}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:13px;font-weight:600;">Open Intern Workspace</a>
      </div>
      <p style="font-size:12px;color:#6b7280;margin-top:20px;">For questions, reply to career@crearemind.in or +91 63820 68495.</p>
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
        to: [recipient],
        reply_to: "career@crearemind.in",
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

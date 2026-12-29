import { handleInternWorkspace, handleInternEnrollment } from "./lib/server-intern-workspace";
import { handleInternWrite } from "./lib/server-intern-write";
import { handlePublicInternshipAvailability } from "./lib/server-public-internship-availability";
import { handlePublicInquiry } from "./lib/server-public-inquiry";
import { handleSiteContent } from "./lib/server-site-content";
import "./lib/error-capture";
import { handleInternTeamAcceptance } from "./lib/server-intern-team-acceptance";
import { handleInternTeamPhotos } from "./lib/server-intern-team-photos";
import { handleInternTeamProjects } from "./lib/server-intern-team-projects";
import { handleInternWhatsAppRequest } from "./lib/server-intern-whatsapp";
import { handleSiteMediaUploadRequest } from "./lib/server-site-media";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import {
  handleSendOfferLetterRequest,
  handleSendTaskRejectionRequest,
  handleSyncOfferEmailStatusRequest,
} from "./lib/server-email";
import { handleDbStatusRequest, handleUploadResumeRequest } from "./lib/server-db-status";
import {
  handleGcpDbRequest,
  handleGcpPresenceRequest,
  handleGcpStorageRequest,
} from "./lib/server-gcp-db";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

const SECURITY_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "worker-src 'self' blob: https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://storage.googleapis.com https://cdn.jsdelivr.net https://tessdata.projectnaptha.com https://api.cloudinary.com https://res.cloudinary.com https://api.resend.com https://formsubmit.co",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
].join("; ");

const SENSITIVE_PATH_PREFIXES = ["/api/", "/admin", "/intern", "/auth", "/profile"];

function withSecurityHeaders(response: Response, url: URL): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  headers.set("Content-Security-Policy", SECURITY_CSP);
  if (url.protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (SENSITIVE_PATH_PREFIXES.some((p) => url.pathname === p || url.pathname.startsWith(p))) {
    headers.set("Cache-Control", "no-store, max-age=0");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/send-offer-letter") {
        return withSecurityHeaders(await handleSendOfferLetterRequest(request, env), url);
      }
      if (url.pathname === "/api/send-task-rejection") {
        return withSecurityHeaders(await handleSendTaskRejectionRequest(request, env), url);
      }
      if (url.pathname === "/api/sync-offer-email-status") {
        return withSecurityHeaders(await handleSyncOfferEmailStatusRequest(request, env), url);
      }
      if (url.pathname === "/api/db-status") {
        return withSecurityHeaders(await handleDbStatusRequest(request, env), url);
      }
      if (url.pathname === "/api/upload-resume") {
        return withSecurityHeaders(await handleUploadResumeRequest(request, env), url);
      }
      if (url.pathname === "/api/site-content") {
        return withSecurityHeaders(await handleSiteContent(request, env), url);
      }
      if (url.pathname === "/api/public-internship-availability") {
        return withSecurityHeaders(await handlePublicInternshipAvailability(request, env), url);
      }
      if (url.pathname === "/api/public-inquiry") {
        return withSecurityHeaders(await handlePublicInquiry(request, env), url);
      }
      if (url.pathname === "/api/gcp-db") {
        return withSecurityHeaders(await handleGcpDbRequest(request, env), url);
      }
      if (url.pathname === "/api/intern-write") {
        return withSecurityHeaders(await handleInternWrite(request, env), url);
      }
      if (url.pathname === "/api/intern-team-acceptance") {
        return withSecurityHeaders(await handleInternTeamAcceptance(request, env), url);
      }
      if (url.pathname === "/api/intern-enrollment") {
        return withSecurityHeaders(await handleInternEnrollment(request, env), url);
      }
      if (url.pathname === "/api/intern-workspace") {
        return withSecurityHeaders(await handleInternWorkspace(request, env), url);
      }
      if (url.pathname === "/api/intern-team-projects") {
        return withSecurityHeaders(await handleInternTeamProjects(request, env), url);
      }
      if (url.pathname === "/api/intern-team-photos") {
        return withSecurityHeaders(await handleInternTeamPhotos(request, env), url);
      }
      if (url.pathname === "/api/intern-whatsapp-announcements") {
        return withSecurityHeaders(await handleInternWhatsAppRequest(request, env), url);
      }
      if (url.pathname === "/api/site-media-upload") {
        return withSecurityHeaders(await handleSiteMediaUploadRequest(request, env), url);
      }
      if (url.pathname === "/api/gcp-storage") {
        return withSecurityHeaders(await handleGcpStorageRequest(request, env), url);
      }
      if (url.pathname === "/api/gcp-presence") {
        return withSecurityHeaders(await handleGcpPresenceRequest(request, env), url);
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return withSecurityHeaders(await normalizeCatastrophicSsrResponse(response), url);
    } catch (error) {
      console.error(error);
      return withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
        url
      );
    }
  },
};

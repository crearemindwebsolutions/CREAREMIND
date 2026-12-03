# CREARE MIND — Secret Scan Report

## 1. Scan Scope
Scanned `src/`, `.env`, `.env.local`, `.gitignore`, and configuration files for private keys, service-role keys, SMTP credentials, and API keys.

## 2. Findings
- **Public Client Keys (Expected):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_CLOUDINARY_CLOUD_NAME`, and `VITE_CLOUDINARY_UPLOAD_PRESET` are intentionally public client configuration.
- **Privileged Secrets:**
  - `RESEND_API_KEY` and `RESEND_FROM_EMAIL` are stored in `.env.local` (ignored by `.gitignore` via `*.local`) and read exclusively on the server (`src/lib/server-email.ts`).
  - `SUPABASE_SERVICE_ROLE_KEY` is referenced only in server-only `src/integrations/supabase/client.server.ts`.
  - **Advisory:** Since a Resend API key was previously shared in chat during setup, rotate the Resend API key in the Resend dashboard and update `.env.local` + hosting secrets.

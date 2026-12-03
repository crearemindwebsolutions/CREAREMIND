# CREARE MIND — Threat Model

## 1. Trust Boundaries
1. **Browser Client ↔ Edge SSR/API Server (`src/server.ts`):** Untrusted user input, JWT Bearer tokens, and route navigation cross into Nitro/Cloudflare Workers.
2. **Application ↔ Supabase Auth & Postgres (`client.ts`, `supabase-public.ts`):** Authentication tokens and database queries cross to Supabase (`*.supabase.co`).
3. **Application ↔ Third-Party Services:** Resend (`api.resend.com` server-side only) and Cloudinary (`api.cloudinary.com` unsigned preset with client-side MIME/size validation).

## 2. Assets & Roles
- **Roles:** `Super Admin`, `Admin`, `Intern`, `Customer` (plus unauthenticated visitor).
- **High-Value Assets:** Admin CMS & user directory, `/api/send-offer-letter` Resend mailer, Intern Offer Letters (`CM-OFR-*`), Founder signature & company seals, Resend API key.

## 3. Top Threats & Mitigations
- **Privilege Escalation (T1):** Client-editable `user_metadata` → Mitigated by removing `user_metadata` trust in `isAdmin()`.
- **Unauthenticated Email Abuse (T2):** Open `/api/send-offer-letter` → Mitigated by Bearer JWT + Admin role verification + 20 req/min rate limit + 5 MB size cap.
- **Stored XSS via SVG Upload (T3):** Arbitrary file upload → Mitigated by `validateMediaUploadFile()` blocking `.svg`, `.html`, `.js`, and enforcing MIME/size allowlists.
- **Clickjacking / Missing Headers (T4):** Unprotected responses → Mitigated by `withSecurityHeaders()` in `src/server.ts`.

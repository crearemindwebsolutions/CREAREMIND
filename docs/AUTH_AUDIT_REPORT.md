# CREARE MIND — Authentication & Authorization Audit Report

## 1. Architecture Summary
- **Frontend Framework:** React 19 + TanStack Start / TanStack Router + Vite 8 + Tailwind CSS v4
- **Backend / SSR Runtime:** `src/server.ts` (Nitro / Cloudflare Workers target)
- **Authentication Provider:** Supabase Auth (`@supabase/supabase-js`) via `src/integrations/supabase/client.ts` with `brokeredPreviewStorage()` (`persistSession: true`, `autoRefreshToken: true`)
- **Cloud Directory & Storage:** Supabase `media` table (`supabasePublic` in `src/lib/supabase-public.ts`) storing `user_account`, `intern_application`, and `intern_offer_letter` records, plus SQL migration `supabase/migrations/20261204_create_offer_letters.sql`
- **Protected Routes & Gates:**
  - `/auth` (`src/routes/auth.tsx`): Sign-in, Sign-up, Email OTP verification, Google OAuth, Forgot Password, and 6-digit Recovery Reset
  - `/profile` (`src/routes/profile.tsx`): User profile, Security & Credentials (password setup/change), and role-gated navigation
  - `/admin` (`src/routes/admin.tsx`): Admin Console gated by `useSession()`, `isAdmin(user)`, and `getUserRoleAsync(email)`
  - `/intern` (`src/routes/intern.tsx`): Intern Workspace gated by `useSession()`, `getUserRoleAsync(email)`, and `isInternOrAdmin(role)`
  - `/internship-apply` (`src/routes/internship-apply.tsx`) & `InternshipApplicationModal.tsx`: Authenticated-only internship application forms
  - `POST /api/send-offer-letter` (`src/server.ts` → `src/lib/server-email.ts`): Admin-authenticated Resend email dispatch endpoint

## 2. Identified Issues & Resolutions Summary
| ID | Severity | Component | Issue | Status |
|---|---|---|---|---|
| AUTH-01 | Critical | `src/lib/admin.ts` | `isAdmin()` trusted client-writable `user_metadata.role` and `user_metadata.user_role` | **Fixed** |
| AUTH-02 | Critical | `src/lib/server-email.ts` | `POST /api/send-offer-letter` accepted unauthenticated requests without JWT or admin role check | **Fixed** |
| AUTH-03 | High | `src/routes/auth.tsx`, `src/hooks/use-session.ts`, `src/routes/admin.tsx` | Dev mock admin session (`creare_dev_session`, `?demo=true`, `?admin=true`, Instant Admin Sign-In button) bypassed real auth | **Fixed** |
| AUTH-04 | High | `src/routes/auth.tsx`, `src/routes/profile.tsx` | Google OAuth users without a password received generic errors and were blocked from setting a password in Profile | **Fixed** |
| AUTH-05 | Medium | `src/routes/auth.tsx` | Forgot Password sent recovery flows for unregistered emails | **Fixed** |
| AUTH-06 | Medium | `src/routes/auth.tsx` | Signup lacked Confirm Password validation, brute-force cooldown, and `/auth` redirect-loop protection | **Fixed** |
| AUTH-07 | Medium | `src/routes/internship-apply.tsx`, `src/components/site/InternshipApplicationModal.tsx` | Internship applications could be filled out while unauthenticated | **Fixed** |

## 3. Remaining External / Operational Notes
- **Supabase RLS & Production Secrets:** Apply `supabase/migrations/20261204_create_offer_letters.sql` to your Supabase project and ensure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` are configured in your deployment environment variables.
- **Browser Matrix:** Automated verification was executed in Vitest + jsdom; physical device and cross-browser OAuth testing on the live domain should be completed after deploying to production.

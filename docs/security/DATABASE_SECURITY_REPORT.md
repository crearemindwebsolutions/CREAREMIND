# CREARE MIND — Database Security Report

## 1. Current Schema & Storage
- **Auth Database:** Supabase Auth (`auth.users`) with bcrypt/Argon2 password hashing, email OTP verification, recovery OTP, and Google OAuth 2.0.
- **Application Data:**
  - Existing `public.media` table stores `user_account`, `intern_application`, `intern_offer_letter`, and media records.
  - Added dedicated non-destructive migration [20261204_create_offer_letters.sql](file:///c:/Users/gowth/OneDrive/Desktop/CREAREMIND/supabase/migrations/20261204_create_offer_letters.sql) for `public.offer_letters` with `UNIQUE (offer_id)`, `CHECK (status IN ('draft', 'issued', 'revoked'))`, `version`, and RLS policy restricting interns to `SELECT` only their own `issued` rows (`lower(intern_email) = lower(auth.jwt() ->> 'email')`).

## 2. Observations & Recommendations
- `src/lib/supabase-public.ts` uses the Supabase publishable `anon` key (`persistSession: false`) for shared directory reads. Ensure `public.media` RLS policies only expose intended public/directory records and never store raw passwords or secret tokens.
- `SUPABASE_SERVICE_ROLE_KEY` is never referenced in client bundles (`src/integrations/supabase/client.server.ts` is server-only).

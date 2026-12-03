# CREARE MIND — Authentication & Deployment Checklist

## 1. Environment Variables (Production / Lovable / Cloudflare)
Ensure the following secrets are configured in your hosting environment (never commit secrets to Git):
- [ ] `SUPABASE_URL` & `VITE_SUPABASE_URL`
- [ ] `SUPABASE_PUBLISHABLE_KEY` & `VITE_SUPABASE_PUBLISHABLE_KEY`
- [ ] `RESEND_API_KEY` (verified active)
- [ ] `RESEND_FROM_EMAIL` (`Creare Mind Careers <career@crearemind.in>`)

## 2. Supabase Auth Configuration
- [ ] **Site URL:** `https://crearemind.in`
- [ ] **Redirect URLs:** Include `https://crearemind.in/auth`, `http://localhost:8080/auth`
- [ ] **Google OAuth Provider:** Enabled with production Client ID & Secret
- [ ] **Email Templates:** Confirm signup OTP & password recovery OTP templates are active

## 3. Database Migration
- [ ] Apply [20261204_create_offer_letters.sql](file:///c:/Users/gowth/OneDrive/Desktop/CREAREMIND/supabase/migrations/20261204_create_offer_letters.sql) in Supabase SQL Editor (`public.offer_letters` table + RLS policy)

## 4. Pre-Deployment Verification
- [x] `npm test` passed (3 test files, 20 tests passed, 0 failed)
- [x] `npm run build` passed (Nitro Cloudflare Workers output generated)
- [ ] Smoke-test Google OAuth login, email/password login, password reset, `/internship-apply`, and `/admin` offer letter dispatch on the deployed URL.

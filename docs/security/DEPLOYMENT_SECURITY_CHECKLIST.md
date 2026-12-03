# CREARE MIND — Deployment Security Checklist

- [x] Backup branch `backup/pre-security-audit` created locally
- [x] `npm test` (23/23 tests) and `npm run build` passing
- [x] HTTP security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`, `Cache-Control: no-store`) active in `src/server.ts`
- [x] Mock/dev admin session backdoors removed
- [ ] Rotate `RESEND_API_KEY` in Resend dashboard and update `.env.local` + production secrets
- [ ] Apply `supabase/migrations/20261204_create_offer_letters.sql` in Supabase
- [ ] Verify Cloudflare/Lovable production environment variables (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`)
- [ ] Smoke-test live HTTPS headers, Google OAuth, `/internship-apply`, and `/admin` after deployment

# CREARE MIND — Security Maintenance Guide

1. **Dependency Updates:** Run `npm audit` and `npm test` monthly; plan a controlled migration to `zod@4.x` and `vite@8.4+` when ready.
2. **Secret Hygiene:** Never commit `.env.local` or share API keys in chat/tickets. Keep `*.local` in `.gitignore`.
3. **Role Management:** Manage Admin / Super Admin / Intern roles exclusively through the Admin Console or Supabase `app_metadata` — never trust `user_metadata` for authorization.
4. **Offer Letter Lifecycle:** Always use `issueAndSendOfferLetter()`, `reviseOfferLetter()`, and `updateOfferLetterStatus()` so issued snapshots remain immutable and unique `CM-OFR-XXXXXX` IDs are preserved.
5. **Regression Testing:** Run `npm test` and `npm run build` before every commit/push to the Lovable-connected branch.

# CREARE MIND — Security Fixes Implemented

1. **`src/lib/admin.ts`:** Removed `user_metadata.role` and `user_metadata.user_role` from `isAdmin()`.
2. **`src/lib/server-email.ts` & `src/lib/offer-letters.ts`:** Added `verifyAdminRequest()` (Supabase JWT + Admin/Super Admin check), per-admin rate limiting (`20 req/min` → `429`), and `5 MB` request size limit (`413`).
3. **`src/server.ts`:** Added `withSecurityHeaders()` attaching `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` (HTTPS), and `Cache-Control: no-store` on sensitive routes.
4. **`src/routes/__root.tsx`:** Gated `errorMessage` / `errorStack` rendering behind `import.meta.env.DEV`.
5. **`src/lib/cloudinary.ts`:** Added `validateMediaUploadFile()` blocking `.svg`, `.html`, `.js`, executables, empty files, and files exceeding `25 MB` (images/PDFs) or `100 MB` (videos).
6. **`src/hooks/use-session.ts`, `src/routes/auth.tsx`, `src/routes/admin.tsx`, `src/routes/profile.tsx`, `src/components/site/Header.tsx`:** Removed `creare_dev_session` mock login backdoors, added Confirm Password, added 5-attempt login cooldown, restricted Forgot Password to registered users, and enabled Google OAuth password linking.
7. **`src/routes/internship-apply.tsx`, `src/components/site/InternshipApplicationModal.tsx`:** Enforced login before filling/submitting internship applications.
8. **`npm audit fix`:** Updated `seroval` to patched version.

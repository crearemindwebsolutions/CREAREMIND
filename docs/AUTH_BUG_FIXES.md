# CREARE MIND — Authentication Bug Fixes Log

## 1. Privilege Escalation via `user_metadata` (`src/lib/admin.ts`)
- **Root Cause:** `isAdmin(user)` checked `user.user_metadata?.["role"]` and `user.user_metadata?.["user_role"]`, which any authenticated user can modify via `supabase.auth.updateUser({ data: { role: "admin" } })`.
- **Fix:** Removed `user_metadata` checks from `isAdmin()`. Admin status now relies strictly on `ADMIN_EMAILS`, server-controlled `app_metadata.role`, and `getUserRoleAsync()`.

## 2. Unauthenticated Email API (`src/lib/server-email.ts`, `src/lib/offer-letters.ts`)
- **Root Cause:** `handleSendOfferLetterRequest()` processed `POST /api/send-offer-letter` without validating a session token or checking admin privileges.
- **Fix:** Added `verifyAdminRequest()` to validate `Authorization: Bearer <access_token>` against Supabase `/auth/v1/user` and verify `isAdmin()` or `getUserRoleAsync()` (`Admin` / `Super Admin`), returning `401` for missing/invalid tokens and `403` for non-admins. Updated `dispatchOfferLetterEmail()` to attach the active session's `access_token`.

## 3. Mock / Dev Session Backdoors (`src/hooks/use-session.ts`, `src/routes/auth.tsx`, `src/routes/admin.tsx`, `src/routes/profile.tsx`, `src/components/site/Header.tsx`)
- **Root Cause:** `?demo=true` / `?admin=true`, `creare_dev_session` in `localStorage`, and the `Instant Admin Sign-In` button created synthetic admin sessions.
- **Fix:** Removed all `creare_dev_session` reading, writing, and UI triggers so every environment uses real Supabase Auth sessions.

## 4. Google OAuth + Email/Password Linking (`src/routes/auth.tsx`, `src/routes/profile.tsx`)
- **Root Cause:** Users registered via Google OAuth have no password in Supabase, causing `signInWithPassword` to fail and `profile.tsx` to demand `Current Password` before setting one.
- **Fix:** `auth.tsx` detects Google-registered accounts on failed password sign-in and offers a **"Set Password via Email Code"** flow; `profile.tsx` hides `Current Password` for `isGoogleUser` so they can set a password directly via `supabase.auth.updateUser({ password })`.

## 5. Forgot Password Restricted to Registered Users (`src/routes/auth.tsx`)
- **Root Cause:** `requestPasswordReset()` called `resetPasswordForEmail()` even for unregistered email addresses.
- **Fix:** Added directory lookup (`getStoredUsers()` + `fetchUsersFromCloud()`) before sending a recovery code, displaying `"No registered account found for this email. Please create an account first."` when unregistered.

## 6. Signup Confirmation, Brute-Force Cooldown & Redirect Safety (`src/routes/auth.tsx`)
- **Root Cause:** Signup lacked a Confirm Password field, login lacked rate-limiting on repeated failures, and `safePath()` permitted `/auth` as a redirect target.
- **Fix:** Added `confirmPassword` validation, a 5-attempt / 30-second sign-in lockout cooldown, and hardened `safePath()` against open redirects (`//`, `/\`, external URLs) and `/auth` loops.

## 7. Authenticated Internship Application Gate (`src/routes/internship-apply.tsx`, `src/components/site/InternshipApplicationModal.tsx`)
- **Root Cause:** Visitors could fill out and submit internship applications without signing in.
- **Fix:** Added `useSession()` gate blocking form rendering and submission until authenticated, redirecting to `/auth?redirect=/internship-apply` and pre-filling the signed-in user's email.

# CREARE MIND — Penetration Test Report (Non-Destructive Local Scope)

## 1. Scope & Methodology
Authorized non-destructive security testing executed against local application handlers and Vitest/jsdom test harnesses using synthetic user accounts (`attacker@example.com`, `cust@example.com`, `ananya@example.com`). Production domain `https://www.crearemind.in` was **not** subjected to intrusive or load testing.

## 2. Test Scenarios & Outcomes
| Test Case | Expected | Actual | Result |
|---|---|---|---|
| Self-assign `user_metadata.role = "super_admin"` | Denied by `isAdmin()` | `false` | **Passed** |
| Open redirect `/auth?redirect=https://evil.com` & `//evil.com` | Sanitized to `/services` | `/services` | **Passed** |
| Unauthenticated `POST /api/send-offer-letter` | HTTP `401` | `401` + security headers | **Passed** |
| Non-admin JWT `POST /api/send-offer-letter` | HTTP `403` | `403` | **Passed** |
| Oversized `POST /api/send-offer-letter` (>5 MB) | HTTP `413` | `413` | **Passed** |
| Stored XSS `<script>` in offer letter email payload | Escaped `&lt;script&gt;` | Escaped in HTML | **Passed** |
| SVG XSS upload (`xss.svg`) via `validateMediaUploadFile()` | Rejected | Throws error | **Passed** |
| Unauthenticated access to `/internship-apply` | Blocked with login gate | Login prompt shown | **Passed** |

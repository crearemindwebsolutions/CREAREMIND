# CREARE MIND — API Security Report

## API Inventory
| Method & Path | Handler | Auth Required | Authorization | Protections |
|---|---|---|---|---|
| `POST /api/send-offer-letter` | `src/server.ts` → `handleSendOfferLetterRequest()` | Supabase Bearer JWT (`401`) | `Admin` or `Super Admin` (`403`) | Rate limit (`20/min`, `429`), max body `5 MB` (`413`), `escapeHtml()`, strict method check (`405`), security headers + `no-store` |
| `GET/POST /*` (SSR Routes) | `src/server.ts` → TanStack Start `handler.fetch()` | Per-route (`useSession` + role gates) | Role-based (`/admin`, `/intern`, `/profile`, `/internship-apply`) | `withSecurityHeaders()`, catastrophic SSR error normalization (`renderErrorPage()`) |

## Verification
- Unauthenticated `POST /api/send-offer-letter` → `401`
- Customer JWT `POST /api/send-offer-letter` → `403`
- Oversized `Content-Length` (>5 MB) → `413`
- XSS `<script>` in `candidateName` → escaped as `&lt;script&gt;` in email HTML

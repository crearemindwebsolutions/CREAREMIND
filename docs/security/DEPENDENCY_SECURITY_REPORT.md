# CREARE MIND — Dependency Security Report

## 1. `npm audit` Results (Post-Remediation)
- **Fixed:** `seroval` (moderate code/script injection) patched via `npm audit fix`.
- **Remaining Advisories (Not Force-Upgraded to Avoid Breaking Changes):**
  - `vite` (`8.0.0 - 8.1.5`, high — dev/build-time tool only; requires major/range jump to `8.4.1`).
  - `zod` (`<4.6.6`, high — requires breaking v4 upgrade from `3.25.76` to `4.6.7`).
  - `drizzle-kit` transitive `esbuild` / `minimatch` (dev-only migration CLI).

## 2. Installed Security/Export Packages
- `html-to-image`, `jspdf`, `date-fns` added for offer letter PNG/PDF export and calendar calculations; production build (`vite build`) verified clean with all dependencies.

# Intern project PDF downloads

The original 45 project briefs (40 team-ID filenames and the later five revised briefs) are indexed by the exact TEAM ID and the full CM-PROJ ID/title in their headers. Encrypted PDF bytes reside in the server bundle, not in public assets. Keep the deployment key private.

Before deploying, add the 32-byte base64 key supplied separately to the **server-only** Vercel environment variable `INTERN_PROJECT_BRIEF_KEY` in the correct environment(s), never prefix it with VITE or store it in Git. Do not deploy without setting it. No storage service or new paid feature is required. A missing/incorrect key safely returns 503; a missing or mismatched current team/project returns 404. Rotate the key and reencrypt all source PDFs together if the key must be replaced.

Only a member of the current team or an authorized admin read-only preview can fetch the PDF. Downloads are explicitly requested, never prefetched, and use private no-store responses. Project changes must update the encrypted registry with the verified original brief; do not reuse a mismatched file. No production data writes or auto-generated PDFs are involved.

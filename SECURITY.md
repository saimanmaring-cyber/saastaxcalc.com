# Security Policy

## Reporting a vulnerability

If you find a security issue, exposed credential, or misconfiguration in this repository:

1. Do not open a public issue or post exploit details in public channels.
2. Report the finding privately using GitHub Security Advisories on this repository, or contact `security@saastaxcalc.com` with steps to reproduce.
3. If you are deploying your own instance and a credential is exposed, rotate it right away in Vercel, Supabase, and the affected third-party provider.

## Security practices

- `.env*` files, private keys (`*.pem`, `*.key`, `*.p12`), `.vercel/`, `supabase/.temp/`, and local outreach lists are ignored via `.gitignore`. Only `.env.example` with empty placeholders is committed.
- GitHub Actions workflows use `permissions: contents: read` by default.
- Dependabot monitors `npm` and `github-actions` weekly, and CI runs `npm audit --omit=dev --audit-level=high` on every push and pull request.
- Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `DODO_WEBHOOK_SECRET`, and similar keys) must never use a `NEXT_PUBLIC_` prefix.
- Webhook endpoints verify request signatures with constant-time comparison (`crypto.timingSafeEqual`).
- Admin and support-desk endpoints enforce origin checks, rate limiting, and session cookies.
- A Content Security Policy (CSP), HSTS, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, and strict `Referrer-Policy` are configured in `next.config.ts`.

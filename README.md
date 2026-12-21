# SaaSTaxCalc.com

SaaSTaxCalc.com is a Next.js 16 application with two connected parts:

- A public SaaS sales tax calculator and reference site focused on 2027 California SB 122 and Colorado HB 26-1223 rules.
- An Exemption Certificate Manager (ECM) for collecting, validating, tracking, and exporting customer exemption certificates.

## Requirements

- Node.js compatible with Next.js 16
- npm
- A Supabase project for cloud-backed ECM accounts, storage, and workspace sync

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Run `npm run build` for a production build, `npm start` to serve it, `npm run lint` for ESLint, and `npm test` to run the test suite under `tests/`.

## Environment configuration

Copy `.env.example` to `.env.local` in the project root and fill in only the services you use. Keep server secrets server-side and never prefix them with `NEXT_PUBLIC_`.

Main groups in `.env.example`:

- **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Auth, sessions, and cron:** `ECM_SESSION_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`
- **Email (Resend):** `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ECM_AUTH_FROM_EMAIL`
- **Certificate scanning and AI guide:** `GEMINI_API_KEY`, `OPENAI_API_KEY`, optional `AZURE_DOCUMENT_INTELLIGENCE_*`
- **Payments (Dodo Payments):** `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_ENVIRONMENT`, `DODO_WEBHOOK_SECRET`
- **Optional verification and analytics:** `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`

Apply the schema in `supabase/schema.sql` (and any migrations under `supabase/migrations/`) to your Supabase project. Edge functions live in `supabase/functions/`, and scheduled renewal reminders are configured in `vercel.json`.

## Project structure

- `app/` — public pages, ECM workspace routes, metadata, and `/api/*` handlers
- `components/` — calculator UI, shared layout, and ECM dashboard components
- `content/` — blog posts and software guide content
- `lib/` — tax rules, ECM workflows, validation, auth helpers, and exports
- `data/` — California and Colorado tax rate datasets
- `supabase/` — database schema, migrations, and edge functions
- `tests/` — Node test scripts covering auth, security, alerts, and ECM logic

## Public repository notes

This public copy excludes local outreach lists, prospect emails, internal audit/SEO reports, and Supabase temporary config files. A fresh single-commit history is used so local machine metadata and personal author emails are not published.

## Disclaimer

Tax rates and statutory summaries in this repository are maintained for reference and calculator output. Verify them against current official state tax guidance before relying on them for filing or compliance decisions.

See [SECURITY.md](./SECURITY.md) for vulnerability reporting and security practices.

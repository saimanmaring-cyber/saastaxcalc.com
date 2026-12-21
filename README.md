<p align="center">
  <img src="./public/og-image.png" alt="SaaSTaxCalc — 50-State Exemption Certificate Management for B2B SaaS" width="100%" />
</p>

# SaaSTaxCalc — Exemption Certificate Management (ECM)

SaaSTaxCalc is a Next.js 16 Exemption Certificate Management (ECM) platform for B2B SaaS finance and tax teams. It handles collecting, validating, tracking, renewing, and auditing customer sales tax exemption certificates across all 50 US states.

## Features

- **Zero-login customer collection portal:** Share magic links so buyers can select, complete, e-sign, and upload exemption certificates without creating an account (`/exemptions/upload/`).
- **50-state form coverage:** Supports CDTFA-230, CO DR 5002, SST F0003, MTC Uniform, NY ST-120, TX 01-339, and other state resale, nonprofit, government, and software exemption workflows.
- **Automated OCR and validation:** Extracts and checks certificate fields (buyer name, tax ID, state coverage, dates, signature) using Gemini, OpenAI, or optional Azure Document Intelligence (`/api/ecm/ocr-certificate/`, `/api/ecm/validate-certificate/`).
- **Renewal tracking and reminders:** Tracks upcoming expirations and sends automated renewal notices on a schedule configured in `vercel.json` (`/api/ecm/cron-renewals/`).
- **1-click audit defense packets:** Generates tamper-resistant audit trails, downloadable audit ZIP packages, and read-only auditor share links (`/audit/[token]/`).
- **ERP sync and verification API:** Includes QuickBooks Online OAuth sync (`/api/ecm/integrations/qbo/*`), workspace API keys, and a certificate status check endpoint (`/api/v1/exemptions/check/`).
- **Multi-org workspace and billing:** Supabase-backed authentication, role-based team access, support desk, and Dodo Payments billing webhooks.
- **Supporting state rules:** Bundles California SB 122 and Colorado HB 26-1223 datasets (`data/`) to support 2027 software tax exemption rules inside ECM workflows.

## Requirements

- Node.js compatible with Next.js 16
- npm
- A Supabase project for cloud-backed ECM accounts, storage, and workspace sync

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

- `npm run build` — create a production build
- `npm start` — serve the production build
- `npm run lint` — run ESLint
- `npm test` — run the test suite under `tests/`

## Environment configuration

Copy `.env.example` to `.env.local` in the project root and configure only the services you use. Keep server secrets server-side and never prefix them with `NEXT_PUBLIC_`.

| Group | Variables |
| --- | --- |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| Auth, sessions, and cron | `ECM_SESSION_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL` |
| Email (Resend) | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ECM_AUTH_FROM_EMAIL` |
| OCR and AI guide | `GEMINI_API_KEY`, `OPENAI_API_KEY`, optional `AZURE_DOCUMENT_INTELLIGENCE_*` |
| Payments (Dodo Payments) | `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_ENVIRONMENT`, `DODO_WEBHOOK_SECRET` |
| ERP integrations | `INTUIT_CLIENT_ID`, `INTUIT_CLIENT_SECRET`, `INTUIT_REDIRECT_URI` (optional) |

Apply `supabase/schema.sql` and migrations under `supabase/migrations/` to your Supabase project. Edge functions live in `supabase/functions/`.

## Project structure

- `app/exemptions/` — ECM dashboard, login, signup, profile, and certificate upload portal
- `app/api/ecm/` — ECM API routes (auth, OCR, validation, reminders, webhooks, QBO sync, support)
- `app/api/v1/exemptions/check/` — certificate verification API
- `components/` — ECM dashboard, vault, bulk OCR, reports, and support components
- `lib/ecm*` — ECM types, workflows, validation, session handling, audit events, and exports
- `data/` — California and Colorado supporting tax rule datasets
- `public/forms/` — reference state and multistate exemption PDF templates
- `supabase/` — database schema, migrations, and edge functions
- `tests/` — test scripts covering auth, security, alerts, ERP integrations, and ECM logic

## Public repository notes

This public repository excludes local outreach lists, prospect emails, internal audit/SEO reports, and Supabase temporary config files. It uses a sanitized commit history with no personal author emails or local machine metadata.

## Disclaimer

Tax rules and form mappings in this repository are maintained for reference inside ECM workflows. Verify them against current official state tax guidance before relying on them for filing or compliance decisions.

See [SECURITY.md](./SECURITY.md) for vulnerability reporting and security practices.

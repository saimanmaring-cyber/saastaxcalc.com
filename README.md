![SaaSTaxCalc — 50-State Exemption Certificate Management for B2B SaaS](./public/og-image.png)

# SaaSTaxCalc — Exemption Certificate Management (ECM)

SaaSTaxCalc is a Next.js 16 Exemption Certificate Management (ECM) platform for B2B SaaS finance and tax teams. It covers collecting, validating, tracking, renewing, and auditing customer sales tax exemption certificates across all 50 US states.

Live site: [https://saastaxcalc.com](https://saastaxcalc.com) · ECM portal: [https://saastaxcalc.com/exemptions/](https://saastaxcalc.com/exemptions/)

## What it does

- **Zero-login buyer portal:** Send magic links so customers can pick the right form, fill it out, e-sign, and upload certificates without creating an account.
- **50-state form library:** Built-in support for California CDTFA-230, Colorado DR 5002, SST F0003, MTC Uniform, New York ST-120, Texas 01-339, and resale, nonprofit, government, and software exemption workflows.
- **OCR scanning and completeness checks:** Extracts buyer name, tax ID, covered states, dates, and signature status using Gemini, OpenAI, or optional Azure Document Intelligence.
- **Renewal tracking and automated reminders:** Watches upcoming expiration dates and sends scheduled renewal emails configured through `vercel.json`.
- **1-click audit defense packets:** Maintains a tamper-resistant audit trail, builds downloadable ZIP defense packets, and issues read-only share links for auditors.
- **ERP sync and verification API:** Syncs customer exemption status with QuickBooks Online via OAuth and exposes a verification endpoint for billing systems.
- **Multi-org workspace and billing:** Uses Supabase authentication, role-based team access, an integrated support desk, and Dodo Payments billing webhooks.

## How the ECM workflow works

1. **Collect** — Generate a branded request link or invite a customer to `/exemptions/upload/`.
2. **Validate** — Scan uploaded PDFs or images with OCR and flag missing tax IDs, dates, state coverage, or signatures.
3. **Track & renew** — Monitor expiration windows across all 50 states and send scheduled renewal reminders automatically.
4. **Audit & export** — Export signed certificates and event logs as a single defense ZIP or share a scoped `/audit/[token]/` link.
5. **Sync** — Connect QuickBooks Online or query `/api/v1/exemptions/check/` from your billing stack.

## Key routes

| Route | Purpose |
| --- | --- |
| `/exemptions/` | Exemption Certificate Manager entry page |
| `/exemptions/dashboard/` | Workspace dashboard (certificates vault, customers, alerts, reports, settings) |
| `/exemptions/upload/` | Zero-login customer upload and e-sign flow |
| `/audit/[token]/` | Read-only auditor share view |
| `/api/ecm/ocr-certificate/` | Certificate OCR extraction endpoint |
| `/api/ecm/validate-certificate/` | Certificate completeness and rule validation |
| `/api/ecm/cron-renewals/` | Scheduled expiration reminder job |
| `/api/ecm/integrations/qbo/*` | QuickBooks Online OAuth connect, callback, sync, and disconnect |
| `/api/v1/exemptions/check/` | Certificate status verification API |

## 2027 state rule coverage

![2027 California SB 122 and Colorado HB 26-1223 rules](./saastaxcalc_hero_architecture_photo.png)

In addition to all 50 US states, the repository bundles rate and rule datasets under `data/` for **California SB 122** and **Colorado HB 26-1223** effective January 1, 2027, so SaaS teams can apply state-specific software exemption workflows inside ECM.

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

Copy `.env.example` to `.env.local` in the project root and fill in only the services you use. Keep server secrets server-side and never prefix them with `NEXT_PUBLIC_`.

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

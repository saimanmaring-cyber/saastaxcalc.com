-- ============================================================================
-- Migration: Billing Schema & Single-Source-of-Truth Status Model (Task 2)
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.
-- ============================================================================

-- 1. Promote server-owned billing lifecycle fields from branding JSONB to typed
--    columns on public.ecm_organizations so billing state has one authoritative
--    SQL schema instead of being split across columns and branding._* keys.
alter table public.ecm_organizations
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists trial_used boolean not null default false,
  add column if not exists on_hold_since timestamptz,
  add column if not exists cancel_at_period_end boolean not null default false,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancel_reason text,
  add column if not exists requires_card_setup boolean not null default false,
  add column if not exists last_billing_event_at timestamptz,
  add column if not exists payment_method_summary jsonb;

-- 2. Safely backfill typed columns from existing branding._* JSONB keys.
--    Uses ISO-8601 regex guards so malformed legacy JSONB values never abort the migration.
update public.ecm_organizations
set
  trial_started_at = coalesce(
    trial_started_at,
    case
      when (branding->>'_trialStartedAt') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}'
      then (branding->>'_trialStartedAt')::timestamptz
      else null
    end
  ),
  trial_ends_at = coalesce(
    trial_ends_at,
    case
      when (branding->>'_trialEndsAt') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}'
      then (branding->>'_trialEndsAt')::timestamptz
      else null
    end
  ),
  trial_used = coalesce(
    trial_used,
    false
  ) or coalesce((branding->>'_trialUsed')::boolean, false),
  on_hold_since = coalesce(
    on_hold_since,
    case
      when (branding->>'_onHoldSince') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}'
      then (branding->>'_onHoldSince')::timestamptz
      else null
    end
  ),
  cancel_at_period_end = coalesce(
    cancel_at_period_end,
    false
  ) or coalesce((branding->>'_cancelAtPeriodEnd')::boolean, false),
  cancelled_at = coalesce(
    cancelled_at,
    case
      when (branding->>'_cancelledAt') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}'
      then (branding->>'_cancelledAt')::timestamptz
      else null
    end
  ),
  cancel_reason = coalesce(
    cancel_reason,
    nullif(btrim(branding->>'_cancelReason'), '')
  ),
  requires_card_setup = coalesce(
    requires_card_setup,
    false
  ) or coalesce((branding->>'_requiresCardSetup')::boolean, false)
where branding is not null
  and (
    branding ? '_trialStartedAt'
    or branding ? '_trialEndsAt'
    or branding ? '_trialUsed'
    or branding ? '_onHoldSince'
    or branding ? '_cancelAtPeriodEnd'
    or branding ? '_cancelledAt'
    or branding ? '_cancelReason'
    or branding ? '_requiresCardSetup'
  );

-- 3. Uniqueness & query performance indexes on public.ecm_organizations.
--    Partial UNIQUE indexes allow multiple NULL/empty rows while preventing two orgs
--    from ever binding to the same Dodo customer or subscription.
create unique index if not exists idx_ecm_orgs_dodo_customer_id_unique
  on public.ecm_organizations (dodo_customer_id)
  where dodo_customer_id is not null and btrim(dodo_customer_id) <> '';

create unique index if not exists idx_ecm_orgs_dodo_subscription_id_unique
  on public.ecm_organizations (dodo_subscription_id)
  where dodo_subscription_id is not null and btrim(dodo_subscription_id) <> '';

create index if not exists idx_ecm_orgs_sub_status_period_end
  on public.ecm_organizations (subscription_status, current_period_end);

-- 4. Extend public.ecm_webhook_events for processing/failed tracking, org correlation,
--    and out-of-order event auditing.
alter table public.ecm_webhook_events
  add column if not exists status text not null default 'processed',
  add column if not exists org_id uuid references public.ecm_organizations(id) on delete set null,
  add column if not exists event_created_at timestamptz,
  add column if not exists error_message text;

alter table public.ecm_webhook_events
  drop constraint if exists ecm_webhook_events_status_check;

alter table public.ecm_webhook_events
  add constraint ecm_webhook_events_status_check
  check (status in ('processing', 'processed', 'failed'));

create index if not exists idx_ecm_webhook_events_org_processed
  on public.ecm_webhook_events (org_id, processed_at desc);

create index if not exists idx_ecm_webhook_events_status_processed
  on public.ecm_webhook_events (status, processed_at desc);

-- 5. Normalized Billing Payments / Invoices / Refunds / Disputes Ledger
create table if not exists public.ecm_billing_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ecm_organizations(id) on delete cascade,
  dodo_payment_id text not null unique,
  dodo_subscription_id text,
  status text not null
    check (status in (
      'pending',
      'processing',
      'succeeded',
      'failed',
      'cancelled',
      'refunded',
      'partially_refunded',
      'disputed',
      'requires_action'
    )),
  subtotal_cents integer,
  tax_cents integer,
  total_cents integer not null default 0,
  currency text not null default 'USD',
  period_start timestamptz,
  period_end timestamptz,
  hosted_invoice_url text,
  invoice_pdf_url text,
  dispute_status text,
  refunded_cents integer not null default 0,
  raw_event_type text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ecm_billing_payments_org_created
  on public.ecm_billing_payments (org_id, created_at desc);

create index if not exists idx_ecm_billing_payments_dodo_sub
  on public.ecm_billing_payments (dodo_subscription_id)
  where dodo_subscription_id is not null;

-- 6. Strict RLS & Role Grants (server-only via service_role; zero public policies)
alter table public.ecm_billing_payments enable row level security;
alter table public.ecm_webhook_events enable row level security;

revoke all on public.ecm_billing_payments from anon, authenticated;
revoke all on public.ecm_webhook_events from anon, authenticated;
grant select, insert, update, delete on public.ecm_billing_payments, public.ecm_webhook_events to service_role;

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';

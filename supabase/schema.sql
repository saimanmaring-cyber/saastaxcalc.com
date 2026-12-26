-- ============================================================================
-- SaaSTaxCalc Exemption Certificate Manager (ECM) — Production Supabase Schema
-- Run this SQL in Supabase SQL Editor (https://supabase.com/dashboard)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Organizations (1 per signed-up account / B2B company)
create table if not exists public.ecm_organizations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  company_name text not null,
  reply_to_email text not null,
  plan_tier text not null default 'starter' check (plan_tier in ('starter', 'growth', 'firm')),
  subscription_status text not null default 'trialing'
    check (subscription_status in ('trialing', 'active', 'pending_payment', 'on_hold', 'cancelled', 'expired')),
  billing_interval text not null default 'monthly' check (billing_interval in ('monthly', 'annual')),
  dodo_customer_id text,
  dodo_subscription_id text unique,
  current_period_end timestamptz default (now() + interval '14 days'),
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  trial_used boolean not null default false,
  on_hold_since timestamptz,
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz,
  cancel_reason text,
  requires_card_setup boolean not null default false,
  last_billing_event_at timestamptz,
  payment_method_summary jsonb,
  reminder_days integer[] not null default '{60,30,7}',
  created_at timestamptz not null default now()
);

alter table public.ecm_organizations add column if not exists subscription_status text not null default 'trialing';
alter table public.ecm_organizations add column if not exists billing_interval text not null default 'monthly';
alter table public.ecm_organizations add column if not exists dodo_customer_id text;
alter table public.ecm_organizations add column if not exists dodo_subscription_id text;
alter table public.ecm_organizations add column if not exists current_period_end timestamptz default (now() + interval '14 days');
alter table public.ecm_organizations add column if not exists trial_started_at timestamptz;
alter table public.ecm_organizations add column if not exists trial_ends_at timestamptz;
alter table public.ecm_organizations add column if not exists trial_used boolean not null default false;
alter table public.ecm_organizations add column if not exists on_hold_since timestamptz;
alter table public.ecm_organizations add column if not exists cancel_at_period_end boolean not null default false;
alter table public.ecm_organizations add column if not exists cancelled_at timestamptz;
alter table public.ecm_organizations add column if not exists cancel_reason text;
alter table public.ecm_organizations add column if not exists requires_card_setup boolean not null default false;
alter table public.ecm_organizations add column if not exists last_billing_event_at timestamptz;
alter table public.ecm_organizations add column if not exists payment_method_summary jsonb;
alter table public.ecm_organizations add column if not exists reminder_days integer[] not null default '{60,30,7}';
alter table public.ecm_organizations add column if not exists branding jsonb not null default '{}'::jsonb;

-- Webhook idempotency & audit table (prevents duplicate Dodo Payments retries)
create table if not exists public.ecm_webhook_events (
  webhook_id text primary key,
  event_type text not null,
  status text not null default 'processed' check (status in ('processing', 'processed', 'failed')),
  org_id uuid references public.ecm_organizations(id) on delete set null,
  event_created_at timestamptz,
  error_message text,
  processed_at timestamptz not null default now()
);

-- Normalized Billing Payments / Invoices / Refunds / Disputes Ledger
create table if not exists public.ecm_billing_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ecm_organizations(id) on delete cascade,
  dodo_payment_id text not null unique,
  dodo_subscription_id text,
  status text not null
    check (status in ('pending', 'processing', 'succeeded', 'failed', 'cancelled', 'refunded', 'partially_refunded', 'disputed', 'requires_action')),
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

-- 2. Multi-Staff Team Members & Roles (RBAC)
create table if not exists public.ecm_team_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ecm_organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text not null,
  role text not null default 'operator' check (role in ('owner', 'reviewer', 'operator', 'viewer')),
  status text not null default 'active' check (status in ('active', 'invited')),
  added_at timestamptz not null default now(),
  unique (org_id, email)
);

-- 3. Tax-Exempt Customers (with Multi-Email CC support)
create table if not exists public.ecm_customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ecm_organizations(id) on delete cascade,
  company_name text not null,
  contact_name text,
  contact_email text not null,
  cc_emails text[] not null default '{}',
  state_code text not null,
  exemption_type text not null default 'resale',
  expected_form text not null default 'State Resale Certificate',
  upload_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  status text not null default 'missing'
    check (status in ('missing', 'pending_review', 'valid', 'expiring_soon', 'expired', 'needs_fix')),
  last_reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ecm_customers add column if not exists cc_emails text[] not null default '{}';
alter table public.ecm_customers add column if not exists additional_states text[] not null default '{}';
alter table public.ecm_customers add column if not exists customer_code text;
alter table public.ecm_customers add column if not exists labels text[] not null default '{}';
alter table public.ecm_customers add column if not exists internal_notes text;

-- 4. Uploaded Exemption Certificates + Structured Validation Fields
create table if not exists public.ecm_certificates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ecm_organizations(id) on delete cascade,
  customer_id uuid not null references public.ecm_customers(id) on delete cascade,
  file_name text not null,
  file_path text not null,
  mime_type text not null default 'application/pdf',
  file_size_bytes integer not null default 0,
  form_number text,
  buyer_legal_name text,
  state_code text not null,
  tax_id text,
  has_signature boolean not null default false,
  signed_date date,
  expiration_date date,
  validation_score integer not null default 0,
  validation_issues jsonb not null default '[]'::jsonb,
  review_status text not null default 'pending_review'
    check (review_status in ('pending_review', 'approved', 'rejected')),
  reviewer_notes text,
  reviewed_at timestamptz,
  uploaded_at timestamptz not null default now()
);

-- 5. Automated Email Delivery & Tracking Log (with CC support)
create table if not exists public.ecm_email_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ecm_organizations(id) on delete cascade,
  customer_id uuid references public.ecm_customers(id) on delete set null,
  recipient_email text not null,
  cc_emails text[] not null default '{}',
  recipient_company text not null,
  email_type text not null
    check (email_type in ('initial_request', 'reminder_60d', 'reminder_30d', 'reminder_7d', 'fix_requested', 'approved_confirmation')),
  subject text not null,
  body_preview text not null,
  provider_message_id text,
  delivery_status text not null default 'queued'
    check (delivery_status in ('queued', 'scheduled', 'sent', 'delivered', 'opened', 'uploaded', 'failed', 'simulated')),
  sent_at timestamptz not null default now()
);

alter table public.ecm_email_logs add column if not exists cc_emails text[] not null default '{}';
alter table public.ecm_email_logs drop constraint if exists ecm_email_logs_delivery_status_check;
alter table public.ecm_email_logs add constraint ecm_email_logs_delivery_status_check
  check (delivery_status in ('queued', 'scheduled', 'sent', 'delivered', 'opened', 'uploaded', 'failed', 'simulated'));

-- 6. Immutable Audit Event Log
create table if not exists public.ecm_audit_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ecm_organizations(id) on delete cascade,
  customer_id uuid references public.ecm_customers(id) on delete set null,
  actor text not null,
  action text not null,
  details text not null,
  outcome text check (outcome is null or outcome in ('success', 'warning', 'failed')),
  metadata jsonb,
  ip_address text,
  user_agent text,
  prev_hash text,
  event_hash text,
  created_at timestamptz not null default now()
);

alter table public.ecm_audit_events
  add column if not exists outcome text check (outcome is null or outcome in ('success', 'warning', 'failed')),
  add column if not exists metadata jsonb,
  add column if not exists ip_address text,
  add column if not exists user_agent text,
  add column if not exists prev_hash text,
  add column if not exists event_hash text;

create or replace function public.ecm_audit_events_block_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'ecm_audit_events rows are immutable';
end;
$$;

drop trigger if exists ecm_audit_events_no_update on public.ecm_audit_events;
create trigger ecm_audit_events_no_update
  before update on public.ecm_audit_events
  for each row execute function public.ecm_audit_events_block_update();

create or replace function public.ecm_audit_events_block_delete()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  -- Allow FK ON DELETE CASCADE when the parent organization itself is being deleted.
  if exists (select 1 from public.ecm_organizations where id = old.org_id) then
    raise exception 'ecm_audit_events rows cannot be deleted while organization exists';
  end if;
  return old;
end;
$$;

drop trigger if exists ecm_audit_events_no_delete on public.ecm_audit_events;
create trigger ecm_audit_events_no_delete
  before delete on public.ecm_audit_events
  for each row execute function public.ecm_audit_events_block_delete();

create or replace function public.ecm_audit_events_chain_hash()
returns trigger
language plpgsql
set search_path = public, extensions, pg_temp
as $$
declare
  last_hash text;
begin
  if new.created_at is null then
    new.created_at := now();
  end if;

  select event_hash
    into last_hash
    from public.ecm_audit_events
   where org_id = new.org_id
   order by created_at desc, id desc
   limit 1;

  new.prev_hash := last_hash;
  new.event_hash := encode(
    extensions.digest(
      coalesce(new.prev_hash, '') || '|' ||
      new.org_id::text || '|' ||
      coalesce(new.customer_id::text, '') || '|' ||
      coalesce(new.actor, '') || '|' ||
      coalesce(new.action, '') || '|' ||
      coalesce(new.details, '') || '|' ||
      coalesce(new.outcome, '') || '|' ||
      new.created_at::text,
      'sha256'::text
    ),
    'hex'
  );
  return new;
end;
$$;

drop trigger if exists ecm_audit_events_hash_chain on public.ecm_audit_events;
create trigger ecm_audit_events_hash_chain
  before insert on public.ecm_audit_events
  for each row execute function public.ecm_audit_events_chain_hash();

-- ============================================================================
-- Row-Level Security (RLS)
-- ============================================================================
alter table public.ecm_organizations enable row level security;
alter table public.ecm_team_members enable row level security;
alter table public.ecm_customers enable row level security;
alter table public.ecm_certificates enable row level security;
alter table public.ecm_email_logs enable row level security;
alter table public.ecm_audit_events enable row level security;
alter table public.ecm_webhook_events enable row level security;
alter table public.ecm_billing_payments enable row level security;

-- The application reads and writes every table from the server with the service-role key,
-- which bypasses RLS. No browser code talks to the database directly, so there are deliberately
-- NO policies here: with RLS on and no policy, the public API roles (anon, authenticated) can
-- read and write nothing. Earlier versions of this file granted workspace owners full access to
-- their own rows, which would have let an owner who signed in to Supabase directly change
-- plan_tier, subscription_status and current_period_end on their own workspace.
-- Do not add a policy on these tables without restricting the billing columns.
drop policy if exists "Owners manage their organization" on public.ecm_organizations;
drop policy if exists "Org owners manage team members" on public.ecm_team_members;
drop policy if exists "Org owners manage customers" on public.ecm_customers;
drop policy if exists "Org owners manage certificates" on public.ecm_certificates;
drop policy if exists "Org owners view email logs" on public.ecm_email_logs;
drop policy if exists "Org owners view audit events" on public.ecm_audit_events;

-- Private Storage Bucket for Certificate PDFs/Images
-- The size ceiling and file-type allowlist are enforced by Storage itself for every upload,
-- including browser uploads made through one-time signed links. Keep in sync with
-- lib/ecmUploadLimits.ts (STORAGE_BUCKET_MAX_BYTES = 12 MB, ALLOWED_UPLOAD_MIME_TYPES).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ecm-certificates',
  'ecm-certificates',
  false,
  12582912,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Files are uploaded and read only through the server (service-role key) and through short-lived
-- signed links it issues, neither of which needs a policy. No direct access for API roles.
drop policy if exists "Org owners read/write own certificate files" on storage.objects;

-- 7. Cross-Device Workspace Sync Snapshots (Cloud Persistence)
create table if not exists public.ecm_workspace_snapshots (
  org_email text primary key,
  org_id text not null,
  workspace_json jsonb not null,
  updated_at timestamptz not null default now()
);

-- 8. Cross-Device Buyer Portal Submissions (Single-Use Token Lock + Storage Pointer)
create table if not exists public.ecm_portal_submissions (
  upload_token text primary key,
  buyer_email text not null,
  file_name text not null,
  mime_type text not null default 'application/pdf',
  file_size_bytes integer not null default 0,
  storage_path text,
  certificate_json jsonb not null,
  submitted_at timestamptz not null default now()
);

-- 9. Email Verification OTP Codes (Server-Only)
create table if not exists public.ecm_verification_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null default 'signup_verification',
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  request_ip text,
  created_at timestamptz not null default now(),
  unique (email, purpose)
);

alter table public.ecm_workspace_snapshots enable row level security;
alter table public.ecm_portal_submissions enable row level security;
alter table public.ecm_verification_codes enable row level security;

-- 10. Dedicated Support Threads & Messages (Workspace Live Chat/Tickets + Public Contact)
create table if not exists public.ecm_support_threads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.ecm_organizations(id) on delete cascade,
  ticket_id text not null,
  source text not null default 'workspace' check (source in ('workspace', 'public_contact')),
  kind text not null default 'ticket' check (kind in ('live_chat', 'ticket')),
  topic text not null default 'General Question',
  subject text not null,
  priority text not null default 'normal' check (priority in ('normal', 'medium', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'pending', 'resolved')),
  company_name text not null default 'Workspace',
  user_email text not null,
  user_name text not null,
  support_agent_name text not null default 'SaaSTaxCalc Support',
  unread_by_user integer not null default 0,
  unread_by_admin integer not null default 0,
  rating integer check (rating is null or (rating >= 1 and rating <= 5)),
  review_comment text,
  reviewed_at timestamptz,
  first_response_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ecm_support_messages (
  id text primary key,
  thread_id uuid not null references public.ecm_support_threads(id) on delete cascade,
  sender text not null check (sender in ('user', 'support', 'system')),
  sender_name text not null,
  body text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  email_message_id text,
  created_at timestamptz not null default now()
);

alter table public.ecm_support_threads enable row level security;
alter table public.ecm_support_messages enable row level security;

create unique index if not exists idx_ecm_support_threads_org_ticket
  on public.ecm_support_threads (coalesce(org_id, '00000000-0000-0000-0000-000000000000'::uuid), ticket_id);
create index if not exists idx_ecm_support_threads_org_updated on public.ecm_support_threads(org_id, updated_at desc);
create index if not exists idx_ecm_support_threads_status_updated on public.ecm_support_threads(status, updated_at desc);
create index if not exists idx_ecm_support_threads_user_email on public.ecm_support_threads(lower(user_email));
create index if not exists idx_ecm_support_messages_thread_created on public.ecm_support_messages(thread_id, created_at asc);

-- Performance, Uniqueness & Foreign Key Lookup Indexes
create index if not exists idx_ecm_orgs_owner_user_id on public.ecm_organizations(owner_user_id);
create index if not exists idx_ecm_orgs_reply_to_email on public.ecm_organizations(lower(reply_to_email));
create unique index if not exists idx_ecm_orgs_dodo_customer_id_unique on public.ecm_organizations (dodo_customer_id) where dodo_customer_id is not null and btrim(dodo_customer_id) <> '';
create unique index if not exists idx_ecm_orgs_dodo_subscription_id_unique on public.ecm_organizations (dodo_subscription_id) where dodo_subscription_id is not null and btrim(dodo_subscription_id) <> '';
create index if not exists idx_ecm_orgs_sub_status_period_end on public.ecm_organizations (subscription_status, current_period_end);
create index if not exists idx_ecm_webhook_events_org_processed on public.ecm_webhook_events (org_id, processed_at desc);
create index if not exists idx_ecm_webhook_events_status_processed on public.ecm_webhook_events (status, processed_at desc);
create index if not exists idx_ecm_billing_payments_org_created on public.ecm_billing_payments (org_id, created_at desc);
create index if not exists idx_ecm_billing_payments_dodo_sub on public.ecm_billing_payments (dodo_subscription_id) where dodo_subscription_id is not null;
create index if not exists idx_ecm_team_members_org_id on public.ecm_team_members(org_id);
create index if not exists idx_ecm_team_members_user_id on public.ecm_team_members(user_id);
create index if not exists idx_ecm_customers_org_id on public.ecm_customers(org_id);
create index if not exists idx_ecm_certificates_org_id on public.ecm_certificates(org_id);
create index if not exists idx_ecm_certificates_customer_id on public.ecm_certificates(customer_id);
create index if not exists idx_ecm_email_logs_org_id on public.ecm_email_logs(org_id);
create index if not exists idx_ecm_email_logs_provider_msg_id on public.ecm_email_logs(provider_message_id);
create index if not exists idx_ecm_audit_events_org_id on public.ecm_audit_events(org_id);
create index if not exists idx_ecm_audit_events_org_created_id on public.ecm_audit_events(org_id, created_at desc, id desc);
create index if not exists idx_ecm_workspace_snapshots_org_id on public.ecm_workspace_snapshots(org_id);
create index if not exists idx_verification_codes_expires on public.ecm_verification_codes(expires_at);

-- 11. Permanent Site Controls, Announcements & Support Desk Settings
create table if not exists public.ecm_site_settings (
  key text primary key,
  settings_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.ecm_site_settings enable row level security;

-- 12. ERP Integrations (QuickBooks Online, API keys, webhooks, and sync logs)
create table if not exists public.ecm_erp_connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ecm_organizations(id) on delete cascade,
  provider text not null, -- 'quickbooks' | 'api_webhook' | 'netsuite' | 'sap' | 'tally'
  status text not null default 'disconnected', -- 'connected' | 'disconnected' | 'error' | 'beta_requested'
  realm_id text,
  company_name text,
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  api_key_hash text,
  api_key_prefix text,
  webhook_url text,
  webhook_secret text,
  last_synced_at timestamptz,
  last_sync_summary jsonb,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, provider)
);

create table if not exists public.ecm_erp_sync_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.ecm_organizations(id) on delete cascade,
  provider text not null,
  direction text not null default 'two_way', -- 'pull' | 'push' | 'two_way' | 'preview'
  status text not null default 'success', -- 'success' | 'partial' | 'failed'
  customers_pulled integer not null default 0,
  customers_pushed integer not null default 0,
  flagged_count integer not null default 0,
  summary text not null default '',
  details jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.ecm_erp_connections enable row level security;
alter table public.ecm_erp_sync_logs enable row level security;

create index if not exists idx_ecm_erp_connections_org on public.ecm_erp_connections (org_id, provider);
create index if not exists idx_ecm_erp_connections_api_key on public.ecm_erp_connections (api_key_hash) where api_key_hash is not null;
create index if not exists idx_ecm_erp_sync_logs_org_created on public.ecm_erp_sync_logs (org_id, created_at desc);

-- 15. Workspace Deletion Compliance Log (Non-PII Proof of Deletion)
create table if not exists public.ecm_workspace_deletion_logs (
  id uuid primary key default gen_random_uuid(),
  deleted_org_id uuid not null,
  deleted_by_role text not null default 'owner',
  deletion_source text not null default 'self_serve'
    check (deletion_source in ('self_serve', 'founder_admin')),
  customers_removed integer not null default 0,
  certificates_removed integer not null default 0,
  storage_objects_removed integer not null default 0,
  auth_user_deleted boolean not null default false,
  deleted_at timestamptz not null default now()
);

alter table public.ecm_workspace_deletion_logs enable row level security;

create index if not exists idx_ecm_workspace_deletion_logs_deleted_at
  on public.ecm_workspace_deletion_logs (deleted_at desc);
create index if not exists idx_ecm_workspace_deletion_logs_org_id
  on public.ecm_workspace_deletion_logs (deleted_org_id);

-- ============================================================================
-- Lock the public API roles out of the tables (run last, after every table exists)
-- ============================================================================
-- Second layer behind RLS: even if a policy is added by mistake, anon and authenticated hold no
-- table privileges. The service role used by the server is unaffected.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select, insert, update, delete on public.ecm_verification_codes, public.ecm_support_threads, public.ecm_support_messages, public.ecm_billing_payments, public.ecm_webhook_events, public.ecm_site_settings, public.ecm_erp_connections, public.ecm_erp_sync_logs, public.ecm_workspace_deletion_logs to service_role;

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';

-- Also required, in the Supabase dashboard (not SQL): Authentication > Sign In / Providers >
-- turn OFF "Allow new users to sign up". Accounts are created by the server through the admin API,
-- which keeps working with public sign-up disabled.

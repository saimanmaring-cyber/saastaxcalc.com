-- ERP Integrations (QuickBooks Online, API keys, webhooks, and sync logs)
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

create index if not exists idx_ecm_erp_connections_org
  on public.ecm_erp_connections (org_id, provider);

create index if not exists idx_ecm_erp_connections_api_key
  on public.ecm_erp_connections (api_key_hash)
  where api_key_hash is not null;

create index if not exists idx_ecm_erp_sync_logs_org_created
  on public.ecm_erp_sync_logs (org_id, created_at desc);

alter table public.ecm_erp_connections enable row level security;
alter table public.ecm_erp_sync_logs enable row level security;

revoke all on public.ecm_erp_connections, public.ecm_erp_sync_logs from anon, authenticated;
grant select, insert, update, delete on public.ecm_erp_connections, public.ecm_erp_sync_logs to service_role;

-- ============================================================================
-- Migration: Self-Serve Workspace Deletion Compliance Log
-- ============================================================================
-- Stores minimal, non-PII proof of completed workspace deletions (org UUID,
-- actor role, deletion source, removed record/file counts, timestamp).
-- No buyer names, EINs, emails, or certificate contents are stored here.
-- Locked down with RLS + zero public policies + revoked anon/authenticated
-- grants so only the server (service_role) can read or write.
-- ============================================================================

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

revoke all on public.ecm_workspace_deletion_logs from anon, authenticated;
grant select, insert on public.ecm_workspace_deletion_logs to service_role;

notify pgrst, 'reload schema';

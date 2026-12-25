-- Hardening follow-up migration for existing ERP integration tables.
-- Safely converts org_id from text to uuid, attaches foreign keys to ecm_organizations,
-- enforces RLS, and locks table permissions down to service_role only.

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ecm_erp_connections'
      and column_name = 'org_id'
      and data_type = 'text'
  ) then
    alter table public.ecm_erp_connections
      alter column org_id type uuid using org_id::uuid,
      alter column org_id set not null;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ecm_erp_sync_logs'
      and column_name = 'org_id'
      and data_type = 'text'
  ) then
    alter table public.ecm_erp_sync_logs
      alter column org_id type uuid using org_id::uuid,
      alter column org_id set not null;
  end if;

  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'ecm_erp_connections'
      and c.contype = 'f'
      and c.conname = 'fk_ecm_erp_connections_org_id'
  ) and not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'ecm_erp_connections'
      and c.contype = 'f'
      and pg_get_constraintdef(c.oid) ilike '%(org_id)%references%ecm_organizations%'
  ) then
    alter table public.ecm_erp_connections
      add constraint fk_ecm_erp_connections_org_id
      foreign key (org_id) references public.ecm_organizations(id) on delete cascade;
  end if;

  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'ecm_erp_sync_logs'
      and c.contype = 'f'
      and c.conname = 'fk_ecm_erp_sync_logs_org_id'
  ) and not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'ecm_erp_sync_logs'
      and c.contype = 'f'
      and pg_get_constraintdef(c.oid) ilike '%(org_id)%references%ecm_organizations%'
  ) then
    alter table public.ecm_erp_sync_logs
      add constraint fk_ecm_erp_sync_logs_org_id
      foreign key (org_id) references public.ecm_organizations(id) on delete cascade;
  end if;
end $$;

alter table public.ecm_erp_connections enable row level security;
alter table public.ecm_erp_sync_logs enable row level security;

revoke all on public.ecm_erp_connections, public.ecm_erp_sync_logs from anon, authenticated;
grant select, insert, update, delete on public.ecm_erp_connections, public.ecm_erp_sync_logs to service_role;

notify pgrst, 'reload schema';

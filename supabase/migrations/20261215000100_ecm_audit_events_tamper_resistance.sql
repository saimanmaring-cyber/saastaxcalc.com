-- Tamper-resistance & rich metadata for ecm_audit_events (Tasks 3, 7, 8)
-- 1. Add explicit outcome, structured metadata, IP/User-Agent tracking, and SHA-256 hash chain columns.
-- 2. Compute prev_hash + event_hash automatically on INSERT via BEFORE INSERT trigger.
-- 3. Block DELETE of audit rows while the parent organization still exists, while still allowing
--    ON DELETE CASCADE when an entire organization is permanently deleted.

create extension if not exists "pgcrypto";

alter table public.ecm_audit_events
  add column if not exists outcome text check (outcome is null or outcome in ('success', 'warning', 'failed')),
  add column if not exists metadata jsonb,
  add column if not exists ip_address text,
  add column if not exists user_agent text,
  add column if not exists prev_hash text,
  add column if not exists event_hash text;

create or replace function public.ecm_audit_events_block_delete()
returns trigger
language plpgsql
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
    digest(
      coalesce(new.prev_hash, '') || '|' ||
      new.org_id::text || '|' ||
      coalesce(new.customer_id::text, '') || '|' ||
      coalesce(new.actor, '') || '|' ||
      coalesce(new.action, '') || '|' ||
      coalesce(new.details, '') || '|' ||
      coalesce(new.outcome, '') || '|' ||
      new.created_at::text,
      'sha256'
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

notify pgrst, 'reload schema';

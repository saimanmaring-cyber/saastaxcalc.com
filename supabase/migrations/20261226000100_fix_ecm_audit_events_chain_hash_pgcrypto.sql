-- Fix Postgres error 42883: function digest(text, unknown) does not exist
-- on inserts into public.ecm_audit_events (observed on /api/ecm/cron-renewals).
--
-- On Supabase, pgcrypto is installed in the `extensions` schema. Live inspection
-- confirmed public.ecm_audit_events_chain_hash() has `search_path = public, pg_temp`
-- while calling unqualified digest(..., 'sha256'). Pin `search_path = public, extensions, pg_temp`
-- and schema-qualify `extensions.digest(..., 'sha256'::text)` so resolution is unambiguous
-- while keeping pg_temp last.
--
-- Idempotent: safe to run multiple times in Supabase SQL Editor or via migrations.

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

notify pgrst, 'reload schema';

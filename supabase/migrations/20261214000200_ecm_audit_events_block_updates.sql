-- Integrity: the audit trail is presented as an immutable log, so block in-place
-- rewrites of ecm_audit_events rows at the database level (defense in depth on top of
-- the application never issuing UPDATEs).
--
-- DELETE is deliberately still allowed: foreign-key cascades from organization /
-- customer deletion (account erasure) must keep working, and deleting a whole account's
-- rows is materially different from quietly editing history.

create or replace function public.ecm_audit_events_block_update()
returns trigger
language plpgsql
as $$
begin
  raise exception 'ecm_audit_events rows are immutable';
end;
$$;

drop trigger if exists ecm_audit_events_no_update on public.ecm_audit_events;
create trigger ecm_audit_events_no_update
  before update on public.ecm_audit_events
  for each row execute function public.ecm_audit_events_block_update();

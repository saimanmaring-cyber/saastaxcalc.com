-- Composite index for Audit Trail keyset & offset pagination:
-- Optimizes WHERE org_id = $1 ORDER BY created_at DESC, id DESC
-- and prevents skipping sibling rows with identical created_at timestamps.
create index if not exists idx_ecm_audit_events_org_created_id
  on public.ecm_audit_events (org_id, created_at desc, id desc);

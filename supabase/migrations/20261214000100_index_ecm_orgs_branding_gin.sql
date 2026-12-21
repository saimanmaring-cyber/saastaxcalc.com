-- Performance: the external auditor share-link lookup filters on the branding JSONB
-- document with a containment query (app/api/ecm/auditor-links/view). Without a GIN
-- index every lookup is a sequential scan of ecm_organizations — fine at a handful of
-- orgs, a growing latency / denial-of-service liability beyond that.
-- jsonb_path_ops covers the @> containment operator used by PostgREST's `cs.` filter.
create index if not exists idx_ecm_orgs_branding_gin
  on public.ecm_organizations using gin (branding jsonb_path_ops);

-- ============================================================================
-- Permanent Site Controls, Announcements & Support Desk Settings
-- Stores global founder-managed settings durably in Postgres (with Redis as a
-- read-through cache) so signupsOpen, maintenanceMode, announcements, online
-- availability, and quick replies never expire after a cache TTL or restart.
-- ============================================================================

create table if not exists public.ecm_site_settings (
  key text primary key,
  settings_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.ecm_site_settings enable row level security;

revoke all on public.ecm_site_settings from anon, authenticated;
grant select, insert, update, delete on public.ecm_site_settings to service_role;

notify pgrst, 'reload schema';

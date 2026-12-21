-- The production table was created during the security audit. This definition
-- documents the dependency for other environments; codes are server-only.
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
alter table public.ecm_verification_codes enable row level security;
revoke all on public.ecm_verification_codes from public, anon, authenticated;
grant select, insert, update, delete on public.ecm_verification_codes to service_role;
create index if not exists idx_verification_codes_expires on public.ecm_verification_codes(expires_at);

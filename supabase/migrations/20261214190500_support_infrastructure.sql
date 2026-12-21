-- ============================================================================
-- Dedicated Support & Ticketing Infrastructure (Live Chat + Tickets + Public Contact)
-- ============================================================================

create table if not exists public.ecm_support_threads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.ecm_organizations(id) on delete cascade,
  ticket_id text not null,
  source text not null default 'workspace' check (source in ('workspace', 'public_contact')),
  kind text not null default 'ticket' check (kind in ('live_chat', 'ticket')),
  topic text not null default 'General Question',
  subject text not null,
  priority text not null default 'normal' check (priority in ('normal', 'medium', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'pending', 'resolved')),
  company_name text not null default 'Workspace',
  user_email text not null,
  user_name text not null,
  support_agent_name text not null default 'SaaSTaxCalc Support',
  unread_by_user integer not null default 0,
  unread_by_admin integer not null default 0,
  rating integer check (rating is null or (rating >= 1 and rating <= 5)),
  review_comment text,
  reviewed_at timestamptz,
  first_response_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ecm_support_messages (
  id text primary key,
  thread_id uuid not null references public.ecm_support_threads(id) on delete cascade,
  sender text not null check (sender in ('user', 'support', 'system')),
  sender_name text not null,
  body text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  email_message_id text,
  created_at timestamptz not null default now()
);

-- Unique ticket_id per org (treating NULL org_id as public_contact namespace)
create unique index if not exists idx_ecm_support_threads_org_ticket
  on public.ecm_support_threads (coalesce(org_id, '00000000-0000-0000-0000-000000000000'::uuid), ticket_id);

create index if not exists idx_ecm_support_threads_org_updated
  on public.ecm_support_threads (org_id, updated_at desc);

create index if not exists idx_ecm_support_threads_status_updated
  on public.ecm_support_threads (status, updated_at desc);

create index if not exists idx_ecm_support_threads_user_email
  on public.ecm_support_threads (lower(user_email));

create index if not exists idx_ecm_support_messages_thread_created
  on public.ecm_support_messages (thread_id, created_at asc);

alter table public.ecm_support_threads enable row level security;
alter table public.ecm_support_messages enable row level security;

revoke all on public.ecm_support_threads, public.ecm_support_messages from anon, authenticated;
grant select, insert, update, delete on public.ecm_support_threads, public.ecm_support_messages to service_role;

notify pgrst, 'reload schema';

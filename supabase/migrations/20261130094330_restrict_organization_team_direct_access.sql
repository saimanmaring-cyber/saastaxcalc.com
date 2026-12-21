-- Restrict the two tables containing billing, membership, and authentication
-- information to the server. Existing RLS policies are left intact for defense
-- in depth. This does not grant any new access or change table data.
revoke select, insert, update, delete on public.ecm_organizations, public.ecm_team_members from authenticated;

-- Abort this migration if permissions differ from expectations. Check each
-- privilege separately: PostgreSQL's comma-separated privilege checks mean ANY.
do $$
declare
  table_name text;
  privilege_name text;
begin
  foreach table_name in array array['public.ecm_organizations', 'public.ecm_team_members'] loop
    foreach privilege_name in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
      if has_table_privilege('authenticated', table_name, privilege_name) then
        raise exception 'authenticated still has % on %', privilege_name, table_name;
      end if;
      if not has_table_privilege('service_role', table_name, privilege_name) then
        raise exception 'service_role lacks % on %', privilege_name, table_name;
      end if;
    end loop;
  end loop;
  if has_column_privilege('authenticated', 'public.ecm_organizations', 'branding', 'SELECT')
    or has_column_privilege('authenticated', 'public.ecm_organizations', 'plan_tier', 'UPDATE') then
    raise exception 'authenticated retains sensitive column privileges';
  end if;
end $$;

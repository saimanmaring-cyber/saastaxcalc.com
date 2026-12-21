-- Keep production in sync with the application's existing scheduled-email states.
-- This expands the constraint only; no existing rows are changed.
alter table public.ecm_email_logs drop constraint if exists ecm_email_logs_delivery_status_check;
alter table public.ecm_email_logs add constraint ecm_email_logs_delivery_status_check
  check (delivery_status in ('queued', 'scheduled', 'sent', 'delivered', 'opened', 'uploaded', 'failed', 'simulated'));

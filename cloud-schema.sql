-- Dedicated Supabase project only. Run in the SQL editor.
create table if not exists public.fresherdesk_state (
  id text primary key check (id = 'owner'),
  revision integer not null default 0 check (revision >= 0),
  state jsonb not null check (jsonb_typeof(state) = 'object')
);
alter table public.fresherdesk_state enable row level security;
revoke all on table public.fresherdesk_state from anon, authenticated, public;
grant select, insert, update on table public.fresherdesk_state to service_role;


-- KithaLovers Stage 57: make incoming-call Postgres Changes delivery explicit.
-- Run in Supabase SQL Editor if call notifications do not arrive without refresh.

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'call_sessions'
  ) then
    alter publication supabase_realtime add table public.call_sessions;
  end if;
end
$$;

grant select on table public.call_sessions to authenticated;

-- Diagnostic: this should return public.call_sessions.
select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename = 'call_sessions';

-- Diagnostic: the matched-members SELECT policy must be present and enabled.
select policyname, cmd, roles, qual
from pg_policies
where schemaname = 'public'
  and tablename = 'call_sessions';

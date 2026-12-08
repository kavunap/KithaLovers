-- KithaLovers Stage 55: secure one-to-one audio/video calls.
-- Run after the existing messaging migrations (especially Stage 27 and Stage 25).

create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  call_type text not null check (call_type in ('audio','video')),
  status text not null default 'ringing' check (status in ('ringing','accepted','rejected','missed','cancelled','completed')),
  room_name text not null unique,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  constraint call_distinct_participants check (caller_id <> receiver_id)
);

create index if not exists call_sessions_match_created_idx on public.call_sessions(match_id, created_at desc);
create index if not exists call_sessions_receiver_status_idx on public.call_sessions(receiver_id, status, created_at desc);
alter table public.call_sessions enable row level security;
revoke all on public.call_sessions from anon, authenticated;
grant select on public.call_sessions to authenticated;

drop policy if exists "Matched members read their call sessions" on public.call_sessions;
create policy "Matched members read their call sessions" on public.call_sessions
for select to authenticated
using (
  auth.uid() in (caller_id, receiver_id)
  and public.can_use_match(match_id, auth.uid())
);

create or replace function public.start_match_call(p_match_id uuid, p_call_type text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_caller uuid := auth.uid();
  v_receiver uuid;
  v_call_id uuid;
  v_room text;
begin
  if v_caller is null then raise exception 'Authentication required'; end if;
  if p_call_type not in ('audio','video') then raise exception 'Invalid call type'; end if;
  if not public.can_use_match(p_match_id, v_caller) then raise exception 'Conversation unavailable'; end if;
  select case when user_one = v_caller then user_two else user_one end
    into v_receiver from public.matches where id = p_match_id and v_caller in (user_one,user_two);
  if v_receiver is null then raise exception 'Match not found'; end if;
  if exists (
    select 1 from public.call_sessions
    where match_id = p_match_id and status in ('ringing','accepted')
      and created_at > now() - interval '2 hours'
  ) then raise exception 'A call is already in progress'; end if;
  v_room := 'kitha-' || gen_random_uuid()::text;
  insert into public.call_sessions(match_id,caller_id,receiver_id,call_type,room_name)
    values(p_match_id,v_caller,v_receiver,p_call_type,v_room) returning id into v_call_id;
  return v_call_id;
end;
$$;

create or replace function public.respond_to_match_call(p_call_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_call public.call_sessions%rowtype;
begin
  select * into v_call from public.call_sessions where id = p_call_id for update;
  if not found or auth.uid() is null or auth.uid() not in (v_call.caller_id,v_call.receiver_id) then
    raise exception 'Call unavailable';
  end if;
  if not public.can_use_match(v_call.match_id,auth.uid()) then raise exception 'Conversation unavailable'; end if;
  if p_action = 'accept' and auth.uid() = v_call.receiver_id and v_call.status = 'ringing' then
    update public.call_sessions set status='accepted', answered_at=now() where id=p_call_id;
  elsif p_action = 'reject' and auth.uid() = v_call.receiver_id and v_call.status = 'ringing' then
    update public.call_sessions set status='rejected', ended_at=now() where id=p_call_id;
  elsif p_action = 'cancel' and auth.uid() = v_call.caller_id and v_call.status = 'ringing' then
    update public.call_sessions set status='cancelled', ended_at=now() where id=p_call_id;
  else raise exception 'Call action is not allowed';
  end if;
end;
$$;

create or replace function public.finish_match_call(p_call_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_call public.call_sessions%rowtype;
begin
  select * into v_call from public.call_sessions where id=p_call_id for update;
  if not found or auth.uid() is null or auth.uid() not in (v_call.caller_id,v_call.receiver_id) then
    raise exception 'Call unavailable';
  end if;
  if v_call.status in ('ringing','accepted') then
    update public.call_sessions set status=case when status='ringing' and caller_id<>auth.uid() then 'missed' else 'completed' end, ended_at=now() where id=p_call_id;
  end if;
end;
$$;

revoke all on function public.start_match_call(uuid,text) from public, anon;
revoke all on function public.respond_to_match_call(uuid,text) from public, anon;
revoke all on function public.finish_match_call(uuid) from public, anon;
grant execute on function public.start_match_call(uuid,text) to authenticated;
grant execute on function public.respond_to_match_call(uuid,text) to authenticated;
grant execute on function public.finish_match_call(uuid) to authenticated;

-- Enable realtime delivery of incoming-call state changes.
do $$ begin
  alter publication supabase_realtime add table public.call_sessions;
exception when duplicate_object then null;
when undefined_object then null;
end $$;

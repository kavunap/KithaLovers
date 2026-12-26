-- KithaLovers Stage 66: Safety, moderation and controlled message investigations.
-- Run after the existing Stage 65 migration.
-- The master message-access administrator is resolved from auth.users.email,
-- never from editable profile metadata or a client-supplied identity.

create table if not exists public.moderation_message_access_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  granted_by uuid not null references auth.users(id),
  reason text not null check (char_length(trim(reason)) between 8 and 1000),
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  constraint moderation_grant_expiry check (expires_at is null or expires_at > granted_at)
);

create index if not exists moderation_message_access_grants_user_active_idx
  on public.moderation_message_access_grants(user_id, granted_at desc)
  where revoked_at is null;

create table if not exists public.moderation_message_access_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  report_id uuid references public.reports(id) on delete set null,
  match_id uuid references public.matches(id) on delete set null,
  action text not null,
  reason text not null,
  messages_returned integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists moderation_message_access_audit_created_idx
  on public.moderation_message_access_audit(created_at desc);

alter table public.moderation_message_access_grants enable row level security;
alter table public.moderation_message_access_audit enable row level security;

create or replace function public.moderation_is_master_message_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and lower(u.email) = 'pkavuna@gmail.com'
  );
$$;
revoke all on function public.moderation_is_master_message_admin() from public, anon;
grant execute on function public.moderation_is_master_message_admin() to authenticated;
drop policy if exists "Master administrator reads message access grants" on public.moderation_message_access_grants;
create policy "Master administrator reads message access grants"
on public.moderation_message_access_grants for select to authenticated
using (public.moderation_is_master_message_admin());

drop policy if exists "Master administrator reads message access audit" on public.moderation_message_access_audit;
create policy "Master administrator reads message access audit"
on public.moderation_message_access_audit for select to authenticated
using (public.moderation_is_master_message_admin());

revoke all on public.moderation_message_access_grants from anon, authenticated;
revoke all on public.moderation_message_access_audit from anon, authenticated;
grant select on public.moderation_message_access_grants, public.moderation_message_access_audit to authenticated;

create or replace function public.moderation_grant_message_access(
  p_email text,
  p_reason text,
  p_expires_at timestamptz default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_target uuid;
  v_grant uuid;
begin
  if not public.moderation_is_master_message_admin() then
    raise exception 'Only the master message-access administrator can grant access.' using errcode = '42501';
  end if;
  if p_email is null or length(trim(p_email)) < 5 or p_reason is null
     or char_length(trim(p_reason)) < 8 or char_length(trim(p_reason)) > 1000 then
    raise exception 'Provide a valid registered email and a reason of at least 8 characters.';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'The expiry date must be in the future.';
  end if;
  select u.id into v_target from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1;
  if v_target is null then
    raise exception 'No registered account was found for that email address.';
  end if;
  if v_target = (select auth.uid()) then
    raise exception 'The master administrator already has permanent access.';
  end if;
  update public.moderation_message_access_grants
    set revoked_at = now(), revoked_by = (select auth.uid())
    where user_id = v_target and revoked_at is null;
  insert into public.moderation_message_access_grants(user_id, granted_by, reason, expires_at)
    values (v_target, (select auth.uid()), trim(p_reason), p_expires_at)
    returning id into v_grant;
  insert into public.moderation_message_access_audit(actor_id,target_user_id,action,reason)
    values ((select auth.uid()),v_target,'access_granted',trim(p_reason));
  return v_grant;
end;
$$;
revoke all on function public.moderation_grant_message_access(text,text,timestamptz) from public, anon;
grant execute on function public.moderation_grant_message_access(text,text,timestamptz) to authenticated;

create or replace function public.moderation_revoke_message_access(p_grant_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare v_target uuid;
begin
  if not public.moderation_is_master_message_admin() then
    raise exception 'Only the master message-access administrator can revoke access.' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 8 then
    raise exception 'Provide a reason of at least 8 characters.';
  end if;
  update public.moderation_message_access_grants
    set revoked_at = now(), revoked_by = (select auth.uid())
    where id = p_grant_id and revoked_at is null
    returning user_id into v_target;
  if v_target is null then raise exception 'Active access grant not found.'; end if;
  insert into public.moderation_message_access_audit(actor_id,target_user_id,action,reason)
    values ((select auth.uid()),v_target,'access_revoked',trim(p_reason));
end;
$$;
revoke all on function public.moderation_revoke_message_access(uuid,text) from public, anon;
grant execute on function public.moderation_revoke_message_access(uuid,text) to authenticated;

create or replace function public.moderation_accessible_reports()
returns table(report_id uuid, reason text, details text, status public.report_status, created_at timestamptz, reported_id uuid)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.moderation_is_master_message_admin()
     and not exists (
       select 1 from public.moderation_message_access_grants g
       where g.user_id = (select auth.uid()) and g.revoked_at is null
         and (g.expires_at is null or g.expires_at > now())
     ) then
    raise exception 'Message investigation access has not been granted.' using errcode = '42501';
  end if;
  return query
    select r.id,r.reason,r.details,r.status,r.created_at,r.reported_id
    from public.reports r
    where r.status in ('open','reviewing')
    order by r.created_at desc limit 200;
end;
$$;
revoke all on function public.moderation_accessible_reports() from public, anon;
grant execute on function public.moderation_accessible_reports() to authenticated;

create or replace function public.moderation_case_matches(p_report_id uuid)
returns table(match_id uuid, user_one uuid, user_two uuid, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
declare v_reported uuid;
begin
  if not public.moderation_is_master_message_admin()
     and not exists (
       select 1 from public.moderation_message_access_grants g
       where g.user_id = (select auth.uid()) and g.revoked_at is null
         and (g.expires_at is null or g.expires_at > now())
     ) then
    raise exception 'Message investigation access has not been granted.' using errcode = '42501';
  end if;
  select r.reported_id into v_reported from public.reports r
    where r.id = p_report_id and r.status in ('open','reviewing');
  if v_reported is null then raise exception 'Open or investigating report not found.'; end if;
  return query
    select m.id,m.user_one,m.user_two,m.created_at from public.matches m
    where m.user_one = v_reported or m.user_two = v_reported
    order by m.created_at desc limit 100;
end;
$$;
revoke all on function public.moderation_case_matches(uuid) from public, anon;
grant execute on function public.moderation_case_matches(uuid) to authenticated;

create or replace function public.moderation_read_case_messages(
  p_report_id uuid,
  p_match_id uuid,
  p_reason text,
  p_before timestamptz default null,
  p_limit integer default 100
)
returns table(message_id uuid, sender_id uuid, body text, sent_at timestamptz)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_reported uuid;
  v_count integer;
begin
  if not public.moderation_is_master_message_admin()
     and not exists (
       select 1 from public.moderation_message_access_grants g
       where g.user_id = (select auth.uid()) and g.revoked_at is null
         and (g.expires_at is null or g.expires_at > now())
     ) then
    raise exception 'Message investigation access has not been granted.' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 8 or char_length(trim(p_reason)) > 1000 then
    raise exception 'Provide an investigation reason of at least 8 characters.';
  end if;
  select r.reported_id into v_reported from public.reports r
    where r.id = p_report_id and r.status in ('open','reviewing');
  if v_reported is null then raise exception 'Open or investigating report not found.'; end if;
  if not exists (
    select 1 from public.matches m where m.id = p_match_id
      and (m.user_one = v_reported or m.user_two = v_reported)
  ) then raise exception 'Selected conversation is not associated with the reported member.'; end if;

  return query
    select msg.id,msg.sender_id,msg.body,msg.created_at
    from public.messages msg
    where msg.match_id = p_match_id
      and (p_before is null or msg.created_at < p_before)
    order by msg.created_at desc
    limit greatest(1,least(coalesce(p_limit,100),100));

  get diagnostics v_count = row_count;
  insert into public.moderation_message_access_audit(actor_id,target_user_id,report_id,match_id,action,reason,messages_returned)
    values ((select auth.uid()),v_reported,p_report_id,p_match_id,'case_messages_viewed',trim(p_reason),v_count);
end;
$$;
revoke all on function public.moderation_read_case_messages(uuid,uuid,text,timestamptz,integer) from public, anon;
grant execute on function public.moderation_read_case_messages(uuid,uuid,text,timestamptz,integer) to authenticated;

-- Existing participant-only SELECT policy remains unchanged. Investigators use only
-- the audited RPC above; no direct cross-member SELECT permission is added.

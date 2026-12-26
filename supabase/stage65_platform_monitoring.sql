-- KithaLovers Stage 65: privacy-preserving platform monitoring and incident tracking.
-- Apply after Stage 64. Runtime telemetry stores event codes and route paths only;
-- it deliberately excludes error text, stack traces, message content and call data.

create table if not exists public.platform_monitor_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid null references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('frontend_runtime_error','unhandled_promise_rejection','react_render_error','slow_page_load')),
  severity text not null check (severity in ('info','warning','error')),
  event_code text not null check (event_code in ('runtime_error','unhandled_rejection','react_render_error','slow_page_load')),
  route text not null default '/',
  created_at timestamptz not null default now()
);
create index if not exists platform_monitor_events_created_idx on public.platform_monitor_events(created_at desc);
create index if not exists platform_monitor_events_severity_idx on public.platform_monitor_events(severity, created_at desc);

create table if not exists public.platform_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 5 and 140),
  service text not null check (service in ('application','database','messaging','audio_video','email_notifications','payments','other')),
  severity text not null check (severity in ('low','medium','high','critical')),
  status text not null default 'open' check (status in ('open','investigating','resolved')),
  description text not null default '' check (char_length(description) <= 2000),
  created_by uuid null default auth.uid() references auth.users(id) on delete set null,
  resolved_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz null
);
alter table public.platform_incidents alter column created_by set default auth.uid();
create index if not exists platform_incidents_status_idx on public.platform_incidents(status, created_at desc);

alter table public.platform_monitor_events enable row level security;
alter table public.platform_incidents enable row level security;
revoke all on public.platform_monitor_events from anon, authenticated;
revoke all on public.platform_incidents from anon, authenticated;
grant select, insert, update on public.platform_incidents to authenticated;

drop policy if exists "Admins read platform monitor events" on public.platform_monitor_events;
create policy "Admins read platform monitor events" on public.platform_monitor_events
for select to authenticated using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins manage platform incidents" on public.platform_incidents;
create policy "Admins manage platform incidents" on public.platform_incidents
for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create or replace function public.record_platform_monitor_event(
  p_event_type text,
  p_severity text,
  p_event_code text,
  p_route text default '/'
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_route text := coalesce(p_route, '/');
  v_recent integer;
begin
  if auth.uid() is null then
    return;
  end if;
  if p_event_type is null or p_severity is null or p_event_code is null
     or p_event_type not in ('frontend_runtime_error','unhandled_promise_rejection','react_render_error','slow_page_load')
     or p_severity not in ('info','warning','error')
     or p_event_code not in ('runtime_error','unhandled_rejection','react_render_error','slow_page_load') then
    raise exception 'Unsupported monitoring event.' using errcode = '22023';
  end if;
  -- Store only an application path. Never persist query strings, fragments or arbitrary text.
  if v_route !~ '^(/[A-Za-z0-9_./-]*)?$' then v_route := '/'; end if;
  v_route := left(v_route, 160);
  select count(*)::integer into v_recent
  from public.platform_monitor_events e
  where e.actor_id = auth.uid() and e.created_at >= now() - interval '5 minutes';
  if v_recent >= 30 then return; end if;

  insert into public.platform_monitor_events(actor_id,event_type,severity,event_code,route)
  values(auth.uid(),p_event_type,p_severity,p_event_code,v_route);
end;
$$;
revoke all on function public.record_platform_monitor_event(text,text,text,text) from public, anon;
grant execute on function public.record_platform_monitor_event(text,text,text,text) to authenticated;

create or replace function public.admin_platform_monitoring_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'generated_at', now(),
    'events_24h', (select count(*) from public.platform_monitor_events where created_at >= now() - interval '24 hours'),
    'events_7d', (select count(*) from public.platform_monitor_events where created_at >= now() - interval '7 days'),
    'errors_24h', (select count(*) from public.platform_monitor_events where severity = 'error' and created_at >= now() - interval '24 hours'),
    'warnings_24h', (select count(*) from public.platform_monitor_events where severity = 'warning' and created_at >= now() - interval '24 hours'),
    'open_incidents', (select count(*) from public.platform_incidents where status in ('open','investigating')),
    'critical_incidents', (select count(*) from public.platform_incidents where severity = 'critical' and status in ('open','investigating')),
    'calls_24h', (select count(*) from public.call_sessions where created_at >= now() - interval '24 hours'),
    'calls_missed_rejected_24h', (select count(*) from public.call_sessions where created_at >= now() - interval '24 hours' and status in ('missed','rejected')),
    'email_failures_24h', (select count(*) from public.email_notification_log where status = 'failed' and created_at >= now() - interval '24 hours'),
    'recent_events', (select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'event_type',e.event_type,'severity',e.severity,'event_code',e.event_code,'route',e.route,'created_at',e.created_at) order by e.created_at desc),'[]'::jsonb) from (select * from public.platform_monitor_events order by created_at desc limit 40) e),
    'incidents', (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'title',i.title,'service',i.service,'severity',i.severity,'status',i.status,'description',i.description,'created_at',i.created_at,'updated_at',i.updated_at,'resolved_at',i.resolved_at) order by case i.severity when 'critical' then 1 when 'high' then 2 when 'medium' then 3 else 4 end, i.created_at desc),'[]'::jsonb) from (select * from public.platform_incidents order by created_at desc limit 30) i)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.admin_platform_monitoring_overview() from public, anon;
grant execute on function public.admin_platform_monitoring_overview() to authenticated;

create or replace function public.admin_update_platform_incident(p_incident_id uuid,p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if p_status not in ('open','investigating','resolved') then
    raise exception 'Choose a valid incident status.' using errcode = '22023';
  end if;
  update public.platform_incidents
  set status = p_status,
      updated_at = now(),
      resolved_at = case when p_status = 'resolved' then coalesce(resolved_at,now()) else null end,
      resolved_by = case when p_status = 'resolved' then auth.uid() else null end
  where id = p_incident_id;
  if not found then raise exception 'Incident not found.' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.admin_update_platform_incident(uuid,text) from public, anon;
grant execute on function public.admin_update_platform_incident(uuid,text) to authenticated;

comment on table public.platform_monitor_events is 'Privacy-preserving operational telemetry. Contains only allowlisted event codes and route paths; no message, call or stack content.';
comment on table public.platform_incidents is 'Administrator-managed operational incidents for KithaLovers services.';


-- Preserve Stage 64 audit actions while adding an append-only incident audit trail.
alter table public.admin_audit_logs drop constraint if exists admin_audit_logs_action_stage64_check;
alter table public.admin_audit_logs drop constraint if exists admin_audit_logs_target_type_stage64_check;
alter table public.admin_audit_logs
  add constraint admin_audit_logs_action_stage65_check
  check (action in ('report_status_changed','account_suspended','account_reactivated','verification_approved','verification_rejected','platform_incident_created','platform_incident_updated'));
alter table public.admin_audit_logs
  add constraint admin_audit_logs_target_type_stage65_check
  check (target_type in ('report','profile','verification','platform_incident'));

create or replace function public.audit_platform_incident_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.admin_audit_logs(actor_id,action,target_type,target_id,details)
  values (
    auth.uid(),
    case when tg_op = 'INSERT' then 'platform_incident_created' else 'platform_incident_updated' end,
    'platform_incident',
    new.id,
    jsonb_build_object(
      'service',new.service,
      'severity',new.severity,
      'status',new.status,
      'previous_status',case when tg_op = 'UPDATE' then old.status else null end
    )
  );
  return new;
end;
$$;
revoke all on function public.audit_platform_incident_change() from public, anon, authenticated;
drop trigger if exists audit_platform_incident_change on public.platform_incidents;
create trigger audit_platform_incident_change
after insert or update of status, severity, service on public.platform_incidents
for each row execute function public.audit_platform_incident_change();

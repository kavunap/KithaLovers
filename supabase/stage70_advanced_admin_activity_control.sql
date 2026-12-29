-- KithaLovers Stage 70: controlled incident administration and auditable deletion.
-- This migration is committed for review/local testing only; do not apply automatically.

alter table public.platform_incidents
  add column if not exists assigned_to uuid null references auth.users(id) on delete set null,
  add column if not exists investigation_notes text not null default ''
    check (char_length(investigation_notes) <= 5000);

alter table public.admin_audit_logs
  drop constraint if exists admin_audit_logs_action_stage65_check;
alter table public.admin_audit_logs
  add constraint admin_audit_logs_action_stage70_check
  check (action in (
    'report_status_changed','account_suspended','account_reactivated',
    'verification_approved','verification_rejected',
    'platform_incident_created','platform_incident_updated','platform_incident_deleted'
  ));

create or replace function public.admin_update_platform_incident_v2(
  p_incident_id uuid,
  p_status text,
  p_severity text,
  p_assigned_to uuid,
  p_investigation_notes text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if p_status not in ('open','investigating','resolved')
     or p_severity not in ('low','medium','high','critical')
     or char_length(coalesce(p_investigation_notes,'')) > 5000 then
    raise exception 'Invalid incident update.' using errcode = '22023';
  end if;
  if p_assigned_to is not null and not exists (
    select 1 from auth.users u where u.id = p_assigned_to
  ) then
    raise exception 'The assigned administrator account was not found.' using errcode = '22023';
  end if;
  update public.platform_incidents
  set status = p_status,
      severity = p_severity,
      assigned_to = p_assigned_to,
      investigation_notes = coalesce(p_investigation_notes,''),
      updated_at = now(),
      resolved_at = case when p_status = 'resolved' then coalesce(resolved_at,now()) else null end,
      resolved_by = case when p_status = 'resolved' then auth.uid() else null end
  where id = p_incident_id;
  if not found then raise exception 'Incident not found.' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.admin_update_platform_incident_v2(uuid,text,text,uuid,text) from public, anon;
grant execute on function public.admin_update_platform_incident_v2(uuid,text,text,uuid,text) to authenticated;

create or replace function public.admin_delete_platform_incident(
  p_incident_id uuid,
  p_reason text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_incident public.platform_incidents%rowtype;
  v_reason text := btrim(coalesce(p_reason,''));
begin
  if auth.uid() is null or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 1000 then
    raise exception 'Provide a deletion reason between 10 and 1000 characters.' using errcode = '22023';
  end if;
  select * into v_incident from public.platform_incidents where id = p_incident_id for update;
  if not found then raise exception 'Incident not found.' using errcode = 'P0002'; end if;

  insert into public.admin_audit_logs(actor_id,action,target_type,target_id,details)
  values (
    auth.uid(),
    'platform_incident_deleted',
    'platform_incident',
    v_incident.id,
    jsonb_build_object(
      'reason', v_reason,
      'title', v_incident.title,
      'service', v_incident.service,
      'severity', v_incident.severity,
      'status', v_incident.status,
      'created_at', v_incident.created_at,
      'deleted_at', now()
    )
  );
  delete from public.platform_incidents where id = p_incident_id;
end;
$$;
revoke all on function public.admin_delete_platform_incident(uuid,text) from public, anon;
grant execute on function public.admin_delete_platform_incident(uuid,text) to authenticated;

-- Audit rows are append-only: even administrators cannot update or delete evidence.
create or replace function public.prevent_admin_audit_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Administrator audit records are immutable.' using errcode = '42501';
end;
$$;
revoke all on function public.prevent_admin_audit_log_mutation() from public, anon, authenticated;
drop trigger if exists prevent_admin_audit_log_mutation on public.admin_audit_logs;
create trigger prevent_admin_audit_log_mutation
before update or delete on public.admin_audit_logs
for each row execute function public.prevent_admin_audit_log_mutation();

comment on column public.platform_incidents.assigned_to is 'Administrator responsible for investigating this incident.';
comment on column public.platform_incidents.investigation_notes is 'Internal incident notes; must not contain member message content, credentials or payment details.';
comment on function public.admin_delete_platform_incident(uuid,text) is 'Administrator-only permanent incident deletion. Writes an immutable audit record, including a required reason, before deleting the incident in the same transaction.';

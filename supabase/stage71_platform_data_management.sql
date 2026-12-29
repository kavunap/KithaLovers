-- Stage 71: audited safety-report deletion and central data-management workspace.
-- Financial records, authentication users, message bodies and media are intentionally excluded.

alter table public.admin_audit_logs
  drop constraint if exists admin_audit_logs_action_stage70_check;
alter table public.admin_audit_logs
  add constraint admin_audit_logs_action_stage71_check
  check (action in (
    'report_status_changed','report_deleted',
    'account_suspended','account_reactivated',
    'verification_approved','verification_rejected',
    'platform_incident_created','platform_incident_updated','platform_incident_deleted'
  ));

create or replace function public.admin_delete_safety_report(
  p_report_id uuid,
  p_reason text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.reports%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if auth.uid() is null or not public.platform_is_admin() then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 1000 then
    raise exception 'Provide a deletion reason between 10 and 1000 characters.' using errcode = '22023';
  end if;

  select * into v_report
  from public.reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'Safety report not found.' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_logs(actor_id, action, target_type, target_id, details)
  values (
    auth.uid(),
    'report_deleted',
    'report',
    v_report.id,
    jsonb_build_object(
      'reason', v_reason,
      'reporter_id', v_report.reporter_id,
      'reported_id', v_report.reported_id,
      'report_reason', v_report.reason,
      'previous_status', v_report.status::text,
      'created_at', v_report.created_at,
      'deleted_at', now()
    )
  );

  delete from public.reports where id = v_report.id;
end;
$$;

revoke all on function public.admin_delete_safety_report(uuid, text) from public, anon;
grant execute on function public.admin_delete_safety_report(uuid, text) to authenticated;

comment on function public.admin_delete_safety_report(uuid, text)
is 'Administrator-only permanent safety-report deletion. Requires a reason and writes an immutable audit record in the same transaction.';

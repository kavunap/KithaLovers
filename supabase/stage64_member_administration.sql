-- KithaLovers Stage 64: advanced member administration, aggregate member insights,
-- guarded bulk suspension/reactivation, and verification-decision audit logging.
-- Apply after Stage 63 and all prior migrations (especially Stages 9, 10, 21, 26, 48 and 50).

create or replace function public.admin_member_management_snapshot(p_user_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null
     or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if p_user_ids is null or cardinality(p_user_ids) = 0 then
    return jsonb_build_object('members', '[]'::jsonb);
  end if;
  if cardinality(p_user_ids) > 500 then
    raise exception 'A maximum of 500 member records can be inspected at once.' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'members', coalesce(jsonb_agg(jsonb_build_object(
      'user_id', p.id,
      'plan_id', coalesce(s.plan_id, 'free'),
      'subscription_status', coalesce(s.status, 'active'),
      'billing_period', coalesce(s.billing_period, 'free'),
      'subscription_ends_at', s.ends_at,
      'last_active_at', mp.last_active_at,
      'matches_count', (select count(*) from public.matches m where m.user_one = p.id or m.user_two = p.id),
      'messages_sent_count', (select count(*) from public.messages m where m.sender_id = p.id),
      'requests_sent_count', (select count(*) from public.connection_requests cr where cr.sender_id = p.id),
      'requests_received_count', (select count(*) from public.connection_requests cr where cr.recipient_id = p.id),
      'reports_received_count', (select count(*) from public.reports r where r.reported_id = p.id),
      'payment_count', (select count(*) from public.membership_payment_transactions t where t.user_id = p.id),
      'successful_payment_count', (select count(*) from public.membership_payment_transactions t where t.user_id = p.id and t.status = 'successful'),
      'pending_payment_count', (select count(*) from public.membership_payment_transactions t where t.user_id = p.id and t.status = 'pending'),
      'paid_total_rwf', (select coalesce(sum(t.amount_rwf), 0)::bigint from public.membership_payment_transactions t where t.user_id = p.id and t.status = 'successful'),
      'latest_verification', (
        select jsonb_build_object(
          'status', vr.status,
          'evidence_type', vr.evidence_type,
          'created_at', vr.created_at,
          'reviewed_at', vr.reviewed_at,
          'admin_review_reason', vr.admin_review_reason
        )
        from public.profile_verification_requests vr
        where vr.user_id = p.id
        order by vr.created_at desc
        limit 1
      ),
      'recent_payments', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'plan_id', recent.plan_id,
          'amount_rwf', recent.amount_rwf,
          'status', recent.status,
          'created_at', recent.created_at,
          'paid_at', recent.paid_at,
          'payment_method', recent.payment_method
        ) order by recent.created_at desc), '[]'::jsonb)
        from (
          select t.plan_id, t.amount_rwf, t.status, t.created_at, t.paid_at, t.payment_method
          from public.membership_payment_transactions t
          where t.user_id = p.id
          order by t.created_at desc
          limit 5
        ) recent
      )
    ) order by p.created_at desc), '[]'::jsonb)
  ) into v_result
  from public.profiles p
  left join public.member_subscriptions s on s.user_id = p.id
  left join public.member_presence mp on mp.user_id = p.id
  where p.id = any(p_user_ids);

  return coalesce(v_result, jsonb_build_object('members', '[]'::jsonb));
end;
$$;

revoke all on function public.admin_member_management_snapshot(uuid[]) from public, anon;
grant execute on function public.admin_member_management_snapshot(uuid[]) to authenticated;
comment on function public.admin_member_management_snapshot(uuid[]) is
  'Admin-only member insights. Returns activity counts, subscription/payment summaries and verification decision metadata; never returns message bodies, call details, payment references, or verification evidence paths.';

create or replace function public.admin_bulk_update_member_suspension(
  p_user_ids uuid[],
  p_suspend boolean,
  p_reason text default null
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_requested integer;
  v_existing integer;
  v_changed integer;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null
     or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if p_suspend is null then
    raise exception 'Choose whether to suspend or reactivate the selected accounts.';
  end if;
  if p_user_ids is null or cardinality(p_user_ids) = 0 then
    raise exception 'Select at least one member account.';
  end if;
  if cardinality(p_user_ids) > 50 then
    raise exception 'A maximum of 50 accounts can be changed in one operation.' using errcode = '22023';
  end if;
  if auth.uid() = any(p_user_ids) then
    raise exception 'You cannot suspend or reactivate your own administrator account.';
  end if;
  if p_suspend and (v_reason is null or char_length(v_reason) < 5) then
    raise exception 'A suspension reason of at least 5 characters is required.';
  end if;

  select count(distinct requested_id)::integer into v_requested
  from unnest(p_user_ids) as requested(requested_id);
  select count(*)::integer into v_existing
  from public.profiles p where p.id = any(p_user_ids);
  if v_existing <> v_requested then
    raise exception 'One or more selected member accounts could not be found.';
  end if;

  update public.profiles
  set is_suspended = p_suspend,
      suspension_reason = case when p_suspend then v_reason else null end,
      suspended_at = case when p_suspend then now() else null end,
      updated_at = now()
  where id = any(p_user_ids)
    and is_suspended is distinct from p_suspend;
  get diagnostics v_changed = row_count;
  return v_changed;
end;
$$;

revoke all on function public.admin_bulk_update_member_suspension(uuid[], boolean, text) from public, anon;
grant execute on function public.admin_bulk_update_member_suspension(uuid[], boolean, text) to authenticated;
comment on function public.admin_bulk_update_member_suspension(uuid[], boolean, text) is
  'Admin-only atomic bulk suspension/reactivation. Prevents self-action, limits each operation to 50 accounts, requires a reason for suspension, and relies on the existing profile suspension audit trigger.';

-- Extend the Stage 10 audit vocabulary to include identity verification decisions.
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.admin_audit_logs'::regclass
      and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%action%' or pg_get_constraintdef(oid) ilike '%target_type%')
  loop
    execute format('alter table public.admin_audit_logs drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.admin_audit_logs
  add constraint admin_audit_logs_action_stage64_check
  check (action in ('report_status_changed', 'account_suspended', 'account_reactivated', 'verification_approved', 'verification_rejected'));
alter table public.admin_audit_logs
  add constraint admin_audit_logs_target_type_stage64_check
  check (target_type in ('report', 'profile', 'verification'));

create or replace function public.audit_profile_verification_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending' and new.status in ('approved', 'rejected') then
    insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
    values (
      auth.uid(),
      case when new.status = 'approved' then 'verification_approved' else 'verification_rejected' end,
      'profile',
      new.user_id,
      jsonb_build_object(
        'verification_request_id', new.id,
        'member_id', new.user_id,
        'evidence_type', new.evidence_type,
        'review_note', new.admin_review_reason
      )
    );
  end if;
  return new;
end;
$$;

revoke all on function public.audit_profile_verification_decision() from public, anon, authenticated;
drop trigger if exists audit_profile_verification_decision on public.profile_verification_requests;
create trigger audit_profile_verification_decision
after update of status on public.profile_verification_requests
for each row execute function public.audit_profile_verification_decision();

comment on function public.audit_profile_verification_decision() is
  'Writes append-only administrator audit events for profile verification approvals and rejections.';

-- KithaLovers Stage 63: date-filtered aggregate reporting.
-- Run after Stage 62. Returns aggregate metrics only; no member identities,
-- message bodies, call room names, or individual payment references.

create or replace function public.admin_advanced_reports(
  p_start_date date,
  p_end_date date
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_result jsonb;
begin
  if auth.uid() is null
     or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then
    raise exception 'Select a valid reporting date range.' using errcode = '22007';
  end if;
  if p_end_date - p_start_date > 365 then
    raise exception 'The maximum reporting range is 366 days.' using errcode = '22023';
  end if;

  v_start := p_start_date::timestamp at time zone 'UTC';
  v_end := (p_end_date + 1)::timestamp at time zone 'UTC';

  select jsonb_build_object(
    'start_date', p_start_date,
    'end_date', p_end_date,
    'summary', jsonb_build_object(
      'new_members', (select count(*) from public.profiles p where p.created_at >= v_start and p.created_at < v_end),
      'matches_created', (select count(*) from public.matches m where m.created_at >= v_start and m.created_at < v_end),
      'messages_sent', (select count(*) from public.messages m where m.created_at >= v_start and m.created_at < v_end),
      'calls_started', (select count(*) from public.call_sessions c where c.created_at >= v_start and c.created_at < v_end),
      'calls_completed', (select count(*) from public.call_sessions c where c.created_at >= v_start and c.created_at < v_end and c.status = 'completed'),
      'calls_missed_or_rejected', (select count(*) from public.call_sessions c where c.created_at >= v_start and c.created_at < v_end and c.status in ('missed','rejected')),
      'revenue_rwf', (select coalesce(sum(t.amount_rwf),0)::bigint from public.membership_payment_transactions t where t.status = 'successful' and t.paid_at >= v_start and t.paid_at < v_end),
      'payments_submitted', (select count(*) from public.membership_payment_transactions t where t.created_at >= v_start and t.created_at < v_end),
      'payments_pending', (select count(*) from public.membership_payment_transactions t where t.created_at >= v_start and t.created_at < v_end and t.status = 'pending'),
      'payments_failed', (select count(*) from public.membership_payment_transactions t where t.created_at >= v_start and t.created_at < v_end and t.status = 'failed'),
      'payments_refunded', (select count(*) from public.membership_payment_transactions t where t.created_at >= v_start and t.created_at < v_end and t.status = 'refunded'),
      'subscriptions_created', (select count(*) from public.member_subscriptions s where s.created_at >= v_start and s.created_at < v_end),
      'subscriptions_active_created', (select count(*) from public.member_subscriptions s where s.created_at >= v_start and s.created_at < v_end and s.status = 'active'),
      'subscriptions_expired_created', (select count(*) from public.member_subscriptions s where s.created_at >= v_start and s.created_at < v_end and s.status = 'expired'),
      'reports_received', (select count(*) from public.reports r where r.created_at >= v_start and r.created_at < v_end),
      'reports_opened', (select count(*) from public.reports r where r.created_at >= v_start and r.created_at < v_end and r.status = 'open'),
      'reports_resolved', (select count(*) from public.reports r where r.created_at >= v_start and r.created_at < v_end and r.status = 'resolved')
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', to_char(d.day at time zone 'UTC', 'YYYY-MM-DD'),
        'registrations', (select count(*) from public.profiles p where p.created_at >= d.day and p.created_at < d.day + interval '1 day'),
        'messages', (select count(*) from public.messages m where m.created_at >= d.day and m.created_at < d.day + interval '1 day'),
        'calls', (select count(*) from public.call_sessions c where c.created_at >= d.day and c.created_at < d.day + interval '1 day'),
        'revenue_rwf', (select coalesce(sum(t.amount_rwf),0)::bigint from public.membership_payment_transactions t where t.status = 'successful' and t.paid_at >= d.day and t.paid_at < d.day + interval '1 day')
      ) order by d.day), '[]'::jsonb)
      from generate_series(v_start, v_end - interval '1 day', interval '1 day') as d(day)
    ),
    'countries', (
      select coalesce(jsonb_agg(jsonb_build_object('country', country_name, 'registrations', total) order by total desc, country_name), '[]'::jsonb)
      from (
        select coalesce(nullif(trim(p.country),''),'Not specified') as country_name, count(*)::bigint as total
        from public.profiles p
        where p.created_at >= v_start and p.created_at < v_end
        group by coalesce(nullif(trim(p.country),''),'Not specified')
        order by total desc, country_name
        limit 15
      ) country_totals
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_advanced_reports(date,date) from public, anon;
grant execute on function public.admin_advanced_reports(date,date) to authenticated;
comment on function public.admin_advanced_reports(date,date) is
  'Date-filtered aggregate-only KithaLovers admin reports. Does not expose member identities, message bodies, call room names, or payment references.';

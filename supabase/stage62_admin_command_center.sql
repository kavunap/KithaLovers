-- KithaLovers Stage 62: aggregate-only Central Admin Command Center.
-- Run in Supabase SQL Editor after the existing Stage 40, 48, 50, 55,
-- and related migrations. This adds a read-only analytics RPC; it does not
-- change member data, existing RLS policies, or private conversation access.

create or replace function public.admin_command_center_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null
     or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    -- Existing Stage 40 dashboard indicators.
    'members', (select count(*) from public.profiles),
    'suspended', (select count(*) from public.profiles where is_suspended = true),
    'matches', (select count(*) from public.matches),
    'messages', (select count(*) from public.messages),
    'pending_reports', (select count(*) from public.reports where status in ('open','reviewing')),
    'pending_verifications', (select count(*) from public.profile_verification_requests where status = 'pending'),
    'pending_deletions', (select count(*) from public.account_deletion_requests where status = 'pending'),
    'active_7d', (select count(*) from public.member_presence where last_active_at >= now() - interval '7 days'),

    -- Registration and presence snapshots.
    'new_today', (select count(*) from public.profiles where created_at >= date_trunc('day', now())),
    'new_7d', (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
    'new_30d', (select count(*) from public.profiles where created_at >= now() - interval '30 days'),
    'online_now', (select count(*) from public.member_presence where last_active_at >= now() - interval '2 minutes'),

    -- Call health. No call room names, participants, or conversation data are returned.
    'calls_30d', (select count(*) from public.call_sessions where created_at >= now() - interval '30 days'),
    'calls_failed_30d', (select count(*) from public.call_sessions where created_at >= now() - interval '30 days' and status in ('missed','rejected')),
    'calls_active_now', (select count(*) from public.call_sessions where status in ('ringing','accepted') and created_at >= now() - interval '2 hours'),

    -- Membership and finance snapshots.
    'paid_members_active', (
      select count(*) from public.member_subscriptions
      where status = 'active' and plan_id <> 'free' and (ends_at is null or ends_at > now())
    ),
    'pending_payments', (select count(*) from public.membership_payment_transactions where status = 'pending'),
    'revenue_30d_rwf', (
      select coalesce(sum(amount_rwf), 0)::bigint
      from public.membership_payment_transactions
      where status = 'successful' and paid_at >= now() - interval '30 days'
    ),
    'email_failed_24h', (
      select count(*) from public.email_notification_log
      where status = 'failed' and created_at >= now() - interval '24 hours'
    ),

    -- Four aggregate daily series for the dashboard chart.
    'registrations', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'total', (select count(*) from public.profiles p where p.created_at >= d.day and p.created_at < d.day + interval '1 day')
      ) order by d.day), '[]'::jsonb)
      from generate_series((current_date - 13)::timestamp, current_date::timestamp, interval '1 day') as d(day)
    ),
    'messages_daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'total', (select count(*) from public.messages m where m.created_at >= d.day and m.created_at < d.day + interval '1 day')
      ) order by d.day), '[]'::jsonb)
      from generate_series((current_date - 13)::timestamp, current_date::timestamp, interval '1 day') as d(day)
    ),
    'calls_daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'total', (select count(*) from public.call_sessions c where c.created_at >= d.day and c.created_at < d.day + interval '1 day')
      ) order by d.day), '[]'::jsonb)
      from generate_series((current_date - 13)::timestamp, current_date::timestamp, interval '1 day') as d(day)
    ),
    'revenue_daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'total', (select coalesce(sum(t.amount_rwf), 0)::bigint from public.membership_payment_transactions t
                  where t.status = 'successful' and t.paid_at >= d.day and t.paid_at < d.day + interval '1 day')
      ) order by d.day), '[]'::jsonb)
      from generate_series((current_date - 13)::timestamp, current_date::timestamp, interval '1 day') as d(day)
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_command_center_overview() from public, anon;
grant execute on function public.admin_command_center_overview() to authenticated;

comment on function public.admin_command_center_overview() is
  'Aggregate-only administrator dashboard metrics. Never returns message bodies, call room identifiers, or individual presence records.';

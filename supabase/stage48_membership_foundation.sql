-- KithaLovers Stage 48: membership foundation
-- Run once in Supabase Dashboard -> SQL Editor.
-- Safe to run after the existing KithaLovers schema. Does not alter existing app tables.

create table if not exists public.membership_plans (
  id text primary key,
  name text not null,
  description text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  benefits jsonb not null default '[]'::jsonb,
  monthly_price_rwf integer,
  yearly_price_rwf integer,
  lifetime_price_rwf integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint membership_plan_id_valid check (id in ('free', 'premium', 'vip')),
  constraint membership_prices_nonnegative check (
    (monthly_price_rwf is null or monthly_price_rwf >= 0) and
    (yearly_price_rwf is null or yearly_price_rwf >= 0) and
    (lifetime_price_rwf is null or lifetime_price_rwf >= 0)
  )
);

insert into public.membership_plans
  (id, name, description, is_active, sort_order, benefits,
   monthly_price_rwf, yearly_price_rwf, lifetime_price_rwf)
values
  ('free', 'Free', 'A welcoming way to start connecting.',
   true, 0,
   '["Create a profile","Discover members","Basic matching","Messaging with matches","Blocking and reporting"]'::jsonb,
   0, 0, null),
  ('premium', 'Premium', 'More tools to discover and connect.',
   true, 1,
   '["Everything in Free","Increased daily likes (limits to be configured)","Advanced discovery filters","See who liked you (when enabled)","Profile boost credits"]'::jsonb,
   3000, 30000, 75000),
  ('vip', 'VIP', 'The enhanced KithaLovers experience.',
   true, 2,
   '["Everything in Premium","Higher usage limits (fair-use policy applies)","Additional profile boost credits","Priority discovery placement","VIP membership badge"]'::jsonb,
   6000, 60000, 150000)
on conflict (id) do nothing;

create table if not exists public.member_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references public.membership_plans(id),
  billing_period text not null default 'free'
    check (billing_period in ('free', 'monthly', 'yearly', 'lifetime')),
  status text not null default 'active'
    check (status in ('active', 'pending', 'expired', 'cancelled', 'suspended')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  auto_renew boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint member_subscription_period_consistent check (
    (plan_id = 'free' and billing_period = 'free') or
    (plan_id <> 'free' and billing_period <> 'free')
  ),
  constraint member_subscription_dates_valid check (
    ends_at is null or ends_at > starts_at
  )
);

-- Keep one current subscription row per member. Historical payments remain in the ledger.
create unique index if not exists member_subscriptions_one_per_user
  on public.member_subscriptions(user_id);

create table if not exists public.membership_payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  subscription_id uuid references public.member_subscriptions(id) on delete set null,
  plan_id text not null references public.membership_plans(id),
  billing_period text not null check (billing_period in ('monthly', 'yearly', 'lifetime')),
  amount_rwf integer not null check (amount_rwf > 0),
  currency text not null default 'RWF' check (currency = 'RWF'),
  provider text not null default 'pending_setup',
  provider_reference text unique,
  provider_transaction_id text,
  status text not null default 'pending'
    check (status in ('pending', 'successful', 'failed', 'cancelled', 'refunded')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists membership_payments_user_created
  on public.membership_payment_transactions(user_id, created_at desc);

-- Idempotency store for provider webhooks. Only trusted server-side code should write here.
create table if not exists public.membership_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  processing_status text not null default 'received'
    check (processing_status in ('received', 'processed', 'ignored', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  unique (provider, event_id)
);

alter table public.membership_plans enable row level security;
alter table public.member_subscriptions enable row level security;
alter table public.membership_payment_transactions enable row level security;
alter table public.membership_webhook_events enable row level security;

-- Members can read active plan descriptions and their own membership/payment history.
drop policy if exists "Anyone can read active membership plans" on public.membership_plans;
create policy "Anyone can read active membership plans"
  on public.membership_plans for select to anon, authenticated
  using (is_active = true);

drop policy if exists "Members read own subscription" on public.member_subscriptions;
create policy "Members read own subscription"
  on public.member_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Members read own payment transactions" on public.membership_payment_transactions;
create policy "Members read own payment transactions"
  on public.membership_payment_transactions for select to authenticated
  using (user_id = (select auth.uid()));

-- Deliberately no client INSERT/UPDATE/DELETE policies on subscriptions, payments,
-- plans, or webhook events. Trusted Edge Functions/service-role code will manage them.
revoke all on public.membership_plans from anon, authenticated;
revoke all on public.member_subscriptions from anon, authenticated;
revoke all on public.membership_payment_transactions from anon, authenticated;
revoke all on public.membership_webhook_events from anon, authenticated;
grant select on public.membership_plans to anon, authenticated;
grant select on public.member_subscriptions to authenticated;
grant select on public.membership_payment_transactions to authenticated;

-- New accounts receive Free membership. Existing accounts are backfilled.
create or replace function public.assign_free_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.member_subscriptions (user_id, plan_id, billing_period, status)
  values (new.id, 'free', 'free', 'active')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_assign_free_membership on auth.users;
create trigger on_auth_user_created_assign_free_membership
  after insert on auth.users
  for each row execute function public.assign_free_membership();

insert into public.member_subscriptions (user_id, plan_id, billing_period, status)
select u.id, 'free', 'free', 'active'
from auth.users u
on conflict (user_id) do nothing;

comment on table public.membership_plans is
  'Public membership plan catalogue. Prices are proposed launch prices and can be changed by trusted administrators.';
comment on table public.member_subscriptions is
  'Current membership entitlement per user. Writes are restricted to trusted server-side code.';
comment on table public.membership_payment_transactions is
  'Payment ledger. Client users can read only their own rows; writes are server-side only.';
comment on table public.membership_webhook_events is
  'Idempotency and audit store for verified payment-provider webhook events.';

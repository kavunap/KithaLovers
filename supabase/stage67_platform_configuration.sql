-- KithaLovers Stage 67: centralized, audited platform configuration.
-- Run after the Stage 66 moderation migration and the existing admin/audit migrations.
-- This migration creates configuration storage and secure RPCs; it does not delete or rewrite member data.

create table if not exists public.platform_configuration (
  setting_key text primary key,
  setting_value boolean not null,
  label text not null,
  description text not null,
  category text not null check (category in ('Access','Operations','Community','Communication','Membership')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.platform_configuration_audit (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null,
  previous_value boolean not null,
  new_value boolean not null,
  reason text not null check (char_length(trim(reason)) >= 8),
  actor_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

insert into public.platform_configuration (setting_key, setting_value, label, description, category)
values
 ('registrations_enabled', true, 'New member registration', 'Allow visitors to create new accounts.', 'Access'),
 ('maintenance_mode', false, 'Maintenance mode', 'Pause ordinary member access while administrators continue working.', 'Operations'),
 ('discovery_enabled', true, 'Member discovery', 'Allow members to browse visible profiles.', 'Community'),
 ('messaging_enabled', true, 'Private messaging', 'Allow members to exchange private messages.', 'Communication'),
 ('voice_calls_enabled', true, 'Voice and video calls', 'Allow members to start voice and video calls.', 'Communication'),
 ('paid_memberships_enabled', true, 'Paid membership upgrades', 'Allow members to request paid membership upgrades.', 'Membership'),
 ('profile_verification_enabled', true, 'Profile verification', 'Allow members to submit verification requests.', 'Community')
on conflict (setting_key) do nothing;

alter table public.platform_configuration enable row level security;
alter table public.platform_configuration_audit enable row level security;
revoke all on table public.platform_configuration from public, anon, authenticated;
revoke all on table public.platform_configuration_audit from public, anon, authenticated;

create or replace function public.admin_get_platform_configuration()
returns table (
  setting_key text,
  setting_value boolean,
  label text,
  description text,
  category text,
  updated_at timestamptz,
  updated_by_email text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query
    select c.setting_key, c.setting_value, c.label, c.description, c.category, c.updated_at,
      (select u.email from auth.users u where u.id = c.updated_by)
    from public.platform_configuration c
    order by case c.category when 'Access' then 1 when 'Operations' then 2 when 'Community' then 3 when 'Communication' then 4 else 5 end, c.label;
end;
$$;

create or replace function public.admin_update_platform_configuration(
  p_setting_key text,
  p_setting_value boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_value boolean;
begin
  if auth.uid() is null or (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_setting_key is null or p_setting_key not in (
    'registrations_enabled','maintenance_mode','discovery_enabled','messaging_enabled',
    'voice_calls_enabled','paid_memberships_enabled','profile_verification_enabled'
  ) then
    raise exception 'Unknown or unsupported platform setting' using errcode = '22023';
  end if;
  if p_setting_value is null then
    raise exception 'A boolean setting value is required' using errcode = '22023';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 8 or char_length(trim(p_reason)) > 500 then
    raise exception 'Provide a reason between 8 and 500 characters' using errcode = '22023';
  end if;

  select c.setting_value into old_value
  from public.platform_configuration c
  where c.setting_key = p_setting_key
  for update;
  if not found then raise exception 'Platform setting not found' using errcode = 'P0002'; end if;
  if old_value = p_setting_value then
    return jsonb_build_object('success', true, 'changed', false, 'setting_key', p_setting_key, 'setting_value', old_value);
  end if;

  update public.platform_configuration
  set setting_value = p_setting_value, updated_at = now(), updated_by = auth.uid()
  where setting_key = p_setting_key;

  insert into public.platform_configuration_audit (setting_key, previous_value, new_value, reason, actor_id)
  values (p_setting_key, old_value, p_setting_value, trim(p_reason), auth.uid());

  return jsonb_build_object('success', true, 'changed', true, 'setting_key', p_setting_key, 'previous_value', old_value, 'setting_value', p_setting_value);
end;
$$;

revoke all on function public.admin_get_platform_configuration() from public, anon;
revoke all on function public.admin_update_platform_configuration(text, boolean, text) from public, anon;
grant execute on function public.admin_get_platform_configuration() to authenticated;
grant execute on function public.admin_update_platform_configuration(text, boolean, text) to authenticated;

comment on table public.platform_configuration is 'Administrator-managed KithaLovers feature availability settings. Access only through security-definer RPCs.';
comment on table public.platform_configuration_audit is 'Append-only record of platform setting changes; no direct client access.';
comment on function public.admin_update_platform_configuration(text, boolean, text) is 'Changes one allowlisted boolean platform setting after validating admin role and reason; writes an audit record.';

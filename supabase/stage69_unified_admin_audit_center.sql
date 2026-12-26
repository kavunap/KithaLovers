-- KithaLovers Stage 69: unified administrator audit center.
-- Run after Stage 68. This adds a read-only admin RPC that combines the
-- general moderation/operations audit with platform configuration changes.
-- Sensitive message-investigation audit remains in its existing master-admin-only
-- workspace and is deliberately NOT exposed through this general admin RPC.

create index if not exists platform_configuration_audit_created_at_idx
  on public.platform_configuration_audit (created_at desc);

create or replace function public.admin_unified_audit_log(p_limit integer default 2000)
returns table (
  id text,
  actor_id uuid,
  action text,
  target_type text,
  target_id uuid,
  details jsonb,
  created_at timestamptz,
  source text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
     or (select auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 5000 then
    raise exception 'Audit limit must be between 1 and 5000.' using errcode = '22023';
  end if;

  return query
  select combined.id,
         combined.actor_id,
         combined.action,
         combined.target_type,
         combined.target_id,
         combined.details,
         combined.created_at,
         combined.source
  from (
    select a.id::text as id,
           a.actor_id,
           a.action,
           a.target_type,
           a.target_id,
           coalesce(a.details, '{}'::jsonb) as details,
           a.created_at,
           'moderation_and_operations'::text as source
    from public.admin_audit_logs a

    union all

    select ('config-' || c.id::text) as id,
           c.actor_id,
           'platform_configuration_changed'::text as action,
           'platform_configuration'::text as target_type,
           null::uuid as target_id,
           jsonb_build_object(
             'setting_key', c.setting_key,
             'previous_value', c.previous_value,
             'new_value', c.new_value,
             'reason', c.reason
           ) as details,
           c.created_at,
           'platform_configuration'::text as source
    from public.platform_configuration_audit c
  ) combined
  order by combined.created_at desc
  limit p_limit;
end;
$$;

revoke all on function public.admin_unified_audit_log(integer) from public, anon;
grant execute on function public.admin_unified_audit_log(integer) to authenticated;

comment on function public.admin_unified_audit_log(integer) is
  'Administrator-only read-only audit feed combining moderation, member administration, incident and platform configuration events. Deliberately excludes restricted message-investigation audit records.';

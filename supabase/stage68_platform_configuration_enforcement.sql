-- KithaLovers Stage 68: enforce Stage 67 configuration at database operation boundaries.
-- Apply to the KithaLovers Supabase project after Stage 67.
-- Safe defaults: if a setting row is missing, the feature remains enabled to avoid accidental lockout.
-- Admins bypass maintenance mode, but not deliberate feature shutdowns for member operations.

create or replace function public.platform_feature_enabled(p_setting_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select c.setting_value from public.platform_configuration c where c.setting_key = p_setting_key),
    true
  );
$$;
revoke all on function public.platform_feature_enabled(text) from public, anon;
grant execute on function public.platform_feature_enabled(text) to authenticated;

create or replace function public.platform_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;
revoke all on function public.platform_is_admin() from public, anon;
grant execute on function public.platform_is_admin() to authenticated;

create or replace function public.platform_member_access_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.platform_is_admin()
    or not coalesce(
      (select c.setting_value from public.platform_configuration c where c.setting_key = 'maintenance_mode'),
      false
    );
$$;
revoke all on function public.platform_member_access_allowed() from public, anon;
grant execute on function public.platform_member_access_allowed() to authenticated;

-- Discovery: preserve self-profile access; block other-profile discovery when disabled
-- or while maintenance mode is active for non-admin accounts.
drop policy if exists "Visible profiles are discoverable" on public.profiles;
create policy "Visible profiles are discoverable"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or (
    is_visible = true
    and public.platform_feature_enabled('discovery_enabled')
    and public.platform_member_access_allowed()
    and not public.is_blocked_between_users(id, (select auth.uid()))
  )
);

-- Messaging: preserve participant scoping and block member reads/sends when messaging
-- is disabled or maintenance mode is active. Message access investigations remain
-- available through the separately audited moderation RPCs.
drop policy if exists "Unblocked match members read messages" on public.messages;
create policy "Unblocked match members read messages"
on public.messages for select to authenticated
using (
  public.platform_member_access_allowed()
  and public.platform_feature_enabled('messaging_enabled')
  and exists (
    select 1 from public.matches m
    where m.id = messages.match_id
      and ((m.user_one = (select auth.uid())) or (m.user_two = (select auth.uid())))
      and not public.is_blocked_between_users(m.user_one, m.user_two)
  )
);

drop policy if exists "Unblocked match members send own messages" on public.messages;
create policy "Unblocked match members send own messages"
on public.messages for insert to authenticated
with check (
  public.platform_member_access_allowed()
  and public.platform_feature_enabled('messaging_enabled')
  and sender_id = (select auth.uid())
  and char_length(trim(body)) between 1 and 4000
  and exists (
    select 1 from public.matches m
    where m.id = messages.match_id
      and ((m.user_one = (select auth.uid())) or (m.user_two = (select auth.uid())))
      and not public.is_blocked_between_users(m.user_one, m.user_two)
  )
);

-- Call creation: preserve the existing validation and room/session workflow,
-- adding the central call and maintenance switches.
create or replace function public.start_match_call(p_match_id uuid, p_call_type text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_caller uuid := auth.uid();
  v_receiver uuid;
  v_call_id uuid;
  v_room text;
begin
  if v_caller is null then raise exception 'Authentication required'; end if;
  if not public.platform_member_access_allowed() then
    raise exception 'KithaLovers is temporarily unavailable while maintenance is in progress.';
  end if;
  if not public.platform_feature_enabled('voice_calls_enabled') then
    raise exception 'Voice and video calls are temporarily disabled by the platform administrator.';
  end if;
  if p_call_type not in ('audio','video') then raise exception 'Invalid call type'; end if;
  if not public.can_use_match(p_match_id, v_caller) then raise exception 'Conversation unavailable'; end if;
  select case when user_one = v_caller then user_two else user_one end
    into v_receiver from public.matches where id = p_match_id and v_caller in (user_one,user_two);
  if v_receiver is null then raise exception 'Match not found'; end if;
  if exists (
    select 1 from public.call_sessions
    where match_id = p_match_id and status in ('ringing','accepted')
      and created_at > now() - interval '2 hours'
  ) then raise exception 'A call is already in progress'; end if;
  v_room := 'kitha-' || gen_random_uuid()::text;
  insert into public.call_sessions(match_id,caller_id,receiver_id,call_type,room_name)
    values(p_match_id,v_caller,v_receiver,p_call_type,v_room) returning id into v_call_id;
  return v_call_id;
end;
$function$;
revoke all on function public.start_match_call(uuid,text) from public, anon;
grant execute on function public.start_match_call(uuid,text) to authenticated;

-- Paid membership: keep the existing manual payment validation and pricing logic,
-- but reject new payment requests when upgrades are disabled or maintenance is active.
create or replace function public.submit_manual_membership_payment(
  p_plan_id text,
  p_billing_period text,
  p_payment_method text,
  p_transaction_reference text,
  p_payer_phone text,
  p_payment_date date,
  p_proof_path text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_price integer;
  v_id uuid;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  if not public.platform_member_access_allowed() then
    raise exception 'KithaLovers is temporarily unavailable while maintenance is in progress.';
  end if;
  if not public.platform_feature_enabled('paid_memberships_enabled') then
    raise exception 'Paid membership upgrades are temporarily disabled.';
  end if;
  if p_plan_id not in ('premium','vip') then raise exception 'Choose a paid membership plan.'; end if;
  if p_billing_period not in ('monthly','yearly','lifetime') then raise exception 'Invalid billing period.'; end if;
  if p_payment_method not in ('mtn_momo','airtel_money','bank_transfer') then raise exception 'Invalid payment method.'; end if;
  if length(trim(coalesce(p_transaction_reference,''))) < 4 then raise exception 'Enter a valid transaction reference.'; end if;
  if p_payment_date is null or p_payment_date > current_date then raise exception 'Enter a valid payment date.'; end if;
  if p_proof_path is null or split_part(p_proof_path,'/',1) <> v_user::text then raise exception 'Payment proof is required.'; end if;
  select case p_billing_period when 'monthly' then monthly_price_rwf when 'yearly' then yearly_price_rwf else lifetime_price_rwf end
    into v_price from public.membership_plans where id=p_plan_id and is_active=true;
  if v_price is null or v_price <= 0 then raise exception 'This package price is unavailable.'; end if;
  insert into public.membership_payment_transactions
    (user_id,plan_id,billing_period,amount_rwf,currency,provider,provider_reference,status,payment_method,payer_phone,payment_date,proof_path,metadata)
  values (v_user,p_plan_id,p_billing_period,v_price,'RWF','manual',trim(p_transaction_reference),'pending',p_payment_method,nullif(trim(p_payer_phone),''),p_payment_date,p_proof_path,
    jsonb_build_object('review_type','manual','submitted_at',now())) returning id into v_id;
  return v_id;
exception when unique_violation then raise exception 'This transaction reference has already been submitted.';
end;
$function$;
revoke all on function public.submit_manual_membership_payment(text,text,text,text,text,date,text) from public, anon;
grant execute on function public.submit_manual_membership_payment(text,text,text,text,text,date,text) to authenticated;

-- Verification submissions: preserve existing ownership and review protections,
-- adding Stage 67 availability and maintenance checks to the INSERT path.
create or replace function public.guard_profile_verification_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if not public.platform_member_access_allowed() then
      raise exception 'KithaLovers is temporarily unavailable while maintenance is in progress.';
    end if;
    if not public.platform_feature_enabled('profile_verification_enabled') then
      raise exception 'Profile verification submissions are temporarily disabled.';
    end if;
    if new.user_id is distinct from auth.uid()
       or new.status <> 'pending'
       or new.reviewed_by is not null
       or new.reviewed_at is not null
       or new.admin_review_reason is not null
       or new.evidence_path not like new.user_id::text || '/%' then
      raise exception 'Members may only submit their own pending verification request.';
    end if;
    return new;
  end if;
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' then
    raise exception 'Only an administrator can review verification requests.';
  end if;
  if old.status <> 'pending' then raise exception 'This verification request has already been reviewed.'; end if;
  if new.user_id is distinct from old.user_id
     or new.evidence_path is distinct from old.evidence_path
     or new.evidence_type is distinct from old.evidence_type
     or new.member_note is distinct from old.member_note
     or new.created_at is distinct from old.created_at
     or new.id is distinct from old.id then
    raise exception 'Reviewers cannot change the submitted request or evidence.';
  end if;
  if new.status not in ('approved', 'rejected')
     or new.reviewed_by is distinct from auth.uid()
     or new.reviewed_by is null or new.reviewed_at is null
     or length(trim(coalesce(new.admin_review_reason, ''))) < 3 then
    raise exception 'A decision, reviewer, timestamp, and review note are required.';
  end if;
  if new.status = 'approved' then
    update public.profiles set verified_at = new.reviewed_at, updated_at = now() where id = new.user_id;
  end if;
  return new;
end;
$function$;

-- Supabase Auth Before User Created hook. Configure it in Authentication > Hooks.
create or replace function public.kithalovers_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not public.platform_feature_enabled('registrations_enabled') then
    raise exception 'New KithaLovers registrations are temporarily disabled.';
  end if;
  if coalesce(event -> 'user' ->> 'id', '') = '' then
    raise exception 'Invalid authentication event.';
  end if;
  return event;
end;
$function$;
revoke all on function public.kithalovers_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.kithalovers_before_user_created(jsonb) to supabase_auth_admin;
comment on function public.kithalovers_before_user_created(jsonb) is
  'Supabase Auth Before User Created hook. Enable in Supabase Dashboard > Authentication > Hooks.';

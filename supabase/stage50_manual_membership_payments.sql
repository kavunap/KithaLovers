-- KithaLovers Stage 50/52: Manual membership payment requests (includes manually verified card payments)
-- Apply after Stage 48 and Stage 49. Run once in Supabase SQL Editor.

alter table public.membership_payment_transactions
  add column if not exists payment_method text,
  add column if not exists payer_phone text,
  add column if not exists payment_date date,
  add column if not exists proof_path text,
  add column if not exists rejection_reason text,
  add column if not exists reviewed_by uuid references auth.users(id),
  add column if not exists reviewed_at timestamptz;

alter table public.membership_payment_transactions
  drop constraint if exists membership_payment_transactions_status_check;
alter table public.membership_payment_transactions
  add constraint membership_payment_transactions_status_check
  check (status in ('pending','successful','failed','cancelled','refunded'));

create unique index if not exists membership_manual_reference_unique
  on public.membership_payment_transactions(provider_reference)
  where provider_reference is not null;

-- Private bucket: files are never publicly readable.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('membership-payment-proofs','membership-payment-proofs',false,5242880,
        array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=false, file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/webp','application/pdf'];

-- A member can upload only into their own folder. Admins can read proofs.
drop policy if exists "Members upload own membership proofs" on storage.objects;
create policy "Members upload own membership proofs" on storage.objects
for insert to authenticated
with check (bucket_id='membership-payment-proofs' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Members read own membership proofs" on storage.objects;
create policy "Members read own membership proofs" on storage.objects
for select to authenticated
using (bucket_id='membership-payment-proofs' and ((storage.foldername(name))[1]=(select auth.uid())::text or coalesce((auth.jwt()->'app_metadata'->>'role'),'')='admin'));

create or replace function public.submit_manual_membership_payment(
  p_plan_id text, p_billing_period text, p_payment_method text,
  p_transaction_reference text, p_payer_phone text, p_payment_date date,
  p_proof_path text
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare v_user uuid := auth.uid(); v_price integer; v_id uuid;
begin
  if v_user is null then raise exception 'Please sign in first.'; end if;
  if p_plan_id not in ('premium','vip') then raise exception 'Choose a paid membership plan.'; end if;
  if p_billing_period not in ('monthly','yearly','lifetime') then raise exception 'Invalid billing period.'; end if;
  if p_payment_method not in ('mtn_momo','airtel_money','bank_transfer','card') then raise exception 'Invalid payment method.'; end if;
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
$$;

create or replace function public.admin_review_manual_membership_payment(
  p_payment_id uuid, p_decision text, p_rejection_reason text default null
) returns void
language plpgsql security definer set search_path=''
as $$
declare v_payment public.membership_payment_transactions%rowtype; v_start timestamptz := now(); v_end timestamptz;
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then
    raise exception 'Administrator access required.';
  end if;
  if p_decision not in ('approve','reject') then raise exception 'Invalid review decision.'; end if;
  select * into v_payment from public.membership_payment_transactions where id=p_payment_id and provider='manual' for update;
  if not found then raise exception 'Payment request not found.'; end if;
  if v_payment.status <> 'pending' then raise exception 'This payment request has already been reviewed.'; end if;
  if p_decision='reject' then
    if length(trim(coalesce(p_rejection_reason,''))) < 5 then raise exception 'Provide a clear rejection reason.'; end if;
    update public.membership_payment_transactions set status='failed', rejection_reason=trim(p_rejection_reason), reviewed_by=auth.uid(), reviewed_at=now() where id=p_payment_id;
    return;
  end if;
  if v_payment.billing_period='monthly' then v_end := v_start + interval '1 month';
  elsif v_payment.billing_period='yearly' then v_end := v_start + interval '1 year';
  else v_end := null; end if;
  update public.member_subscriptions set plan_id=v_payment.plan_id,billing_period=v_payment.billing_period,status='active',starts_at=v_start,ends_at=v_end,auto_renew=false,updated_at=now() where user_id=v_payment.user_id;
  if not found then
    insert into public.member_subscriptions(user_id,plan_id,billing_period,status,starts_at,ends_at,auto_renew)
    values(v_payment.user_id,v_payment.plan_id,v_payment.billing_period,'active',v_start,v_end,false);
  end if;
  update public.membership_payment_transactions set status='successful',paid_at=now(),reviewed_by=auth.uid(),reviewed_at=now() where id=p_payment_id;
end;
$$;

-- Only admins can see all payment requests; members retain their own-row visibility.
drop policy if exists "Admins read all membership payment transactions" on public.membership_payment_transactions;
create policy "Admins read all membership payment transactions"
  on public.membership_payment_transactions for select to authenticated
  using (coalesce((auth.jwt()->'app_metadata'->>'role'),'')='admin');

revoke all on function public.submit_manual_membership_payment(text,text,text,text,text,date,text) from public;
grant execute on function public.submit_manual_membership_payment(text,text,text,text,text,date,text) to authenticated;
revoke all on function public.admin_review_manual_membership_payment(uuid,text,text) from public;
grant execute on function public.admin_review_manual_membership_payment(uuid,text,text) to authenticated;

comment on table public.membership_payment_transactions is 'Membership payment ledger, including manually reviewed member-submitted payment proof.';

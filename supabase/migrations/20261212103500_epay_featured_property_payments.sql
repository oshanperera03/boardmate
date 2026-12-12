alter table public.featured_properties
  drop constraint if exists featured_properties_payment_method_check;
alter table public.featured_properties
  add constraint featured_properties_payment_method_check
  check (payment_method in ('bank_transfer', 'payhere', 'epay'));

drop trigger if exists prevent_bank_transfer_during_payhere_checkout
  on public.featured_properties;
drop trigger if exists prevent_bank_transfer_during_gateway_payment
  on public.featured_properties;
drop function if exists public.prevent_bank_transfer_during_payhere_checkout();

create or replace function public.prevent_bank_transfer_during_gateway_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'pending' and exists (
    select 1 from public.featured_property_payments payment
    where payment.property_id = new.property_id and payment.status = 'pending'
  ) then
    raise exception 'An online payment is still pending for this property. Complete or cancel it before submitting bank transfer proof.';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_bank_transfer_during_gateway_payment()
  from public, anon, authenticated;

create trigger prevent_bank_transfer_during_gateway_payment
  before insert or update of status on public.featured_properties
  for each row execute function public.prevent_bank_transfer_during_gateway_payment();

create or replace function public.create_featured_property_payment(
  target_property_id uuid,
  target_start_date date
)
returns table (order_id text, amount numeric, currency text, start_date date)
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_property public.properties%rowtype;
  existing_payment public.featured_property_payments%rowtype;
begin
  if not public.is_active_owner() then
    raise exception 'An approved active owner account is required.';
  end if;
  if target_start_date is null
    or target_start_date < (now() at time zone 'Asia/Colombo')::date then
    raise exception 'Choose today or a future date for the promotion start.';
  end if;

  select * into selected_property
  from public.properties
  where id = target_property_id and owner_id = auth.uid()
  for update;
  if not found then raise exception 'The selected property could not be found.'; end if;
  if selected_property.approval_status <> 'approved' then
    raise exception 'Only approved properties can be promoted.';
  end if;
  if not exists (
    select 1 from public.rooms r
    where r.property_id = target_property_id and r.owner_id = auth.uid()
      and r.is_active and r.available_spaces > 0
      and r.availability_status = 'available'
  ) then
    raise exception 'The property needs an active room with available spaces before it can be promoted.';
  end if;
  if exists (
    select 1 from public.featured_listings legacy_promotion
    where legacy_promotion.property_id = target_property_id
      and (
        legacy_promotion.status = 'pending'
        or (legacy_promotion.status = 'approved' and legacy_promotion.expires_at > now())
      )
  ) then
    raise exception 'This property already has a pending or active legacy room promotion.';
  end if;
  if exists (
    select 1 from public.featured_properties promotion
    where promotion.property_id = target_property_id
      and (
        promotion.status = 'pending'
        or (promotion.status = 'approved' and promotion.expires_at > now())
      )
  ) then
    raise exception 'This property already has a pending or active promotion.';
  end if;

  select * into existing_payment
  from public.featured_property_payments payment
  where payment.property_id = target_property_id and payment.status = 'pending'
  for update;
  if found then
    if existing_payment.start_date <> target_start_date then
      raise exception 'An ePay checkout is already pending for this property. Resume it or wait for its result before changing the start date.';
    end if;
    return query
      select existing_payment.order_id, existing_payment.amount,
        existing_payment.currency, existing_payment.start_date;
    return;
  end if;

  insert into public.featured_property_payments as payment (
    order_id, property_id, owner_id, start_date
  )
  values (
    gen_random_uuid()::text, target_property_id, auth.uid(), target_start_date
  )
  returning payment.order_id, payment.amount, payment.currency, payment.start_date
    into order_id, amount, currency, start_date;
  return next;
end;
$$;

revoke all on function public.create_featured_property_payment(uuid, date)
  from public, anon;
grant execute on function public.create_featured_property_payment(uuid, date)
  to authenticated;

create or replace function public.record_featured_property_gateway_payment(
  target_order_id text,
  target_gateway_payment_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_payment public.featured_property_payments%rowtype;
begin
  if target_order_id is null or target_gateway_payment_id is null then
    raise exception 'ePay payment details are incomplete.';
  end if;

  select * into selected_payment
  from public.featured_property_payments
  where order_id = target_order_id
  for update;
  if not found then raise exception 'The ePay order could not be found.'; end if;
  if selected_payment.status not in ('pending', 'paid') then
    raise exception 'The ePay order is no longer pending.';
  end if;
  if selected_payment.gateway_payment_id is not null
    and selected_payment.gateway_payment_id <> target_gateway_payment_id then
    raise exception 'The ePay order is already associated with a different payment.';
  end if;

  update public.featured_property_payments
  set gateway_payment_id = target_gateway_payment_id,
      updated_at = now()
  where id = selected_payment.id;
end;
$$;

revoke all on function public.record_featured_property_gateway_payment(text, text)
  from public, anon, authenticated;
grant execute on function public.record_featured_property_gateway_payment(text, text)
  to service_role;

create or replace function public.complete_featured_property_payment(
  target_order_id text,
  target_payment_id text,
  target_amount numeric,
  target_currency text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_payment public.featured_property_payments%rowtype;
  selected_property public.properties%rowtype;
  requested_starts_at timestamptz;
begin
  if target_order_id is null or target_payment_id is null
    or target_amount is null or target_currency is null then
    raise exception 'ePay payment details are incomplete.';
  end if;

  select * into selected_payment
  from public.featured_property_payments
  where order_id = target_order_id;
  if not found then raise exception 'The ePay order could not be found.'; end if;

  select * into selected_property
  from public.properties
  where id = selected_payment.property_id
  for update;
  if not found then raise exception 'The property for this ePay order could not be found.'; end if;

  select * into selected_payment
  from public.featured_property_payments
  where order_id = target_order_id
  for update;
  if selected_payment.amount <> target_amount
    or selected_payment.currency <> target_currency then
    raise exception 'The ePay payment amount or currency does not match the order.';
  end if;
  if selected_payment.status = 'paid' then
    if selected_payment.gateway_payment_id <> target_payment_id then
      raise exception 'The ePay order was already completed with a different payment.';
    end if;
    return;
  end if;
  if selected_payment.status = 'disputed' then return; end if;
  if selected_payment.status <> 'pending' then
    raise exception 'The ePay order is no longer pending.';
  end if;
  if selected_payment.gateway_payment_id is not null
    and selected_payment.gateway_payment_id <> target_payment_id then
    raise exception 'The ePay order is already associated with a different payment.';
  end if;

  update public.featured_property_payments
  set status = 'paid',
      gateway_payment_id = target_payment_id,
      updated_at = now()
  where id = selected_payment.id;

  requested_starts_at := selected_payment.start_date::timestamp
    at time zone 'Asia/Colombo';

  insert into public.featured_properties (
    property_id, owner_id, status, payment_marked_at, starts_at,
    approved_at, expires_at, rejection_reason, payment_method, payment_order_id
  )
  values (
    selected_payment.property_id, selected_payment.owner_id, 'pending', now(),
    requested_starts_at, null, null, null, 'epay', selected_payment.order_id
  )
  on conflict (property_id) do update set
    owner_id = excluded.owner_id,
    status = 'pending',
    payment_marked_at = now(),
    starts_at = excluded.starts_at,
    approved_at = null,
    expires_at = null,
    rejection_reason = null,
    payment_method = 'epay',
    payment_order_id = excluded.payment_order_id;

  delete from public.featured_property_payment_proofs
  where property_id = selected_payment.property_id;
end;
$$;

revoke all on function public.complete_featured_property_payment(text, text, numeric, text)
  from public, anon, authenticated;
grant execute on function public.complete_featured_property_payment(text, text, numeric, text)
  to service_role;

create or replace function public.record_featured_property_payment_status(
  target_order_id text,
  target_payment_id text,
  target_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if target_status is null or target_status not in ('failed', 'cancelled', 'disputed') then
    raise exception 'Invalid gateway payment status.';
  end if;

  update public.featured_property_payments
  set status = target_status,
      gateway_payment_id = coalesce(target_payment_id, gateway_payment_id),
      updated_at = now()
  where order_id = target_order_id
    and (
      status = 'pending'
      or (target_status = 'disputed' and status = 'paid')
    );

  if target_status = 'disputed' then
    update public.featured_properties
    set status = 'rejected',
        approved_at = null,
        expires_at = null,
        rejection_reason = 'The payment provider reported this payment as charged back.'
    where payment_order_id = target_order_id;
  end if;
end;
$$;

revoke all on function public.record_featured_property_payment_status(text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_featured_property_payment_status(text, text, text)
  to service_role;

create or replace function public.admin_review_featured_property(
  target_property_id uuid,
  decision text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access is required.'; end if;
  if decision not in ('approve', 'reject') then
    raise exception 'Invalid property promotion decision.';
  end if;
  if decision = 'approve' and exists (
    select 1 from public.featured_properties promotion
    left join public.featured_property_payments payment
      on payment.order_id = promotion.payment_order_id
    where promotion.property_id = target_property_id
      and promotion.status = 'pending'
      and promotion.payment_method in ('payhere', 'epay')
      and coalesce(payment.status, '') <> 'paid'
  ) then
    raise exception 'The online payment is not confirmed or has been charged back.';
  end if;
  if decision = 'approve' and not exists (
    select 1
    from public.featured_properties promotion
    join public.properties p on p.id = promotion.property_id
    where promotion.property_id = target_property_id and promotion.status = 'pending'
      and p.approval_status = 'approved'
      and exists (
        select 1 from public.rooms r
        where r.property_id = promotion.property_id
          and r.is_active and r.available_spaces > 0
          and r.availability_status = 'available'
      )
  ) then raise exception 'This property is no longer eligible for promotion.'; end if;

  update public.featured_properties
  set status = case when decision = 'approve' then 'approved' else 'rejected' end,
      approved_at = case when decision = 'approve' then now() else null end,
      starts_at = case when decision = 'approve' then greatest(starts_at, now()) else starts_at end,
      expires_at = case when decision = 'approve' then greatest(starts_at, now()) + interval '7 days' else null end,
      rejection_reason = case when decision = 'approve' then null
        else 'Payment was not approved. Please check with the administrator before paying again.' end
  where property_id = target_property_id and status = 'pending';
  if not found then raise exception 'The property promotion request is no longer pending.'; end if;
end;
$$;

revoke all on function public.admin_review_featured_property(uuid, text)
  from public, anon;
grant execute on function public.admin_review_featured_property(uuid, text)
  to authenticated;

alter table public.rooms
  add column if not exists security_deposit_amount numeric not null default 0 check (security_deposit_amount >= 0),
  add column if not exists security_deposit_refundable boolean not null default false;

alter table public.bookings
  add column if not exists security_deposit_snapshot numeric,
  add column if not exists security_deposit_refundable_snapshot boolean,
  add column if not exists refund_status text not null default 'none'
    check (refund_status in ('none', 'requested', 'pending', 'processed', 'rejected')),
  add column if not exists credit_amount_snapshot numeric not null default 0 check (credit_amount_snapshot >= 0),
  add column if not exists visit_request_id uuid;

alter table public.commission_settlements
  add column if not exists commission_deadline_at timestamptz,
  add column if not exists settlement_reference text;

create table if not exists public.visit_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete restrict,
  student_id uuid not null references public.profiles (id),
  owner_id uuid not null references public.profiles (id),
  status text not null default 'requested'
    check (status in ('requested', 'accepted', 'rescheduled', 'completed', 'student_absent', 'cancelled')),
  requested_at timestamptz,
  scheduled_at timestamptz,
  owner_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists visit_requests_owner_status_idx
  on public.visit_requests (owner_id, status);
create index if not exists visit_requests_student_status_idx
  on public.visit_requests (student_id, status);

alter table public.visit_requests enable row level security;

drop policy if exists "Visit participants read requests" on public.visit_requests;
create policy "Visit participants read requests" on public.visit_requests
  for select to authenticated using (
    student_id = auth.uid() or owner_id = auth.uid() or public.is_admin()
  );

drop view if exists public.public_discoverable_properties;
create view public.public_discoverable_properties
with (security_invoker=true)
as
  select id, owner_id, property_name, description, property_type, location,
         gender_policy, room_arrangement, separate_floors, separate_rooms,
         shared_bedrooms_allowed, facilities, images, approval_status,
         rejection_reason, created_at, updated_at
  from public.properties
  where approval_status = 'approved';

grant select on public.public_discoverable_properties to anon, authenticated;

create or replace function public.request_visit(target_booking_id uuid, requested_visit_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  created_visit uuid;
begin
  if not public.is_active_student() then raise exception 'An active student account is required.'; end if;
  if requested_visit_at is null or requested_visit_at <= now() then
    raise exception 'Choose a future visit date and time.';
  end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and student_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.visit_status <> 'not_requested' then
    raise exception 'A visit has already been requested for this booking.';
  end if;

  insert into public.visit_requests (
    booking_id, student_id, owner_id, status, requested_at, scheduled_at
  ) values (
    target_booking_id, auth.uid(), selected_booking.owner_id, 'requested',
    requested_visit_at, requested_visit_at
  ) returning id into created_visit;

  update public.bookings set
    visit_status = 'requested',
    visit_requested_at = requested_visit_at,
    visit_scheduled_at = requested_visit_at,
    visit_request_id = created_visit,
    updated_at = now()
  where id = target_booking_id;
  return created_visit;
end;
$$;

create or replace function public.owner_accept_visit(target_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
begin
  if not public.is_active_owner() then raise exception 'An approved active owner account is required.'; end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and owner_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.visit_status <> 'requested' then raise exception 'Only requested visits can be accepted.'; end if;

  update public.visit_requests set status = 'accepted', updated_at = now()
  where booking_id = target_booking_id;
  update public.bookings set
    visit_status = 'accepted',
    visit_owner_reason = null,
    updated_at = now()
  where id = target_booking_id;

  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values (selected_booking.student_id, 'Visit Accepted', 'The boarding owner accepted your visit request.',
    'visit_accepted', target_booking_id, selected_booking.property_id);
end;
$$;

create or replace function public.owner_reschedule_visit(
  target_booking_id uuid,
  proposed_visit_at timestamptz,
  reason text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
begin
  if not public.is_active_owner() then raise exception 'An approved active owner account is required.'; end if;
  if proposed_visit_at is null or proposed_visit_at <= now() then
    raise exception 'Choose a future proposed visit date and time.';
  end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and owner_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.visit_status not in ('requested', 'accepted') then
    raise exception 'This visit cannot be rescheduled.';
  end if;

  update public.visit_requests set
    status = 'rescheduled',
    scheduled_at = proposed_visit_at,
    owner_reason = nullif(trim(reason), ''),
    updated_at = now()
  where booking_id = target_booking_id;
  update public.bookings set
    visit_status = 'rescheduled',
    visit_scheduled_at = proposed_visit_at,
    visit_owner_reason = nullif(trim(reason), ''),
    updated_at = now()
  where id = target_booking_id;

  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values (selected_booking.student_id, 'Visit Rescheduled', 'The boarding owner proposed another visit date.',
    'visit_rescheduled', target_booking_id, selected_booking.property_id);
end;
$$;

create or replace function public.owner_mark_visit_student_absent(target_booking_id uuid, reason text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
begin
  if not public.is_active_owner() then raise exception 'An approved active owner account is required.'; end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and owner_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.visit_status not in ('accepted', 'rescheduled') then
    raise exception 'This visit is not eligible for an absence report.';
  end if;
  update public.visit_requests set status = 'student_absent', owner_reason = nullif(trim(reason), ''), updated_at = now()
  where booking_id = target_booking_id;
  update public.bookings set
    visit_status = 'student_absent',
    visit_owner_reason = nullif(trim(reason), ''),
    decision_started_at = null,
    decision_expires_at = null,
    updated_at = now()
  where id = target_booking_id;
end;
$$;

create or replace function public.student_complete_visit(target_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  decision_hours integer;
begin
  if not public.is_active_student() then raise exception 'An active student account is required.'; end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and student_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.visit_status not in ('accepted', 'rescheduled') then
    raise exception 'Only a successful visit can start the decision period.';
  end if;

  select coalesce(numeric_value, 24)::integer into decision_hours
  from public.platform_settings where key = 'decision_period_hours';

  update public.visit_requests set status = 'completed', updated_at = now()
  where booking_id = target_booking_id;
  update public.bookings set
    visit_status = 'completed',
    decision_started_at = now(),
    decision_expires_at = now() + make_interval(hours => decision_hours),
    updated_at = now()
  where id = target_booking_id;
end;
$$;

create or replace function public.student_extend_decision(target_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  extension_limit integer;
begin
  if not public.is_active_student() then raise exception 'An active student account is required.'; end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and student_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.visit_status <> 'completed' or selected_booking.decision_expires_at is null
    or selected_booking.decision_expires_at <= now() then
    raise exception 'The decision period is not currently active.';
  end if;
  select coalesce(numeric_value, 1)::integer into extension_limit
  from public.platform_settings where key = 'decision_extension_limit';
  if selected_booking.decision_extended or extension_limit < 1 then
    raise exception 'No decision-period extensions remain.';
  end if;
  update public.bookings set
    decision_expires_at = decision_expires_at + interval '24 hours',
    decision_extended = true,
    updated_at = now()
  where id = target_booking_id;
end;
$$;

create or replace function public.get_visible_owner_contact(target_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  selected_property public.properties%rowtype;
begin
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and student_id = auth.uid();
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.visit_status in ('not_requested', 'cancelled', 'student_absent') then
    return '{}'::jsonb;
  end if;
  select * into selected_property from public.properties where id = selected_booking.property_id;
  return coalesce(selected_property.contact, '{}'::jsonb);
end;
$$;

create or replace function public.student_acknowledge_financials(target_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
begin
  if not public.is_active_student() then raise exception 'An active student account is required.'; end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and student_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.visit_status <> 'completed'
    or selected_booking.decision_expires_at is null
    or selected_booking.decision_expires_at <= now() then
    raise exception 'The booking decision period has expired.';
  end if;
  if selected_booking.monthly_rent_snapshot is null then
    raise exception 'A valid financial snapshot is required.';
  end if;
  update public.bookings set
    financial_acknowledged_at = now(),
    student_payment_status = 'pending',
    booking_status = 'accepted',
    updated_at = now()
  where id = target_booking_id;
  insert into public.financial_audit_log (booking_id, actor_id, action, after_value)
  values (
    target_booking_id,
    auth.uid(),
    'student_financial_acknowledged',
    jsonb_build_object('student_payment_status', 'pending')
  );
end;
$$;

create or replace function public.verify_payment_transaction(
  target_booking_id uuid,
  gateway_name text,
  gateway_reference text,
  transaction_amount numeric,
  transaction_status text,
  notification_hash text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  transaction_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') not in ('service_role', 'supabase_admin') then
    raise exception 'Payment verification requires a trusted server.';
  end if;
  if gateway_name is null or char_length(trim(gateway_name)) = 0
    or gateway_reference is null or char_length(trim(gateway_reference)) = 0
    or transaction_amount is null or transaction_amount < 0
    or transaction_status not in ('pending', 'successful', 'failed', 'refunded') then
    raise exception 'Invalid payment verification payload.';
  end if;
  select * into selected_booking from public.bookings where id = target_booking_id;
  if not found then raise exception 'Booking not found.'; end if;
  if transaction_status = 'successful'
    and transaction_amount <> coalesce(selected_booking.student_total_payment_snapshot, -1) then
    raise exception 'Verified payment amount does not match the immutable booking snapshot.';
  end if;

  insert into public.payment_transactions (
    booking_id, student_id, gateway, gateway_reference, amount, status,
    raw_notification_hash, verified_at
  ) values (
    target_booking_id, selected_booking.student_id, trim(gateway_name), trim(gateway_reference),
    transaction_amount, transaction_status, notification_hash,
    case when transaction_status in ('successful', 'refunded') then now() else null end
  )
  on conflict (gateway, gateway_reference) do update set
    status = excluded.status,
    amount = excluded.amount,
    raw_notification_hash = coalesce(excluded.raw_notification_hash, public.payment_transactions.raw_notification_hash),
    verified_at = excluded.verified_at,
    updated_at = now()
  returning id into transaction_id;

  update public.bookings set
    student_payment_status = case transaction_status
      when 'successful' then 'verified'
      when 'failed' then 'failed'
      when 'refunded' then 'refunded'
      else 'pending'
    end,
    updated_at = now()
  where id = target_booking_id;

  insert into public.financial_audit_log (booking_id, actor_id, action, before_value, after_value)
  values (
    target_booking_id,
    null,
    'gateway_payment_verified',
    jsonb_build_object('previous_status', selected_booking.student_payment_status),
    jsonb_build_object('gateway_status', transaction_status, 'gateway_reference', gateway_reference)
  );
  return transaction_id;
end;
$$;

create or replace function public.admin_verify_commission_settlement(
  target_booking_id uuid,
  target_payment_reference text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_settlement public.commission_settlements%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access is required.'; end if;
  if target_payment_reference is null or char_length(trim(target_payment_reference)) = 0 then
    raise exception 'A verified payment reference is required.';
  end if;
  select * into selected_settlement
  from public.commission_settlements
  where booking_id = target_booking_id
  for update;
  if not found then raise exception 'Commission settlement not found.'; end if;
  update public.commission_settlements set
    commission_status = 'verified',
    payment_reference = trim(target_payment_reference),
    settled_at = now(),
    updated_at = now()
  where id = selected_settlement.id;
  insert into public.financial_audit_log (booking_id, actor_id, action, after_value)
  values (
    target_booking_id,
    auth.uid(),
    'commission_settlement_verified',
    jsonb_build_object('status', 'verified', 'payment_reference', trim(target_payment_reference))
  );
end;
$$;

create or replace function public.admin_update_platform_setting(
  setting_key text,
  setting_numeric numeric default null,
  setting_text text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access is required.'; end if;
  if setting_key not in (
    'commission_percentage',
    'decision_period_hours',
    'decision_extension_limit',
    'settlement_rule'
  ) then
    raise exception 'Unsupported platform setting.';
  end if;
  if setting_key = 'commission_percentage'
    and (setting_numeric is null or setting_numeric < 0 or setting_numeric > 100) then
    raise exception 'Commission percentage must be between 0 and 100.';
  end if;
  if setting_key in ('decision_period_hours', 'decision_extension_limit')
    and (setting_numeric is null or setting_numeric < 1) then
    raise exception 'This setting must be at least 1.';
  end if;
  update public.platform_settings set
    numeric_value = coalesce(setting_numeric, numeric_value),
    text_value = coalesce(setting_text, text_value),
    updated_at = now(),
    updated_by = auth.uid()
  where key = setting_key;
  insert into public.financial_audit_log (actor_id, action, after_value)
  values (
    auth.uid(),
    'platform_setting_updated',
    jsonb_build_object('key', setting_key, 'numeric_value', setting_numeric, 'text_value', setting_text)
  );
end;
$$;

create or replace function public.owner_confirm_booking(target_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  selected_room public.rooms%rowtype;
  new_current integer;
begin
  if not public.is_active_owner() then raise exception 'The owner account cannot manage bookings.'; end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and owner_id = auth.uid()
  for update;
  if not found or selected_booking.booking_status <> 'accepted' then
    raise exception 'Only accepted bookings can be confirmed.';
  end if;
  if selected_booking.student_payment_status <> 'verified' then
    raise exception 'Student payment must be verified before occupancy can be confirmed.';
  end if;
  if selected_booking.financial_acknowledged_at is null then
    raise exception 'The student must acknowledge the financial arrangement.';
  end if;

  select * into selected_room
  from public.rooms
  where id = selected_booking.room_id
  for update;
  if not found or selected_room.owner_id <> auth.uid()
    or selected_room.availability_status = 'temporarily_unavailable'
    or selected_booking.number_of_occupants > selected_room.available_spaces then
    raise exception 'The room is no longer available.';
  end if;

  new_current := selected_room.current_occupants + selected_booking.number_of_occupants;
  update public.rooms set
    current_occupants = new_current,
    available_spaces = maximum_occupants - new_current,
    availability_status = case
      when maximum_occupants = new_current then 'occupied'
      when new_current = 0 then 'available'
      else 'partially_available'
    end,
    updated_at = now()
  where id = selected_room.id;

  update public.bookings set
    booking_status = 'completed',
    payment_confirmed = true,
    occupancy_confirmed_at = now(),
    updated_at = now()
  where id = target_booking_id;
end;
$$;

grant execute on function public.request_visit(uuid, timestamptz) to authenticated;
grant execute on function public.owner_accept_visit(uuid) to authenticated;
grant execute on function public.owner_reschedule_visit(uuid, timestamptz, text) to authenticated;
grant execute on function public.owner_mark_visit_student_absent(uuid, text) to authenticated;
grant execute on function public.student_complete_visit(uuid) to authenticated;
grant execute on function public.student_extend_decision(uuid) to authenticated;
grant execute on function public.get_visible_owner_contact(uuid) to authenticated;
grant execute on function public.student_acknowledge_financials(uuid) to authenticated;
grant execute on function public.verify_payment_transaction(uuid, text, text, numeric, text, text) to service_role;
grant execute on function public.admin_verify_commission_settlement(uuid, text) to authenticated;
grant execute on function public.admin_update_platform_setting(text, numeric, text) to authenticated;
grant execute on function public.owner_confirm_booking(uuid) to authenticated;

create or replace function public.submit_booking(
  target_property_id uuid,
  target_room_id uuid,
  student_phone text,
  move_in_date date,
  expected_duration text,
  occupants integer,
  student_message text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  student_profile public.profiles%rowtype;
  selected_property public.properties%rowtype;
  selected_room public.rooms%rowtype;
  commission_percentage numeric;
  gross_amount numeric;
  commission_amount numeric;
  net_amount numeric;
  student_total numeric;
  created_booking uuid;
begin
  if not public.is_active_student() then raise exception 'Only active student accounts can submit booking requests.'; end if;
  select * into student_profile from public.profiles where id = auth.uid();
  select * into selected_property
  from public.properties
  where id = target_property_id and approval_status = 'approved';
  if not found then raise exception 'This property is not approved.'; end if;
  if selected_property.owner_id = auth.uid() then raise exception 'You cannot book your own room.'; end if;
  if not exists (
    select 1 from public.profiles
    where id = selected_property.owner_id
      and role = 'owner'
      and approval_status = 'approved'
      and account_status = 'active'
  ) then raise exception 'The boarding owner is not approved and active.'; end if;

  select * into selected_room
  from public.rooms
  where id = target_room_id
  for update;
  if not found or not selected_room.is_active
    or selected_room.property_id <> target_property_id
    or selected_room.owner_id <> selected_property.owner_id then
    raise exception 'This room is not active on the selected property.';
  end if;
  if selected_room.available_spaces < 1
    or selected_room.availability_status in ('temporarily_unavailable', 'occupied')
    or occupants < 1 or occupants > selected_room.available_spaces then
    raise exception 'There are not enough available spaces in this room.';
  end if;
  if char_length(trim(student_phone)) < 7
    or move_in_date is null
    or char_length(trim(expected_duration)) = 0 then
    raise exception 'Complete all required booking details.';
  end if;
  if selected_room.commission_agreement_version is null
    or selected_room.commission_agreement_accepted_at is null then
    raise exception 'The owner must accept the commission agreement before this room can be booked.';
  end if;

  select coalesce(numeric_value, 10) into commission_percentage
  from public.platform_settings
  where key = 'commission_percentage';

  gross_amount := selected_room.monthly_price * selected_room.advance_months_required;
  commission_amount := selected_room.monthly_price * (commission_percentage / 100);
  net_amount := gross_amount - commission_amount;
  student_total := gross_amount;

  insert into public.bookings (
    student_id, owner_id, property_id, room_id,
    student_name, student_email, student_phone,
    number_of_occupants, move_in_date, expected_duration, student_message,
    monthly_rent_snapshot, advance_months_snapshot, gross_advance_rent_snapshot,
    commission_percentage_snapshot, commission_amount_snapshot, net_owner_amount_snapshot,
    additional_charges_snapshot, security_deposit_snapshot,
    security_deposit_refundable_snapshot, student_total_payment_snapshot,
    financial_snapshot_version, admin_approval_status,
    commission_proof_status
  ) values (
    auth.uid(), selected_property.owner_id, target_property_id, target_room_id,
    student_profile.full_name, student_profile.email, trim(student_phone),
    occupants, move_in_date, trim(expected_duration), trim(coalesce(student_message, '')),
    selected_room.monthly_price, selected_room.advance_months_required, gross_amount,
    commission_percentage, commission_amount, net_amount,
    0, 0,
    false, student_total,
    'finance-v2', 'pending', 'not_submitted'
  ) returning id into created_booking;

  insert into public.commission_settlements (
    booking_id, owner_id, gross_advance_rent, commission_amount,
    net_owner_amount, settlement_method, commission_status,
    commission_deadline_at
  ) values (
    created_booking, selected_property.owner_id, gross_amount,
    commission_amount, net_amount, 'direct_owner_payment', 'pending',
    now() + interval '7 days'
  );

  insert into public.financial_audit_log (booking_id, actor_id, action, after_value)
  values (
    created_booking,
    auth.uid(),
    'financial_snapshot_created',
    jsonb_build_object(
      'monthly_rent', selected_room.monthly_price,
      'advance_months', selected_room.advance_months_required,
      'gross_advance_rent', gross_amount,
      'commission_percentage', commission_percentage,
      'commission_amount', commission_amount,
      'net_owner_amount', net_amount,
      'student_total_payment', student_total
    )
  );

  return created_booking;
end;
$$;

grant execute on function public.submit_booking(uuid, uuid, text, date, text, integer, text) to authenticated;

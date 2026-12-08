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
  if not public.is_active_student() then
    raise exception 'Only active student accounts can submit booking requests.';
  end if;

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

create or replace function public.request_visit(
  target_booking_id uuid,
  requested_visit_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  created_visit uuid;
begin
  if not public.is_active_student() then
    raise exception 'An active student account is required.';
  end if;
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

create or replace function public.admin_review_booking_commission(
  target_booking_id uuid,
  decision text,
  reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.';
  end if;
  if decision not in ('approve', 'reject') then
    raise exception 'Invalid booking approval decision.';
  end if;
  if decision = 'reject' and char_length(coalesce(trim(reason), '')) = 0 then
    raise exception 'A rejection reason is required.';
  end if;

  select * into selected_booking
  from public.bookings
  where id = target_booking_id
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.admin_approval_status <> 'pending' then
    raise exception 'This booking is not awaiting approval.';
  end if;

  update public.booking_commission_proofs set
    status = case when decision = 'approve' then 'approved' else 'rejected' end,
    rejection_reason = case when decision = 'reject' then trim(reason) else null end,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    updated_at = now()
  where booking_id = target_booking_id;

  update public.bookings set
    admin_approval_status = case when decision = 'approve' then 'approved' else 'rejected' end,
    commission_proof_status = case when decision = 'approve' then 'approved' else 'rejected' end,
    booking_status = case when decision = 'reject' then 'rejected' else booking_status end,
    rejection_reason = case when decision = 'reject' then trim(reason) else rejection_reason end,
    updated_at = now()
  where id = target_booking_id;

  if decision = 'approve' then
    insert into public.notifications (
      recipient_id, title, message, type, booking_id, property_id
    ) values (
      selected_booking.owner_id,
      'New Visit Request',
      'A booking request was approved by an administrator. Review it in Booking management.',
      'booking_request',
      target_booking_id,
      selected_booking.property_id
    );
  end if;

  insert into public.notifications (
    recipient_id, title, message, type, booking_id, property_id
  ) values (
    selected_booking.student_id,
    case when decision = 'approve' then 'Booking Approved' else 'Booking Proof Rejected' end,
    case
      when decision = 'approve' then 'Your commission payment proof was approved. You can continue with the booking.'
      else 'The commission payment proof was rejected: ' || trim(reason)
    end,
    case when decision = 'approve' then 'booking_admin_approved' else 'booking_commission_rejected' end,
    target_booking_id,
    selected_booking.property_id
  );
end;
$$;

with owner_booking_notifications as (
  select
    n.id,
    b.admin_approval_status,
    row_number() over (
      partition by n.booking_id
      order by n.created_at desc, n.id desc
    ) as notification_rank
  from public.notifications n
  join public.bookings b on b.id = n.booking_id
  where n.recipient_id = b.owner_id
    and n.type in ('booking_request', 'booking_admin_approved')
)
delete from public.notifications n
using owner_booking_notifications existing
where n.id = existing.id
  and (
    existing.admin_approval_status is distinct from 'approved'
    or existing.notification_rank > 1
  );

update public.notifications n
set title = 'New Visit Request',
    message = 'A booking request was approved by an administrator. Review it in Booking management.',
    type = 'booking_request'
from public.bookings b
where n.booking_id = b.id
  and n.recipient_id = b.owner_id
  and b.admin_approval_status = 'approved'
  and n.type in ('booking_request', 'booking_admin_approved');

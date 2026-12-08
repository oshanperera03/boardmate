alter table public.bookings
  add column if not exists booking_credit_applied_snapshot numeric not null default 0
    check (booking_credit_applied_snapshot >= 0);

create or replace function public.guard_financial_snapshots()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') or public.is_admin() then
    return new;
  end if;
  if new.monthly_rent_snapshot is distinct from old.monthly_rent_snapshot
    or new.advance_months_snapshot is distinct from old.advance_months_snapshot
    or new.gross_advance_rent_snapshot is distinct from old.gross_advance_rent_snapshot
    or new.commission_percentage_snapshot is distinct from old.commission_percentage_snapshot
    or new.commission_amount_snapshot is distinct from old.commission_amount_snapshot
    or new.net_owner_amount_snapshot is distinct from old.net_owner_amount_snapshot
    or new.additional_charges_snapshot is distinct from old.additional_charges_snapshot
    or new.student_total_payment_snapshot is distinct from old.student_total_payment_snapshot
    or new.booking_credit_applied_snapshot is distinct from old.booking_credit_applied_snapshot
    or new.financial_snapshot_version is distinct from old.financial_snapshot_version
    or new.financial_acknowledged_at is distinct from old.financial_acknowledged_at then
    raise exception 'Financial snapshots are immutable.';
  end if;
  return new;
end;
$$;

create or replace function public.return_unused_booking_credit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  applied_credit numeric;
  returned_credit numeric;
  current_balance numeric;
begin
  if old.booking_status in ('rejected', 'cancelled', 'expired')
    or new.booking_status not in ('rejected', 'cancelled', 'expired') then
    return new;
  end if;

  perform 1 from public.profiles where id = new.student_id for update;

  select greatest(
    coalesce(sum(amount) filter (where entry_type = 'debit' and applied_booking_id = new.id), 0)
    - coalesce(sum(amount) filter (
      where entry_type = 'credit'
        and source_booking_id = new.id
        and reference = 'Unused booking credit returned after cancellation.'
    ), 0),
    0
  )
  into applied_credit
  from public.booking_credit_ledger
  where student_id = new.student_id;

  if applied_credit <= 0 then
    return new;
  end if;

  select coalesce(sum(case
    when entry_type = 'credit' then amount
    else -amount
  end), 0)
  into current_balance
  from public.booking_credit_ledger
  where student_id = new.student_id;

  returned_credit := applied_credit;
  insert into public.booking_credit_ledger (
    student_id, source_booking_id, entry_type, amount, balance_after, reference
  ) values (
    new.student_id, new.id, 'credit', returned_credit,
    greatest(current_balance + returned_credit, 0),
    'Unused booking credit returned after cancellation.'
  );

  return new;
end;
$$;

revoke all on function public.return_unused_booking_credit() from public, anon, authenticated;
drop trigger if exists return_unused_booking_credit on public.bookings;
create trigger return_unused_booking_credit
after update of booking_status on public.bookings
for each row
execute function public.return_unused_booking_credit();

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
  current_credit_balance numeric;
  applied_credit numeric;
  new_credit_balance numeric;
  created_booking uuid;
begin
  if not public.is_active_student() then
    raise exception 'Only active student accounts can submit booking requests.';
  end if;

  select * into student_profile
  from public.profiles
  where id = auth.uid()
  for update;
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

  select coalesce(sum(case
    when entry_type = 'credit' then amount
    else -amount
  end), 0)
  into current_credit_balance
  from public.booking_credit_ledger
  where student_id = auth.uid();

  applied_credit := least(greatest(current_credit_balance, 0), gross_amount);
  student_total := gross_amount - applied_credit;

  insert into public.bookings (
    student_id, owner_id, property_id, room_id,
    student_name, student_email, student_phone,
    number_of_occupants, move_in_date, expected_duration, student_message,
    monthly_rent_snapshot, advance_months_snapshot, gross_advance_rent_snapshot,
    commission_percentage_snapshot, commission_amount_snapshot, net_owner_amount_snapshot,
    additional_charges_snapshot, security_deposit_snapshot,
    security_deposit_refundable_snapshot, student_total_payment_snapshot,
    booking_credit_applied_snapshot, financial_snapshot_version, admin_approval_status,
    commission_proof_status
  ) values (
    auth.uid(), selected_property.owner_id, target_property_id, target_room_id,
    student_profile.full_name, student_profile.email, trim(student_phone),
    occupants, move_in_date, trim(expected_duration), trim(coalesce(student_message, '')),
    selected_room.monthly_price, selected_room.advance_months_required, gross_amount,
    commission_percentage, commission_amount, net_amount,
    0, 0,
    false, student_total,
    applied_credit, 'finance-v2', 'pending', 'not_submitted'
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

  if applied_credit > 0 then
    new_credit_balance := greatest(current_credit_balance - applied_credit, 0);
    insert into public.booking_credit_ledger (
      student_id, applied_booking_id, entry_type, amount, balance_after, reference
    ) values (
      auth.uid(), created_booking, 'debit', applied_credit, new_credit_balance,
      'Booking credit applied to the new booking.'
    );
  end if;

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
      'student_total_payment', student_total,
      'booking_credit_applied', applied_credit
    )
  );

  return created_booking;
end;
$$;

create or replace function public.student_choose_another_boarding(target_booking_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  eligible_credit numeric;
  previously_applied_credit numeric;
  current_credit_balance numeric;
  total_credit_added numeric;
  new_credit_balance numeric;
begin
  if not public.is_active_student() then
    raise exception 'An active student account is required.';
  end if;

  select * into selected_booking
  from public.bookings
  where id = target_booking_id and student_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.booking_status not in ('pending', 'accepted')
    or selected_booking.visit_status <> 'completed'
    or selected_booking.payment_confirmed
    or selected_booking.financial_acknowledged_at is not null
    or selected_booking.decision_expires_at is null
    or selected_booking.decision_expires_at <= now() then
    raise exception 'This booking is no longer eligible for a boarding change.';
  end if;

  perform 1 from public.profiles where id = auth.uid() for update;

  select coalesce(sum(payment.amount), 0)
  into eligible_credit
  from public.payment_transactions payment
  where payment.booking_id = target_booking_id
    and payment.student_id = auth.uid()
    and payment.status = 'successful';

  select greatest(
    coalesce(sum(amount) filter (where entry_type = 'debit' and applied_booking_id = target_booking_id), 0)
    - coalesce(sum(amount) filter (
      where entry_type = 'credit'
        and source_booking_id = target_booking_id
        and reference = 'Unused booking credit returned after cancellation.'
    ), 0),
    0
  )
  into previously_applied_credit
  from public.booking_credit_ledger
  where student_id = auth.uid();

  update public.visit_requests
  set status = 'cancelled', updated_at = now()
  where booking_id = target_booking_id;

  update public.bookings
  set booking_status = 'cancelled',
      visit_status = 'cancelled',
      decision_started_at = null,
      decision_expires_at = null,
      credit_amount_snapshot = eligible_credit,
      updated_at = now()
  where id = target_booking_id;

  select coalesce(sum(case
    when entry_type = 'credit' then amount
    else -amount
  end), 0)
  into current_credit_balance
  from public.booking_credit_ledger
  where student_id = auth.uid();

  total_credit_added := eligible_credit + previously_applied_credit;
  new_credit_balance := greatest(current_credit_balance + eligible_credit, 0);

  if eligible_credit > 0 then
    insert into public.booking_credit_ledger (
      student_id, source_booking_id, entry_type, amount, balance_after,
      reference
    ) values (
      auth.uid(), target_booking_id, 'credit', eligible_credit,
      new_credit_balance, 'Eligible verified payment carried forward after a completed visit.'
    );
  end if;

  insert into public.financial_audit_log (
    booking_id, actor_id, action, before_value, after_value
  ) values (
    target_booking_id,
    auth.uid(),
    'student_chose_another_boarding',
    jsonb_build_object(
      'booking_status', selected_booking.booking_status,
      'visit_status', selected_booking.visit_status
    ),
    jsonb_build_object(
      'booking_status', 'cancelled',
      'visit_status', 'cancelled',
      'eligible_payment_credit', eligible_credit,
      'unused_credit_returned', previously_applied_credit
    )
  );

  insert into public.notifications (
    recipient_id, title, message, type, booking_id, property_id
  ) values
    (
      selected_booking.owner_id,
      'Student Cancelled Booking',
      'The student chose to look for another boarding after completing the visit.',
      'booking_cancelled',
      target_booking_id,
      selected_booking.property_id
    ),
    (
      selected_booking.student_id,
      'Booking Cancelled',
      case
        when total_credit_added > 0 then
          'Your booking was cancelled. LKR ' || to_char(total_credit_added, 'FM999,999,999,990.00')
          || ' in eligible payments and unused booking credit was carried forward. The initial BoardMate payment is not included.'
        else
          'Your booking was cancelled. No eligible verified payment or unused booking credit was available to carry forward. The initial BoardMate payment is not included.'
      end,
      'booking_cancelled',
      target_booking_id,
      selected_booking.property_id
    );

  return total_credit_added;
end;
$$;

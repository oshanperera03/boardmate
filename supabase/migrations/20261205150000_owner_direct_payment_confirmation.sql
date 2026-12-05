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
  if not public.is_active_owner() then
    raise exception 'The owner account cannot manage bookings.';
  end if;

  select * into selected_booking
  from public.bookings
  where id = target_booking_id and owner_id = auth.uid()
  for update;
  if not found or selected_booking.booking_status <> 'accepted' then
    raise exception 'Only accepted bookings can be confirmed.';
  end if;
  if selected_booking.admin_approval_status not in ('approved', 'not_required') then
    raise exception 'This booking has not been approved by an administrator.';
  end if;
  if selected_booking.admin_approval_status = 'approved'
    and selected_booking.financial_acknowledged_at is null then
    raise exception 'The student must acknowledge the payment arrangement before you confirm receipt.';
  end if;
  if selected_booking.admin_approval_status = 'approved'
    and selected_booking.student_payment_status not in ('pending', 'verified') then
    raise exception 'The student must complete the booking payment step first.';
  end if;
  if selected_booking.payment_confirmed then
    raise exception 'Payment and occupancy have already been confirmed for this booking.';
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
    student_payment_status = case
      when admin_approval_status = 'approved' then 'verified'
      else student_payment_status
    end,
    occupancy_confirmed_at = now(),
    updated_at = now()
  where id = target_booking_id;

  insert into public.financial_audit_log (
    booking_id, actor_id, action, before_value, after_value
  ) values (
    target_booking_id,
    auth.uid(),
    'owner_confirmed_direct_payment',
    jsonb_build_object('student_payment_status', selected_booking.student_payment_status),
    jsonb_build_object('payment_confirmed', true, 'student_payment_status', 'verified')
  );
end;
$$;

revoke all on function public.owner_confirm_booking(uuid) from public, anon;
grant execute on function public.owner_confirm_booking(uuid) to authenticated;

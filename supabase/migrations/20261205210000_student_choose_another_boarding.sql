create or replace function public.student_choose_another_boarding(target_booking_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  eligible_credit numeric;
  current_credit_balance numeric;
  new_credit_balance numeric;
begin
  if not public.is_active_student() then
    raise exception 'An active student account is required.';
  end if;

  select * into selected_booking
  from public.bookings
  where id = target_booking_id and student_id = auth.uid()
  for update;
  if not found then
    raise exception 'Booking not found.';
  end if;
  if selected_booking.booking_status not in ('pending', 'accepted')
    or selected_booking.visit_status <> 'completed'
    or selected_booking.payment_confirmed
    or selected_booking.financial_acknowledged_at is not null
    or selected_booking.decision_expires_at is null
    or selected_booking.decision_expires_at <= now() then
    raise exception 'This booking is no longer eligible for a boarding change.';
  end if;

  perform 1
  from public.profiles
  where id = auth.uid()
  for update;

  select coalesce(sum(payment.amount), 0)
  into eligible_credit
  from public.payment_transactions payment
  where payment.booking_id = target_booking_id
    and payment.student_id = auth.uid()
    and payment.status = 'successful';

  select coalesce(sum(case
    when ledger.entry_type = 'credit' then ledger.amount
    else -ledger.amount
  end), 0)
  into current_credit_balance
  from public.booking_credit_ledger ledger
  where ledger.student_id = auth.uid();

  new_credit_balance := current_credit_balance + eligible_credit;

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

  if eligible_credit > 0 then
    insert into public.booking_credit_ledger (
      student_id, source_booking_id, entry_type, amount, balance_after,
      reference
    ) values (
      auth.uid(), target_booking_id, 'credit', eligible_credit,
      new_credit_balance, 'Student chose another boarding after a completed visit.'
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
      'eligible_credit', eligible_credit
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
        when eligible_credit > 0 then
          'Your booking was cancelled. LKR ' || to_char(eligible_credit, 'FM999,999,999,990.00')
          || ' in eligible verified payments was carried forward as credit. The initial BoardMate payment is not included.'
        else
          'Your booking was cancelled. No eligible verified payment was available to carry forward as credit. The initial BoardMate payment is not included.'
      end,
      'booking_cancelled',
      target_booking_id,
      selected_booking.property_id
    );

  return eligible_credit;
end;
$$;

revoke all on function public.student_choose_another_boarding(uuid) from public, anon;
grant execute on function public.student_choose_another_boarding(uuid) to authenticated;

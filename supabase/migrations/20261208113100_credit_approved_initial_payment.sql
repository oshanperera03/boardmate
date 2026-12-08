create or replace function public.student_choose_another_boarding(target_booking_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  verified_payment_credit numeric;
  initial_payment_credit numeric;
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
  into verified_payment_credit
  from public.payment_transactions payment
  where payment.booking_id = target_booking_id
    and payment.student_id = auth.uid()
    and payment.status = 'successful';

  select case
    when selected_booking.admin_approval_status = 'approved'
      and selected_booking.commission_proof_status = 'approved'
      and proof.status = 'approved'
    then coalesce(selected_booking.commission_amount_snapshot, 0)
    else 0
  end
  into initial_payment_credit
  from public.booking_commission_proofs proof
  where proof.booking_id = target_booking_id
    and proof.student_id = auth.uid();
  initial_payment_credit := coalesce(initial_payment_credit, 0);
  eligible_credit := verified_payment_credit + initial_payment_credit;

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
      new_credit_balance, 'Approved initial payment and eligible verified payments carried forward after a completed visit.'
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
      'eligible_payment_credit', verified_payment_credit,
      'approved_initial_payment_credit', initial_payment_credit,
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
          || ' in approved initial payments, eligible verified payments, and unused booking credit was carried forward.'
        else
          'Your booking was cancelled. No approved payment or unused booking credit was available to carry forward.'
      end,
      'booking_cancelled',
      target_booking_id,
      selected_booking.property_id
    );

  return total_credit_added;
end;
$$;

with current_balances as (
  select student_id, coalesce(sum(case
    when entry_type = 'credit' then amount
    else -amount
  end), 0) as balance
  from public.booking_credit_ledger
  group by student_id
),
eligible_initial_payments as (
  select
    booking.student_id,
    booking.id as source_booking_id,
    booking.created_at,
    booking.commission_amount_snapshot as amount,
    coalesce(current_balances.balance, 0) as prior_balance
  from public.bookings booking
  join public.booking_commission_proofs proof
    on proof.booking_id = booking.id
   and proof.student_id = booking.student_id
   and proof.status = 'approved'
  left join current_balances on current_balances.student_id = booking.student_id
  where booking.booking_status = 'cancelled'
    and booking.visit_status = 'cancelled'
    and booking.admin_approval_status = 'approved'
    and booking.commission_proof_status = 'approved'
    and booking.commission_amount_snapshot > 0
    and not exists (
      select 1
      from public.booking_credit_ledger existing
      where existing.student_id = booking.student_id
        and existing.source_booking_id = booking.id
        and existing.reference = 'Approved initial payment and eligible verified payments carried forward after a completed visit.'
    )
),
ranked_initial_payments as (
  select
    eligible_initial_payments.*,
    prior_balance + sum(amount) over (
      partition by student_id
      order by created_at, source_booking_id
      rows between unbounded preceding and current row
    ) as balance_after
  from eligible_initial_payments
),
inserted_credits as (
  insert into public.booking_credit_ledger (
    student_id, source_booking_id, entry_type, amount, balance_after, reference
  )
  select
    student_id,
    source_booking_id,
    'credit',
    amount,
    balance_after,
    'Approved initial payment and eligible verified payments carried forward after a completed visit.'
  from ranked_initial_payments
  returning source_booking_id, amount
)
update public.bookings booking
set credit_amount_snapshot = booking.credit_amount_snapshot + inserted_credits.amount,
    updated_at = now()
from inserted_credits
where booking.id = inserted_credits.source_booking_id;

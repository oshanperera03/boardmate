alter table public.bookings
  drop constraint if exists bookings_visit_status_check;

update public.bookings
set visit_status = 'student_absent'
where visit_status = 'owner_absent';

alter table public.bookings
  add constraint bookings_visit_status_check
  check (visit_status in (
    'not_requested',
    'requested',
    'accepted',
    'rescheduled',
    'completed',
    'student_absent',
    'cancelled'
  ));

alter table public.visit_requests
  drop constraint if exists visit_requests_status_check;

update public.visit_requests
set status = 'student_absent'
where status = 'owner_absent';

alter table public.visit_requests
  add constraint visit_requests_status_check
  check (status in (
    'requested',
    'accepted',
    'rescheduled',
    'completed',
    'student_absent',
    'cancelled'
  ));

create or replace function public.owner_mark_visit_student_absent(
  target_booking_id uuid,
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
  if not public.is_active_owner() then
    raise exception 'An approved active owner account is required.';
  end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and owner_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.visit_status not in ('accepted', 'rescheduled') then
    raise exception 'This visit is not eligible for an absence report.';
  end if;

  update public.visit_requests set
    status = 'student_absent',
    owner_reason = nullif(trim(reason), ''),
    updated_at = now()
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

create or replace function public.owner_mark_visit_owner_absent(
  target_booking_id uuid,
  reason text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.owner_mark_visit_student_absent(target_booking_id, reason);
end;
$$;

revoke all on function public.owner_mark_visit_student_absent(uuid, text) from public, anon;
revoke all on function public.owner_mark_visit_owner_absent(uuid, text) from public, anon;
grant execute on function public.owner_mark_visit_student_absent(uuid, text) to authenticated;
grant execute on function public.owner_mark_visit_owner_absent(uuid, text) to authenticated;

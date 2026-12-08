drop function if exists public.get_public_platform_stats();

create function public.get_public_platform_stats()
returns table (
  registered_students bigint,
  approved_boardings bigint,
  students_housed bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.profiles where role = 'student'),
    (select count(*) from public.public_discoverable_properties),
    (select count(distinct student_id)
     from public.bookings
     where booking_status = 'completed' and payment_confirmed);
$$;

revoke all on function public.get_public_platform_stats() from public;
grant execute on function public.get_public_platform_stats() to anon, authenticated;

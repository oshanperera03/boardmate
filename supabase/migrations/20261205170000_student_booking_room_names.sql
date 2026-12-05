drop policy if exists "Students read rooms for own bookings" on public.rooms;
create policy "Students read rooms for own bookings" on public.rooms
  for select to authenticated using (
    exists (
      select 1
      from public.bookings b
      where b.room_id = rooms.id
        and b.student_id = auth.uid()
    )
  );

drop policy if exists "Students discover rooms at approved properties" on public.rooms;
create policy "Students discover rooms at approved properties" on public.rooms
  for select to authenticated using (
    public.is_active_student()
    and is_active
    and available_spaces > 0
    and availability_status in ('available', 'partially_available')
    and exists (
      select 1
      from public.public_discoverable_properties p
      where p.id = rooms.property_id
    )
  );

drop policy if exists "Approved properties are discoverable" on public.properties;
drop policy if exists "Owners and admins read property records" on public.properties;
create policy "Owners and admins read property records" on public.properties
  for select to authenticated using (
    owner_id = auth.uid() or public.is_admin()
  );

create or replace view public.public_discoverable_properties
with (security_invoker = false)
as
  select id, owner_id, property_name, description, property_type,
         jsonb_set(coalesce(location, '{}'::jsonb), '{mapLink}', '""'::jsonb, true) as location,
         gender_policy, room_arrangement, separate_floors, separate_rooms,
         shared_bedrooms_allowed, facilities, images, approval_status,
         rejection_reason, created_at, updated_at
  from public.properties
  where approval_status = 'approved';

grant select on public.public_discoverable_properties to anon, authenticated;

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
  if selected_booking.admin_approval_status <> 'approved'
    or selected_booking.commission_proof_status <> 'approved' then
    return '{}'::jsonb;
  end if;

  select * into selected_property
  from public.properties
  where id = selected_booking.property_id;
  if not found then raise exception 'Property not found.'; end if;

  return coalesce(selected_property.contact, '{}'::jsonb)
    || jsonb_build_object('locationLink', coalesce(selected_property.location->>'mapLink', ''));
end;
$$;

revoke all on function public.get_visible_owner_contact(uuid) from public, anon;
grant execute on function public.get_visible_owner_contact(uuid) to authenticated;

create or replace function public.notify_admin_featured_listing_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_room_name text;
  selected_property_id uuid;
begin
  select room_name, property_id
  into selected_room_name, selected_property_id
  from public.rooms
  where id = new.room_id;

  insert into public.notifications (recipient_id, title, message, type, property_id)
  select id,
    'Room promotion payment to review',
    'Payment proof for ' || coalesce(selected_room_name, 'a room') || ' is ready for review.',
    'featured_listing_payment',
    selected_property_id
  from public.profiles
  where role = 'admin' and account_status = 'active';

  return new;
end;
$$;

revoke all on function public.notify_admin_featured_listing_payment() from public, anon, authenticated;

drop trigger if exists notify_admin_on_featured_payment_proof_insert on public.featured_listing_payment_proofs;
create trigger notify_admin_on_featured_payment_proof_insert
  after insert on public.featured_listing_payment_proofs
  for each row execute function public.notify_admin_featured_listing_payment();

drop trigger if exists notify_admin_on_featured_payment_proof_update on public.featured_listing_payment_proofs;
create trigger notify_admin_on_featured_payment_proof_update
  after update of proof_path on public.featured_listing_payment_proofs
  for each row execute function public.notify_admin_featured_listing_payment();

insert into public.notifications (recipient_id, title, message, type, property_id)
select admin.id,
  'Room promotion payment to review',
  'Payment proof for ' || coalesce(room.room_name, 'a room') || ' is ready for review.',
  'featured_listing_payment',
  listing.property_id
from public.featured_listings listing
join public.rooms room on room.id = listing.room_id
cross join public.profiles admin
where listing.status = 'pending'
  and admin.role = 'admin'
  and admin.account_status = 'active'
  and not exists (
    select 1
    from public.notifications existing
    where existing.recipient_id = admin.id
      and existing.type = 'featured_listing_payment'
      and existing.property_id = listing.property_id
      and existing.message = 'Payment proof for ' || coalesce(room.room_name, 'a room') || ' is ready for review.'
  );

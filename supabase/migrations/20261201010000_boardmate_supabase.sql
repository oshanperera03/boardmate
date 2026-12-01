create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  phone_number text not null default '',
  role text not null check (role in ('student', 'owner', 'admin')),
  approval_status text not null check (approval_status in ('not_required', 'pending', 'approved', 'rejected')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  property_name text not null,
  description text not null default '',
  property_type text not null,
  location jsonb not null default '{}'::jsonb,
  gender_policy text not null,
  room_arrangement text not null,
  separate_floors boolean not null default false,
  separate_rooms boolean not null default false,
  shared_bedrooms_allowed boolean not null default false,
  facilities text[] not null default '{}',
  images text[] not null default '{}',
  contact jsonb not null default '{}'::jsonb,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references public.profiles (id),
  room_name text not null,
  room_type text not null,
  monthly_price numeric not null check (monthly_price >= 0),
  advance_payment numeric not null check (advance_payment >= 0),
  additional_charges numeric not null default 0 check (additional_charges >= 0),
  utilities_included boolean not null default false,
  maximum_occupants integer not null check (maximum_occupants > 0),
  current_occupants integer not null default 0 check (current_occupants >= 0),
  available_spaces integer not null,
  gender_policy text not null,
  sharing_arrangement text not null,
  facilities text[] not null default '{}',
  availability_status text not null check (availability_status in ('available', 'partially_available', 'occupied', 'temporarily_unavailable')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (current_occupants <= maximum_occupants),
  check (available_spaces = maximum_occupants - current_occupants)
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id),
  owner_id uuid not null references public.profiles (id),
  property_id uuid not null references public.properties (id),
  room_id uuid not null references public.rooms (id),
  student_name text not null default '',
  student_email text not null default '',
  student_phone text not null,
  number_of_occupants integer not null check (number_of_occupants > 0),
  move_in_date date not null,
  expected_duration text not null,
  student_message text not null default '',
  booking_status text not null default 'pending' check (booking_status in ('pending', 'accepted', 'rejected', 'cancelled', 'expired', 'completed')),
  rejection_reason text,
  payment_confirmed boolean not null default false,
  occupancy_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  message text not null,
  type text not null,
  booking_id uuid references public.bookings (id) on delete set null,
  property_id uuid references public.properties (id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  student_id uuid not null references public.profiles (id),
  student_name text not null,
  booking_id uuid not null references public.bookings (id),
  rating integer not null check (rating between 1 and 5),
  comment text not null check (char_length(comment) between 10 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, student_id)
);

create table if not exists public.featured_listings (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  property_id uuid not null references public.properties (id),
  owner_id uuid not null references public.profiles (id),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  payment_marked_at timestamptz,
  approved_at timestamptz,
  expires_at timestamptz,
  rejection_reason text
);

create index if not exists properties_owner_id_idx on public.properties (owner_id);
create index if not exists properties_approval_status_idx on public.properties (approval_status);
create index if not exists rooms_property_id_idx on public.rooms (property_id);
create index if not exists rooms_owner_id_idx on public.rooms (owner_id);
create index if not exists bookings_student_id_created_at_idx on public.bookings (student_id, created_at desc);
create index if not exists bookings_owner_id_created_at_idx on public.bookings (owner_id, created_at desc);
create index if not exists notifications_recipient_created_at_idx on public.notifications (recipient_id, created_at desc);
create index if not exists reviews_property_created_at_idx on public.reviews (property_id, created_at desc);
create index if not exists featured_listings_status_idx on public.featured_listings (status);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  selected_role text := new.raw_user_meta_data ->> 'role';
begin
  if selected_role is null or selected_role not in ('student', 'owner') then
    selected_role := 'student';
  end if;

  insert into public.profiles (id, full_name, email, phone_number, role, approval_status)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'fullName', ''), split_part(coalesce(new.email, ''), '@', 1), 'Boardmate user'),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'phoneNumber', ''),
    selected_role,
    case when selected_role = 'owner' then 'pending' else 'not_required' end
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and account_status = 'active');
$$;

create or replace function public.is_active_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner' and approval_status = 'approved' and account_status = 'active'
  );
$$;

create or replace function public.is_active_student()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'student' and account_status = 'active'
  );
$$;

create or replace function public.guard_profile_updates()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') or public.is_admin() then
    return new;
  end if;
  if new.id <> old.id or new.email <> old.email or new.role <> old.role
    or new.approval_status <> old.approval_status
    or new.account_status <> old.account_status
    or coalesce(new.rejection_reason, '') <> coalesce(old.rejection_reason, '')
    or new.created_at <> old.created_at then
    raise exception 'Only administrators can change account role or status.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_updates on public.profiles;
create trigger guard_profile_updates
  before update on public.profiles
  for each row execute procedure public.guard_profile_updates();

alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.rooms enable row level security;
alter table public.bookings enable row level security;
alter table public.notifications enable row level security;
alter table public.reviews enable row level security;
alter table public.featured_listings enable row level security;

drop policy if exists "Profiles visible to self or admins" on public.profiles;
create policy "Profiles visible to self or admins" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists "Users update own contact details" on public.profiles;
create policy "Users update own contact details" on public.profiles
  for update to authenticated using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "Approved properties are discoverable" on public.properties;
create policy "Approved properties are discoverable" on public.properties
  for select to anon, authenticated using (approval_status = 'approved' or owner_id = auth.uid() or public.is_admin());
drop policy if exists "Owners submit properties" on public.properties;
create policy "Owners submit properties" on public.properties
  for insert to authenticated with check (
    owner_id = auth.uid() and approval_status = 'pending'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner' and p.account_status = 'active')
  );
drop policy if exists "Owners update own properties" on public.properties;
create policy "Owners update own properties" on public.properties
  for update to authenticated using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and approval_status in ('pending', 'rejected'));

drop policy if exists "Available rooms and own rooms are visible" on public.rooms;
create policy "Available rooms and own rooms are visible" on public.rooms
  for select to anon, authenticated using (
    public.is_admin()
    or owner_id = auth.uid()
    or (is_active and available_spaces > 0 and availability_status in ('available', 'partially_available')
      and exists (select 1 from public.properties p where p.id = property_id and p.approval_status = 'approved'))
  );
drop policy if exists "Approved owners manage own rooms" on public.rooms;
create policy "Approved owners manage own rooms" on public.rooms
  for all to authenticated using (owner_id = auth.uid() and public.is_active_owner())
  with check (
    owner_id = auth.uid() and public.is_active_owner()
    and exists (select 1 from public.properties p where p.id = property_id and p.owner_id = auth.uid())
  );

drop policy if exists "Booking participants and admins can read" on public.bookings;
create policy "Booking participants and admins can read" on public.bookings
  for select to authenticated using (student_id = auth.uid() or owner_id = auth.uid() or public.is_admin());

drop policy if exists "Recipients read notifications" on public.notifications;
create policy "Recipients read notifications" on public.notifications
  for select to authenticated using (recipient_id = auth.uid() or public.is_admin());
drop policy if exists "Recipients update notifications" on public.notifications;
create policy "Recipients update notifications" on public.notifications
  for update to authenticated using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

drop policy if exists "Reviews are public" on public.reviews;
create policy "Reviews are public" on public.reviews
  for select to anon, authenticated using (true);
drop policy if exists "Active students manage eligible reviews" on public.reviews;
create policy "Active students manage eligible reviews" on public.reviews
  for all to authenticated using (student_id = auth.uid() and public.is_active_student())
  with check (
    student_id = auth.uid() and public.is_active_student()
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.student_id = auth.uid()
        and b.property_id = property_id and b.booking_status = 'completed'
    )
  );

drop policy if exists "Featured listings visible to owners and public active listings" on public.featured_listings;
create policy "Featured listings visible to owners and public active listings" on public.featured_listings
  for select to anon, authenticated using (
    owner_id = auth.uid() or public.is_admin()
    or (status = 'approved' and expires_at > now())
  );
drop policy if exists "Owners submit featured requests" on public.featured_listings;
create policy "Owners submit featured requests" on public.featured_listings
  for insert to authenticated with check (
    owner_id = auth.uid() and public.is_active_owner()
    and exists (
      select 1 from public.rooms r join public.properties p on p.id = r.property_id
      where r.id = room_id and r.owner_id = auth.uid() and r.is_active and r.available_spaces > 0
        and p.id = property_id and p.approval_status = 'approved'
    )
  );

create or replace function public.admin_review_owner(target_uid uuid, decision text, reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access is required.'; end if;
  if decision not in ('approve', 'reject') then raise exception 'Invalid owner review decision.'; end if;
  if decision = 'reject' and (nullif(trim(reason), '') is null or char_length(reason) > 1000) then
    raise exception 'A valid rejection reason is required.';
  end if;
  update public.profiles
  set approval_status = case when decision = 'approve' then 'approved' else 'rejected' end,
      rejection_reason = case when decision = 'approve' then null else trim(reason) end,
      updated_at = now()
  where id = target_uid and role = 'owner' and approval_status = 'pending';
  if not found then raise exception 'The owner request is no longer pending.'; end if;
end;
$$;

create or replace function public.complete_google_registration(requested_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if requested_role not in ('student', 'owner') then raise exception 'Invalid account role.'; end if;
  update public.profiles
  set role = requested_role,
      approval_status = case when requested_role = 'owner' then 'pending' else 'not_required' end,
      updated_at = now()
  where id = auth.uid()
    and role = 'student'
    and created_at > now() - interval '15 minutes';
  if not found then raise exception 'Google registration could not be completed for this account.'; end if;
end;
$$;

create or replace function public.admin_suspend_owner(target_uid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access is required.'; end if;
  update public.profiles set account_status = 'suspended', updated_at = now()
  where id = target_uid and role = 'owner';
  if not found then raise exception 'The owner account could not be found.'; end if;
end;
$$;

create or replace function public.admin_review_property(target_property_id uuid, decision text, reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access is required.'; end if;
  if decision not in ('approve', 'reject') then raise exception 'Invalid property review decision.'; end if;
  if decision = 'reject' and (nullif(trim(reason), '') is null or char_length(reason) > 1000) then
    raise exception 'A valid rejection reason is required.';
  end if;
  update public.properties
  set approval_status = case when decision = 'approve' then 'approved' else 'rejected' end,
      rejection_reason = case when decision = 'approve' then null else trim(reason) end,
      updated_at = now()
  where id = target_property_id and approval_status = 'pending';
  if not found then raise exception 'The property request is no longer pending.'; end if;
end;
$$;

create or replace function public.owner_mark_featured_paid(target_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_room public.rooms%rowtype;
  selected_listing public.featured_listings%rowtype;
begin
  if not public.is_active_owner() then raise exception 'An approved active owner account is required.'; end if;
  select * into selected_room from public.rooms where id = target_room_id and owner_id = auth.uid() for update;
  if not found then raise exception 'The selected room could not be found.'; end if;
  if not selected_room.is_active or selected_room.available_spaces < 1 then
    raise exception 'Only active rooms with available spaces can be promoted.';
  end if;
  if not exists (
    select 1 from public.properties p where p.id = selected_room.property_id
      and p.owner_id = auth.uid() and p.approval_status = 'approved'
  ) then raise exception 'Only rooms on your approved boarding properties can be promoted.'; end if;

  select * into selected_listing from public.featured_listings where room_id = target_room_id for update;
  if found and selected_listing.status = 'pending' then
    raise exception 'This room payment is already awaiting administrator review.';
  end if;
  if found and selected_listing.status = 'approved' and selected_listing.expires_at > now() then
    raise exception 'This room already has an active Pro listing.';
  end if;

  insert into public.featured_listings (room_id, property_id, owner_id, status, payment_marked_at, approved_at, expires_at, rejection_reason)
  values (target_room_id, selected_room.property_id, auth.uid(), 'pending', now(), null, null, null)
  on conflict (room_id) do update set
    status = 'pending', payment_marked_at = now(), approved_at = null, expires_at = null, rejection_reason = null;
end;
$$;

create or replace function public.admin_review_featured_listing(target_room_id uuid, decision text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access is required.'; end if;
  if decision not in ('approve', 'reject') then raise exception 'Invalid featured listing decision.'; end if;
  if decision = 'approve' and not exists (
    select 1
    from public.featured_listings f
    join public.rooms r on r.id = f.room_id
    join public.properties p on p.id = f.property_id
    where f.room_id = target_room_id and f.status = 'pending'
      and r.is_active and r.available_spaces > 0
      and p.approval_status = 'approved'
  ) then raise exception 'This room is no longer eligible for a featured listing.'; end if;
  update public.featured_listings
  set status = case when decision = 'approve' then 'approved' else 'rejected' end,
      approved_at = case when decision = 'approve' then now() else null end,
      expires_at = case when decision = 'approve' then now() + interval '30 days' else null end,
      rejection_reason = case when decision = 'approve' then null else 'Payment was not approved. Please check with the administrator before paying again.' end
  where room_id = target_room_id and status = 'pending';
  if not found then raise exception 'The featured listing request is no longer pending.'; end if;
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
  created_booking uuid;
begin
  if not public.is_active_student() then raise exception 'Only active student accounts can submit booking requests.'; end if;
  select * into student_profile from public.profiles where id = auth.uid();
  select * into selected_property from public.properties where id = target_property_id and approval_status = 'approved';
  if not found then raise exception 'This property is not approved.'; end if;
  if selected_property.owner_id = auth.uid() then raise exception 'You cannot book your own room.'; end if;
  if not exists (
    select 1 from public.profiles
    where id = selected_property.owner_id and role = 'owner'
      and approval_status = 'approved' and account_status = 'active'
  ) then raise exception 'The boarding owner is not approved and active.'; end if;
  select * into selected_room from public.rooms where id = target_room_id for update;
  if not found or not selected_room.is_active or selected_room.property_id <> target_property_id
    or selected_room.owner_id <> selected_property.owner_id then raise exception 'This room is not active on the selected property.'; end if;
  if selected_room.available_spaces < 1 or selected_room.availability_status in ('temporarily_unavailable', 'occupied')
    or occupants < 1 or occupants > selected_room.available_spaces then
    raise exception 'There are not enough available spaces in this room.';
  end if;
  if char_length(trim(student_phone)) < 7 or move_in_date is null or char_length(trim(expected_duration)) = 0 then
    raise exception 'Complete all required booking details.';
  end if;

  insert into public.bookings (
    student_id, owner_id, property_id, room_id, student_name, student_email,
    student_phone, number_of_occupants, move_in_date, expected_duration, student_message
  ) values (
    auth.uid(), selected_property.owner_id, target_property_id, target_room_id,
    student_profile.full_name, student_profile.email, trim(student_phone), occupants,
    move_in_date, trim(expected_duration), trim(coalesce(student_message, ''))
  ) returning id into created_booking;

  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values (selected_property.owner_id, 'New Booking Request',
    student_profile.full_name || ' requested ' || selected_room.room_name || '.',
    'booking_request', created_booking, target_property_id);
  return created_booking;
end;
$$;

create or replace function public.owner_accept_booking(target_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
  selected_room public.rooms%rowtype;
begin
  if not public.is_active_owner() then raise exception 'The owner account cannot manage bookings.'; end if;
  select * into selected_booking from public.bookings where id = target_booking_id and owner_id = auth.uid() for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.booking_status <> 'pending' then raise exception 'This booking is no longer pending.'; end if;
  select * into selected_room from public.rooms where id = selected_booking.room_id for update;
  if not found or selected_room.owner_id <> auth.uid() or selected_room.property_id <> selected_booking.property_id
    or not selected_room.is_active or selected_room.availability_status = 'temporarily_unavailable'
    or selected_booking.number_of_occupants > selected_room.available_spaces then
    raise exception 'The room is no longer available.';
  end if;
  update public.bookings set booking_status = 'accepted', rejection_reason = null, updated_at = now() where id = target_booking_id;
  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values (selected_booking.student_id, 'Booking Accepted', 'Your booking request has been accepted.',
    'booking_accepted', target_booking_id, selected_booking.property_id);
end;
$$;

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
  if not public.is_active_owner() then raise exception 'The owner account cannot manage bookings.'; end if;
  select * into selected_booking from public.bookings where id = target_booking_id and owner_id = auth.uid() for update;
  if not found or selected_booking.booking_status <> 'accepted' then raise exception 'Only accepted bookings can be confirmed.'; end if;
  if selected_booking.payment_confirmed then
    update public.bookings set booking_status = 'completed', updated_at = now() where id = target_booking_id;
    return;
  end if;
  if not exists (
    select 1 from public.properties
    where id = selected_booking.property_id and owner_id = auth.uid()
  ) then raise exception 'This property belongs to another owner.'; end if;
  select * into selected_room from public.rooms where id = selected_booking.room_id for update;
  if not found or selected_room.owner_id <> auth.uid() or not selected_room.is_active
    or selected_room.availability_status = 'temporarily_unavailable' then raise exception 'The room is no longer available.'; end if;
  if selected_booking.number_of_occupants > selected_room.available_spaces then
    raise exception 'The room no longer has enough available spaces.';
  end if;
  new_current := selected_room.current_occupants + selected_booking.number_of_occupants;
  update public.rooms set
    current_occupants = new_current,
    available_spaces = maximum_occupants - new_current,
    availability_status = case when maximum_occupants = new_current then 'occupied' when new_current = 0 then 'available' else 'partially_available' end,
    updated_at = now()
  where id = selected_room.id;
  update public.bookings set booking_status = 'completed', payment_confirmed = true,
    occupancy_confirmed_at = now(), updated_at = now() where id = target_booking_id;
end;
$$;

create or replace function public.owner_reject_booking(target_booking_id uuid, reason text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare selected_booking public.bookings%rowtype;
begin
  if not public.is_active_owner() then raise exception 'The owner account cannot manage bookings.'; end if;
  if char_length(coalesce(reason, '')) > 1000 then raise exception 'The rejection reason is too long.'; end if;
  select * into selected_booking from public.bookings where id = target_booking_id and owner_id = auth.uid() for update;
  if not found or selected_booking.booking_status <> 'pending' then raise exception 'This booking is no longer pending.'; end if;
  update public.bookings set booking_status = 'rejected', rejection_reason = nullif(trim(reason), ''), updated_at = now()
  where id = target_booking_id;
  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values (selected_booking.student_id, 'Booking Rejected',
    case when nullif(trim(reason), '') is null then 'Your booking request was rejected.' else 'Your booking was rejected: ' || trim(reason) end,
    'booking_rejected', target_booking_id, selected_booking.property_id);
end;
$$;

create or replace function public.owner_cancel_accepted_booking(target_booking_id uuid, reason text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare selected_booking public.bookings%rowtype;
begin
  if not public.is_active_owner() then raise exception 'The owner account cannot manage bookings.'; end if;
  if char_length(coalesce(reason, '')) > 1000 then raise exception 'The cancellation reason is too long.'; end if;
  select * into selected_booking from public.bookings where id = target_booking_id and owner_id = auth.uid() for update;
  if not found or selected_booking.booking_status <> 'accepted' or selected_booking.payment_confirmed then
    raise exception 'Only unpaid accepted bookings can be cancelled.';
  end if;
  update public.bookings set booking_status = 'cancelled', rejection_reason = nullif(trim(reason), ''), updated_at = now()
  where id = target_booking_id;
  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values (selected_booking.student_id, 'Booking Cancelled',
    case when nullif(trim(reason), '') is null then 'The owner cancelled your accepted booking.' else 'The owner cancelled your accepted booking: ' || trim(reason) end,
    'booking_cancelled', target_booking_id, selected_booking.property_id);
end;
$$;

create or replace function public.student_cancel_booking(target_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare selected_booking public.bookings%rowtype;
begin
  if not public.is_active_student() then raise exception 'An active student account is required.'; end if;
  select * into selected_booking from public.bookings where id = target_booking_id and student_id = auth.uid() for update;
  if not found or selected_booking.booking_status <> 'pending' then raise exception 'Only pending requests can be cancelled.'; end if;
  update public.bookings set booking_status = 'cancelled', updated_at = now() where id = target_booking_id;
  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values
    (selected_booking.owner_id, 'Booking Cancelled', 'A student cancelled a pending booking request.', 'booking_cancelled', target_booking_id, selected_booking.property_id),
    (selected_booking.student_id, 'Booking Cancelled', 'Your pending booking request was cancelled.', 'booking_cancelled', target_booking_id, selected_booking.property_id);
end;
$$;

create or replace function public.owner_expire_booking(target_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare selected_booking public.bookings%rowtype;
begin
  if not public.is_active_owner() then raise exception 'The owner account cannot manage bookings.'; end if;
  select * into selected_booking from public.bookings where id = target_booking_id and owner_id = auth.uid() for update;
  if not found or selected_booking.booking_status <> 'pending' then raise exception 'Only pending requests can expire.'; end if;
  update public.bookings set booking_status = 'expired', updated_at = now() where id = target_booking_id;
  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values (selected_booking.student_id, 'Booking Expired', 'Your booking request has expired.', 'booking_expired', target_booking_id, selected_booking.property_id);
end;
$$;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_active_owner() to authenticated;
grant execute on function public.is_active_student() to authenticated;
grant execute on function public.complete_google_registration(text) to authenticated;
grant execute on function public.admin_review_owner(uuid, text, text) to authenticated;
grant execute on function public.admin_suspend_owner(uuid) to authenticated;
grant execute on function public.admin_review_property(uuid, text, text) to authenticated;
grant execute on function public.owner_mark_featured_paid(uuid) to authenticated;
grant execute on function public.admin_review_featured_listing(uuid, text) to authenticated;
grant execute on function public.submit_booking(uuid, uuid, text, date, text, integer, text) to authenticated;
grant execute on function public.owner_accept_booking(uuid) to authenticated;
grant execute on function public.owner_confirm_booking(uuid) to authenticated;
grant execute on function public.owner_reject_booking(uuid, text) to authenticated;
grant execute on function public.owner_cancel_accepted_booking(uuid, text) to authenticated;
grant execute on function public.student_cancel_booking(uuid) to authenticated;
grant execute on function public.owner_expire_booking(uuid) to authenticated;

grant select on public.properties, public.rooms, public.reviews to anon, authenticated;
grant select on public.featured_listings to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.bookings, public.notifications to authenticated;
grant insert, update, delete on public.properties, public.rooms, public.reviews to authenticated;
grant insert, update, delete on public.featured_listings to authenticated;
grant update on public.notifications to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('property-images', 'property-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Property images are publicly readable" on storage.objects;
create policy "Property images are publicly readable" on storage.objects
  for select to anon, authenticated using (bucket_id = 'property-images');
drop policy if exists "Owners upload property images" on storage.objects;
create policy "Owners upload property images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_active_owner()
  );
drop policy if exists "Owners update property images" on storage.objects;
create policy "Owners update property images" on storage.objects
  for update to authenticated using (
    bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists "Owners delete property images" on storage.objects;
create policy "Owners delete property images" on storage.objects
  for delete to authenticated using (
    bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

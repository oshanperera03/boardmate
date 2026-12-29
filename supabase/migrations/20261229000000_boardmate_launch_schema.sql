-- ============================================================================
-- BoardMate Clean Launch Schema
-- Single simplified migration for production launch:
--   - Zero commission (direct student <-> owner bookings)
--   - BoardMate Pro (featured placement, direct WhatsApp/call, live analytics)
--   - Public browsing of approved properties & rooms (AdSense/SEO friendly)
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Core tables
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  phone_number text not null default '',
  role text not null check (role in ('student', 'owner', 'admin')),
  approval_status text not null default 'approved' check (approval_status in ('not_required', 'pending', 'approved', 'rejected')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  property_name text not null,
  description text not null default '',
  property_type text not null default 'boarding',
  gender_policy text not null default 'mixed' check (gender_policy in ('boys', 'girls', 'mixed')),
  facilities jsonb not null default '[]'::jsonb,
  images jsonb not null default '[]'::jsonb,
  location jsonb not null default '{}'::jsonb,
  approval_status text not null default 'approved' check (approval_status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  room_name text not null,
  room_type text not null default 'single',
  monthly_price numeric not null check (monthly_price >= 0),
  advance_payment numeric not null default 0 check (advance_payment >= 0),
  advance_months_required integer not null default 1 check (advance_months_required >= 1),
  gross_advance_rent numeric not null default 0 check (gross_advance_rent >= 0),
  additional_payment_conditions text not null default '',
  utilities_included boolean not null default false,
  maximum_occupants integer not null default 1 check (maximum_occupants >= 1),
  current_occupants integer not null default 0 check (current_occupants >= 0),
  available_spaces integer not null default 1 check (available_spaces >= 0),
  gender_policy text not null default 'mixed' check (gender_policy in ('boys', 'girls', 'mixed')),
  sharing_arrangement text not null default 'private',
  facilities jsonb not null default '[]'::jsonb,
  image_url text,
  availability_status text not null default 'available' check (availability_status in ('available', 'occupied', 'temporarily_unavailable')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  student_name text not null,
  student_email text not null,
  student_phone text not null,
  number_of_occupants integer not null default 1 check (number_of_occupants >= 1),
  move_in_date date not null,
  expected_duration text not null,
  student_message text not null default '',
  booking_status text not null default 'pending' check (booking_status in ('pending', 'accepted', 'rejected', 'cancelled', 'expired', 'completed')),
  rejection_reason text,
  payment_confirmed boolean not null default false,
  occupancy_confirmed_at timestamptz,
  monthly_rent_snapshot numeric not null default 0,
  advance_months_snapshot integer not null default 1,
  gross_advance_rent_snapshot numeric not null default 0,
  commission_percentage_snapshot numeric not null default 0,
  commission_amount_snapshot numeric not null default 0,
  net_owner_amount_snapshot numeric not null default 0,
  student_total_payment_snapshot numeric not null default 0,
  financial_acknowledged_at timestamptz,
  visit_status text not null default 'not_requested' check (visit_status in ('not_requested', 'requested', 'accepted', 'rescheduled', 'completed', 'student_absent', 'cancelled')),
  visit_requested_at timestamptz,
  visit_scheduled_at timestamptz,
  visit_owner_reason text,
  decision_started_at timestamptz,
  decision_expires_at timestamptz,
  decision_extended boolean not null default false,
  admin_approval_status text not null default 'approved',
  commission_proof_status text not null default 'approved',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'general',
  booking_id uuid references public.bookings (id) on delete set null,
  property_id uuid references public.properties (id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete set null,
  student_id uuid not null references public.profiles (id) on delete cascade,
  student_name text not null,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, student_id)
);

-- 2. BoardMate Pro tables
create table public.featured_properties (
  property_id uuid primary key references public.properties (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  payment_method text not null default 'bank_transfer' check (payment_method in ('bank_transfer', 'epay')),
  payment_order_id text,
  payment_marked_at timestamptz,
  starts_at timestamptz not null default now(),
  approved_at timestamptz,
  expires_at timestamptz,
  rejection_reason text
);

create table public.featured_property_payment_proofs (
  property_id uuid primary key references public.featured_properties (property_id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  proof_path text not null,
  created_at timestamptz not null default now()
);

create table public.featured_property_payments (
  order_id text primary key,
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  start_date date not null,
  amount numeric not null default 200,
  currency text not null default 'LKR',
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'cancelled', 'disputed')),
  gateway_payment_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.property_analytics_events (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  event_type text not null check (event_type in ('view', 'whatsapp_click', 'call_click')),
  created_at timestamptz not null default now()
);

-- 3. Indexes
create index properties_owner_id_idx on public.properties (owner_id);
create index rooms_property_id_idx on public.rooms (property_id);
create index rooms_owner_id_idx on public.rooms (owner_id);
create index bookings_student_id_idx on public.bookings (student_id, created_at desc);
create index bookings_owner_id_idx on public.bookings (owner_id, created_at desc);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index reviews_property_idx on public.reviews (property_id, created_at desc);
create index featured_properties_status_idx on public.featured_properties (status);
create index property_analytics_events_idx on public.property_analytics_events (property_id, created_at desc);

-- 4. Public discoverable properties view
create or replace view public.public_discoverable_properties as
select
  p.id,
  p.owner_id,
  p.property_name,
  p.description,
  p.property_type,
  p.gender_policy,
  p.facilities,
  p.images,
  p.location,
  p.approval_status,
  p.created_at,
  p.updated_at
from public.properties p
where p.approval_status = 'approved';

-- 5. Security helper functions
create or replace function public.is_admin()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and account_status = 'active'
  );
$$;

create or replace function public.is_active_owner()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner' and approval_status = 'approved' and account_status = 'active'
  );
$$;

create or replace function public.is_active_student()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'student' and account_status = 'active'
  );
$$;

create or replace function public.is_approved_property(target_property_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.properties
    where id = target_property_id and approval_status = 'approved'
  );
$$;

grant execute on function public.is_approved_property(uuid) to anon, authenticated;

-- 6. Auth trigger for new users
create or replace function public.create_profile_for_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'student');
  if requested_role not in ('student', 'owner') then
    requested_role := 'student';
  end if;

  insert into public.profiles (id, full_name, email, phone_number, role, approval_status, account_status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'phone_number', ''),
    requested_role,
    case when requested_role = 'owner' then 'approved' else 'not_required' end,
    'active'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

-- 7. Grants
grant select on public.public_discoverable_properties to anon, authenticated;
grant select on public.rooms to anon, authenticated;
grant select on public.featured_properties to anon, authenticated;
grant select on public.reviews to anon, authenticated;

-- 8. Row Level Security
alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.rooms enable row level security;
alter table public.bookings enable row level security;
alter table public.notifications enable row level security;
alter table public.reviews enable row level security;
alter table public.featured_properties enable row level security;
alter table public.featured_property_payment_proofs enable row level security;
alter table public.featured_property_payments enable row level security;
alter table public.property_analytics_events enable row level security;

-- Profiles policies
create policy "Users read own profile or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "Users update own profile" on public.profiles
  for update to authenticated using (id = auth.uid() or public.is_admin());

-- Properties policies
create policy "Owners and admins read properties" on public.properties
  for select to authenticated using (owner_id = auth.uid() or public.is_admin() or approval_status = 'approved');
create policy "Owners insert own properties" on public.properties
  for insert to authenticated with check (owner_id = auth.uid());
create policy "Owners update own properties or admin" on public.properties
  for update to authenticated using (owner_id = auth.uid() or public.is_admin());

-- Rooms policies (clean, anon-safe)
create policy "Public can view available rooms on approved properties" on public.rooms
  for select to anon, authenticated using (
    is_active = true
    and available_spaces > 0
    and availability_status = 'available'
    and public.is_approved_property(property_id)
  );
create policy "Owners and admins read own rooms" on public.rooms
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy "Owners manage own rooms" on public.rooms
  for all to authenticated using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

-- Bookings policies
create policy "Participants and admins read bookings" on public.bookings
  for select to authenticated using (student_id = auth.uid() or owner_id = auth.uid() or public.is_admin());

-- Notifications policies
create policy "Users read own notifications" on public.notifications
  for select to authenticated using (recipient_id = auth.uid());
create policy "Users update own notifications" on public.notifications
  for update to authenticated using (recipient_id = auth.uid());

-- Reviews policies
create policy "Public can view property reviews" on public.reviews
  for select to anon, authenticated using (true);
create policy "Students manage own reviews" on public.reviews
  for all to authenticated using (student_id = auth.uid()) with check (student_id = auth.uid());

-- Featured / Pro policies
create policy "Public can view active approved featured properties" on public.featured_properties
  for select to anon, authenticated using (
    status = 'approved' and starts_at <= now() and expires_at > now()
  );
create policy "Owners and admins read own featured properties" on public.featured_properties
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy "Owners and admins read pro payments" on public.featured_property_payments
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy "Owners read own analytics events" on public.property_analytics_events
  for select to authenticated using (
    exists (select 1 from public.properties p where p.id = property_analytics_events.property_id and p.owner_id = auth.uid())
  );

-- 9. Public platform stats RPC
create or replace function public.get_public_platform_stats()
returns table (
  registered_students bigint,
  approved_boardings bigint,
  students_housed bigint
) language sql security definer set search_path = public stable as $$
  select
    (select count(*) from public.profiles where role = 'student'),
    (select count(*) from public.properties where approval_status = 'approved'),
    (select count(*) from public.bookings where booking_status = 'completed');
$$;
grant execute on function public.get_public_platform_stats() to anon, authenticated;

-- 10. Booking RPCs (zero commission)
create or replace function public.submit_booking(
  target_property_id uuid,
  target_room_id uuid,
  student_phone text,
  move_in_date date,
  expected_duration text,
  occupants integer,
  student_message text,
  expected_initial_payment_due numeric default 0
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  sp public.profiles%rowtype;
  prop public.properties%rowtype;
  rm public.rooms%rowtype;
  gross numeric;
  new_id uuid;
begin
  if not public.is_active_student() then raise exception 'Only active student accounts can submit booking requests.'; end if;
  select * into sp from public.profiles where id = auth.uid();
  select * into prop from public.properties where id = target_property_id and approval_status = 'approved';
  if not found then raise exception 'This property is not approved.'; end if;
  select * into rm from public.rooms where id = target_room_id and property_id = target_property_id and is_active = true;
  if not found or rm.available_spaces < occupants then raise exception 'Not enough available spaces in this room.'; end if;

  gross := rm.monthly_price * rm.advance_months_required;
  insert into public.bookings (
    student_id, owner_id, property_id, room_id, student_name, student_email, student_phone,
    number_of_occupants, move_in_date, expected_duration, student_message,
    monthly_rent_snapshot, advance_months_snapshot, gross_advance_rent_snapshot,
    net_owner_amount_snapshot, student_total_payment_snapshot
  ) values (
    auth.uid(), prop.owner_id, target_property_id, target_room_id, sp.full_name, sp.email, trim(student_phone),
    occupants, move_in_date, trim(expected_duration), trim(coalesce(student_message, '')),
    rm.monthly_price, rm.advance_months_required, gross, gross, gross
  ) returning id into new_id;

  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values (prop.owner_id, 'New booking request', sp.full_name || ' requested ' || rm.room_name || ' at ' || prop.property_name || '.', 'booking_request', new_id, target_property_id);

  return new_id;
end;
$$;
grant execute on function public.submit_booking(uuid, uuid, text, date, text, integer, text, numeric) to authenticated;

create or replace function public.request_visit(target_booking_id uuid, requested_visit_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.bookings
  set visit_status = 'requested', visit_requested_at = now(), visit_scheduled_at = requested_visit_at, updated_at = now()
  where id = target_booking_id and student_id = auth.uid();
end;
$$;
grant execute on function public.request_visit(uuid, timestamptz) to authenticated;

create or replace function public.owner_accept_visit(target_booking_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype;
begin
  update public.bookings
  set visit_status = 'accepted', updated_at = now()
  where id = target_booking_id and owner_id = auth.uid()
  returning * into b;
  if found then
    insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
    values (b.student_id, 'Visit date accepted', 'The owner accepted your visit date.', 'visit_accepted', b.id, b.property_id);
  end if;
end;
$$;
grant execute on function public.owner_accept_visit(uuid) to authenticated;

create or replace function public.owner_reschedule_visit(target_booking_id uuid, proposed_visit_at timestamptz, reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings%rowtype;
begin
  update public.bookings
  set visit_status = 'rescheduled', visit_scheduled_at = proposed_visit_at, visit_owner_reason = nullif(trim(reason), ''), updated_at = now()
  where id = target_booking_id and owner_id = auth.uid()
  returning * into b;
  if found then
    insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
    values (b.student_id, 'Visit date updated', 'The owner suggested a new visit date.', 'visit_rescheduled', b.id, b.property_id);
  end if;
end;
$$;
grant execute on function public.owner_reschedule_visit(uuid, timestamptz, text) to authenticated;

create or replace function public.owner_reject_booking(target_booking_id uuid, reason text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.bookings
  set booking_status = 'rejected', rejection_reason = nullif(trim(reason), ''), updated_at = now()
  where id = target_booking_id and owner_id = auth.uid();
end;
$$;
grant execute on function public.owner_reject_booking(uuid, text) to authenticated;

create or replace function public.student_cancel_booking(target_booking_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.bookings
  set booking_status = 'cancelled', updated_at = now()
  where id = target_booking_id and student_id = auth.uid();
end;
$$;
grant execute on function public.student_cancel_booking(uuid) to authenticated;

create or replace function public.get_visible_owner_contact(target_booking_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pr public.profiles%rowtype;
begin
  select p.* into pr
  from public.bookings b
  join public.profiles p on p.id = b.owner_id
  where b.id = target_booking_id and b.student_id = auth.uid();
  if not found then return '{}'::jsonb; end if;
  return jsonb_build_object('name', pr.full_name, 'phone', nullif(pr.phone_number, ''), 'whatsapp', nullif(pr.phone_number, ''), 'email', pr.email);
end;
$$;
grant execute on function public.get_visible_owner_contact(uuid) to authenticated;

-- 11. BoardMate Pro RPCs
create or replace function public.get_pro_property_owner_contact(target_property_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pr public.profiles%rowtype;
begin
  if auth.uid() is null then return null; end if;
  if not exists (
    select 1 from public.featured_properties fp
    join public.properties p on p.id = fp.property_id
    where fp.property_id = target_property_id and fp.status = 'approved'
      and fp.starts_at <= now() and fp.expires_at > now() and p.approval_status = 'approved'
  ) then return null; end if;
  select prof.* into pr from public.properties p join public.profiles prof on prof.id = p.owner_id where p.id = target_property_id;
  if not found then return null; end if;
  return jsonb_build_object('name', pr.full_name, 'phone', nullif(pr.phone_number, ''), 'whatsapp', nullif(pr.phone_number, ''), 'email', pr.email);
end;
$$;
grant execute on function public.get_pro_property_owner_contact(uuid) to authenticated;

create or replace function public.record_property_analytics_event(target_property_id uuid, target_event_type text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or target_event_type not in ('view', 'whatsapp_click', 'call_click') then return; end if;
  if not public.is_approved_property(target_property_id) then return; end if;
  insert into public.property_analytics_events (property_id, event_type) values (target_property_id, target_event_type);
end;
$$;
grant execute on function public.record_property_analytics_event(uuid, text) to authenticated;

create or replace function public.get_owner_pro_analytics()
returns table (
  property_id uuid,
  views_7d bigint,
  views_30d bigint,
  contact_clicks_7d bigint,
  contact_clicks_30d bigint,
  bookings_30d bigint
) language sql security definer set search_path = public as $$
  select
    p.id as property_id,
    count(e.id) filter (where e.event_type = 'view' and e.created_at >= now() - interval '7 days'),
    count(e.id) filter (where e.event_type = 'view' and e.created_at >= now() - interval '30 days'),
    count(e.id) filter (where e.event_type in ('whatsapp_click', 'call_click') and e.created_at >= now() - interval '7 days'),
    count(e.id) filter (where e.event_type in ('whatsapp_click', 'call_click') and e.created_at >= now() - interval '30 days'),
    (select count(*) from public.bookings b where b.property_id = p.id and b.created_at >= now() - interval '30 days')
  from public.properties p
  join public.featured_properties fp on fp.property_id = p.id and fp.status = 'approved' and fp.starts_at <= now() and fp.expires_at > now()
  left join public.property_analytics_events e on e.property_id = p.id and e.created_at >= now() - interval '30 days'
  where p.owner_id = auth.uid()
  group by p.id;
$$;
grant execute on function public.get_owner_pro_analytics() to authenticated;

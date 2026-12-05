alter table public.rooms
  add column if not exists advance_months_required integer not null default 1
  check (advance_months_required >= 1),
  add column if not exists gross_advance_rent numeric not null default 0 check (gross_advance_rent >= 0),
  add column if not exists additional_payment_conditions text not null default '',
  add column if not exists commission_agreement_version text,
  add column if not exists commission_agreement_accepted_at timestamptz;

update public.rooms
set advance_months_required = 1,
    gross_advance_rent = monthly_price
where commission_agreement_version is null;

alter table public.bookings
  add column if not exists monthly_rent_snapshot numeric,
  add column if not exists advance_months_snapshot integer,
  add column if not exists gross_advance_rent_snapshot numeric,
  add column if not exists commission_percentage_snapshot numeric,
  add column if not exists commission_amount_snapshot numeric,
  add column if not exists net_owner_amount_snapshot numeric,
  add column if not exists additional_charges_snapshot numeric,
  add column if not exists student_total_payment_snapshot numeric,
  add column if not exists financial_snapshot_version text,
  add column if not exists financial_acknowledged_at timestamptz,
  add column if not exists visit_status text not null default 'not_requested'
    check (visit_status in ('not_requested', 'requested', 'accepted', 'rescheduled', 'completed', 'owner_absent', 'cancelled')),
  add column if not exists visit_requested_at timestamptz,
  add column if not exists visit_scheduled_at timestamptz,
  add column if not exists visit_owner_reason text,
  add column if not exists decision_started_at timestamptz,
  add column if not exists decision_expires_at timestamptz,
  add column if not exists decision_extended boolean not null default false,
  add column if not exists student_payment_status text not null default 'not_required'
    check (student_payment_status in ('not_required', 'pending', 'verified', 'failed', 'refunded')),
  add column if not exists refund_status text not null default 'none'
    check (refund_status in ('none', 'requested', 'pending', 'processed', 'rejected'));

create table if not exists public.platform_settings (
  key text primary key,
  numeric_value numeric,
  text_value text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

insert into public.platform_settings (key, numeric_value, text_value)
values
  ('commission_percentage', 10, '10 percent of one month rent'),
  ('decision_period_hours', 24, 'Student decision period'),
  ('decision_extension_limit', 1, 'Additional 24-hour extensions')
on conflict (key) do nothing;

create table if not exists public.commission_settlements (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete restrict,
  owner_id uuid not null references public.profiles (id),
  gross_advance_rent numeric not null check (gross_advance_rent >= 0),
  commission_amount numeric not null check (commission_amount >= 0),
  net_owner_amount numeric not null check (net_owner_amount >= 0),
  settlement_method text not null check (settlement_method in ('split_payment', 'direct_owner_payment')),
  commission_status text not null default 'pending'
    check (commission_status in ('pending', 'verified', 'disputed', 'refunded')),
  payment_reference text,
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  student_id uuid not null references public.profiles (id),
  gateway text not null,
  gateway_reference text not null,
  amount numeric not null check (amount >= 0),
  status text not null check (status in ('pending', 'successful', 'failed', 'refunded')),
  raw_notification_hash text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gateway, gateway_reference)
);

create table if not exists public.booking_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id),
  source_booking_id uuid references public.bookings (id) on delete restrict,
  applied_booking_id uuid references public.bookings (id) on delete restrict,
  entry_type text not null check (entry_type in ('credit', 'debit', 'refund')),
  amount numeric not null check (amount >= 0),
  balance_after numeric not null check (balance_after >= 0),
  reference text,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_audit_log (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id) on delete restrict,
  actor_id uuid references public.profiles (id),
  action text not null,
  before_value jsonb,
  after_value jsonb,
  created_at timestamptz not null default now()
);

create index if not exists commission_settlements_owner_status_idx
  on public.commission_settlements (owner_id, commission_status);
create index if not exists payment_transactions_booking_idx
  on public.payment_transactions (booking_id);
create index if not exists booking_credit_ledger_student_created_idx
  on public.booking_credit_ledger (student_id, created_at desc);

alter table public.platform_settings enable row level security;
alter table public.commission_settlements enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.booking_credit_ledger enable row level security;
alter table public.financial_audit_log enable row level security;

drop policy if exists "Platform settings readable" on public.platform_settings;
create policy "Platform settings readable" on public.platform_settings
  for select to authenticated using (true);

drop policy if exists "Commission participants read settlements" on public.commission_settlements;
create policy "Commission participants read settlements" on public.commission_settlements
  for select to authenticated using (
    owner_id = auth.uid() or public.is_admin()
    or exists (select 1 from public.bookings b where b.id = booking_id and b.student_id = auth.uid())
  );

drop policy if exists "Student payment records" on public.payment_transactions;
create policy "Student payment records" on public.payment_transactions
  for select to authenticated using (
    student_id = auth.uid() or public.is_admin()
    or exists (select 1 from public.bookings b where b.id = booking_id and b.owner_id = auth.uid())
  );

drop policy if exists "Credit ledger visible to owner" on public.booking_credit_ledger;
create policy "Credit ledger visible to owner" on public.booking_credit_ledger
  for select to authenticated using (student_id = auth.uid() or public.is_admin());

drop policy if exists "Financial audit admin only" on public.financial_audit_log;
create policy "Financial audit admin only" on public.financial_audit_log
  for select to authenticated using (public.is_admin());

create or replace function public.guard_financial_snapshots()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') or public.is_admin() then
    return new;
  end if;
  if new.monthly_rent_snapshot is distinct from old.monthly_rent_snapshot
    or new.advance_months_snapshot is distinct from old.advance_months_snapshot
    or new.gross_advance_rent_snapshot is distinct from old.gross_advance_rent_snapshot
    or new.commission_percentage_snapshot is distinct from old.commission_percentage_snapshot
    or new.commission_amount_snapshot is distinct from old.commission_amount_snapshot
    or new.net_owner_amount_snapshot is distinct from old.net_owner_amount_snapshot
    or new.additional_charges_snapshot is distinct from old.additional_charges_snapshot
    or new.student_total_payment_snapshot is distinct from old.student_total_payment_snapshot
    or new.financial_snapshot_version is distinct from old.financial_snapshot_version
    or new.financial_acknowledged_at is distinct from old.financial_acknowledged_at then
    raise exception 'Financial snapshots are immutable.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_financial_snapshots on public.bookings;
create trigger guard_financial_snapshots
  before update on public.bookings
  for each row execute procedure public.guard_financial_snapshots();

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
  commission_percentage numeric;
  gross_amount numeric;
  commission_amount numeric;
  net_amount numeric;
  student_total numeric;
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
  if selected_room.commission_agreement_version is null or selected_room.commission_agreement_accepted_at is null then
    raise exception 'The owner must accept the commission agreement before this room can be booked.';
  end if;

  select coalesce(numeric_value, 10) into commission_percentage
  from public.platform_settings where key = 'commission_percentage';

  gross_amount := selected_room.monthly_price * selected_room.advance_months_required;
  commission_amount := selected_room.monthly_price * (commission_percentage / 100);
  net_amount := gross_amount - commission_amount;
  student_total := gross_amount;

  insert into public.bookings (
    student_id, owner_id, property_id, room_id, student_name, student_email,
    student_phone, number_of_occupants, move_in_date, expected_duration, student_message,
    monthly_rent_snapshot, advance_months_snapshot, gross_advance_rent_snapshot,
    commission_percentage_snapshot, commission_amount_snapshot, net_owner_amount_snapshot,
    additional_charges_snapshot, student_total_payment_snapshot,
    financial_snapshot_version
  ) values (
    auth.uid(), selected_property.owner_id, target_property_id, target_room_id,
    student_profile.full_name, student_profile.email, trim(student_phone), occupants,
    move_in_date, trim(expected_duration), trim(coalesce(student_message, '')),
    selected_room.monthly_price, selected_room.advance_months_required, gross_amount,
    commission_percentage, commission_amount, net_amount,
    0, student_total,
    'finance-v1'
  ) returning id into created_booking;

  insert into public.commission_settlements (
    booking_id, owner_id, gross_advance_rent, commission_amount, net_owner_amount,
    settlement_method, commission_status
  ) values (
    created_booking, selected_property.owner_id, gross_amount, commission_amount, net_amount,
    'direct_owner_payment', 'pending'
  );

  insert into public.financial_audit_log (booking_id, actor_id, action, after_value)
  values (
    created_booking, auth.uid(), 'financial_snapshot_created',
    jsonb_build_object(
      'monthly_rent', selected_room.monthly_price,
      'advance_months', selected_room.advance_months_required,
      'gross_advance_rent', gross_amount,
      'commission_percentage', commission_percentage,
      'commission_amount', commission_amount,
      'net_owner_amount', net_amount,
      'student_total_payment', student_total
    )
  );

  insert into public.notifications (recipient_id, title, message, type, booking_id, property_id)
  values (selected_property.owner_id, 'New Booking Request',
    student_profile.full_name || ' requested ' || selected_room.room_name || '.',
    'booking_request', created_booking, target_property_id);
  return created_booking;
end;
$$;

grant execute on function public.submit_booking(uuid, uuid, text, date, text, integer, text) to authenticated;

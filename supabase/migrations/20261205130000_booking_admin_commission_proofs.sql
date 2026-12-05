alter table public.bookings
  add column if not exists admin_approval_status text not null default 'not_required'
    check (admin_approval_status in ('not_required', 'pending', 'approved', 'rejected')),
  add column if not exists commission_proof_status text not null default 'not_submitted'
    check (commission_proof_status in ('not_submitted', 'pending', 'approved', 'rejected'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'booking-commission-proofs',
  'booking-commission-proofs',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Students upload booking commission proofs" on storage.objects;
create policy "Students upload booking commission proofs" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'booking-commission-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_active_student()
  );

drop policy if exists "Booking proof participants view proofs" on storage.objects;
create policy "Booking proof participants view proofs" on storage.objects
  for select to authenticated using (
    bucket_id = 'booking-commission-proofs'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists "Students delete own unreviewed booking proofs" on storage.objects;
create policy "Students delete own unreviewed booking proofs" on storage.objects
  for delete to authenticated using (
    bucket_id = 'booking-commission-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create table if not exists public.booking_commission_proofs (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  proof_path text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.booking_commission_proofs enable row level security;

drop policy if exists "Booking proof records visible to participants" on public.booking_commission_proofs;
create policy "Booking proof records visible to participants" on public.booking_commission_proofs
  for select to authenticated using (
    student_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.owner_id = auth.uid()
    )
  );

revoke all on public.booking_commission_proofs from public, anon;
grant select on public.booking_commission_proofs to authenticated;

drop policy if exists "Booking participants and admins can read" on public.bookings;
create policy "Booking participants and admins can read" on public.bookings
  for select to authenticated using (
    student_id = auth.uid()
    or public.is_admin()
    or (owner_id = auth.uid() and admin_approval_status = 'approved')
  );

create or replace function public.attach_booking_commission_proof(
  target_booking_id uuid,
  target_proof_path text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
begin
  if not public.is_active_student() then
    raise exception 'An active student account is required.';
  end if;
  if target_proof_path is null
    or (storage.foldername(target_proof_path))[1] <> auth.uid()::text then
    raise exception 'Upload a valid payment screenshot.';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'booking-commission-proofs' and name = target_proof_path
  ) then
    raise exception 'The payment screenshot could not be found.';
  end if;

  select * into selected_booking
  from public.bookings
  where id = target_booking_id and student_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.admin_approval_status = 'approved' then
    raise exception 'This booking has already been approved.';
  end if;

  insert into public.booking_commission_proofs (
    booking_id, student_id, proof_path, status
  ) values (
    target_booking_id, auth.uid(), target_proof_path, 'pending'
  )
  on conflict (booking_id) do update set
    proof_path = excluded.proof_path,
    status = 'pending',
    rejection_reason = null,
    reviewed_by = null,
    reviewed_at = null,
    updated_at = now();

  update public.bookings set
    admin_approval_status = 'pending',
    commission_proof_status = 'pending',
    updated_at = now()
  where id = target_booking_id;

  insert into public.notifications (
    recipient_id, title, message, type, booking_id, property_id
  )
  select
    admin.id,
    'Commission Payment Proof',
    'A student submitted a commission payment proof for booking review.',
    'booking_commission_proof',
    target_booking_id,
    selected_booking.property_id
  from public.profiles admin
  where admin.role = 'admin' and admin.account_status = 'active';
end;
$$;

create or replace function public.admin_review_booking_commission(
  target_booking_id uuid,
  decision text,
  reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_booking public.bookings%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.';
  end if;
  if decision not in ('approve', 'reject') then
    raise exception 'Invalid booking approval decision.';
  end if;
  if decision = 'reject' and char_length(coalesce(trim(reason), '')) = 0 then
    raise exception 'A rejection reason is required.';
  end if;

  select * into selected_booking
  from public.bookings
  where id = target_booking_id
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.admin_approval_status <> 'pending' then
    raise exception 'This booking is not awaiting approval.';
  end if;

  update public.booking_commission_proofs set
    status = case when decision = 'approve' then 'approved' else 'rejected' end,
    rejection_reason = case when decision = 'reject' then trim(reason) else null end,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    updated_at = now()
  where booking_id = target_booking_id;

  update public.bookings set
    admin_approval_status = case when decision = 'approve' then 'approved' else 'rejected' end,
    commission_proof_status = case when decision = 'approve' then 'approved' else 'rejected' end,
    booking_status = case when decision = 'reject' then 'rejected' else booking_status end,
    rejection_reason = case when decision = 'reject' then trim(reason) else rejection_reason end,
    updated_at = now()
  where id = target_booking_id;

  insert into public.notifications (
    recipient_id, title, message, type, booking_id, property_id
  ) values (
    case when decision = 'approve' then selected_booking.owner_id else selected_booking.student_id end,
    case when decision = 'approve' then 'Booking Approved' else 'Booking Proof Rejected' end,
    case
      when decision = 'approve' then 'The commission payment proof was approved. This booking is now available to the owner.'
      else 'The commission payment proof was rejected: ' || trim(reason)
    end,
    case when decision = 'approve' then 'booking_admin_approved' else 'booking_commission_rejected' end,
    target_booking_id,
    selected_booking.property_id
  );

  if decision = 'approve' then
    insert into public.notifications (
      recipient_id, title, message, type, booking_id, property_id
    ) values (
      selected_booking.student_id,
      'Booking Approved',
      'Your commission payment proof was approved. You can continue with the booking.',
      'booking_admin_approved',
      target_booking_id,
      selected_booking.property_id
    );
  end if;
end;
$$;

revoke all on function public.attach_booking_commission_proof(uuid, text) from public, anon;
revoke all on function public.admin_review_booking_commission(uuid, text, text) from public, anon;
grant execute on function public.attach_booking_commission_proof(uuid, text) to authenticated;
grant execute on function public.admin_review_booking_commission(uuid, text, text) to authenticated;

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
  if not public.is_active_owner() then
    raise exception 'The owner account cannot manage bookings.';
  end if;
  select * into selected_booking
  from public.bookings
  where id = target_booking_id and owner_id = auth.uid()
  for update;
  if not found then raise exception 'Booking not found.'; end if;
  if selected_booking.admin_approval_status <> 'approved' then
    raise exception 'This booking is awaiting administrator approval.';
  end if;
  if selected_booking.booking_status <> 'pending' then
    raise exception 'This booking is no longer pending.';
  end if;
  select * into selected_room
  from public.rooms
  where id = selected_booking.room_id
  for update;
  if not found or selected_room.owner_id <> auth.uid()
    or selected_room.property_id <> selected_booking.property_id
    or not selected_room.is_active
    or selected_room.availability_status = 'temporarily_unavailable'
    or selected_booking.number_of_occupants > selected_room.available_spaces then
    raise exception 'The room is no longer available.';
  end if;
  update public.bookings set
    booking_status = 'accepted',
    rejection_reason = null,
    updated_at = now()
  where id = target_booking_id;
  insert into public.notifications (
    recipient_id, title, message, type, booking_id, property_id
  ) values (
    selected_booking.student_id,
    'Booking Accepted',
    'Your booking request has been accepted.',
    'booking_accepted',
    target_booking_id,
    selected_booking.property_id
  );
end;
$$;

revoke all on function public.owner_accept_booking(uuid) from public, anon;
grant execute on function public.owner_accept_booking(uuid) to authenticated;

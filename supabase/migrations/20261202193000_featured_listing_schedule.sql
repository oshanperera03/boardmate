alter table public.featured_listings
  add column if not exists starts_at timestamptz;

update public.featured_listings
set starts_at = coalesce(approved_at, payment_marked_at, now())
where starts_at is null;

alter table public.featured_listings
  alter column starts_at set not null;

drop policy if exists "Featured listings visible to owners and public active listings" on public.featured_listings;
create policy "Featured listings visible to owners and public active listings" on public.featured_listings
  for select to anon, authenticated using (
    owner_id = auth.uid() or public.is_admin()
    or (status = 'approved' and starts_at <= now() and expires_at > now())
  );

drop function if exists public.owner_mark_featured_paid(uuid, text);
create function public.owner_mark_featured_paid(
  target_room_id uuid,
  target_payment_proof_path text,
  target_start_date date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_room public.rooms%rowtype;
  selected_listing public.featured_listings%rowtype;
  requested_starts_at timestamptz;
begin
  if not public.is_active_owner() then raise exception 'An approved active owner account is required.'; end if;
  if target_start_date is null or target_start_date < (now() at time zone 'Asia/Colombo')::date then
    raise exception 'Choose today or a future date for the promotion start.';
  end if;
  if target_payment_proof_path is null
    or (storage.foldername(target_payment_proof_path))[1] <> auth.uid()::text then
    raise exception 'Upload your payment screenshot before submitting the promotion request.';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'featured-payment-proofs' and name = target_payment_proof_path
  ) then raise exception 'The payment screenshot could not be found. Upload it again and retry.'; end if;

  requested_starts_at := target_start_date::timestamp at time zone 'Asia/Colombo';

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
    raise exception 'This room already has an active or scheduled Pro listing.';
  end if;

  insert into public.featured_listings (room_id, property_id, owner_id, status, payment_marked_at, approved_at, starts_at, expires_at, rejection_reason)
  values (target_room_id, selected_room.property_id, auth.uid(), 'pending', now(), null, requested_starts_at, null, null)
  on conflict (room_id) do update set
    status = 'pending', payment_marked_at = now(), approved_at = null,
    starts_at = excluded.starts_at, expires_at = null, rejection_reason = null;

  insert into public.featured_listing_payment_proofs (room_id, owner_id, proof_path, created_at)
  values (target_room_id, auth.uid(), target_payment_proof_path, now())
  on conflict (room_id) do update set
    owner_id = excluded.owner_id, proof_path = excluded.proof_path, created_at = excluded.created_at;
end;
$$;

revoke all on function public.owner_mark_featured_paid(uuid, text, date) from public, anon;
grant execute on function public.owner_mark_featured_paid(uuid, text, date) to authenticated;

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
      starts_at = case when decision = 'approve' then greatest(starts_at, now()) else starts_at end,
      expires_at = case when decision = 'approve' then greatest(starts_at, now()) + interval '7 days' else null end,
      rejection_reason = case when decision = 'approve' then null else 'Payment was not approved. Please check with the administrator before paying again.' end
  where room_id = target_room_id and status = 'pending';
  if not found then raise exception 'The featured listing request is no longer pending.'; end if;
end;
$$;

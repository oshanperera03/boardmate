insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'featured-payment-proofs',
  'featured-payment-proofs',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Owners upload own featured payment proofs" on storage.objects;
create policy "Owners upload own featured payment proofs" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'featured-payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_active_owner()
  );

drop policy if exists "Owners and admins view featured payment proofs" on storage.objects;
create policy "Owners and admins view featured payment proofs" on storage.objects
  for select to authenticated using (
    bucket_id = 'featured-payment-proofs'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

drop policy if exists "Owners delete own featured payment proofs" on storage.objects;
create policy "Owners delete own featured payment proofs" on storage.objects
  for delete to authenticated using (
    bucket_id = 'featured-payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create table if not exists public.featured_listing_payment_proofs (
  room_id uuid primary key references public.featured_listings (room_id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  proof_path text not null,
  created_at timestamptz not null default now()
);

alter table public.featured_listing_payment_proofs enable row level security;

drop policy if exists "Owners and admins view their featured payment proofs" on public.featured_listing_payment_proofs;
create policy "Owners and admins view their featured payment proofs" on public.featured_listing_payment_proofs
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());

revoke all on public.featured_listing_payment_proofs from public, anon;
grant select on public.featured_listing_payment_proofs to authenticated;

drop policy if exists "Owners submit featured requests" on public.featured_listings;

drop function if exists public.owner_mark_featured_paid(uuid);
create function public.owner_mark_featured_paid(target_room_id uuid, target_payment_proof_path text)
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
  if target_payment_proof_path is null
    or (storage.foldername(target_payment_proof_path))[1] <> auth.uid()::text then
    raise exception 'Upload your payment screenshot before submitting the promotion request.';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'featured-payment-proofs' and name = target_payment_proof_path
  ) then raise exception 'The payment screenshot could not be found. Upload it again and retry.'; end if;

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

  insert into public.featured_listing_payment_proofs (room_id, owner_id, proof_path, created_at)
  values (target_room_id, auth.uid(), target_payment_proof_path, now())
  on conflict (room_id) do update set
    owner_id = excluded.owner_id, proof_path = excluded.proof_path, created_at = excluded.created_at;
end;
$$;

revoke all on function public.owner_mark_featured_paid(uuid, text) from public, anon;
grant execute on function public.owner_mark_featured_paid(uuid, text) to authenticated;

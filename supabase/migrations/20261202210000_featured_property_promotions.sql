create table if not exists public.featured_properties (
  property_id uuid primary key references public.properties (id) on delete cascade,
  owner_id uuid not null references public.profiles (id),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  payment_marked_at timestamptz,
  starts_at timestamptz not null,
  approved_at timestamptz,
  expires_at timestamptz,
  rejection_reason text
);

create index if not exists featured_properties_status_idx on public.featured_properties (status);

alter table public.featured_properties enable row level security;

drop policy if exists "Featured properties visible to owners and active public promotions" on public.featured_properties;
create policy "Featured properties visible to owners and active public promotions" on public.featured_properties
  for select to anon, authenticated using (
    owner_id = auth.uid() or public.is_admin()
    or (status = 'approved' and starts_at <= now() and expires_at > now())
  );

grant select on public.featured_properties to anon, authenticated;

create table if not exists public.featured_property_payment_proofs (
  property_id uuid primary key references public.featured_properties (property_id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  proof_path text not null,
  created_at timestamptz not null default now()
);

alter table public.featured_property_payment_proofs enable row level security;

drop policy if exists "Owners and admins view property promotion proofs" on public.featured_property_payment_proofs;
create policy "Owners and admins view property promotion proofs" on public.featured_property_payment_proofs
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());

revoke all on public.featured_property_payment_proofs from public, anon;
grant select on public.featured_property_payment_proofs to authenticated;

create or replace function public.owner_mark_featured_property_paid(
  target_property_id uuid,
  target_payment_proof_path text,
  target_start_date date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_property public.properties%rowtype;
  selected_promotion public.featured_properties%rowtype;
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

  select * into selected_property
  from public.properties
  where id = target_property_id and owner_id = auth.uid()
  for update;
  if not found then raise exception 'The selected property could not be found.'; end if;
  if selected_property.approval_status <> 'approved' then
    raise exception 'Only approved properties can be promoted.';
  end if;
  if not exists (
    select 1 from public.rooms r
    where r.property_id = target_property_id and r.owner_id = auth.uid()
      and r.is_active and r.available_spaces > 0
      and r.availability_status in ('available', 'partially_available')
  ) then raise exception 'The property needs an active room with available spaces before it can be promoted.'; end if;
  if exists (
    select 1 from public.featured_listings legacy_promotion
    where legacy_promotion.property_id = target_property_id
      and (
        legacy_promotion.status = 'pending'
        or (legacy_promotion.status = 'approved' and legacy_promotion.expires_at > now())
      )
  ) then raise exception 'This property already has a pending or active legacy room promotion.'; end if;

  select * into selected_promotion
  from public.featured_properties
  where property_id = target_property_id
  for update;
  if found and selected_promotion.status = 'pending' then
    raise exception 'This property promotion is already awaiting administrator review.';
  end if;
  if found and selected_promotion.status = 'approved' and selected_promotion.expires_at > now() then
    raise exception 'This property already has an active or scheduled promotion.';
  end if;

  insert into public.featured_properties (
    property_id, owner_id, status, payment_marked_at, starts_at, approved_at, expires_at, rejection_reason
  )
  values (
    target_property_id, auth.uid(), 'pending', now(), requested_starts_at, null, null, null
  )
  on conflict (property_id) do update set
    owner_id = excluded.owner_id,
    status = 'pending',
    payment_marked_at = now(),
    starts_at = excluded.starts_at,
    approved_at = null,
    expires_at = null,
    rejection_reason = null;

  insert into public.featured_property_payment_proofs (property_id, owner_id, proof_path, created_at)
  values (target_property_id, auth.uid(), target_payment_proof_path, now())
  on conflict (property_id) do update set
    owner_id = excluded.owner_id,
    proof_path = excluded.proof_path,
    created_at = excluded.created_at;
end;
$$;

revoke all on function public.owner_mark_featured_property_paid(uuid, text, date) from public, anon;
grant execute on function public.owner_mark_featured_property_paid(uuid, text, date) to authenticated;

create or replace function public.admin_review_featured_property(target_property_id uuid, decision text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access is required.'; end if;
  if decision not in ('approve', 'reject') then raise exception 'Invalid property promotion decision.'; end if;
  if decision = 'approve' and not exists (
    select 1
    from public.featured_properties promotion
    join public.properties p on p.id = promotion.property_id
    where promotion.property_id = target_property_id and promotion.status = 'pending'
      and p.approval_status = 'approved'
      and exists (
        select 1 from public.rooms r
        where r.property_id = promotion.property_id
          and r.is_active and r.available_spaces > 0
          and r.availability_status in ('available', 'partially_available')
      )
  ) then raise exception 'This property is no longer eligible for promotion.'; end if;

  update public.featured_properties
  set status = case when decision = 'approve' then 'approved' else 'rejected' end,
      approved_at = case when decision = 'approve' then now() else null end,
      starts_at = case when decision = 'approve' then greatest(starts_at, now()) else starts_at end,
      expires_at = case when decision = 'approve' then greatest(starts_at, now()) + interval '7 days' else null end,
      rejection_reason = case when decision = 'approve' then null else 'Payment was not approved. Please check with the administrator before paying again.' end
  where property_id = target_property_id and status = 'pending';
  if not found then raise exception 'The property promotion request is no longer pending.'; end if;
end;
$$;

revoke all on function public.admin_review_featured_property(uuid, text) from public, anon;
grant execute on function public.admin_review_featured_property(uuid, text) to authenticated;

create or replace function public.notify_admin_featured_property_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_property_name text;
begin
  select property_name into selected_property_name
  from public.properties
  where id = new.property_id;

  insert into public.notifications (recipient_id, title, message, type, property_id)
  select id,
    'Property promotion payment to review',
    'Payment proof for ' || coalesce(selected_property_name, 'a property') || ' is ready for review.',
    'featured_property_payment',
    new.property_id
  from public.profiles
  where role = 'admin' and account_status = 'active';

  return new;
end;
$$;

revoke all on function public.notify_admin_featured_property_payment() from public, anon, authenticated;

drop trigger if exists notify_admin_on_property_promotion_proof_insert on public.featured_property_payment_proofs;
create trigger notify_admin_on_property_promotion_proof_insert
  after insert on public.featured_property_payment_proofs
  for each row execute function public.notify_admin_featured_property_payment();

drop trigger if exists notify_admin_on_property_promotion_proof_update on public.featured_property_payment_proofs;
create trigger notify_admin_on_property_promotion_proof_update
  after update of proof_path on public.featured_property_payment_proofs
  for each row execute function public.notify_admin_featured_property_payment();

insert into public.notifications (recipient_id, title, message, type, property_id)
select admin.id,
  'Property promotion payment to review',
  'Payment proof for ' || coalesce(property.property_name, 'a property') || ' is ready for review.',
  'featured_property_payment',
  promotion.property_id
from public.featured_properties promotion
join public.properties property on property.id = promotion.property_id
cross join public.profiles admin
where promotion.status = 'pending'
  and admin.role = 'admin'
  and admin.account_status = 'active'
  and not exists (
    select 1
    from public.notifications existing
    where existing.recipient_id = admin.id
      and existing.type = 'featured_property_payment'
      and existing.property_id = promotion.property_id
  );

create table if not exists public.booking_commission_payment_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  proof_path text not null,
  amount numeric not null,
  status text not null check (status in ('approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz not null
);

create index if not exists booking_commission_payment_history_reviewed_at_idx
  on public.booking_commission_payment_history (reviewed_at desc);

alter table public.booking_commission_payment_history enable row level security;

drop policy if exists "Admins read booking commission payment history"
  on public.booking_commission_payment_history;
create policy "Admins read booking commission payment history"
  on public.booking_commission_payment_history
  for select to authenticated using (public.is_admin());

revoke all on public.booking_commission_payment_history from public, anon, authenticated;
grant select on public.booking_commission_payment_history to authenticated;

insert into public.booking_commission_payment_history (
  booking_id,
  student_id,
  proof_path,
  amount,
  status,
  rejection_reason,
  reviewed_by,
  reviewed_at
)
select
  proof.booking_id,
  proof.student_id,
  proof.proof_path,
  booking.commission_amount_snapshot,
  proof.status,
  proof.rejection_reason,
  proof.reviewed_by,
  coalesce(proof.reviewed_at, proof.updated_at, proof.created_at)
from public.booking_commission_proofs proof
join public.bookings booking on booking.id = proof.booking_id
where proof.status in ('approved', 'rejected');

create or replace function public.record_booking_commission_payment_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'pending' and new.status in ('approved', 'rejected') then
    insert into public.booking_commission_payment_history (
      booking_id,
      student_id,
      proof_path,
      amount,
      status,
      rejection_reason,
      reviewed_by,
      reviewed_at
    )
    select
      new.booking_id,
      new.student_id,
      new.proof_path,
      booking.commission_amount_snapshot,
      new.status,
      new.rejection_reason,
      new.reviewed_by,
      coalesce(new.reviewed_at, now())
    from public.bookings booking
    where booking.id = new.booking_id;
  end if;
  return new;
end;
$$;

revoke all on function public.record_booking_commission_payment_review() from public, anon, authenticated;

drop trigger if exists record_booking_commission_payment_review
  on public.booking_commission_proofs;
create trigger record_booking_commission_payment_review
  after update of status on public.booking_commission_proofs
  for each row execute procedure public.record_booking_commission_payment_review();

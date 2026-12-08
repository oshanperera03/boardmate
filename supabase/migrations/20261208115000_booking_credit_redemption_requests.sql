create table if not exists public.booking_credit_redemption_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete restrict,
  amount numeric not null check (amount > 0),
  bank_name text not null check (char_length(trim(bank_name)) between 2 and 120),
  account_name text not null check (char_length(trim(account_name)) between 2 and 120),
  account_number text not null check (char_length(trim(account_number)) between 4 and 64),
  bank_branch text not null check (char_length(trim(bank_branch)) between 2 and 120),
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  rejection_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists booking_credit_redemptions_student_created_idx
  on public.booking_credit_redemption_requests (student_id, created_at desc);
create index if not exists booking_credit_redemptions_pending_idx
  on public.booking_credit_redemption_requests (created_at)
  where status = 'pending';
create unique index if not exists booking_credit_redemptions_one_pending_per_student_idx
  on public.booking_credit_redemption_requests (student_id)
  where status = 'pending';

alter table public.booking_credit_ledger
  add column if not exists redemption_request_id uuid
    references public.booking_credit_redemption_requests (id) on delete restrict;

create unique index if not exists booking_credit_redemption_debit_once_idx
  on public.booking_credit_ledger (redemption_request_id)
  where redemption_request_id is not null and entry_type = 'debit';

alter table public.booking_credit_redemption_requests enable row level security;

drop policy if exists "Students and admins read credit redemption requests"
  on public.booking_credit_redemption_requests;
create policy "Students and admins read credit redemption requests"
  on public.booking_credit_redemption_requests
  for select to authenticated using (
    student_id = auth.uid() or public.is_admin()
  );

revoke all on public.booking_credit_redemption_requests from public, anon, authenticated;
grant select on public.booking_credit_redemption_requests to authenticated;

create or replace function public.request_booking_credit_redemption(
  requested_bank_name text,
  requested_account_name text,
  requested_account_number text,
  requested_bank_branch text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  available_balance numeric;
  created_request_id uuid;
begin
  if not public.is_active_student() then
    raise exception 'An active student account is required.';
  end if;
  if char_length(trim(coalesce(requested_bank_name, ''))) not between 2 and 120
    or char_length(trim(coalesce(requested_account_name, ''))) not between 2 and 120
    or char_length(trim(coalesce(requested_account_number, ''))) not between 4 and 64
    or char_length(trim(coalesce(requested_bank_branch, ''))) not between 2 and 120 then
    raise exception 'Enter valid bank, account holder, account number, and branch details.';
  end if;

  perform 1 from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Student profile not found.'; end if;
  if exists (
    select 1 from public.booking_credit_redemption_requests
    where student_id = auth.uid() and status = 'pending'
  ) then
    raise exception 'You already have a pending credit redemption request.';
  end if;

  select coalesce(sum(case
    when entry_type = 'credit' then amount
    else -amount
  end), 0)
  into available_balance
  from public.booking_credit_ledger
  where student_id = auth.uid();
  available_balance := greatest(available_balance, 0);
  if available_balance <= 0 then
    raise exception 'There is no available credit to redeem.';
  end if;

  insert into public.booking_credit_redemption_requests (
    student_id, amount, bank_name, account_name, account_number, bank_branch
  ) values (
    auth.uid(),
    available_balance,
    trim(requested_bank_name),
    trim(requested_account_name),
    trim(requested_account_number),
    trim(requested_bank_branch)
  ) returning id into created_request_id;

  insert into public.booking_credit_ledger (
    student_id, redemption_request_id, entry_type, amount, balance_after, reference
  ) values (
    auth.uid(),
    created_request_id,
    'debit',
    available_balance,
    0,
    'Credit reserved for a bank redemption request.'
  );

  insert into public.notifications (
    recipient_id, title, message, type
  )
  select
    admin.id,
    'Booking credit redemption request',
    'A student requested a bank payout of LKR '
      || to_char(available_balance, 'FM999,999,999,990.00')
      || '. Review the request in Credit redemptions.',
    'booking_credit_redemption'
  from public.profiles admin
  where admin.role = 'admin' and admin.account_status = 'active';

  return created_request_id;
end;
$$;

revoke all on function public.request_booking_credit_redemption(text, text, text, text)
  from public, anon;
grant execute on function public.request_booking_credit_redemption(text, text, text, text)
  to authenticated;

create or replace function public.admin_review_booking_credit_redemption(
  target_request_id uuid,
  decision text,
  reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_request public.booking_credit_redemption_requests%rowtype;
  current_balance numeric;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.';
  end if;
  if decision is null or decision not in ('paid', 'reject') then
    raise exception 'Choose whether the payout was sent or the request was rejected.';
  end if;
  if decision = 'reject' and char_length(trim(coalesce(reason, ''))) = 0 then
    raise exception 'A reason is required when rejecting a redemption request.';
  end if;

  select * into selected_request
  from public.booking_credit_redemption_requests
  where id = target_request_id
  for update;
  if not found then raise exception 'Redemption request not found.'; end if;
  if selected_request.status <> 'pending' then
    raise exception 'This redemption request has already been reviewed.';
  end if;

  perform 1 from public.profiles where id = selected_request.student_id for update;

  update public.booking_credit_redemption_requests
  set status = case when decision = 'paid' then 'paid' else 'rejected' end,
      rejection_reason = case when decision = 'reject' then trim(reason) else null end,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  where id = target_request_id;

  if decision = 'paid' then
    update public.booking_credit_ledger
    set reference = 'Credit redeemed to bank.'
    where redemption_request_id = target_request_id and entry_type = 'debit';
  else
    update public.booking_credit_ledger
    set reference = 'Credit redemption request rejected; credit restored.'
    where redemption_request_id = target_request_id and entry_type = 'debit';

    select coalesce(sum(case
      when entry_type = 'credit' then amount
      else -amount
    end), 0)
    into current_balance
    from public.booking_credit_ledger
    where student_id = selected_request.student_id;

    insert into public.booking_credit_ledger (
      student_id, redemption_request_id, entry_type, amount, balance_after, reference
    ) values (
      selected_request.student_id,
      target_request_id,
      'credit',
      selected_request.amount,
      greatest(current_balance + selected_request.amount, 0),
      'Credit returned after a rejected redemption request.'
    );
  end if;

  insert into public.financial_audit_log (
    actor_id, action, after_value
  ) values (
    auth.uid(),
    case when decision = 'paid'
      then 'booking_credit_redemption_paid'
      else 'booking_credit_redemption_rejected'
    end,
    jsonb_build_object(
      'redemption_request_id', target_request_id,
      'student_id', selected_request.student_id,
      'amount', selected_request.amount,
      'rejection_reason', case when decision = 'reject' then trim(reason) else null end
    )
  );

  insert into public.notifications (recipient_id, title, message, type)
  values (
    selected_request.student_id,
    case when decision = 'paid' then 'Credit redemption paid' else 'Credit redemption declined' end,
    case
      when decision = 'paid' then
        'Your bank payout of LKR ' || to_char(selected_request.amount, 'FM999,999,999,990.00')
          || ' has been marked as sent.'
      else
        'Your credit redemption request was declined. The full credit amount has been returned to your available balance. Reason: '
          || trim(reason)
    end,
    'booking_credit_redemption'
  );
end;
$$;

revoke all on function public.admin_review_booking_credit_redemption(uuid, text, text)
  from public, anon;
grant execute on function public.admin_review_booking_credit_redemption(uuid, text, text)
  to authenticated;

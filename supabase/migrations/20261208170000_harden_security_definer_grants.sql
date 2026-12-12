create or replace function public.normalize_room_availability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.availability_status = 'temporarily_unavailable' then
    return new;
  end if;

  if new.available_spaces <= 0 or new.current_occupants >= new.maximum_occupants then
    new.availability_status := 'occupied';
  else
    new.availability_status := 'available';
  end if;

  return new;
end;
$$;

drop policy if exists "Property images are publicly readable" on storage.objects;

drop policy if exists "Featured properties visible to owners and active public promotions"
  on public.featured_properties;
create policy "Active featured properties are publicly visible" on public.featured_properties
  for select to anon using (
    status = 'approved' and starts_at <= now() and expires_at > now()
  );
create policy "Owners and admins view featured properties" on public.featured_properties
  for select to authenticated using (
    owner_id = auth.uid() or public.is_admin()
    or (status = 'approved' and starts_at <= now() and expires_at > now())
  );

revoke all on function public.admin_review_booking_commission(uuid, text, text),
  public.admin_review_booking_credit_redemption(uuid, text, text),
  public.admin_review_featured_listing(uuid, text),
  public.admin_review_featured_property(uuid, text),
  public.admin_review_owner(uuid, text, text),
  public.admin_review_property(uuid, text, text),
  public.admin_suspend_owner(uuid),
  public.admin_update_platform_setting(text, numeric, text),
  public.admin_verify_commission_settlement(uuid, text),
  public.attach_booking_commission_proof(uuid, text),
  public.complete_google_registration(text),
  public.create_profile_for_new_user(),
  public.get_public_platform_stats(),
  public.get_visible_owner_contact(uuid),
  public.is_active_owner(),
  public.is_active_student(),
  public.is_admin(),
  public.owner_accept_booking(uuid),
  public.owner_accept_visit(uuid),
  public.owner_cancel_accepted_booking(uuid, text),
  public.owner_confirm_booking(uuid),
  public.owner_expire_booking(uuid),
  public.owner_mark_featured_paid(uuid, text, date),
  public.owner_mark_featured_property_paid(uuid, text, date),
  public.owner_mark_visit_owner_absent(uuid, text),
  public.owner_mark_visit_student_absent(uuid, text),
  public.owner_reject_booking(uuid, text),
  public.owner_reschedule_visit(uuid, timestamp with time zone, text),
  public.request_booking_credit_redemption(text, text, text, text),
  public.request_visit(uuid, timestamp with time zone),
  public.student_acknowledge_financials(uuid),
  public.student_cancel_booking(uuid),
  public.student_choose_another_boarding(uuid),
  public.student_complete_visit(uuid),
  public.student_extend_decision(uuid),
  public.submit_booking(uuid, uuid, text, date, text, integer, text, numeric),
  public.verify_payment_transaction(uuid, text, text, numeric, text, text)
from public, anon;

revoke execute on function public.create_profile_for_new_user() from authenticated;
revoke execute on function public.verify_payment_transaction(uuid, text, text, numeric, text, text)
  from authenticated;

grant execute on function
  public.admin_review_booking_commission(uuid, text, text),
  public.admin_review_booking_credit_redemption(uuid, text, text),
  public.admin_review_featured_listing(uuid, text),
  public.admin_review_featured_property(uuid, text),
  public.admin_review_owner(uuid, text, text),
  public.admin_review_property(uuid, text, text),
  public.admin_suspend_owner(uuid),
  public.admin_update_platform_setting(text, numeric, text),
  public.admin_verify_commission_settlement(uuid, text),
  public.attach_booking_commission_proof(uuid, text),
  public.complete_google_registration(text),
  public.get_visible_owner_contact(uuid),
  public.is_active_owner(),
  public.is_active_student(),
  public.is_admin(),
  public.owner_accept_booking(uuid),
  public.owner_accept_visit(uuid),
  public.owner_cancel_accepted_booking(uuid, text),
  public.owner_confirm_booking(uuid),
  public.owner_expire_booking(uuid),
  public.owner_mark_featured_paid(uuid, text, date),
  public.owner_mark_featured_property_paid(uuid, text, date),
  public.owner_mark_visit_owner_absent(uuid, text),
  public.owner_mark_visit_student_absent(uuid, text),
  public.owner_reject_booking(uuid, text),
  public.owner_reschedule_visit(uuid, timestamp with time zone, text),
  public.request_booking_credit_redemption(text, text, text, text),
  public.request_visit(uuid, timestamp with time zone),
  public.student_acknowledge_financials(uuid),
  public.student_cancel_booking(uuid),
  public.student_choose_another_boarding(uuid),
  public.student_complete_visit(uuid),
  public.student_extend_decision(uuid),
  public.submit_booking(uuid, uuid, text, date, text, integer, text, numeric)
to authenticated;

grant execute on function public.get_public_platform_stats() to anon, authenticated;
grant execute on function public.verify_payment_transaction(uuid, text, text, numeric, text, text)
  to service_role;

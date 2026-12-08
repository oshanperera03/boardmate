alter table public.rooms
  drop constraint if exists rooms_availability_status_check;

update public.rooms
set availability_status = 'available',
    updated_at = now()
where availability_status = 'partially_available';

alter table public.rooms
  add constraint rooms_availability_status_check
  check (availability_status in ('available', 'occupied', 'temporarily_unavailable'));

create or replace function public.normalize_room_availability()
returns trigger
language plpgsql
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

drop trigger if exists normalize_room_availability on public.rooms;
create trigger normalize_room_availability
before insert or update of current_occupants, maximum_occupants, available_spaces, availability_status
on public.rooms
for each row
execute function public.normalize_room_availability();

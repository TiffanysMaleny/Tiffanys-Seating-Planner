-- Tiffany's Maleny seating planner – Supabase database setup.
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.

-- 1. Staff list: everyone whose email is here gets the venue dashboard.
create table if not exists public.staff (
  email text primary key
);
-- Add your team (lower case):
-- insert into public.staff (email) values ('you@yourvenue.com.au');

-- 2. One row per wedding.
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  couple_names text not null,
  couple_email text not null,
  wedding_date date,
  layout_id text not null,            -- e.g. 'L26' = page 26 of the 2026 table layouts PDF
  data jsonb not null default '{}',   -- guests, seat allocations, added/removed tables
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists events_couple_email on public.events (lower(couple_email));

-- 3. Helper: is the signed-in user on the staff list?
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
grant execute on function public.is_staff() to authenticated;

-- 4. Row level security: couples see only their own wedding, staff see all.
alter table public.events enable row level security;
alter table public.staff enable row level security;

drop policy if exists staff_all on public.events;
create policy staff_all on public.events for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists couple_read on public.events;
create policy couple_read on public.events for select to authenticated
  using (lower(couple_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists couple_update on public.events;
create policy couple_update on public.events for update to authenticated
  using (lower(couple_email) = lower(auth.jwt() ->> 'email'))
  with check (lower(couple_email) = lower(auth.jwt() ->> 'email'));

-- 5. Couples may change their guests and seating, but not their floor plan, names, email or date.
create or replace function public.guard_event_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    if new.layout_id is distinct from old.layout_id
       or new.couple_email is distinct from old.couple_email
       or new.couple_names is distinct from old.couple_names
       or new.wedding_date is distinct from old.wedding_date then
      raise exception 'Only Tiffany''s staff can change the floor plan or booking details';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists guard_event_update on public.events;
create trigger guard_event_update before update on public.events
  for each row execute function public.guard_event_update();

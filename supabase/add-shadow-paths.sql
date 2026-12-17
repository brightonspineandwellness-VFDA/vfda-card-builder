-- VFDA Card Builder: Shadow's drills per office. Shadow (Monthly ops) is 18 drills over 30 days; they're written
-- for each office from its VA's training program in the quiz app, once, and kept here (rewritten if the program
-- changes). Paste into Supabase SQL Editor and run once. Safe to run again.
begin;

create table if not exists public.shadow_paths (
  clinic_id   uuid primary key references public.clinics (id) on delete cascade,
  program_key text not null,   -- which training program the drills were written from
  drills      jsonb not null,  -- [{ show, pass }], 18 in order
  created_at  timestamptz not null default now()
);

alter table public.shadow_paths enable row level security;
drop policy if exists "admin reads shadow paths" on public.shadow_paths;
create policy "admin reads shadow paths" on public.shadow_paths for select to authenticated using (private.is_admin());
-- No insert/update/delete policies: all writes go through the server.

commit;

select count(*) as shadow_paths from public.shadow_paths;

-- VFDA Card Builder: Shadow per office. Shadow (Monthly ops) is 18 daily drills and 8 briefings over 30 days,
-- written for each office (drills from its VA's training program in the quiz app; each briefing for the drills
-- it leads into), once, and kept here (rewritten if the program changes).
-- Paste into Supabase SQL Editor and run. Safe to run again (also adds the briefings column to an existing table).
begin;

create table if not exists public.shadow_paths (
  clinic_id   uuid primary key references public.clinics (id) on delete cascade,
  program_key text not null,   -- which training program the drills were written from
  drills      jsonb not null,  -- [{ show, pass }], 18 in order
  briefings   jsonb,           -- [8 briefing sheets], null where not written yet
  created_at  timestamptz not null default now()
);
alter table public.shadow_paths add column if not exists briefings jsonb;

alter table public.shadow_paths enable row level security;
drop policy if exists "admin reads shadow paths" on public.shadow_paths;
create policy "admin reads shadow paths" on public.shadow_paths for select to authenticated using (private.is_admin());
-- No insert/update/delete policies: all writes go through the server.

commit;

select count(*) as shadow_paths from public.shadow_paths;

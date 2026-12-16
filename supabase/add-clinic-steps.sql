-- VFDA Card Builder: Stage 2 (set up & pre-hire) and Stage 3 (hire & onboard) checklists on the doctor's dashboard.
-- Paste into Supabase SQL Editor and run once. Safe to run again.
-- One row per step the clinic has ticked off (no row = not done). The doctor ticks them; the steps
-- themselves are defined in the app (src/lib/steps.ts).
begin;

create table if not exists public.clinic_steps (
  clinic_id  uuid not null references public.clinics (id) on delete cascade,
  step_key   text not null,
  done_at    timestamptz not null default now(),
  done_by    uuid references auth.users (id) on delete set null,
  primary key (clinic_id, step_key)
);

alter table public.clinic_steps enable row level security;
drop policy if exists "admin reads steps" on public.clinic_steps;
create policy "admin reads steps" on public.clinic_steps for select to authenticated using (private.is_admin());
-- No insert/update/delete policies: all writes go through the server.

commit;

select count(*) as steps_ticked from public.clinic_steps;

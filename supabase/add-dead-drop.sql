-- VFDA Card Builder: The Dead Drop. A clinic's existing SOPs, scripts, checklists and notes, uploaded
-- once on the dashboard. Every debrief (core cards and custom SOPs) reads them first and only asks what's
-- missing. Only the extracted text is kept, never the file. Paste into Supabase SQL Editor; safe to run again.
begin;

create table if not exists public.clinic_documents (
  id          uuid primary key default gen_random_uuid(),
  clinic_id   uuid not null references public.clinics (id) on delete cascade,
  name        text not null,
  text        text not null,
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists clinic_documents_clinic_id_idx on public.clinic_documents (clinic_id);

alter table public.clinic_documents enable row level security;
drop policy if exists "admin reads documents" on public.clinic_documents;
create policy "admin reads documents" on public.clinic_documents for select to authenticated using (private.is_admin());
-- No insert/update/delete policies: all writes go through the server.

commit;

select count(*) as dead_drop_files from public.clinic_documents;

-- Completeness check: stores each card's last check result. Run once in the SQL Editor.
alter table public.interviews add column if not exists quality jsonb;

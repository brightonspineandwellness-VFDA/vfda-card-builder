-- Mission 02's Trello cards (cards 8-18 on VFDA's Team Flow 2025 board), one per step key.
-- The content is VFDA's proprietary card format: it's loaded straight into the database (never committed here)
-- and read only by the server (service role). See src/lib/card-templates.ts.
create table if not exists public.card_templates (
  key        text primary key,          -- the Mission 02 step key, e.g. 's2-scripts'
  card       jsonb not null,            -- { name, cover, desc, checklists: [{ name, items }] }
  updated_at timestamptz not null default now()
);
alter table public.card_templates enable row level security;
revoke all on public.card_templates from anon, authenticated;

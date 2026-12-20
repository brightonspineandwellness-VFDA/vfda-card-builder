-- VFDA Card Builder: the whole database. Paste into the Supabase SQL editor
-- once (new project), then paste supabase/seed.sql.
--
-- Security model: row-level security is ON for every table. Signed-in users
-- can read only their own profile through the API; VFDA admins can read
-- everything. Every other read and write goes through the server (service-role
-- key) after the server checks who is calling. Builder prompts and knowledge
-- files never reach a doctor's browser.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Clinics and people
-- ---------------------------------------------------------------------------

create table public.clinics (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (length(trim(name)) between 1 and 200),
  trello_board_id   text,                 -- Trello's board id, resolved from the link
  trello_board_url  text,
  trello_board_name text,
  unlock_mode       text not null default 'auto' check (unlock_mode in ('auto', 'manual')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- One login. Created automatically on first sign-in with no role: they see
-- nothing until VFDA invites them (or you set role = 'vfda_admin' by hand).
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text not null,
  full_name      text not null default '',
  role           text check (role in ('vfda_admin', 'doctor')),
  clinic_id      uuid references public.clinics (id) on delete set null,
  deactivated_at timestamptz,
  created_at     timestamptz not null default now(),
  check (role is distinct from 'doctor' or clinic_id is not null)
);
create index on public.profiles (clinic_id);
create index on public.profiles (lower(email));

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Builders (the GPTs) and their knowledge base
-- ---------------------------------------------------------------------------

create table public.builders (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  name               text not null,           -- shown to doctors
  card_title         text not null,           -- the Trello card's name
  label_color        text not null default 'green'
                       check (label_color in ('green', 'yellow', 'orange', 'red', 'purple', 'blue', 'sky', 'lime', 'pink', 'black')),
  label_name         text not null default '',
  default_list       text not null default '',  -- Trello list name the card goes to by default
  unlock_order       integer not null default 0,
  repeatable         boolean not null default false, -- one interview per SOP, as many as needed (SOP Architect)
  kind               text not null default 'card' check (kind in ('card', 'planner', 'handbook', 'extra', 'safehouse')), -- planner: monthly planners (add-planners.sql); handbook: Standing Orders (add-standing-orders.sql); extra: optional operations (add-ledger.sql); safehouse: Mission 02 debriefs (add-safehouse.sql)
  active             boolean not null default false, -- false = hidden from doctors (draft)
  current_version_id uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Every save is a new version; current_version_id points at the live one.
create table public.builder_versions (
  id            uuid primary key default gen_random_uuid(),
  builder_id    uuid not null references public.builders (id) on delete cascade,
  version       integer not null,
  blurb         text not null default '',   -- one line on the doctor's card grid
  welcome       text not null default '',   -- the welcome panel when the doctor opens the builder
  scope         text not null default '',   -- what this builder covers (used by the scope check)
  sections      jsonb not null default '[]',-- [{key, title, question}] in order
  system_prompt text not null default '',
  note          text not null default '',   -- what changed
  source        text not null default 'edit' check (source in ('seed', 'edit', 'import', 'rollback')),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (builder_id, version)
);

alter table public.builders
  add constraint builders_current_version_fk
  foreign key (current_version_id) references public.builder_versions (id) on delete set null;

-- Reference material for one builder. Text only: the server extracts the text
-- on upload and the original file is not kept.
create table public.knowledge_files (
  id         uuid primary key default gen_random_uuid(),
  builder_id uuid not null references public.builders (id) on delete cascade,
  name       text not null,
  content    text not null,
  source     text not null default 'upload' check (source in ('upload', 'claude_project')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.knowledge_files (builder_id);

-- ---------------------------------------------------------------------------
-- Per-clinic access and interviews
-- ---------------------------------------------------------------------------

-- VFDA's manual lock/unlock for one builder at one clinic. No row (or null) =
-- follow the clinic's unlock mode.
create table public.clinic_builders (
  clinic_id  uuid not null references public.clinics (id) on delete cascade,
  builder_id uuid not null references public.builders (id) on delete cascade,
  override   text check (override in ('locked', 'open')),
  updated_at timestamptz not null default now(),
  primary key (clinic_id, builder_id)
);

-- Stage 2 and 3 steps a clinic has ticked off on the doctor's dashboard (src/lib/steps.ts).
create table public.clinic_steps (
  clinic_id  uuid not null references public.clinics (id) on delete cascade,
  step_key   text not null,
  done_at    timestamptz not null default now(),
  done_by    uuid references auth.users (id) on delete set null,
  primary key (clinic_id, step_key)
);

-- The Dead Drop: a clinic's existing documents (text only), read by every debrief (supabase/add-dead-drop.sql).
create table public.clinic_documents (
  id          uuid primary key default gen_random_uuid(),
  clinic_id   uuid not null references public.clinics (id) on delete cascade,
  name        text not null,
  text        text not null,
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index clinic_documents_clinic_id_idx on public.clinic_documents (clinic_id);

-- Shadow's drills per office, written from its VA's training program (supabase/add-shadow-paths.sql).
create table public.shadow_paths (
  clinic_id   uuid primary key references public.clinics (id) on delete cascade,
  program_key text not null,
  drills      jsonb not null,
  briefings   jsonb,
  created_at  timestamptz not null default now()
);

-- One doctor interview = one card for one clinic.
create table public.interviews (
  id              uuid primary key default gen_random_uuid(),
  clinic_id       uuid not null references public.clinics (id) on delete cascade,
  builder_id      uuid not null references public.builders (id) on delete cascade,
  seq             integer not null default 1,     -- 1 for core cards; 1, 2, 3... per SOP of a repeatable builder
  status          text not null default 'in_progress' check (status in ('in_progress', 'pushed')),
  messages        jsonb not null default '[]',  -- [{role: 'assistant'|'user', text, at}]
  sections_done   jsonb not null default '[]',  -- section keys covered
  sop_name        text,
  sop_text        text,
  card            jsonb,                        -- {title, description, checklists: [{name, items: []}]}
  trello_card_id  text,
  trello_card_url text,
  quality         jsonb,                        -- last completeness check: {passed, card_hash, at, ...}
  pushed_at       timestamptz,
  pushed_by       uuid references public.profiles (id) on delete set null,
  started_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint interviews_clinic_builder_seq_key unique (clinic_id, builder_id, seq)
);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

create or replace function private.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select role = 'vfda_admin' and deactivated_at is null from public.profiles where id = (select auth.uid())), false);
$$;

alter table public.clinics          enable row level security;
alter table public.profiles         enable row level security;
alter table public.builders         enable row level security;
alter table public.builder_versions enable row level security;
alter table public.knowledge_files  enable row level security;
alter table public.clinic_builders  enable row level security;
alter table public.interviews       enable row level security;
alter table public.clinic_steps     enable row level security;
alter table public.clinic_documents enable row level security;
alter table public.shadow_paths enable row level security;

create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()) or private.is_admin());
create policy "admin reads clinics" on public.clinics for select to authenticated using (private.is_admin());
create policy "admin reads builders" on public.builders for select to authenticated using (private.is_admin());
create policy "admin reads versions" on public.builder_versions for select to authenticated using (private.is_admin());
create policy "admin reads knowledge" on public.knowledge_files for select to authenticated using (private.is_admin());
create policy "admin reads access" on public.clinic_builders for select to authenticated using (private.is_admin());
create policy "admin reads interviews" on public.interviews for select to authenticated using (private.is_admin());
create policy "admin reads steps" on public.clinic_steps for select to authenticated using (private.is_admin());
create policy "admin reads documents" on public.clinic_documents for select to authenticated using (private.is_admin());
create policy "admin reads shadow paths" on public.shadow_paths for select to authenticated using (private.is_admin());
-- No insert/update/delete policies: all writes go through the server.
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

-- Knowledge library: admin-edited entries layered over the entries written in the repository
-- (lib/library/content). See docs/knowledge-library.md.
--
--   * One row per slug. A published row replaces the repository entry with the same slug, adds a
--     new one, or (hidden = true) removes it from the library. A draft row changes nothing until
--     it is published.
--   * Every save is kept in library_entry_revisions, so any version can be restored.
--   * Only the server touches these tables (service_role), after checking the editor holds
--     `library.manage`. Readers get published rows through GET /api/library. Nothing here is
--     personal data.

create table public.library_entries (
  slug        text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  data        jsonb not null check (jsonb_typeof(data) = 'object' and data->>'slug' = slug),
  status      text not null default 'draft' check (status in ('draft', 'published')),
  hidden      boolean not null default false,
  -- The draft being worked on while an older version stays published.
  draft       jsonb check (draft is null or (jsonb_typeof(draft) = 'object' and draft->>'slug' = slug)),
  updated_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.library_entries is 'Knowledge library entries edited by admins. Published rows override the repository content.';

create table public.library_entry_revisions (
  id          bigint generated always as identity primary key,
  slug        text not null,
  data        jsonb not null,
  status      text not null check (status in ('draft', 'published')),
  hidden      boolean not null default false,
  actor_id    uuid references auth.users (id) on delete set null,
  note        text check (note is null or char_length(note) <= 300),
  created_at  timestamptz not null default now()
);
create index library_entry_revisions_slug_idx on public.library_entry_revisions (slug, created_at desc);

revoke all on public.library_entries, public.library_entry_revisions from public, anon, authenticated;
grant select, insert, update, delete on public.library_entries to service_role;
grant select, insert on public.library_entry_revisions to service_role;

alter table public.library_entries          enable row level security;
alter table public.library_entry_revisions  enable row level security;

create trigger library_entries_touch_updated_at before update on public.library_entries
  for each row execute function private.touch_updated_at();

insert into public.role_permissions (role, permission) values
  ('admin', 'library.manage'), ('super_admin', 'library.manage');

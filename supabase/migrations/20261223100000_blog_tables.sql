-- =====================================================================================
-- KALYAN Blogs, part 1 of 2: tables, private storage and starting categories.
-- See BLOG_SYSTEM_ARCHITECTURE.md. Runs after 20261222100000_usernames.sql. Only adds things.
--
-- Security model (the same as research and Connect):
--   * anon, authenticated and service_role have no grant on any blog table, and row-level security is on without
--     a policy. Everything goes through the public.blog_* functions of part 2, which ask who is signed in.
--   * `blogs` is the author's working copy and is never public. What readers see is `blog_publications`, a copy
--     made when an article goes live. Editing a published article changes nothing for readers until that happens again.
--
-- To undo: drop the blog_* functions and tables, private.blog_public, the `blogs` bucket (empty it first) and the
-- 'blog.manage' rows of role_permissions. Nothing else in the database depends on them.
-- =====================================================================================

insert into public.role_permissions (role, permission) values ('admin', 'blog.manage'), ('super_admin', 'blog.manage');

create table public.blog_settings (
  only_row       boolean primary key default true check (only_row),
  writing_open   boolean not null default true,
  -- Every article is reviewed, whoever wrote it (administrators' own articles excepted).
  review_all     boolean not null default false,
  -- After this many approved articles an author publishes without review.
  trusted_after  integer not null default 3 check (trusted_after between 1 and 100),
  updated_at     timestamptz not null default now()
);
insert into public.blog_settings default values;

create table public.blog_categories (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique check (char_length(name) between 2 and 80),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  description  text check (char_length(description) <= 400),
  parent_id    uuid references public.blog_categories (id) on delete set null check (parent_id <> id),
  position     integer not null default 100,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);
create index blog_categories_parent_idx on public.blog_categories (parent_id);
create table public.blog_tags (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 40),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  created_at  timestamptz not null default now()
);
create unique index blog_tags_name_idx on public.blog_tags (lower(name));

-- Per author: what an administrator decided about publishing. No row means "default".
create table public.blog_authors (
  user_id     uuid primary key references public.researchers (user_id) on delete cascade,
  publishing  text not null check (publishing in ('default', 'direct', 'review', 'blocked')),
  note        text check (char_length(note) <= 1000),
  updated_by  uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now()
);

create table public.blogs (
  id                uuid primary key default gen_random_uuid(),
  author_id         uuid not null references public.researchers (user_id) on delete cascade,
  title             text not null default '' check (char_length(title) <= 200),
  subtitle          text not null default '' check (char_length(subtitle) <= 300),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 110),
  -- The address follows the title until the author writes one or the article is published.
  slug_auto         boolean not null default true,
  content_json      jsonb not null default '{"type":"doc","content":[]}'::jsonb check (jsonb_typeof(content_json) = 'object' and octet_length(content_json::text) <= 1000000),
  excerpt           text not null default '' check (char_length(excerpt) <= 400),
  citations         jsonb not null default '[]'::jsonb check (jsonb_typeof(citations) = 'array' and octet_length(citations::text) <= 60000),
  cover_image       uuid,
  cover_alt         text not null default '' check (char_length(cover_alt) <= 300),
  category_id       uuid references public.blog_categories (id) on delete set null,
  status            text not null default 'draft'
                      check (status in ('draft', 'submitted', 'review', 'revision', 'rejected', 'approved', 'scheduled', 'published', 'unpublished', 'archived')),
  seo_title         text not null default '' check (char_length(seo_title) <= 70),
  seo_description   text not null default '' check (char_length(seo_description) <= 200),
  featured          boolean not null default false,
  reading_time      integer not null default 1,
  word_count        integer not null default 0,
  read_count        bigint not null default 0,
  -- Goes up by one with every saved change. A save must name the version it started from.
  version           integer not null default 1,
  last_save_key     uuid,
  last_editor       uuid references auth.users (id) on delete set null,
  approved_version  integer,
  -- An administrator took it down or turned it away: it needs a review again, whatever the author may do otherwise.
  held              boolean not null default false,
  submitted_at      timestamptz,
  scheduled_at      timestamptz,
  published_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  deleted_by        uuid references auth.users (id) on delete set null
);
create index blogs_author_idx on public.blogs (author_id, updated_at desc);
create index blogs_status_idx on public.blogs (status, updated_at desc);
create index blogs_updated_idx on public.blogs (updated_at desc);
create index blogs_category_idx on public.blogs (category_id);
create index blogs_featured_idx on public.blogs (id) where featured;
create index blogs_due_idx on public.blogs (scheduled_at) where status = 'scheduled';

create table public.blog_tag_relations (
  blog_id  uuid not null references public.blogs (id) on delete cascade,
  tag_id   uuid not null references public.blog_tags (id) on delete cascade,
  primary key (blog_id, tag_id)
);
create index blog_tag_relations_tag_idx on public.blog_tag_relations (tag_id);

-- Every address an article has or had while it was public. One row per address, so two articles can't share one.
create table public.blog_slugs (
  slug        text primary key,
  blog_id     uuid not null references public.blogs (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index blog_slugs_blog_idx on public.blog_slugs (blog_id);

create table public.blog_assets (
  id            uuid primary key,
  blog_id       uuid not null references public.blogs (id) on delete cascade,
  uploader_id   uuid references auth.users (id) on delete set null,
  storage_path  text not null unique check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  file_type     text not null check (file_type = 'image/webp'),
  file_size     integer not null check (file_size > 0),
  width         integer not null check (width between 1 and 4000),
  height        integer not null check (height between 1 and 12000),
  widths        integer[] not null check (cardinality(widths) between 1 and 4),
  alt_text      text check (char_length(alt_text) <= 300),
  created_at    timestamptz not null default now()
);
create index blog_assets_blog_idx on public.blog_assets (blog_id);
alter table public.blogs add constraint blogs_cover_fkey foreign key (cover_image) references public.blog_assets (id) on delete set null;
create index blogs_cover_idx on public.blogs (cover_image);

-- What readers see. One row while an article is public (or waits for its date), none otherwise.
create table public.blog_publications (
  blog_id          uuid primary key references public.blogs (id) on delete cascade,
  author_id        uuid not null references public.researchers (user_id) on delete cascade,
  version          integer not null,
  title            text not null,
  subtitle         text not null,
  slug             text not null unique,
  content_json     jsonb not null,
  excerpt          text not null,
  citations        jsonb not null,
  cover_image      uuid references public.blog_assets (id) on delete set null,
  cover_alt        text not null,
  category_id      uuid references public.blog_categories (id) on delete set null,
  tag_ids          uuid[] not null default '{}',
  assets           uuid[] not null default '{}',
  seo_title        text not null,
  seo_description  text not null,
  reading_time     integer not null,
  word_count       integer not null,
  search           tsvector not null,
  published_at     timestamptz not null,
  updated_at       timestamptz not null default now()
);
create index blog_publications_new_idx on public.blog_publications (published_at desc, blog_id);
create index blog_publications_category_idx on public.blog_publications (category_id, published_at desc);
create index blog_publications_author_idx on public.blog_publications (author_id, published_at desc);
create index blog_publications_cover_idx on public.blog_publications (cover_image);
create index blog_publications_tags_idx on public.blog_publications using gin (tag_ids);
create index blog_publications_assets_idx on public.blog_publications using gin (assets);
create index blog_publications_search_idx on public.blog_publications using gin (search);

create table public.blog_revisions (
  id                uuid primary key default gen_random_uuid(),
  blog_id           uuid not null references public.blogs (id) on delete cascade,
  editor_id         uuid references auth.users (id) on delete set null,
  revision_number   integer not null,
  version           integer not null,
  kind              text not null check (kind in ('auto', 'saved', 'submitted', 'published', 'admin')),
  title_snapshot    text not null,
  -- The article's text, and beside it the other fields (subtitle, excerpt, cover, category, SEO, references).
  content_snapshot  jsonb not null,
  details           jsonb not null default '{}'::jsonb,
  change_summary    text check (char_length(change_summary) <= 300),
  created_at        timestamptz not null default now(),
  unique (blog_id, revision_number)
);
create table public.blog_reviews (
  id           uuid primary key default gen_random_uuid(),
  blog_id      uuid not null references public.blogs (id) on delete cascade,
  reviewer_id  uuid references auth.users (id) on delete set null,
  version      integer not null,
  decision     text not null check (decision in ('started', 'approved', 'revision', 'rejected', 'unpublished', 'archived', 'deleted')),
  feedback     text check (char_length(feedback) <= 4000),
  created_at   timestamptz not null default now()
);
create index blog_reviews_blog_idx on public.blog_reviews (blog_id, created_at desc);

create table public.blog_reports (
  id           uuid primary key default gen_random_uuid(),
  blog_id      uuid not null references public.blogs (id) on delete cascade,
  reporter_id  uuid references auth.users (id) on delete set null,
  contact      text check (char_length(contact) <= 254),
  reason       text not null check (reason in ('copyright', 'plagiarism', 'false-data', 'abuse', 'privacy', 'impersonation', 'other')),
  description  text not null check (char_length(description) between 20 and 5000),
  status       text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution   text check (char_length(resolution) <= 2000),
  reviewed_by  uuid references auth.users (id) on delete set null,
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index blog_reports_status_idx on public.blog_reports (status, created_at desc);
create unique index blog_reports_once_idx on public.blog_reports (blog_id, reporter_id) where status = 'open' and reporter_id is not null;

-- Who did what. No foreign key to the article: the record must outlast it.
create table public.blog_admin_actions (
  id              bigint generated always as identity primary key,
  admin_id        uuid references auth.users (id) on delete set null,
  blog_id         uuid,
  action          text not null check (action ~ '^[a-z_]+$'),
  previous_state  jsonb not null default '{}'::jsonb,
  new_state       jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);
create index blog_admin_actions_blog_idx on public.blog_admin_actions (blog_id, id desc);

-- One row per reader, article and day. `reader` is a keyed hash that changes daily, never an address.
create table public.blog_reads (
  blog_id  uuid not null references public.blogs (id) on delete cascade,
  day      date not null,
  reader   text not null check (char_length(reader) = 32),
  primary key (blog_id, day, reader)
);
create index blog_reads_day_idx on public.blog_reads (day, blog_id);

-- Files whose article or picture is gone from the database, waiting for the server to delete them.
create table public.blog_file_trash (
  storage_path  text primary key,
  widths        integer[] not null,
  added_at      timestamptz not null default now()
);

do $$
declare t text;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' and (tablename like 'blog\_%' or tablename = 'blogs') loop
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Append-only. The one change allowed is the administrator's account being deleted.
create function private.blog_log_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.admin_id is null and old.admin_id is not null and to_jsonb(new) - 'admin_id' = to_jsonb(old) - 'admin_id' then return new; end if;
  raise exception 'The record of administrators'' actions can''t be changed.' using errcode = '42501';
end $$;
create trigger blog_admin_actions_guard before update or delete on public.blog_admin_actions for each row execute function private.blog_log_guard();

create function private.blog_asset_gone() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into blog_file_trash (storage_path, widths) values (old.storage_path, old.widths) on conflict do nothing;
  return null;
end $$;
create trigger blog_assets_gone after delete on public.blog_assets for each row execute function private.blog_asset_gone();
revoke all on function private.blog_log_guard(), private.blog_asset_gone() from public, anon, authenticated, service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blogs', 'blogs', false, 8388608, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- No policy on storage.objects for this bucket: only the server's secret key can reach it.

insert into public.blog_categories (name, slug, position) values
  ('Vedic Astrology', 'vedic-astrology', 10), ('Parashari Jyotish', 'parashari-jyotish', 20), ('Jaimini', 'jaimini', 30), ('Nakshatras', 'nakshatras', 40), ('Planets', 'planets', 50), ('Houses', 'houses', 60),
  ('Yogas', 'yogas', 70), ('Doshas', 'doshas', 80), ('Dashas', 'dashas', 90), ('Divisional Charts', 'divisional-charts', 100), ('Ashtakavarga', 'ashtakavarga', 110), ('Shadbala', 'shadbala', 120),
  ('Muhurta', 'muhurta', 130), ('Prashna', 'prashna', 140), ('Vastu', 'vastu', 150), ('Research', 'research', 160), ('Case Studies', 'case-studies', 170), ('Tutorials', 'tutorials', 180);

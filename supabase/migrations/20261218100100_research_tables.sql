-- =====================================================================================
-- KALYAN Research, part 2 of 3: tables, private storage and helper functions.
-- See docs/research-platform.md.
--
-- Security model:
--   * anon and authenticated have no grant on any research table. Everything goes through the
--     public.research_* functions (part 3), which check the signed-in user (auth.uid()) themselves.
--   * The web server calls them as the user. The secret key is used only for files and for
--     recording how a file was processed (research_versions, research_pages, research_supplements).
--   * Moderators, editors and admins need a two-step (aal2) session while require_staff_mfa is on.
--   * "Peer reviewed" is calculated at publication. Nothing can set it directly.
--   * Only additions: no existing table, policy or function is changed.
-- =====================================================================================

insert into public.role_permissions (role, permission) values
  ('author', 'research.submit'),
  ('reviewer', 'research.review'),
  ('moderator', 'research.moderate'),
  ('editor', 'research.submit'), ('editor', 'research.moderate'), ('editor', 'research.edit'),
  ('admin', 'research.submit'), ('admin', 'research.moderate'), ('admin', 'research.edit'),
  ('admin', 'research.publish'), ('admin', 'research.people'), ('admin', 'research.settings'),
  ('super_admin', 'research.submit'), ('super_admin', 'research.moderate'), ('super_admin', 'research.edit'),
  ('super_admin', 'research.publish'), ('super_admin', 'research.people'), ('super_admin', 'research.settings');

-- ---------------------------------------------------------------- settings, policies, taxonomy
create table public.research_settings (
  only_row           boolean primary key default true check (only_row),
  submissions_open   boolean not null default true,
  require_staff_mfa  boolean not null default true,
  require_scan       boolean not null default false,
  min_reviewers      integer not null default 2 check (min_reviewers between 2 and 6),
  max_file_mb        integer not null default 25 check (max_file_mb between 1 and 50),
  max_pages          integer not null default 120 check (max_pages between 1 and 400),
  updated_at         timestamptz not null default now()
);
insert into public.research_settings default values;

create table public.research_policies (
  slug        text primary key check (slug ~ '^[a-z]+(-[a-z]+)*$' and char_length(slug) <= 40),
  title       text not null check (char_length(title) between 3 and 120),
  body        text not null check (char_length(body) between 20 and 20000),
  position    integer not null default 0,
  updated_at  timestamptz not null default now()
);

create table public.research_categories (
  slug         text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name         text not null check (char_length(name) between 2 and 80),
  description  text check (char_length(description) <= 400),
  position     integer not null default 100,
  active       boolean not null default true
);
create table public.research_tags (
  slug    text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name    text not null check (char_length(name) between 2 and 60),
  active  boolean not null default true
);

-- ---------------------------------------------------------------- researchers
create table public.researchers (
  user_id                  uuid primary key references auth.users (id) on delete cascade,
  slug                     text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 110),
  name                     text not null check (char_length(name) between 2 and 100),
  headline                 text check (char_length(headline) <= 160),
  biography                text check (char_length(biography) <= 4000),
  expertise                text[] not null default '{}' check (cardinality(expertise) <= 12),
  interests                text[] not null default '{}' check (cardinality(interests) <= 12),
  affiliation              text check (char_length(affiliation) <= 200),
  country                  text check (char_length(country) <= 80),
  orcid                    text check (orcid ~ '^\d{4}-\d{4}-\d{4}-\d{3}[0-9X]$'),
  links                    jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array' and pg_column_size(links) <= 4096),
  is_public                boolean not null default false,
  show_metrics             boolean not null default true,
  allow_follow             boolean not null default true,
  identity_verified_at     timestamptz,
  affiliation_verified_at  timestamptz,
  restricted_at            timestamptz,
  terms_accepted_at        timestamptz not null default now(),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

-- ---------------------------------------------------------------- papers
create table public.research_papers (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 110),
  owner_id              uuid references auth.users (id) on delete set null,
  status                text not null default 'draft' check (status in
    ('draft', 'submitted', 'screening', 'review', 'revision', 'approved', 'published', 'rejected', 'withdrawn', 'archived')),
  title                 text not null check (char_length(title) between 1 and 300),
  abstract              text not null default '' check (char_length(abstract) <= 5000),
  keywords              text[] not null default '{}' check (cardinality(keywords) <= 12),
  research_type         text check (research_type in ('empirical', 'textual', 'case-study', 'comparative', 'theoretical', 'methodology', 'review', 'translation')),
  categories            text[] not null default '{}' check (cardinality(categories) <= 4),
  tags                  text[] not null default '{}' check (cardinality(tags) <= 10),
  language              text not null default 'en' check (language ~ '^[a-z]{2,3}$'),
  licence               text check (licence in ('cc-by-4.0', 'cc-by-sa-4.0', 'cc-by-nc-4.0', 'cc-by-nc-nd-4.0', 'cc0-1.0', 'all-rights-reserved')),
  methodology           jsonb not null default '{}'::jsonb check (jsonb_typeof(methodology) = 'object' and pg_column_size(methodology) <= 16384),
  refs                  jsonb not null default '[]'::jsonb check (jsonb_typeof(refs) = 'array' and jsonb_array_length(refs) <= 300),
  funding               text check (char_length(funding) <= 1000),
  competing_interests   text check (char_length(competing_interests) <= 1000),
  ai_used               boolean,
  ai_statement          text check (char_length(ai_statement) <= 2000),
  declarations          jsonb,
  current_version_id    uuid,
  published_version_id  uuid,
  approved_by           uuid references auth.users (id) on delete set null,
  approved_at           timestamptz,
  peer_reviewed         boolean not null default false,
  retracted_at          timestamptz,
  archive_reason        text check (char_length(archive_reason) <= 1000),
  read_count            integer not null default 0,
  search                tsvector,
  submitted_at          timestamptz,
  published_at          timestamptz,                 -- first publication
  published_at_last     timestamptz,                 -- latest version's publication
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index research_papers_owner_idx on public.research_papers (owner_id);
create index research_papers_approved_by_idx on public.research_papers (approved_by);
create index research_papers_status_idx on public.research_papers (status, updated_at desc);
create index research_papers_public_idx on public.research_papers (published_at desc) where status = 'published';
create index research_papers_search_idx on public.research_papers using gin (search);
create index research_papers_categories_idx on public.research_papers using gin (categories);

create table public.research_authors (
  id             uuid primary key default gen_random_uuid(),
  paper_id       uuid not null references public.research_papers (id) on delete cascade,
  position       integer not null,
  user_id        uuid references auth.users (id) on delete set null,
  name           text not null check (char_length(name) between 2 and 120),
  email          text check (email = lower(email) and char_length(email) <= 254),
  affiliation    text check (char_length(affiliation) <= 300),
  orcid          text check (orcid ~ '^\d{4}-\d{4}-\d{4}-\d{3}[0-9X]$'),
  corresponding  boolean not null default false,
  consent        text not null default 'pending' check (consent in ('pending', 'confirmed', 'declined')),
  consent_at     timestamptz,
  consent_note   text check (char_length(consent_note) <= 500)
);
create index research_authors_paper_idx on public.research_authors (paper_id, position);
create index research_authors_user_idx on public.research_authors (user_id);
create index research_authors_email_idx on public.research_authors (email);

create table public.research_versions (
  id             uuid primary key default gen_random_uuid(),
  paper_id       uuid not null references public.research_papers (id) on delete cascade,
  status         text not null default 'uploading' check (status in ('uploading', 'processing', 'ready', 'failed')),
  error          text check (char_length(error) <= 500),
  original_path  text,
  sha256         text check (sha256 ~ '^[0-9a-f]{64}$'),
  bytes          integer,
  page_count     integer,
  pages_done     integer not null default 0,
  scan           text not null default 'none' check (scan in ('none', 'clean', 'infected')),
  note           text check (char_length(note) <= 1000),
  public_no      integer,
  published_at   timestamptz,
  peer_reviewed  boolean not null default false,
  review_count   integer not null default 0,
  snapshot       jsonb,
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (paper_id, public_no)
);
create index research_versions_created_idx on public.research_versions (paper_id, created_at desc);
create index research_versions_created_by_idx on public.research_versions (created_by);
alter table public.research_papers
  add constraint research_papers_current_fk foreign key (current_version_id) references public.research_versions (id) on delete set null,
  add constraint research_papers_published_fk foreign key (published_version_id) references public.research_versions (id) on delete set null;
create index research_papers_current_idx on public.research_papers (current_version_id);
create index research_papers_published_idx on public.research_papers (published_version_id);

create table public.research_pages (
  version_id  uuid not null references public.research_versions (id) on delete cascade,
  page_no     integer not null check (page_no > 0),
  text        text not null default '',
  width       integer not null,
  height      integer not null,
  primary key (version_id, page_no)
);

create table public.research_supplements (
  id          uuid primary key default gen_random_uuid(),
  paper_id    uuid not null references public.research_papers (id) on delete cascade,
  title       text not null check (char_length(title) between 2 and 200),
  filename    text not null check (filename ~ '^[A-Za-z0-9][A-Za-z0-9._ -]{0,119}$'),
  path        text not null,
  mime        text not null check (mime in ('text/csv', 'text/plain', 'application/json', 'image/webp')),
  bytes       integer not null,
  sha256      text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index research_supplements_paper_idx on public.research_supplements (paper_id);
create index research_supplements_created_by_idx on public.research_supplements (created_by);

create table public.research_corrections (
  id          uuid primary key default gen_random_uuid(),
  paper_id    uuid not null references public.research_papers (id) on delete cascade,
  kind        text not null check (kind in ('correction', 'addendum', 'expression-of-concern', 'retraction')),
  body        text not null check (char_length(body) between 10 and 4000),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index research_corrections_paper_idx on public.research_corrections (paper_id, created_at desc);
create index research_corrections_created_by_idx on public.research_corrections (created_by);

-- ---------------------------------------------------------------- review and history
create table public.research_reviews (
  id               uuid primary key default gen_random_uuid(),
  paper_id         uuid not null references public.research_papers (id) on delete cascade,
  version_id       uuid not null references public.research_versions (id) on delete cascade,
  reviewer_id      uuid references auth.users (id) on delete set null,
  assigned_by      uuid references auth.users (id) on delete set null,
  status           text not null default 'invited' check (status in ('invited', 'accepted', 'declined', 'submitted', 'cancelled')),
  no_conflict      boolean not null default false,
  due_on           date,
  recommendation   text check (recommendation in ('accept', 'minor', 'major', 'reject')),
  comments_author  text check (char_length(comments_author) <= 20000),
  comments_editor  text check (char_length(comments_editor) <= 10000),
  created_at       timestamptz not null default now(),
  submitted_at     timestamptz,
  unique (version_id, reviewer_id)
);
create index research_reviews_paper_idx on public.research_reviews (paper_id);
create index research_reviews_reviewer_idx on public.research_reviews (reviewer_id, status);
create index research_reviews_assigned_by_idx on public.research_reviews (assigned_by);

create table public.research_events (
  id           bigint generated always as identity primary key,
  paper_id     uuid not null references public.research_papers (id) on delete cascade,
  actor_id     uuid references auth.users (id) on delete set null,
  kind         text not null check (kind ~ '^[a-z_]+$'),
  from_status  text,
  to_status    text,
  message      text check (char_length(message) <= 5000),
  internal     text check (char_length(internal) <= 5000),
  by_staff     boolean not null default false,
  created_at   timestamptz not null default now()
);
create index research_events_paper_idx on public.research_events (paper_id, id);
create index research_events_actor_idx on public.research_events (actor_id);
comment on column public.research_events.internal is 'Seen by moderators and editors only, never by authors or reviewers.';

-- ---------------------------------------------------------------- articles by researchers
create table public.research_posts (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid not null references public.researchers (user_id) on delete cascade,
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 110),
  title         text not null check (char_length(title) between 3 and 200),
  summary       text not null default '' check (char_length(summary) <= 400),
  body          text not null default '' check (char_length(body) <= 20000),
  status        text not null default 'draft' check (status in ('draft', 'submitted', 'published', 'rejected', 'archived')),
  staff_note    text check (char_length(staff_note) <= 1000),
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index research_posts_author_idx on public.research_posts (author_id, status);
create index research_posts_status_idx on public.research_posts (status, updated_at desc);

-- ---------------------------------------------------------------- readers
create table public.research_bookmarks (
  user_id     uuid not null references auth.users (id) on delete cascade,
  paper_id    uuid not null references public.research_papers (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, paper_id)
);
create index research_bookmarks_paper_idx on public.research_bookmarks (paper_id);
create table public.research_reading (
  user_id     uuid not null references auth.users (id) on delete cascade,
  paper_id    uuid not null references public.research_papers (id) on delete cascade,
  page_no     integer not null check (page_no > 0),
  updated_at  timestamptz not null default now(),
  primary key (user_id, paper_id)
);
create index research_reading_paper_idx on public.research_reading (paper_id);
-- One row per reader, paper and day, so a read is counted once. `reader` is a keyed hash that
-- changes every day; it cannot be turned back into a person or an address.
create table public.research_reads (
  paper_id  uuid not null references public.research_papers (id) on delete cascade,
  day       date not null,
  reader    text not null check (reader ~ '^[0-9a-f]{32}$'),
  primary key (paper_id, day, reader)
);
create index research_reads_day_idx on public.research_reads (day);
create table public.research_follows (
  follower_id    uuid not null references auth.users (id) on delete cascade,
  researcher_id  uuid not null references public.researchers (user_id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (follower_id, researcher_id)
);
create index research_follows_researcher_idx on public.research_follows (researcher_id);
create table public.research_blocks (
  blocker_id  uuid not null references auth.users (id) on delete cascade,
  blocked_id  uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
create index research_blocks_blocked_idx on public.research_blocks (blocked_id);
create table public.research_notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind ~ '^[a-z_]+$'),
  title       text not null check (char_length(title) <= 300),
  href        text not null check (href ~ '^/[a-z]' and char_length(href) <= 300),
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index research_notifications_user_idx on public.research_notifications (user_id, id desc);

create table public.research_reports (
  id             uuid primary key default gen_random_uuid(),
  reporter_id    uuid references auth.users (id) on delete set null,
  target_type    text not null check (target_type in ('paper', 'researcher', 'post')),
  target_id      uuid not null,
  reason         text not null check (reason in ('copyright', 'plagiarism', 'false-data', 'abuse', 'privacy', 'impersonation', 'other')),
  details        text not null check (char_length(details) between 20 and 5000),
  contact_name   text check (char_length(contact_name) <= 120),
  contact_email  text check (char_length(contact_email) <= 254),
  status         text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  resolution     text check (char_length(resolution) <= 2000),
  handled_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index research_reports_status_idx on public.research_reports (status, created_at desc);
create index research_reports_reporter_idx on public.research_reports (reporter_id);
create index research_reports_handled_by_idx on public.research_reports (handled_by);

create table public.research_limits (
  key           text not null,
  window_start  timestamptz not null,
  count         integer not null,
  primary key (key, window_start)
);
create index research_limits_window_idx on public.research_limits (window_start);

-- ---------------------------------------------------------------- privileges: nobody, then the server's file work
do $$
declare t text;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' and (tablename like 'research\_%' or tablename = 'researchers') loop
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
grant select, update on public.research_versions to service_role;
grant select, insert, delete on public.research_pages to service_role;
grant select, insert, delete on public.research_supplements to service_role;

create trigger research_papers_touch before update on public.research_papers
  for each row when (old.read_count = new.read_count) execute function private.touch_updated_at();
create trigger researchers_touch before update on public.researchers for each row execute function private.touch_updated_at();
create trigger research_posts_touch before update on public.research_posts for each row execute function private.touch_updated_at();
create trigger research_reports_touch before update on public.research_reports for each row execute function private.touch_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('research', 'research', false, 52428800, array['application/pdf', 'image/webp', 'text/csv', 'text/plain', 'application/json', 'application/octet-stream'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- No policy on storage.objects for this bucket: only the server's secret key can reach it.

-- =====================================================================================
-- Helpers (private schema, not reachable from outside)
-- =====================================================================================
create function private.research_can(p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select private.has_permission(p) and (
    p in ('research.submit', 'research.review')
    or not (select require_staff_mfa from research_settings)
    or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') = 'aal2');
$$;

create function private.research_must(p text) returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not private.has_permission(p) then raise exception 'You don''t have access to this.' using errcode = '42501'; end if;
  if not private.research_can(p) then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  return auth.uid();
end $$;

create function private.research_member() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not private.is_active() then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  return auth.uid();
end $$;

-- The signed-in user's confirmed address. An unconfirmed one proves nothing.
create function private.research_email() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null;
$$;

create function private.research_refuse(p text) returns void
language plpgsql set search_path = '' as $$ begin raise exception '%', p using errcode = 'P0001'; end $$;

create function private.research_text(p jsonb, k text, n integer) returns text
language sql immutable set search_path = '' as $$ select nullif(left(btrim(p ->> k), n), ''); $$;

create function private.research_list(p jsonb, n integer, len integer) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(v order by o), '{}') from (
    select v, min(o) as o from (
      select left(btrim(value), len) as v, ordinality as o
      from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality) x
    where v <> '' group by v order by min(o) limit n) y;
$$;

create function private.research_slug(p_title text, p_kind text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  base text := btrim(left(btrim(regexp_replace(lower(p_title), '[^a-z0-9]+', '-', 'g'), '-'), 80), '-');
  candidate text;
  taken boolean;
begin
  if char_length(base) < 4 or base in ('paper', 'papers', 'admin', 'submit') then base := btrim(p_kind || '-' || base, '-'); end if;
  candidate := base;
  loop
    execute format('select exists (select 1 from public.%I where slug = $1)', case p_kind when 'paper' then 'research_papers' when 'article' then 'research_posts' else 'researchers' end)
      into taken using candidate;
    exit when not taken;
    candidate := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  end loop;
  return candidate;
end $$;

-- Count one use of something; false once it was used p_max times in this window.
create function private.research_count(p_key text, p_max integer, p_seconds integer) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  insert into research_limits (key, window_start, count)
  values (p_key, to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds), 1)
  on conflict (key, window_start) do update set count = research_limits.count + 1 returning count into n;
  if n = 1 then delete from research_limits where window_start < now() - interval '3 days'; end if;
  return n <= p_max;
end $$;
create function private.research_throttle(p_action text, p_max integer, p_seconds integer) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not private.research_count(p_action || ':' || auth.uid(), p_max, p_seconds) then
    raise exception 'You have done this many times in a short while. Please try again later.' using errcode = '54000';
  end if;
end $$;

create function private.research_is_author(p_paper uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from research_papers where id = p_paper and owner_id = p_user)
      or exists (select 1 from research_authors a left join auth.users u on u.id = p_user
                 where a.paper_id = p_paper and (a.user_id = p_user or a.email = lower(u.email)));
$$;

-- Why the signed-in user may see an unpublished paper: author, staff or reviewer. Null: they may not.
create function private.research_access(p_paper uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when not private.is_active() then null
    when exists (select 1 from research_papers where id = p_paper and owner_id = auth.uid())
      or exists (select 1 from research_authors a where a.paper_id = p_paper and (a.user_id = auth.uid() or a.email = private.research_email())
                   and a.consent <> 'declined') then 'author'
    -- Nobody but the authors sees a draft.
    when private.research_can('research.moderate') and exists (select 1 from research_papers where id = p_paper and status <> 'draft') then 'staff'
    when private.research_can('research.review')
      and exists (select 1 from research_reviews r where r.paper_id = p_paper and r.reviewer_id = auth.uid() and r.status in ('accepted', 'submitted')) then 'reviewer'
  end;
$$;

create function private.research_notify(p_user uuid, p_kind text, p_title text, p_href text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into research_notifications (user_id, kind, title, href)
  select p_user, p_kind, left(p_title, 300), p_href where p_user is not null and p_user is distinct from auth.uid();
$$;

create function private.research_event(p_paper uuid, p_kind text, p_from text, p_to text, p_message text, p_internal text, p_staff boolean) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into research_events (paper_id, actor_id, kind, from_status, to_status, message, internal, by_staff)
  values (p_paper, auth.uid(), p_kind, p_from, p_to, nullif(left(btrim(p_message), 5000), ''), nullif(left(btrim(p_internal), 5000), ''), p_staff);
$$;

-- What still has to be filled in before a paper can be submitted.
create function private.research_missing(p public.research_papers) returns text[]
language sql stable security definer set search_path = public, pg_temp as $$
  select array_remove(array[
    case when char_length(p.title) < 8 then 'title' end,
    case when char_length(p.abstract) < 100 then 'abstract' end,
    case when cardinality(p.keywords) < 3 then 'keywords' end,
    case when p.research_type is null then 'type' end,
    case when cardinality(p.categories) = 0 then 'categories' end,
    case when p.licence is null then 'licence' end,
    case when p.ai_used is null or (p.ai_used and p.ai_statement is null) then 'ai' end,
    case when p.declarations is null then 'declarations' end,
    case when not exists (select 1 from research_authors where paper_id = p.id) then 'authors' end,
    case when not exists (select 1 from research_versions where id = p.current_version_id and status = 'ready') then 'pdf' end
  ], null);
$$;

create function private.research_index(p_paper uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  update research_papers p set search =
    setweight(to_tsvector('pg_catalog.english', p.title) || to_tsvector('pg_catalog.simple', p.title), 'A') ||
    setweight(to_tsvector('pg_catalog.simple', array_to_string(p.keywords || p.tags || p.categories, ' ') || ' ' ||
      coalesce((select string_agg(name, ' ') from research_authors where paper_id = p.id), '')), 'B') ||
    setweight(to_tsvector('pg_catalog.english', p.abstract) || to_tsvector('pg_catalog.simple', p.abstract), 'C')
  where p.id = p_paper;
$$;

-- Public shapes. Never an e-mail address, a user id, a storage path or an internal note.
create function private.research_author_list(p_paper uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', a.name, 'affiliation', a.affiliation, 'orcid', a.orcid, 'corresponding', a.corresponding,
    'profile', case when a.consent = 'confirmed' then r.slug end,
    'verified', a.consent = 'confirmed' and r.identity_verified_at is not null) order by a.position), '[]'::jsonb)
  from research_authors a left join researchers r on r.user_id = a.user_id and r.is_public and r.restricted_at is null
  where a.paper_id = p_paper;
$$;

create function private.research_card(p public.research_papers) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', p.id, 'slug', p.slug, 'title', p.title, 'abstract', left(p.abstract, 360), 'authors', private.research_author_list(p.id),
    'type', p.research_type, 'categories', p.categories, 'tags', p.tags, 'language', p.language, 'licence', p.licence, 'publishedAt', p.published_at,
    'peerReviewed', p.peer_reviewed, 'retracted', p.retracted_at is not null, 'reads', p.read_count, 'version', v.public_no, 'pages', v.page_count)
  from (select 1) x left join research_versions v on v.id = p.published_version_id;
$$;

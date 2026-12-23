-- =====================================================================================
-- AI Blogs (/research/aiblogs): articles written by a few named administrators. See docs/ai-blogs.md. Only adds things.
--
-- Nothing is shared with the members' blog: own tables, own picture bucket, own functions. Only small helpers without
-- data are used from there (blog_doc_ok, blog_images, blog_text, blog_words, blog_slugify), and the editor of the site.
--
-- Security model, as in the blog: no role has a grant on any table and row-level security is on without a policy.
-- Everything goes through public.ai_blog_*, and each of those that isn't about published articles starts with
-- private.ai_blog_must(): an active account whose CONFIRMED e-mail address is in ai_blog_admins, two-step sign-in included
-- wherever the site asks its staff for it. Other administrators have no access. The addresses are personal data and
-- are added by hand (docs/ai-blogs.md), never in a file of this repository.
--
-- To undo: docs/ai-blogs-rollback.sql.
-- =====================================================================================

create table public.ai_blog_admins (
  email     text primary key check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  added_at  timestamptz not null default now()
);
create table public.ai_blog_categories (
  id        uuid primary key default gen_random_uuid(),
  name      text not null unique check (char_length(name) between 2 and 80),
  slug      text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  position  integer not null default 100
);
insert into public.ai_blog_categories (name, slug, position) values ('Insights', 'insights', 10), ('Educational', 'educational', 20), ('Studio', 'studio', 30), ('Projects', 'projects', 40);

-- The working copy: never public.
create table public.ai_blogs (
  id               uuid primary key default gen_random_uuid(),
  author_id        uuid references auth.users (id) on delete set null,
  title            text not null default '' check (char_length(title) <= 200),
  subtitle         text not null default '' check (char_length(subtitle) <= 300),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 110),
  slug_auto        boolean not null default true,
  content_json     jsonb not null default '{"type":"doc","content":[]}'::jsonb check (jsonb_typeof(content_json) = 'object' and octet_length(content_json::text) <= 1000000),
  excerpt          text not null default '' check (char_length(excerpt) <= 400),
  citations        jsonb not null default '[]'::jsonb check (jsonb_typeof(citations) = 'array' and octet_length(citations::text) <= 60000),
  cover_image      uuid,
  cover_alt        text not null default '' check (char_length(cover_alt) <= 300),
  category_id      uuid references public.ai_blog_categories (id) on delete set null,
  tags             text[] not null default '{}' check (cardinality(tags) <= 8),
  status           text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'unpublished', 'archived')),
  seo_title        text not null default '' check (char_length(seo_title) <= 70),
  seo_description  text not null default '' check (char_length(seo_description) <= 200),
  reading_time     integer not null default 1,
  word_count       integer not null default 0,
  version          integer not null default 1,
  last_save_key    uuid,
  last_editor      uuid references auth.users (id) on delete set null,
  scheduled_at     timestamptz,
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);
create index ai_blogs_updated_idx on public.ai_blogs (updated_at desc);
create index ai_blogs_author_idx on public.ai_blogs (author_id);
create index ai_blogs_editor_idx on public.ai_blogs (last_editor);
create index ai_blogs_category_idx on public.ai_blogs (category_id);

create table public.ai_blog_slugs (
  slug     text primary key,
  blog_id  uuid not null references public.ai_blogs (id) on delete cascade
);
create index ai_blog_slugs_blog_idx on public.ai_blog_slugs (blog_id);
create table public.ai_blog_assets (
  id            uuid primary key,
  blog_id       uuid not null references public.ai_blogs (id) on delete cascade,
  uploader_id   uuid references auth.users (id) on delete set null,
  storage_path  text not null unique check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  file_size     integer not null check (file_size > 0),
  width         integer not null check (width between 1 and 4000),
  height        integer not null check (height between 1 and 12000),
  widths        integer[] not null check (cardinality(widths) between 1 and 4),
  created_at    timestamptz not null default now()
);
create index ai_blog_assets_blog_idx on public.ai_blog_assets (blog_id);
create index ai_blog_assets_uploader_idx on public.ai_blog_assets (uploader_id);
alter table public.ai_blogs add constraint ai_blogs_cover_fkey foreign key (cover_image) references public.ai_blog_assets (id) on delete set null;
create index ai_blogs_cover_idx on public.ai_blogs (cover_image);

-- What readers see: one row while an article is public or waits for its date.
create table public.ai_blog_publications (
  blog_id          uuid primary key references public.ai_blogs (id) on delete cascade,
  version          integer not null,
  title            text not null,
  subtitle         text not null,
  slug             text not null unique,
  content_json     jsonb not null,
  excerpt          text not null,
  citations        jsonb not null,
  cover_image      uuid references public.ai_blog_assets (id) on delete set null,
  cover_alt        text not null,
  category_id      uuid references public.ai_blog_categories (id) on delete set null,
  tags             text[] not null,
  assets           uuid[] not null,
  seo_title        text not null,
  seo_description  text not null,
  reading_time     integer not null,
  word_count       integer not null,
  published_at     timestamptz not null,
  updated_at       timestamptz not null default now()
);
create index ai_blog_publications_new_idx on public.ai_blog_publications (published_at desc, blog_id);
create index ai_blog_publications_category_idx on public.ai_blog_publications (category_id);
create index ai_blog_publications_cover_idx on public.ai_blog_publications (cover_image);

create table public.ai_blog_revisions (
  id                uuid primary key default gen_random_uuid(),
  blog_id           uuid not null references public.ai_blogs (id) on delete cascade,
  editor_id         uuid references auth.users (id) on delete set null,
  revision_number   integer not null,
  version           integer not null,
  kind              text not null check (kind in ('auto', 'saved', 'published')),
  title_snapshot    text not null,
  content_snapshot  jsonb not null,
  details           jsonb not null,
  change_summary    text check (char_length(change_summary) <= 300),
  created_at        timestamptz not null default now(),
  unique (blog_id, revision_number)
);
create index ai_blog_revisions_editor_idx on public.ai_blog_revisions (editor_id);
-- Who did what. It outlasts the article, so there is no foreign key to it.
create table public.ai_blog_actions (
  id          bigint generated always as identity primary key,
  admin_id    uuid references auth.users (id) on delete set null,
  blog_id     uuid not null,
  title       text not null,
  action      text not null check (action ~ '^[a-z]+$'),
  created_at  timestamptz not null default now()
);
create index ai_blog_actions_admin_idx on public.ai_blog_actions (admin_id);
create table public.ai_blog_file_trash (
  storage_path  text primary key,
  widths        integer[] not null,
  added_at      timestamptz not null default now()
);

do $$
declare t text;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' and (tablename like 'ai\_blog\_%' or tablename = 'ai_blogs') loop
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create function private.ai_blog_log_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.admin_id is null and old.admin_id is not null and to_jsonb(new) - 'admin_id' = to_jsonb(old) - 'admin_id' then return new; end if;
  raise exception 'The record of administrators'' actions can''t be changed.' using errcode = '42501';
end $$;
create trigger ai_blog_actions_guard before update or delete on public.ai_blog_actions for each row execute function private.ai_blog_log_guard();
create function private.ai_blog_asset_gone() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into ai_blog_file_trash (storage_path, widths) values (old.storage_path, old.widths) on conflict do nothing;
  return null;
end $$;
create trigger ai_blog_assets_gone after delete on public.ai_blog_assets for each row execute function private.ai_blog_asset_gone();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ai-blogs', 'ai-blogs', false, 8388608, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ------------------------------------------------------------------------------- who is asking
create function private.ai_blog_can() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select private.is_active() and exists (select 1 from ai_blog_admins where email = private.research_email());
$$;
create function private.ai_blog_ready() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select private.ai_blog_can() and (not (select require_staff_mfa from research_settings) or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') = 'aal2');
$$;
create function private.ai_blog_must() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not private.ai_blog_can() then raise exception 'You don''t have access to this.' using errcode = '42501'; end if;
  if not private.ai_blog_ready() then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  return auth.uid();
end $$;
-- Lock an article for a change. The rights come first, so nobody else learns whether it exists.
create function private.ai_blog_open(p_id uuid) returns public.ai_blogs
language plpgsql security definer set search_path = public, pg_temp as $$
declare b ai_blogs; me uuid := private.ai_blog_must();
begin
  select * into b from ai_blogs where id = p_id for update;
  if not found then perform private.research_refuse('That article is no longer available.'); end if;
  return b;
end $$;
create function private.ai_blog_log(b public.ai_blogs, p_action text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into ai_blog_actions (admin_id, blog_id, title, action) values (auth.uid(), b.id, b.title, p_action);
$$;

-- ------------------------------------------------------------------------------- shapes
-- 'ai' tells the site which picture address to use.
create function private.ai_blog_picture(p_asset uuid, p_alt text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', id, 'alt', coalesce(p_alt, ''), 'width', width, 'height', height, 'widths', to_jsonb(widths), 'ai', true) from ai_blog_assets where id = p_asset;
$$;
create function private.ai_blog_pictures(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(id, jsonb_build_object('width', width, 'height', height, 'widths', to_jsonb(widths), 'ai', true)), '{}'::jsonb) from ai_blog_assets where id = any (p_ids);
$$;
create function private.ai_blog_byline(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select private.blog_byline(r) from researchers r where r.user_id = p_user),
    jsonb_build_object('name', coalesce((select nullif(btrim(display_name), '') from profiles where id = p_user), 'Kalyan'), 'slug', null, 'headline', null, 'photo', null, 'verified', false));
$$;
create function private.ai_blog_details(b public.ai_blogs) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('subtitle', b.subtitle, 'excerpt', b.excerpt, 'references', b.citations, 'cover', b.cover_image, 'coverAlt', b.cover_alt, 'category', b.category_id, 'seoTitle', b.seo_title, 'seoDescription', b.seo_description, 'tags', to_jsonb(b.tags));
$$;
create function private.ai_blog_state(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', b.id, 'version', b.version, 'status', b.status, 'slug', b.slug, 'slugAuto', b.slug_auto, 'wordCount', b.word_count, 'readingTime', b.reading_time, 'updatedAt', b.updated_at,
    'held', false, 'scheduledAt', b.scheduled_at, 'publishedAt', b.published_at, 'deleted', b.deleted_at is not null,
    'live', (select jsonb_build_object('version', p.version, 'slug', p.slug, 'at', p.published_at) from ai_blog_publications p where p.blog_id = b.id))
  from ai_blogs b where b.id = p_id;
$$;
create view private.ai_blog_public as
  select p.*, b.author_id from public.ai_blog_publications p join public.ai_blogs b on b.id = p.blog_id where p.published_at <= now() and b.deleted_at is null;
revoke all on private.ai_blog_public from public, anon, authenticated, service_role;
create function private.ai_blog_card(p_blog uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', p.blog_id, 'slug', p.slug, 'title', p.title, 'subtitle', p.subtitle, 'excerpt', p.excerpt, 'cover', private.ai_blog_picture(p.cover_image, p.cover_alt),
    'category', (select jsonb_build_object('slug', slug, 'name', name) from ai_blog_categories where id = p.category_id), 'author', private.ai_blog_byline(p.author_id),
    'publishedAt', p.published_at, 'readingTime', p.reading_time, 'reads', 0, 'featured', false)
  from private.ai_blog_public p where p.blog_id = p_blog;
$$;

-- ------------------------------------------------------------------------------- addresses and versions
create function private.ai_blog_slug_free(p_slug text, p_blog uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_slug not in ('aiblogpage', 'new', 'write', 'edit', 'admin', 'manage')
    and not exists (select 1 from ai_blogs where slug = p_slug and id is distinct from p_blog)
    and not exists (select 1 from ai_blog_slugs where slug = p_slug and blog_id is distinct from p_blog);
$$;
create function private.ai_blog_slug(p_title text, p_blog uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare base text := private.blog_slugify(p_title, 80); s text;
begin
  perform pg_advisory_xact_lock(hashtext('kalyan:ai-blog-slugs'));
  if char_length(base) < 4 then base := 'article'; else s := base; end if;
  while s is null or not private.ai_blog_slug_free(s, p_blog) loop s := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6); end loop;
  return s;
end $$;
create function private.ai_blog_revise(b public.ai_blogs, p_kind text, p_editor uuid, p_summary text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v ai_blog_revisions; note text := nullif(left(btrim(p_summary), 300), '');
begin
  select * into v from ai_blog_revisions where blog_id = b.id order by revision_number desc limit 1;
  if v.version = b.version then
    if p_kind <> 'auto' and v.kind in ('auto', 'saved') then update ai_blog_revisions set kind = p_kind, change_summary = coalesce(note, change_summary) where id = v.id; end if;
    return;
  end if;
  -- Autosaves happen every few seconds; one of them in ten minutes is kept.
  if p_kind = 'auto' and v.editor_id is not distinct from p_editor and v.created_at > now() - interval '10 minutes' then return; end if;
  insert into ai_blog_revisions (blog_id, editor_id, revision_number, version, kind, title_snapshot, content_snapshot, details, change_summary)
  values (b.id, p_editor, coalesce(v.revision_number, 0) + 1, b.version, p_kind, b.title, b.content_json, private.ai_blog_details(b), note);
  delete from ai_blog_revisions where id in (select id from (select id, kind, row_number() over (partition by kind order by revision_number desc) as n from ai_blog_revisions where blog_id = b.id and kind in ('auto', 'saved')) x
    where n > case kind when 'auto' then 50 else 100 end);
end $$;
create function private.ai_blog_take_down(p_blog uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from ai_blog_publications where blog_id = p_blog;
  update ai_blogs set scheduled_at = null, published_at = case when published_at <= now() then published_at end where id = p_blog;
$$;
-- Articles whose date has come are public by their date alone (private.ai_blog_public); this writes it down.
create function private.ai_blog_settle() returns void
language sql security definer set search_path = public, pg_temp as $$
  update ai_blogs set status = 'published', scheduled_at = null where status = 'scheduled' and scheduled_at <= now();
$$;

-- ------------------------------------------------------------------------------- the administrators' desk
create function public.ai_blog_me() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when private.is_active() then jsonb_build_object('id', auth.uid(), 'manage', private.ai_blog_can(), 'needsMfa', private.ai_blog_can() and not private.ai_blog_ready(),
    'profile', case when private.ai_blog_can() then private.ai_blog_byline(auth.uid()) || jsonb_build_object('public', true, 'restricted', false) end, 'name', (select display_name from profiles where id = auth.uid()),
    'blocked', false, 'direct', private.ai_blog_ready(), 'open', true) end;
$$;
create function public.ai_blog_choices() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.ai_blog_must();
begin
  return jsonb_build_object('categories', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'name', name, 'parent', null) order by position, name), '[]'::jsonb) from ai_blog_categories),
    'tags', (select coalesce(jsonb_agg(t order by t), '[]'::jsonb) from (select distinct unnest(tags) as t from ai_blogs limit 200) x));
end $$;

create function public.ai_blog_save(p_id uuid, p_version integer, p jsonb, p_key uuid, p_manual boolean default false, p_summary text default null, p_keep boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.ai_blog_must(); b ai_blogs; n ai_blogs; want text := nullif(btrim(p ->> 'slug'), '');
begin
  if p_id is null then
    select * into b from ai_blogs where author_id = me and last_save_key = p_key;
    if found then return private.ai_blog_state(b.id); end if;
    perform private.research_throttle('ai_blog_new', 60, 86400);
    insert into ai_blogs (author_id, slug, last_editor, version, last_save_key) values (me, private.ai_blog_slug('', null), me, 0, p_key) returning * into b;
    perform private.ai_blog_log(b, 'create');
  else
    b := private.ai_blog_open(p_id);
    if b.last_save_key = p_key and b.version = p_version + 1 then return private.ai_blog_state(b.id); end if;
    if b.version is distinct from p_version then raise exception 'This article was changed somewhere else.' using errcode = 'BL001'; end if;
  end if;
  if b.deleted_at is not null then perform private.research_refuse('This article is in the trash. Restore it first.'); end if;
  if b.status not in ('draft', 'unpublished', 'published') then perform private.research_refuse('Take the article back before you change it.'); end if;
  perform private.research_throttle('ai_blog_save', 1200, 3600);
  if private.blog_doc_ok(p -> 'content') is not true then perform private.research_refuse('This article holds something that can''t be saved.'); end if;

  n := b;
  n.title := left(btrim(coalesce(p ->> 'title', '')), 200);
  n.subtitle := left(btrim(coalesce(p ->> 'subtitle', '')), 300);
  n.content_json := p -> 'content';
  n.excerpt := left(btrim(coalesce(p ->> 'excerpt', '')), 400);
  n.seo_title := left(btrim(coalesce(p ->> 'seoTitle', '')), 70);
  n.seo_description := left(btrim(coalesce(p ->> 'seoDescription', '')), 200);
  n.cover_image := (p ->> 'cover')::uuid;
  n.cover_alt := left(btrim(coalesce(p ->> 'coverAlt', '')), 300);
  n.category_id := (p ->> 'category')::uuid;
  n.tags := private.research_list(p -> 'tags', 8, 40);
  n.citations := (select coalesce(jsonb_agg(jsonb_build_object('text', left(btrim(x ->> 'text'), 600), 'url', case when x ->> 'url' ~* '^https?://\S+$' then left(x ->> 'url', 500) end)), '[]'::jsonb)
    from (select x from jsonb_array_elements(case when jsonb_typeof(p -> 'references') = 'array' then p -> 'references' else '[]'::jsonb end) x where btrim(coalesce(x ->> 'text', '')) <> '' limit 60) y);
  if n.cover_image is not null and not exists (select 1 from ai_blog_assets where id = n.cover_image and blog_id = b.id) then perform private.research_refuse('A picture in this article is missing. Please add it again.'); end if;
  if n.category_id is not null and not exists (select 1 from ai_blog_categories where id = n.category_id) then perform private.research_refuse('That category isn''t available.'); end if;
  if want is not null and want <> b.slug then
    if want !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(want) not between 3 and 100 then perform private.research_refuse('An address has 3 to 100 small letters, digits or single hyphens.'); end if;
    perform pg_advisory_xact_lock(hashtext('kalyan:ai-blog-slugs'));
    if not private.ai_blog_slug_free(want, b.id) then perform private.research_refuse('That address is taken.'); end if;
    n.slug := want; n.slug_auto := false;
  elsif want is null and b.published_at is null and (n.title <> b.title or not b.slug_auto) then
    n.slug := private.ai_blog_slug(n.title, b.id); n.slug_auto := true;
  end if;

  if to_jsonb(n) is distinct from to_jsonb(b) then
    -- A colleague's text, or a newer one that somebody chose to replace: keep what is there first.
    if (p_keep or b.last_editor is distinct from me) and b.version > 0 then perform private.ai_blog_revise(b, 'saved', b.last_editor, null); end if;
    n.word_count := private.blog_words(private.blog_text(n.content_json));
    update ai_blogs set title = n.title, subtitle = n.subtitle, content_json = n.content_json, excerpt = n.excerpt, seo_title = n.seo_title, seo_description = n.seo_description, cover_image = n.cover_image, cover_alt = n.cover_alt,
      category_id = n.category_id, tags = n.tags, citations = n.citations, slug = n.slug, slug_auto = n.slug_auto, word_count = n.word_count, reading_time = greatest(1, ceil(n.word_count / 200.0)), version = b.version + 1, updated_at = now(),
      last_save_key = p_key, last_editor = me
    where id = b.id returning * into n;
  end if;
  perform private.ai_blog_revise(n, case when p_manual then 'saved' else 'auto' end, me, p_summary);
  return private.ai_blog_state(b.id);
end $$;

-- Publish now, or on a date. Changes to a published article reach readers by this too.
create function public.ai_blog_submit(p_id uuid, p_version integer, p_at timestamptz default null, p_summary text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.ai_blog_must(); b ai_blogs := private.ai_blog_open(p_id); missing text[]; pictures uuid[]; words text; at_ timestamptz;
begin
  if b.version is distinct from p_version then raise exception 'This article was changed somewhere else.' using errcode = 'BL001'; end if;
  if b.deleted_at is not null or b.status not in ('draft', 'unpublished', 'published') then perform private.research_refuse('This isn''t possible any more.'); end if;
  if b.status = 'published' and exists (select 1 from ai_blog_publications where blog_id = b.id and version = b.version) then perform private.research_refuse('There are no changes to publish.'); end if;
  missing := array_remove(array[case when char_length(b.title) < 5 then 'a title' end, case when b.word_count < 50 then 'at least 50 words' end, case when b.category_id is null then 'a category' end], null);
  if cardinality(missing) > 0 then perform private.research_refuse('Still needed: ' || array_to_string(missing, ', ') || '.'); end if;
  pictures := private.blog_images(b.content_json);
  if exists (select unnest(pictures) except select id from ai_blog_assets where blog_id = b.id) then perform private.research_refuse('A picture in this article is missing. Please add it again.'); end if;
  if p_at > now() then
    if p_at > now() + interval '1 year' then perform private.research_refuse('Choose a date within a year.'); end if;
    if exists (select 1 from ai_blog_publications where blog_id = b.id and published_at <= now()) then perform private.research_refuse('This article is public already. Publish the changes now, or take it down first.'); end if;
    at_ := p_at;
  else at_ := case when b.published_at <= now() then b.published_at else now() end; end if;
  words := left(private.blog_text(b.content_json), 2000);
  perform private.ai_blog_revise(b, 'published', me, p_summary);
  insert into ai_blog_publications (blog_id, version, title, subtitle, slug, content_json, excerpt, citations, cover_image, cover_alt, category_id, tags, assets, seo_title, seo_description, reading_time, word_count, published_at)
  values (b.id, b.version, b.title, b.subtitle, b.slug, b.content_json, coalesce(nullif(b.excerpt, ''), nullif(b.subtitle, ''), regexp_replace(left(regexp_replace(words, '\s+', ' ', 'g'), 220), '\s\S*$', '…')), b.citations,
    b.cover_image, b.cover_alt, b.category_id, b.tags, array_remove(pictures || b.cover_image, null), b.seo_title, b.seo_description, b.reading_time, b.word_count, at_)
  on conflict (blog_id) do update set version = excluded.version, title = excluded.title, subtitle = excluded.subtitle, slug = excluded.slug, content_json = excluded.content_json, excerpt = excluded.excerpt, citations = excluded.citations,
    cover_image = excluded.cover_image, cover_alt = excluded.cover_alt, category_id = excluded.category_id, tags = excluded.tags, assets = excluded.assets, seo_title = excluded.seo_title, seo_description = excluded.seo_description,
    reading_time = excluded.reading_time, word_count = excluded.word_count, published_at = excluded.published_at, updated_at = now();
  insert into ai_blog_slugs (slug, blog_id) values (b.slug, b.id) on conflict (slug) do nothing;
  update ai_blogs set status = case when at_ > now() then 'scheduled' else 'published' end, scheduled_at = case when at_ > now() then at_ end, published_at = at_, slug_auto = false where id = b.id;
  perform private.ai_blog_log(b, case when at_ > now() then 'schedule' else 'publish' end);
  return private.ai_blog_state(b.id);
end $$;

create function public.ai_blog_act(p_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b ai_blogs := private.ai_blog_open(p_id); nope constant text := 'This isn''t possible any more.';
begin
  if (b.deleted_at is not null) <> (p_action in ('restore', 'purge')) then perform private.research_refuse(nope); end if;
  case p_action
    when 'withdraw' then
      if b.status <> 'scheduled' then perform private.research_refuse(nope); end if;
      perform private.ai_blog_take_down(b.id);
      update ai_blogs set status = 'draft' where id = b.id;
    when 'unpublish' then
      if not exists (select 1 from private.ai_blog_public where blog_id = b.id) then perform private.research_refuse(nope); end if;
      perform private.ai_blog_take_down(b.id);
      update ai_blogs set status = 'unpublished' where id = b.id;
    when 'archive' then
      perform private.ai_blog_take_down(b.id);
      update ai_blogs set status = 'archived' where id = b.id;
    when 'unarchive' then
      if b.status <> 'archived' then perform private.research_refuse(nope); end if;
      update ai_blogs set status = case when published_at is null then 'draft' else 'unpublished' end where id = b.id;
    when 'delete' then
      perform private.ai_blog_take_down(b.id);
      update ai_blogs set status = case when published_at is null then 'draft' else 'unpublished' end, deleted_at = now() where id = b.id;
    when 'restore' then update ai_blogs set deleted_at = null where id = b.id;
    when 'purge' then delete from ai_blogs where id = b.id;
    else perform private.research_refuse('Unknown action.');
  end case;
  perform private.ai_blog_log(b, p_action);
  return private.ai_blog_state(b.id);
end $$;

create function public.ai_blog_mine(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.ai_blog_must(); show text := coalesce(p ->> 'show', 'all'); part text := '%' || replace(replace(replace(coalesce(private.research_text(p, 'q', 100), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  sort text := coalesce(p ->> 'sort', 'edited'); skip integer := (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * 10; items jsonb; total bigint;
begin
  perform private.ai_blog_settle();
  with found as (
    select b.*, count(*) over () as n, row_number() over (order by case when sort = 'title' then lower(b.title) end, case when sort = 'created' then b.created_at end desc nulls last, b.updated_at desc, b.id) as place
    from ai_blogs b
    where b.title ilike part and (b.deleted_at is not null) = (show = 'trash')
      and case show when 'drafts' then b.status in ('draft', 'unpublished') when 'published' then b.status = 'published' when 'scheduled' then b.status = 'scheduled' when 'archived' then b.status = 'archived' else true end
      and (p ->> 'category' is null or b.category_id = (p ->> 'category')::uuid)
    order by place limit 10 offset skip)
  select coalesce(max(n), 0), coalesce(jsonb_agg(private.ai_blog_state(id) || jsonb_build_object('title', title, 'reads', 0, 'cover', private.ai_blog_picture(cover_image, cover_alt), 'ownDelete', true,
    'author', private.ai_blog_byline(author_id) ->> 'name', 'category', (select name from ai_blog_categories c where c.id = found.category_id)) order by place), '[]'::jsonb) into total, items from found;
  return jsonb_build_object('total', total, 'items', items, 'stats', (select jsonb_build_object('total', count(*) filter (where deleted_at is null), 'published', count(*) filter (where deleted_at is null and status = 'published'),
    'drafts', count(*) filter (where deleted_at is null and status in ('draft', 'unpublished')), 'scheduled', count(*) filter (where deleted_at is null and status = 'scheduled')) from ai_blogs));
end $$;

create function public.ai_blog_editor(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b ai_blogs;
begin
  perform private.ai_blog_must();
  perform private.ai_blog_settle();
  b := private.ai_blog_open(p_id);
  return private.ai_blog_state(b.id) || private.ai_blog_details(b) || jsonb_build_object('title', b.title, 'content', b.content_json, 'createdAt', b.created_at, 'author', private.ai_blog_byline(b.author_id) || jsonb_build_object('id', b.author_id, 'public', true),
    'pictures', private.ai_blog_pictures(private.blog_images(b.content_json) || b.cover_image), 'reviews', '[]'::jsonb, 'own', true, 'direct', true);
end $$;
create function public.ai_blog_history(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b ai_blogs := private.ai_blog_open(p_id);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('no', v.revision_number, 'version', v.version, 'kind', v.kind, 'title', v.title_snapshot, 'summary', v.change_summary, 'at', v.created_at,
    'editor', case when v.editor_id = b.author_id then 'author' else 'editor' end) order by v.revision_number desc), '[]'::jsonb) from (select * from ai_blog_revisions where blog_id = b.id order by revision_number desc limit 200) v);
end $$;
create function public.ai_blog_revision(p_id uuid, p_no integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b ai_blogs := private.ai_blog_open(p_id);
begin
  return (select v.details || jsonb_build_object('no', v.revision_number, 'title', v.title_snapshot, 'content', v.content_snapshot, 'at', v.created_at, 'pictures', private.ai_blog_pictures(private.blog_images(v.content_snapshot) || (v.details ->> 'cover')::uuid))
    from ai_blog_revisions v where v.blog_id = b.id and v.revision_number = p_no);
end $$;

-- ------------------------------------------------------------------------------- pictures
create function public.ai_blog_asset_may(p_blog uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare b ai_blogs := private.ai_blog_open(p_blog);
begin
  if b.deleted_at is not null or b.status not in ('draft', 'unpublished', 'published') then perform private.research_refuse('Take the article back before you change it.'); end if;
  if (select count(*) from ai_blog_assets where blog_id = b.id) >= 200 then perform private.research_refuse('An article can hold up to 200 pictures.'); end if;
  perform private.research_throttle('ai_blog_asset', 200, 86400);
end $$;
create function public.ai_blog_asset_add(p_id uuid, p_blog uuid, p_user uuid, p_size integer, p_width integer, p_height integer, p_widths jsonb, p_alt text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into ai_blog_assets (id, blog_id, uploader_id, storage_path, file_size, width, height, widths)
  values (p_id, p_blog, p_user, p_blog || '/' || p_id, p_size, p_width, p_height, array(select w::integer from jsonb_array_elements_text(p_widths) w));
$$;
create function public.ai_blog_asset_public(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('path', a.storage_path, 'widths', to_jsonb(a.widths)) from ai_blog_assets a
  where a.id = p_id and exists (select 1 from private.ai_blog_public p where p.blog_id = a.blog_id and p.assets @> array[a.id]);
$$;
create function public.ai_blog_asset_private(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('path', storage_path, 'widths', to_jsonb(widths)) from ai_blog_assets where id = p_id and private.ai_blog_ready();
$$;
create function public.ai_blog_orphans(p_blog uuid default null) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  delete from ai_blog_assets a where a.created_at < now() - interval '1 day' and (p_blog is null or a.blog_id = p_blog)
    and not exists (select 1 from ai_blogs b where b.id = a.blog_id and (b.cover_image = a.id or a.id = any (private.blog_images(b.content_json))))
    and not exists (select 1 from ai_blog_publications p where p.blog_id = a.blog_id and p.assets @> array[a.id])
    and not exists (select 1 from ai_blog_revisions v where v.blog_id = a.blog_id and (v.details ->> 'cover' = a.id::text or a.id = any (private.blog_images(v.content_snapshot))));
  get diagnostics n = row_count;
  return n;
end $$;
create function public.ai_blog_trash_list() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', storage_path, 'widths', to_jsonb(widths))), '[]'::jsonb) from (select * from ai_blog_file_trash order by added_at limit 100) t;
$$;
create function public.ai_blog_trash_done(p_paths text[]) returns void
language sql security definer set search_path = public, pg_temp as $$ delete from ai_blog_file_trash where storage_path = any (p_paths); $$;

-- ------------------------------------------------------------------------------- readers
create function public.ai_blog_list() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(private.ai_blog_card(blog_id) order by published_at desc, blog_id), '[]'::jsonb) from (select blog_id, published_at from private.ai_blog_public order by published_at desc, blog_id limit 200) x;
$$;
create function public.ai_blog_article(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare x record;
begin
  select * into x from private.ai_blog_public where slug = p_slug;
  if not found then
    return (select jsonb_build_object('moved', p.slug) from ai_blog_slugs s join private.ai_blog_public p on p.blog_id = s.blog_id where s.slug = p_slug and p.slug <> p_slug);
  end if;
  return private.ai_blog_card(x.blog_id) || jsonb_build_object('papers', '[]'::jsonb, 'content', x.content_json, 'references', x.citations, 'updatedAt', x.updated_at, 'wordCount', x.word_count, 'seoTitle', x.seo_title, 'seoDescription', x.seo_description,
    'pictures', private.ai_blog_pictures(x.assets), 'tags', (select coalesce(jsonb_agg(jsonb_build_object('slug', t, 'name', t) order by o), '[]'::jsonb) from unnest(x.tags) with ordinality u(t, o)),
    'related', (select coalesce(jsonb_agg(private.ai_blog_card(blog_id) order by near desc, published_at desc), '[]'::jsonb) from (
      select blog_id, published_at, (category_id is not distinct from x.category_id)::integer as near from private.ai_blog_public where blog_id <> x.blog_id order by near desc, published_at desc limit 8) y));
end $$;

-- ------------------------------------------------------------------------------- who may call what
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname as name, n.nspname as area from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where p.proname like 'ai\_blog\_%' and n.nspname in ('public', 'private') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if f.area = 'private' then continue; end if;
    if f.name in ('ai_blog_list', 'ai_blog_article', 'ai_blog_asset_add', 'ai_blog_asset_public', 'ai_blog_orphans', 'ai_blog_trash_list', 'ai_blog_trash_done') then
      execute format('grant execute on function %s to service_role', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- =====================================================================================
-- KALYAN Blogs, part 2 of 2: every rule about who may do what.
-- See BLOG_SYSTEM_ARCHITECTURE.md. Runs after 20261223100000_blog_tables.sql.
--
-- Functions for signed-in people run with auth.uid(). Functions about published articles give everybody the same
-- answer, are called by the web server only (service_role) and may therefore be cached.
-- Error codes: P0001 a refusal to show, 42501 not allowed, 54000 too often, BL001 somebody saved in between.
-- =====================================================================================

-- ------------------------------------------------------------------------------- the text of an article
-- A backstop: the web server already cleans the document (lib/blogs/doc.ts). Only known parts, only safe links.
create function private.blog_doc_ok(c jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select c ->> 'type' = 'doc'
    and not exists (select 1 from jsonb_path_query(c, 'strict $.**.type') t(v) where jsonb_typeof(v) = 'string' and v #>> '{}' not in
      ('doc', 'paragraph', 'text', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'codeBlock', 'hardBreak', 'horizontalRule', 'image', 'table', 'tableRow', 'tableHeader', 'tableCell',
       'bold', 'italic', 'underline', 'strike', 'code', 'link'))
    and not exists (select 1 from jsonb_path_query(c, 'strict $.**.href') h(v) where v #>> '{}' !~* '^(https?://|mailto:|#|/([^/\\]|$))')
    and not exists (select 1 from jsonb_path_query(c, 'strict $.**.src') s(v));
$$;
create function private.blog_images(c jsonb) returns uuid[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct (v #>> '{}')::uuid), '{}') from jsonb_path_query(c, 'strict $.** ? (@.type == "image")') i(n), jsonb_path_query(n, 'lax $.attrs.asset') a(v)
  where v #>> '{}' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
$$;
-- The words, one line per paragraph. A word with a bold letter in it stays one word.
create function private.blog_text(c jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(line, E'\n' order by o), '') from (
    select o, (select string_agg(coalesce(x ->> 'text', ' '), '' order by i) from jsonb_array_elements(b -> 'content') with ordinality e(x, i)) as line
    from jsonb_path_query(c, 'strict $.** ? (@.content[*].type == "text")') with ordinality q(b, o)) l;
$$;
create function private.blog_words(t text) returns integer
language sql immutable set search_path = '' as $$ select count(*)::integer from regexp_matches(t, '\S*[^\s[:punct:]–—…•“”‘’।॥]\S*', 'g'); $$;

-- ------------------------------------------------------------------------------- addresses
create function private.blog_slug_free(p_slug text, p_blog uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_slug not in ('new', 'write', 'edit', 'admin', 'search', 'category', 'categories', 'tag', 'tags', 'author', 'feed', 'rss', 'preview', 'drafts', 'api')
    and not exists (select 1 from blogs where slug = p_slug and id is distinct from p_blog)
    and not exists (select 1 from blog_slugs where slug = p_slug and blog_id is distinct from p_blog);
$$;
create function private.blog_slugify(p text, n integer) returns text
language sql immutable set search_path = '' as $$
  select btrim(left(btrim(regexp_replace(lower(regexp_replace(normalize(coalesce(p, ''), NFD), '[\u0300-\u036f]', '', 'g')), '[^a-z0-9]+', '-', 'g'), '-'), n), '-');
$$;
create function private.blog_slug(p_title text, p_blog uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare base text := private.blog_slugify(p_title, 80); s text;
begin
  perform pg_advisory_xact_lock(hashtext('kalyan:blog-slugs'));
  if char_length(base) < 4 then base := 'article'; else s := base; end if;
  while s is null or not private.blog_slug_free(s, p_blog) loop s := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6); end loop;
  return s;
end $$;

-- ------------------------------------------------------------------------------- who is asking
create function private.blog_author_must() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); r researchers;
begin
  select * into r from researchers where user_id = me;
  if not found then perform private.research_refuse('Create your professional profile first.'); end if;
  if r.restricted_at is not null then raise exception 'Your profile is restricted at the moment.' using errcode = '42501'; end if;
  if exists (select 1 from blog_authors where user_id = me and publishing = 'blocked') then raise exception 'You can''t send in articles at the moment.' using errcode = '42501'; end if;
  return me;
end $$;

-- May this author publish without a review? Administrators may (two-step sign-in included).
create function private.blog_direct(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select (p_user = auth.uid() and private.research_can('blog.manage')) or (
    not (select review_all from blog_settings)
    and case coalesce((select publishing from blog_authors where user_id = p_user), 'default')
      when 'direct' then true
      when 'default' then (select count(distinct v.blog_id) from blog_reviews v join blogs b on b.id = v.blog_id where b.author_id = p_user and v.decision = 'approved' and v.reviewer_id is distinct from p_user)
                          >= (select trusted_after from blog_settings)
      else false end);
$$;

-- Lock an article for a change by its author or an administrator. Anyone else learns nothing about it.
create function private.blog_open(p_id uuid) returns public.blogs
language plpgsql security definer set search_path = public, pg_temp as $$
declare b blogs; me uuid := private.research_member();
begin
  select * into b from blogs where id = p_id for update;
  if not found or (b.author_id <> me and not private.has_permission('blog.manage')) then perform private.research_refuse('That article is no longer available.'); end if;
  if b.author_id <> me then perform private.research_must('blog.manage'); end if;
  return b;
end $$;
create function private.blog_same(b public.blogs, p_version integer) returns void
language plpgsql set search_path = '' as $$
begin
  if b.version is distinct from p_version then raise exception 'This article was changed somewhere else.' using errcode = 'BL001'; end if;
end $$;

create function private.blog_brief(b public.blogs) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('status', b.status, 'version', b.version, 'live', exists (select 1 from blog_publications where blog_id = b.id), 'featured', b.featured, 'held', b.held, 'deleted', b.deleted_at is not null);
$$;
create function private.blog_log(p_blog uuid, p_action text, p_old jsonb, p_new jsonb) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into blog_admin_actions (admin_id, blog_id, action, previous_state, new_state) values (auth.uid(), p_blog, p_action, coalesce(p_old, '{}'::jsonb), coalesce(p_new, '{}'::jsonb));
$$;
-- The same news about the same article replaces the unread one instead of adding to it.
create function private.blog_notify(b public.blogs, p_kind text, p_href text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from research_notifications where user_id = b.author_id and read_at is null and href in (p_href, '/blogs/edit/' || b.id)
    and (kind = p_kind or (p_kind = 'blog_published' and kind in ('blog_approved', 'blog_scheduled')));
  insert into research_notifications (user_id, kind, title, href) values (b.author_id, p_kind, left(coalesce(nullif(b.title, ''), 'Untitled'), 300), p_href);
end $$;

-- ------------------------------------------------------------------------------- shapes
create function private.blog_picture(p_asset uuid, p_alt text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', id, 'alt', coalesce(p_alt, ''), 'width', width, 'height', height, 'widths', to_jsonb(widths)) from blog_assets where id = p_asset;
$$;
create function private.blog_pictures(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(id, jsonb_build_object('width', width, 'height', height, 'widths', to_jsonb(widths))), '{}'::jsonb) from blog_assets where id = any (p_ids);
$$;
-- Name always; the way to the profile and the photo only as far as the author shows them to everyone.
create function private.blog_byline(r public.researchers) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('name', r.name, 'slug', case when r.is_public then r.slug end, 'headline', case when r.is_public then r.headline end,
    'photo', case when r.is_public and private.connect_shown(r, 'photo', 0) then private.connect_photo_tag(r.user_id) end, 'verified', r.identity_verified_at is not null);
$$;

-- What everybody may read at this moment.
create view private.blog_public as
  select p.*, b.featured, b.read_count from public.blog_publications p join public.blogs b on b.id = p.blog_id join public.researchers r on r.user_id = p.author_id join public.profiles a on a.id = p.author_id
  where p.published_at <= now() and b.deleted_at is null and r.restricted_at is null and a.status = 'active';
revoke all on private.blog_public from public, anon, authenticated, service_role;

create function private.blog_card(p_blog uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', p.blog_id, 'slug', p.slug, 'title', p.title, 'subtitle', p.subtitle, 'excerpt', p.excerpt, 'cover', private.blog_picture(p.cover_image, p.cover_alt),
    'category', (select jsonb_build_object('slug', slug, 'name', name) from blog_categories where id = p.category_id), 'author', private.blog_byline(r),
    'publishedAt', p.published_at, 'readingTime', p.reading_time, 'reads', p.read_count, 'featured', p.featured)
  from private.blog_public p join researchers r on r.user_id = p.author_id where p.blog_id = p_blog;
$$;

create function private.blog_details(b public.blogs) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('subtitle', b.subtitle, 'excerpt', b.excerpt, 'references', b.citations, 'cover', b.cover_image, 'coverAlt', b.cover_alt, 'category', b.category_id,
    'seoTitle', b.seo_title, 'seoDescription', b.seo_description, 'tags', (select coalesce(jsonb_agg(t.name order by t.name), '[]'::jsonb) from blog_tag_relations x join blog_tags t on t.id = x.tag_id where x.blog_id = b.id));
$$;
create function private.blog_state(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', b.id, 'version', b.version, 'status', b.status, 'slug', b.slug, 'slugAuto', b.slug_auto, 'wordCount', b.word_count, 'readingTime', b.reading_time, 'updatedAt', b.updated_at,
    'held', b.held, 'scheduledAt', b.scheduled_at, 'publishedAt', b.published_at, 'deleted', b.deleted_at is not null,
    'live', (select jsonb_build_object('version', p.version, 'slug', p.slug, 'at', p.published_at) from blog_publications p where p.blog_id = b.id))
  from blogs b where b.id = p_id;
$$;
create function private.blog_full(b public.blogs) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select private.blog_state(b.id) || private.blog_details(b) || jsonb_build_object('title', b.title, 'content', b.content_json, 'createdAt', b.created_at,
    'author', (select jsonb_build_object('id', user_id, 'name', name, 'slug', slug, 'public', is_public) from researchers where user_id = b.author_id),
    'pictures', private.blog_pictures(private.blog_images(b.content_json) || b.cover_image),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('decision', v.decision, 'feedback', v.feedback, 'version', v.version, 'at', v.created_at) order by v.created_at desc), '[]'::jsonb)
      from (select * from blog_reviews where blog_id = b.id and decision <> 'started' order by created_at desc limit 20) v));
$$;

-- ------------------------------------------------------------------------------- revisions
create function private.blog_revise(b public.blogs, p_kind text, p_editor uuid, p_summary text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v blog_revisions;
begin
  select * into v from blog_revisions where blog_id = b.id order by revision_number desc limit 1;
  if v.version = b.version then
    -- This text is kept already; only say what it became.
    if p_kind <> 'auto' and v.kind in ('auto', 'saved') then update blog_revisions set kind = p_kind, change_summary = coalesce(nullif(left(btrim(p_summary), 300), ''), change_summary) where id = v.id; end if;
    return;
  end if;
  -- Autosaves happen every few seconds; one of them in ten minutes is kept.
  if p_kind = 'auto' and v.editor_id is not distinct from p_editor and v.created_at > now() - interval '10 minutes' then return; end if;
  insert into blog_revisions (blog_id, editor_id, revision_number, version, kind, title_snapshot, content_snapshot, details, change_summary)
  values (b.id, p_editor, coalesce(v.revision_number, 0) + 1, b.version, p_kind, b.title, b.content_json, private.blog_details(b), nullif(left(btrim(p_summary), 300), ''));
  delete from blog_revisions where id in (select id from (select id, row_number() over (partition by kind order by revision_number desc) as n, kind from blog_revisions where blog_id = b.id and kind in ('auto', 'saved')) x
    where n > case kind when 'auto' then 50 else 100 end);
end $$;

-- ------------------------------------------------------------------------------- going live and coming down
create function private.blog_missing(b public.blogs) returns text[]
language sql stable security definer set search_path = public, pg_temp as $$
  select array_remove(array[case when char_length(b.title) < 5 then 'a title' end, case when b.word_count < 50 then 'at least 50 words' end, case when b.category_id is null then 'a category' end], null);
$$;
create function private.blog_go_live(b public.blogs, p_at timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  missing text[] := private.blog_missing(b);
  words text := left(private.blog_text(b.content_json), 150000);
  pictures uuid[] := private.blog_images(b.content_json);
  tags uuid[] := array(select tag_id from blog_tag_relations where blog_id = b.id);
  terms text := coalesce((select string_agg(name, ' ') from blog_tags where id = any (tags)), '') || ' ' || coalesce((select name from blog_categories where id = b.category_id), '')
                || ' ' || coalesce((select name from researchers where user_id = b.author_id), '');
  summary text := coalesce(nullif(b.excerpt, ''), nullif(b.subtitle, ''), regexp_replace(left(regexp_replace(words, '\s+', ' ', 'g'), 220), '\s\S*$', '…'));
  at_ timestamptz;
begin
  if cardinality(missing) > 0 then perform private.research_refuse('Still needed: ' || array_to_string(missing, ', ') || '.'); end if;
  if exists (select unnest(pictures) except select id from blog_assets where blog_id = b.id) then perform private.research_refuse('A picture in this article is missing. Please add it again.'); end if;
  if p_at > now() then
    if p_at > now() + interval '1 year' then perform private.research_refuse('Choose a date within a year.'); end if;
    if exists (select 1 from blog_publications where blog_id = b.id and published_at <= now()) then perform private.research_refuse('This article is public already. Publish the changes now, or take it down first.'); end if;
    at_ := p_at;
  else at_ := case when b.published_at <= now() then b.published_at else now() end; end if;
  insert into blog_publications as p (blog_id, author_id, version, title, subtitle, slug, content_json, excerpt, citations, cover_image, cover_alt, category_id, tag_ids, assets, seo_title, seo_description, reading_time, word_count, search, published_at)
  values (b.id, b.author_id, b.version, b.title, b.subtitle, b.slug, b.content_json, summary, b.citations, b.cover_image, b.cover_alt, b.category_id, tags, array_remove(pictures || b.cover_image, null), b.seo_title, b.seo_description, b.reading_time, b.word_count,
    setweight(to_tsvector('pg_catalog.english', b.title) || to_tsvector('pg_catalog.simple', b.title), 'A') || setweight(to_tsvector('pg_catalog.english', b.subtitle || ' ' || terms) || to_tsvector('pg_catalog.simple', b.subtitle || ' ' || terms), 'B')
      || setweight(to_tsvector('pg_catalog.english', summary || ' ' || words) || to_tsvector('pg_catalog.simple', words), 'C'), at_)
  on conflict (blog_id) do update set version = excluded.version, title = excluded.title, subtitle = excluded.subtitle, slug = excluded.slug, content_json = excluded.content_json, excerpt = excluded.excerpt, citations = excluded.citations,
    cover_image = excluded.cover_image, cover_alt = excluded.cover_alt, category_id = excluded.category_id, tag_ids = excluded.tag_ids, assets = excluded.assets, seo_title = excluded.seo_title, seo_description = excluded.seo_description,
    reading_time = excluded.reading_time, word_count = excluded.word_count, search = excluded.search, published_at = excluded.published_at, updated_at = now();
  insert into blog_slugs (slug, blog_id) values (b.slug, b.id) on conflict (slug) do nothing;
  update blogs set status = case when at_ > now() then 'scheduled' else 'published' end, scheduled_at = case when at_ > now() then at_ end, published_at = at_, slug_auto = false, held = false where id = b.id;
end $$;
create function private.blog_take_down(p_blog uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from blog_publications where blog_id = p_blog;
  -- A date that never came isn't a publication date.
  update blogs set featured = false, scheduled_at = null, published_at = case when published_at <= now() then published_at end where id = p_blog;
$$;
-- Articles whose date has come are public by their date alone (private.blog_public). This writes it down and tells the author.
create function private.blog_settle() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare b blogs; n integer := 0;
begin
  for b in select * from blogs where status = 'scheduled' and scheduled_at <= now() for update skip locked loop
    update blogs set status = 'published', scheduled_at = null where id = b.id;
    perform private.blog_notify(b, 'blog_published', '/blogs/' || b.slug);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------------------- the author's desk
create function public.blog_me() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when private.is_active() then jsonb_build_object('id', auth.uid(), 'manage', private.has_permission('blog.manage'), 'needsMfa', private.has_permission('blog.manage') and not private.research_can('blog.manage'),
    'profile', (select jsonb_build_object('name', name, 'slug', slug, 'public', is_public, 'restricted', restricted_at is not null) from researchers where user_id = auth.uid()),
    'name', (select display_name from profiles where id = auth.uid()),
    'blocked', exists (select 1 from blog_authors where user_id = auth.uid() and publishing = 'blocked'), 'direct', private.blog_direct(auth.uid()), 'open', (select writing_open from blog_settings)) end;
$$;

create function private.blog_tag_ids(p jsonb) returns uuid[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare n text; t uuid; ids uuid[] := '{}'; s text;
begin
  foreach n in array private.research_list(p, 8, 40) loop
    n := regexp_replace(n, '\s+', ' ', 'g');
    continue when char_length(n) < 2;
    select id into t from blog_tags where lower(name) = lower(n);
    if not found then
      perform private.research_throttle('blog_tag', 60, 86400);
      s := private.blog_slugify(n, 50);
      if char_length(s) < 2 or exists (select 1 from blog_tags where slug = s) then s := btrim(s || '-' || substr(md5(lower(n)), 1, 8), '-'); end if;
      insert into blog_tags (name, slug) values (n, s) on conflict do nothing returning id into t;
      if t is null then select id into t from blog_tags where lower(name) = lower(n); end if;
    end if;
    if t is not null and t <> all (ids) then ids := ids || t; end if;
  end loop;
  return ids;
end $$;

-- Every save, automatic or not. `p_version` is the version the change started from; `p_key` names this save, so that
-- one repeated after a lost answer isn't taken for somebody else's.
create function public.blog_save(p_id uuid, p_version integer, p jsonb, p_key uuid, p_manual boolean default false, p_summary text default null, p_keep boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.research_member(); b blogs; n blogs; staff boolean; tags uuid[]; old_tags uuid[]; want text := nullif(btrim(p ->> 'slug'), ''); changed boolean;
begin
  if p_id is null then
    perform private.blog_author_must();
    select * into b from blogs where author_id = me and last_save_key = p_key;
    if found then return private.blog_state(b.id); end if;
    if not (select writing_open from blog_settings) and not private.has_permission('blog.manage') then perform private.research_refuse('New articles are closed at the moment.'); end if;
    perform private.research_throttle('blog_new', 30, 86400);
    insert into blogs (author_id, slug, last_editor, version, last_save_key) values (me, private.blog_slug('', null), me, 0, p_key) returning * into b;
  else
    b := private.blog_open(p_id);
    if b.last_save_key = p_key and b.version = p_version + 1 then return private.blog_state(b.id); end if;
    perform private.blog_same(b, p_version);
  end if;
  staff := b.author_id <> me;
  if b.deleted_at is not null then perform private.research_refuse('This article is in the trash. Restore it first.'); end if;
  if staff and b.status not in ('submitted', 'review', 'revision', 'approved', 'published', 'unpublished') then perform private.research_refuse('Only articles that were sent in or published can be edited here.'); end if;
  if not staff and b.status not in ('draft', 'revision', 'rejected', 'unpublished', 'published') then perform private.research_refuse('Take the article back before you change it.'); end if;
  perform private.research_throttle('blog_save', 1200, 3600);
  if not private.blog_doc_ok(p -> 'content') then perform private.research_refuse('This article holds something that can''t be saved.'); end if;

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
  n.citations := (select coalesce(jsonb_agg(jsonb_build_object('text', left(btrim(x ->> 'text'), 600), 'url', case when x ->> 'url' ~* '^https?://\S+$' then left(x ->> 'url', 500) end)), '[]'::jsonb)
    from (select x from jsonb_array_elements(case when jsonb_typeof(p -> 'references') = 'array' then p -> 'references' else '[]'::jsonb end) x where btrim(coalesce(x ->> 'text', '')) <> '' limit 60) y);
  if n.cover_image is not null and not exists (select 1 from blog_assets where id = n.cover_image and blog_id = b.id) then perform private.research_refuse('A picture in this article is missing. Please add it again.'); end if;
  if n.category_id is distinct from b.category_id and n.category_id is not null and not exists (select 1 from blog_categories where id = n.category_id and active) then perform private.research_refuse('That category isn''t available.'); end if;

  if want is not null and want <> b.slug then
    if want !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(want) not between 3 and 100 then perform private.research_refuse('An address has 3 to 100 small letters, digits or single hyphens.'); end if;
    perform pg_advisory_xact_lock(hashtext('kalyan:blog-slugs'));
    if not private.blog_slug_free(want, b.id) then perform private.research_refuse('That address is taken.'); end if;
    n.slug := want; n.slug_auto := false;
  elsif want is null and b.published_at is null and (n.title <> b.title or not b.slug_auto) then
    n.slug := private.blog_slug(n.title, b.id); n.slug_auto := true;
  end if;

  tags := private.blog_tag_ids(p -> 'tags');
  old_tags := array(select tag_id from blog_tag_relations where blog_id = b.id);
  changed := to_jsonb(n) is distinct from to_jsonb(b) or not (tags <@ old_tags and old_tags <@ tags);
  if changed then
    -- An administrator is about to change somebody's text, or the author chose their own copy over a newer one (p_keep): keep what is there first.
    if (staff or p_keep) and not exists (select 1 from blog_revisions where blog_id = b.id and version = b.version) then perform private.blog_revise(b, 'saved', b.last_editor, null); end if;
    n.word_count := private.blog_words(private.blog_text(n.content_json));
    n.reading_time := greatest(1, ceil(n.word_count / 200.0));
    n.version := b.version + 1;
    if tags <> old_tags then
      delete from blog_tag_relations where blog_id = b.id and tag_id <> all (tags);
      insert into blog_tag_relations select b.id, t from unnest(tags) t on conflict do nothing;
    end if;
    update blogs set title = n.title, subtitle = n.subtitle, content_json = n.content_json, excerpt = n.excerpt, seo_title = n.seo_title, seo_description = n.seo_description, cover_image = n.cover_image, cover_alt = n.cover_alt,
      category_id = n.category_id, citations = n.citations, slug = n.slug, slug_auto = n.slug_auto, word_count = n.word_count, reading_time = n.reading_time, version = n.version, updated_at = now(),
      last_save_key = p_key, last_editor = me, approved_version = case when staff and status = 'approved' then n.version else approved_version end
    where id = b.id returning * into n;
    if staff then
      perform private.blog_log(b.id, 'edit', private.blog_brief(b), private.blog_brief(n));
      perform private.blog_notify(n, 'blog_edited', '/blogs/edit/' || b.id);
    end if;
  end if;
  perform private.blog_revise(n, case when staff then 'admin' when p_manual then 'saved' else 'auto' end, me, p_summary);
  return private.blog_state(b.id);
end $$;

-- The author sends an article in, or publishes it when no review is needed.
create function public.blog_submit(p_id uuid, p_version integer, p_at timestamptz default null, p_summary text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.blog_author_must(); b blogs := private.blog_open(p_id); missing text[];
begin
  if b.author_id <> me then perform private.research_refuse('Only its author can send in an article.'); end if;
  perform private.blog_same(b, p_version);
  if b.deleted_at is not null or b.status not in ('draft', 'revision', 'rejected', 'unpublished', 'published', 'approved') then perform private.research_refuse('This isn''t possible any more.'); end if;
  if b.status = 'published' and exists (select 1 from blog_publications where blog_id = b.id and version = b.version) then perform private.research_refuse('There are no changes to publish.'); end if;
  missing := private.blog_missing(b);
  if cardinality(missing) > 0 then perform private.research_refuse('Still needed: ' || array_to_string(missing, ', ') || '.'); end if;
  perform private.research_throttle('blog_submit', 40, 86400);
  if (b.status = 'approved' and b.approved_version = b.version) or (private.blog_direct(me) and (not b.held or private.research_can('blog.manage'))) then
    perform private.blog_revise(b, 'published', me, p_summary);
    perform private.blog_go_live(b, p_at);
  else
    if p_at is not null then perform private.research_refuse('This article needs a review first. You can choose a date once it is approved.'); end if;
    perform private.blog_revise(b, 'submitted', me, p_summary);
    update blogs set status = 'submitted', submitted_at = now() where id = b.id;
  end if;
  return private.blog_state(b.id);
end $$;

create function public.blog_author_act(p_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b blogs := private.blog_open(p_id); me uuid := auth.uid(); live boolean; goal text;
begin
  if b.author_id <> me then perform private.research_refuse('That article is no longer available.'); end if;
  live := exists (select 1 from blog_publications where blog_id = b.id and published_at <= now());
  if (b.deleted_at is not null) <> (p_action in ('restore', 'purge')) then perform private.research_refuse('This isn''t possible any more.'); end if;
  case p_action
    when 'withdraw' then
      if b.status not in ('submitted', 'review', 'approved', 'scheduled') then perform private.research_refuse('This isn''t possible any more.'); end if;
      if not live then perform private.blog_take_down(b.id); end if;
      update blogs set status = case when live then 'published' else 'draft' end, submitted_at = null, approved_version = null where id = b.id;
    when 'unpublish' then
      if not live then perform private.research_refuse('This isn''t possible any more.'); end if;
      perform private.blog_take_down(b.id);
      update blogs set status = 'unpublished' where id = b.id;
    when 'archive' then
      perform private.blog_take_down(b.id);
      update blogs set status = 'archived', approved_version = null where id = b.id;
    when 'unarchive' then
      if b.status <> 'archived' then perform private.research_refuse('This isn''t possible any more.'); end if;
      update blogs set status = case when published_at is null then 'draft' else 'unpublished' end where id = b.id;
    when 'delete' then
      perform private.blog_take_down(b.id);
      update blogs set status = case when published_at is null then 'draft' else 'unpublished' end, deleted_at = now(), deleted_by = me, approved_version = null where id = b.id;
    when 'restore' then
      if b.deleted_by is distinct from me then perform private.research_refuse('An administrator deleted this article. Please contact the editors.'); end if;
      update blogs set deleted_at = null, deleted_by = null where id = b.id;
    when 'purge' then
      if b.deleted_by is distinct from me then perform private.research_refuse('An administrator deleted this article. Please contact the editors.'); end if;
      if exists (select 1 from blog_reports where blog_id = b.id and status = 'open') then perform private.research_refuse('A report about this article is still open, so it can''t be erased yet.'); end if;
      delete from blogs where id = b.id;
      return null;
    else perform private.research_refuse('Unknown action.');
  end case;
  return private.blog_state(b.id);
end $$;

create function public.blog_mine(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.research_member(); show text := coalesce(p ->> 'show', 'all'); part text := '%' || replace(replace(replace(coalesce(private.research_text(p, 'q', 100), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  sort text := coalesce(p ->> 'sort', 'edited'); skip integer := (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * 10; items jsonb; total bigint;
begin
  perform private.blog_settle();
  with mine as (
    select b.*, count(*) over () as n, row_number() over (order by case when sort = 'read' then b.read_count end desc nulls last, case when sort = 'title' then lower(b.title) end, case when sort = 'created' then b.created_at end desc nulls last, b.updated_at desc, b.id) as place
    from blogs b left join blog_publications l on l.blog_id = b.id
    where b.author_id = me and b.title ilike part and (b.deleted_at is not null) = (show = 'trash')
      and case show when 'published' then l.blog_id is not null and l.published_at <= now() when 'drafts' then b.status in ('draft', 'revision', 'rejected', 'unpublished') when 'review' then b.status in ('submitted', 'review', 'approved')
        when 'scheduled' then b.status = 'scheduled' when 'archived' then b.status = 'archived' else true end
      and (p ->> 'category' is null or b.category_id = (p ->> 'category')::uuid)
    order by place limit 10 offset skip)
  select coalesce(max(n), 0), coalesce(jsonb_agg(private.blog_state(id) || jsonb_build_object('title', title, 'reads', read_count, 'cover', private.blog_picture(cover_image, cover_alt), 'ownDelete', deleted_by is not distinct from me,
    'category', (select name from blog_categories c where c.id = mine.category_id)) order by place), '[]'::jsonb) into total, items from mine;
  return jsonb_build_object('total', total, 'items', items, 'stats', (select jsonb_build_object('total', count(*) filter (where deleted_at is null), 'published', count(*) filter (where l.blog_id is not null and l.published_at <= now()),
      'drafts', count(*) filter (where deleted_at is null and status = 'draft'), 'pending', count(*) filter (where status in ('submitted', 'review') and deleted_at is null), 'revision', count(*) filter (where status = 'revision' and deleted_at is null),
      'reads', coalesce(sum(read_count), 0)) from blogs b left join blog_publications l on l.blog_id = b.id where b.author_id = me));
end $$;

create function public.blog_editor(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b blogs;
begin
  perform private.blog_settle();
  b := private.blog_open(p_id);
  return private.blog_full(b) || jsonb_build_object('own', b.author_id = auth.uid(), 'direct', b.author_id = auth.uid() and private.blog_direct(auth.uid()) and (not b.held or private.research_can('blog.manage')));
end $$;
-- What the editor offers to choose from.
create function public.blog_choices() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('categories', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'name', name, 'parent', parent_id) order by position, name), '[]'::jsonb) from blog_categories where active),
    'tags', (select coalesce(jsonb_agg(name order by name), '[]'::jsonb) from (select t.name from blog_tags t join blog_tag_relations r on r.tag_id = t.id join blog_publications p on p.blog_id = r.blog_id group by t.id order by count(*) desc limit 200) x));
$$;
create function public.blog_history(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b blogs := private.blog_open(p_id);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('no', v.revision_number, 'version', v.version, 'kind', v.kind, 'title', v.title_snapshot, 'summary', v.change_summary, 'at', v.created_at,
    'editor', case when v.editor_id = b.author_id then 'author' else 'editor' end) order by v.revision_number desc), '[]'::jsonb) from (select * from blog_revisions where blog_id = b.id order by revision_number desc limit 200) v);
end $$;
create function public.blog_revision(p_id uuid, p_no integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b blogs := private.blog_open(p_id);
begin
  return (select v.details || jsonb_build_object('no', v.revision_number, 'title', v.title_snapshot, 'content', v.content_snapshot, 'at', v.created_at, 'pictures', private.blog_pictures(private.blog_images(v.content_snapshot) || (v.details ->> 'cover')::uuid))
    from blog_revisions v where v.blog_id = b.id and v.revision_number = p_no);
end $$;

-- ------------------------------------------------------------------------------- pictures
-- Asked before a file is read: may this person add a picture to this article now?
create function public.blog_asset_may(p_blog uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare b blogs := private.blog_open(p_blog);
begin
  if b.deleted_at is not null or b.status in ('scheduled', 'archived') or (b.author_id = auth.uid() and b.status in ('submitted', 'review', 'approved')) then perform private.research_refuse('Take the article back before you change it.'); end if;
  if (select count(*) from blog_assets where blog_id = b.id) >= 200 then perform private.research_refuse('An article can hold up to 200 pictures.'); end if;
  perform private.research_throttle('blog_asset', 200, 86400);
end $$;
create function public.blog_asset_add(p_id uuid, p_blog uuid, p_user uuid, p_size integer, p_width integer, p_height integer, p_widths jsonb, p_alt text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into blog_assets (id, blog_id, uploader_id, storage_path, file_type, file_size, width, height, widths, alt_text)
  values (p_id, p_blog, p_user, p_blog || '/' || p_id, 'image/webp', p_size, p_width, p_height, array(select w::integer from jsonb_array_elements_text(p_widths) w), left(p_alt, 300));
$$;
-- For everyone: only a picture of an article that is public now.
create function public.blog_asset_public(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('path', a.storage_path, 'widths', to_jsonb(a.widths)) from blog_assets a
  where a.id = p_id and exists (select 1 from private.blog_public p where p.blog_id = a.blog_id and p.assets @> array[a.id]);
$$;
create function public.blog_asset_private(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('path', a.storage_path, 'widths', to_jsonb(a.widths)) from blog_assets a join blogs b on b.id = a.blog_id
  where a.id = p_id and private.is_active() and (b.author_id = auth.uid() or private.research_can('blog.manage'));
$$;
-- Pictures nothing refers to any more (not the text, not the public copy, not an earlier version), a day after they were added.
create function public.blog_orphans(p_blog uuid default null) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  delete from blog_assets a where a.created_at < now() - interval '1 day' and (p_blog is null or a.blog_id = p_blog)
    and not exists (select 1 from blogs b where b.id = a.blog_id and (b.cover_image = a.id or a.id = any (private.blog_images(b.content_json))))
    and not exists (select 1 from blog_publications p where p.blog_id = a.blog_id and p.assets @> array[a.id])
    and not exists (select 1 from blog_revisions v where v.blog_id = a.blog_id and (v.details ->> 'cover' = a.id::text or a.id = any (private.blog_images(v.content_snapshot))));
  get diagnostics n = row_count;
  delete from blog_reads where day < current_date - 60;
  return n;
end $$;
create function public.blog_trash_list() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', storage_path, 'widths', to_jsonb(widths))), '[]'::jsonb) from (select * from blog_file_trash order by added_at limit 100) t;
$$;
create function public.blog_trash_done(p_paths text[]) returns void
language sql security definer set search_path = public, pg_temp as $$ delete from blog_file_trash where storage_path = any (p_paths); $$;

-- ------------------------------------------------------------------------------- readers
-- The question is put together from fixed parts, so each kind of list is planned on its own and can walk its own index. Values only go in as parameters.
create function public.blog_list(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  q text := coalesce(private.research_text(p, 'q', 200), '');
  query tsquery := websearch_to_tsquery('pg_catalog.english', q) || websearch_to_tsquery('pg_catalog.simple', q);
  parts text := (select string_agg(quote_literal(w) || ':*', ' & ') from regexp_split_to_table(lower(regexp_replace(q, '[''\\:&|!()<>*"]', ' ', 'g')), '\s+') w where char_length(w) > 1);
  sort text := coalesce(p ->> 'sort', 'new'); size integer := least(greatest(coalesce((p ->> 'size')::integer, 12), 1), 48);
  skip integer := (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * size; cats uuid[]; tag uuid; writer uuid;
  wanted text := 'true'; place text := 'x.published_at desc, x.blog_id'; extra text := ''; items jsonb; total bigint;
begin
  perform private.blog_settle();
  -- The beginning of a word is enough.
  if parts is not null then query := query || to_tsquery('pg_catalog.simple', parts); end if;
  if q <> '' then wanted := wanted || ' and x.search @@ $1'; end if;
  if p ->> 'category' is not null then
    cats := array(select c.id from blog_categories c left join blog_categories up on up.id = c.parent_id where p ->> 'category' in (c.slug, up.slug));
    wanted := wanted || ' and x.category_id = any ($2)';
  end if;
  if p ->> 'tag' is not null then
    select id into tag from blog_tags where slug = p ->> 'tag';
    wanted := wanted || ' and x.tag_ids @> array[$3]';
  end if;
  if p ->> 'author' is not null then
    select user_id into writer from researchers where slug = p ->> 'author' and (is_public or p ->> 'own' = user_id::text);
    wanted := wanted || ' and x.author_id = $4';
  end if;
  if p ->> 'featured' is not null then wanted := wanted || ' and x.featured'; end if;
  if sort = 'relevance' and q <> '' then place := 'ts_rank(x.search, $1) desc, ' || place; end if;
  if sort = 'popular' then
    wanted := wanted || ' and x.read_count > 0';
    extra := ' left join (select blog_id, count(*) as n from public.blog_reads where day > current_date - 30 group by blog_id) r on r.blog_id = x.blog_id';
    place := 'coalesce(r.n, 0) desc, x.read_count desc, ' || place;
  end if;
  execute 'select count(*) from private.blog_public x where ' || wanted into total using query, cats, tag, writer;
  -- Only the few that are shown are read in full.
  execute 'select coalesce(jsonb_agg(private.blog_card(blog_id) order by n), ''[]''::jsonb) from (select blog_id, row_number() over () as n from (select x.blog_id from private.blog_public x' || extra || ' where ' || wanted || ' order by ' || place || ' limit $5 offset $6) f) g'
    into items using query, cats, tag, writer, size, skip;
  return jsonb_build_object('total', total, 'items', items);
end $$;
create function public.blog_facets() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.name, 'description', c.description, 'count', coalesce(n.n, 0)) order by c.position, c.name), '[]'::jsonb)
      from blog_categories c left join (select category_id, count(*) as n from private.blog_public group by 1) n on n.category_id = c.id where c.active),
    'tags', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name) order by n desc, name), '[]'::jsonb)
      from (select t.slug, t.name, count(*) as n from private.blog_public p cross join unnest(p.tag_ids) x(id) join blog_tags t on t.id = x.id group by t.id order by n desc, t.name limit 24) y),
    'total', (select count(*) from private.blog_public));
$$;
create function public.blog_article(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare x record; topics tsquery;
begin
  select * into x from private.blog_public where slug = p_slug;
  if not found then
    -- An address the article had before.
    return (select jsonb_build_object('moved', p.slug) from blog_slugs s join private.blog_public p on p.blog_id = s.blog_id where s.slug = p_slug and p.slug <> p_slug);
  end if;
  -- Research papers that speak of one of the tags.
  select string_agg('(' || phraseto_tsquery('pg_catalog.english', name)::text || ')', ' | ')::tsquery into topics from blog_tags where id = any (x.tag_ids) and phraseto_tsquery('pg_catalog.english', name)::text <> '';
  return private.blog_card(x.blog_id) || jsonb_build_object('papers', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', title) order by near desc, published_at desc), '[]'::jsonb)
      from (select slug, title, published_at, ts_rank(search, topics) as near from research_papers where topics is not null and status = 'published' and retracted_at is null and search @@ topics order by near desc, published_at desc limit 3) w), 'content', x.content_json, 'references', x.citations, 'updatedAt', x.updated_at, 'wordCount', x.word_count, 'seoTitle', x.seo_title, 'seoDescription', x.seo_description,
    'pictures', private.blog_pictures(x.assets), 'tags', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name) order by name), '[]'::jsonb) from blog_tags where id = any (x.tag_ids)),
    'related', (select coalesce(jsonb_agg(private.blog_card(y.blog_id) order by y.near desc, y.published_at desc), '[]'::jsonb) from (
      select o.blog_id, o.published_at, (o.category_id is not distinct from x.category_id)::integer * 2 + (select count(*) from unnest(o.tag_ids) t where t = any (x.tag_ids)) as near
      from private.blog_public o where o.blog_id <> x.blog_id and (o.category_id = x.category_id or o.tag_ids && x.tag_ids) order by near desc, o.published_at desc limit 3) y));
end $$;
create function public.blog_sitemap() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'at', updated_at) order by published_at desc), '[]'::jsonb) from (select slug, published_at, greatest(updated_at, published_at) as updated_at from private.blog_public order by published_at desc limit 20000) p;
$$;
-- The author's own reading does not count. The server calls this once somebody has really read.
create function public.blog_read_add(p_blog uuid, p_reader text, p_user uuid default null) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from private.blog_public where blog_id = p_blog and author_id is distinct from p_user) then return false; end if;
  insert into blog_reads (blog_id, day, reader) values (p_blog, current_date, p_reader) on conflict do nothing;
  if found then update blogs set read_count = read_count + 1 where id = p_blog; return true; end if;
  return false;
end $$;
create function public.blog_report_add(p_blog uuid, p_reason text, p_description text, p_contact text, p_reporter uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a uuid;
begin
  select author_id into a from private.blog_public where blog_id = p_blog;
  if a is null then perform private.research_refuse('That page is no longer available.'); end if;
  if a = p_reporter then perform private.research_refuse('You can''t report your own article.'); end if;
  if p_reporter is not null and not private.research_count('blog_report:' || p_reporter, 10, 86400) then raise exception 'You have done this many times in a short while. Please try again later.' using errcode = '54000'; end if;
  insert into blog_reports (blog_id, reporter_id, contact, reason, description) values (p_blog, p_reporter, nullif(left(btrim(p_contact), 254), ''), p_reason, left(btrim(p_description), 5000))
    on conflict (blog_id, reporter_id) where status = 'open' and reporter_id is not null do update set reason = excluded.reason, description = excluded.description, created_at = now();
end $$;

-- ------------------------------------------------------------------------------- administrators
create function public.blog_desk(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.research_must('blog.manage'); show text := coalesce(p ->> 'status', 'all'); q text := coalesce(private.research_text(p, 'q', 100), ''); part text := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  sort text := coalesce(p ->> 'sort', 'edited'); skip integer := (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * 20; items jsonb; total bigint;
begin
  perform private.blog_settle();
  with found as (
    select b.id, b.title, b.featured, b.read_count, b.category_id, b.submitted_at, r.name as author, r.slug as author_slug, count(*) over () as n,
      row_number() over (order by case when sort = 'read' then b.read_count end desc nulls last, case when sort = 'waiting' then b.submitted_at end asc nulls last, case when sort = 'title' then lower(b.title) end, b.updated_at desc, b.id) as place
    from blogs b join researchers r on r.user_id = b.author_id left join blog_publications l on l.blog_id = b.id
    where (q = '' or b.title ilike part or b.slug ilike part or r.name ilike part or r.slug ilike part) and (b.deleted_at is not null) = (show = 'trash')
      and case show when 'all' then true when 'trash' then true when 'live' then l.published_at <= now() when 'pending' then b.status in ('submitted', 'review') when 'featured' then b.featured
        when 'reported' then exists (select 1 from blog_reports x where x.blog_id = b.id and x.status = 'open') else b.status = show end
      and (p ->> 'author' is null or r.slug = p ->> 'author') and (p ->> 'category' is null or b.category_id = (p ->> 'category')::uuid)
      and (p ->> 'from' is null or b.updated_at >= (p ->> 'from')::date) and (p ->> 'to' is null or b.updated_at < (p ->> 'to')::date + 1)
    order by place limit 20 offset skip)
  select coalesce(max(n), 0), coalesce(jsonb_agg(private.blog_state(id) || jsonb_build_object('title', title, 'featured', featured, 'reads', read_count, 'author', author, 'authorSlug', author_slug, 'submittedAt', submitted_at,
      'category', (select name from blog_categories c where c.id = found.category_id), 'reports', (select count(*) from blog_reports x where x.blog_id = found.id and x.status = 'open')) order by place), '[]'::jsonb) into total, items from found;
  return jsonb_build_object('total', total, 'items', items);
end $$;
create function public.blog_overview() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage');
begin
  perform private.blog_settle();
  return (select jsonb_build_object('total', count(*) filter (where deleted_at is null), 'published', count(*) filter (where l.published_at <= now()), 'drafts', count(*) filter (where status = 'draft' and deleted_at is null),
      'pending', count(*) filter (where status in ('submitted', 'review') and deleted_at is null), 'rejected', count(*) filter (where status = 'rejected' and deleted_at is null), 'scheduled', count(*) filter (where status = 'scheduled'), 'reads', coalesce(sum(read_count), 0)) from blogs b left join blog_publications l on l.blog_id = b.id)
    || jsonb_build_object('reported', (select count(distinct blog_id) from blog_reports where status = 'open'), 'authors', (select count(distinct author_id) from private.blog_public where published_at > now() - interval '90 days'),
      'popular', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'reads', n) order by n desc), '[]'::jsonb) from (select b.id, b.title, count(*) as n from blog_reads r join blogs b on b.id = r.blog_id where r.day > current_date - 30 group by b.id order by n desc limit 5) t),
      'reads30', (select count(*) from blog_reads where day > current_date - 30), 'files', (select count(*) from blog_file_trash));
end $$;
create function public.blog_desk_article(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage'); b blogs;
begin
  select * into b from blogs where id = p_id;
  if not found then return null; end if;
  return private.blog_full(b) || jsonb_build_object('own', b.author_id = me, 'featured', b.featured, 'reads', b.read_count, 'publishing', coalesce((select publishing from blog_authors where user_id = b.author_id), 'default'),
    'published', (select jsonb_build_object('title', title, 'content', content_json, 'pictures', private.blog_pictures(assets)) from blog_publications where blog_id = b.id and version <> b.version),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'reason', reason, 'description', description, 'status', status, 'at', created_at) order by created_at desc), '[]'::jsonb) from blog_reports where blog_id = b.id),
    'log', (select coalesce(jsonb_agg(jsonb_build_object('action', l.action, 'admin', p.display_name, 'from', l.previous_state ->> 'status', 'to', l.new_state ->> 'status', 'at', l.created_at) order by l.id desc), '[]'::jsonb)
      from (select * from blog_admin_actions where blog_id = b.id order by id desc limit 50) l left join profiles p on p.id = l.admin_id));
end $$;

create function public.blog_admin_act(p_id uuid, p_action text, p_version integer, p_feedback text default null, p_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.research_must('blog.manage'); b blogs := private.blog_open(p_id); old_ jsonb := private.blog_brief(b); live boolean; own boolean := b.author_id = me; note text := nullif(left(btrim(coalesce(p_feedback, '')), 4000), '');
  desk text := '/blogs/edit/' || b.id; decided text; nope constant text := 'This isn''t possible any more.';
begin
  live := exists (select 1 from blog_publications where blog_id = b.id and published_at <= now());
  if (b.deleted_at is not null) <> (p_action = 'restore') then perform private.research_refuse(nope); end if;
  if p_action in ('revise', 'reject', 'unpublish', 'archive', 'delete') and not own and char_length(coalesce(note, '')) < 10 then perform private.research_refuse('Please tell the author why, in at least 10 characters.'); end if;
  if p_action in ('start', 'approve', 'reject', 'revise') and own then perform private.research_refuse('You can''t review your own article.'); end if;
  if p_action in ('start', 'approve', 'reject', 'revise') and b.status not in ('submitted', 'review') then perform private.research_refuse(nope); end if;
  -- What was read is what gets approved.
  if p_action in ('approve', 'publish', 'schedule') then perform private.blog_same(b, p_version); end if;
  case p_action
    when 'start' then
      if b.status <> 'submitted' then perform private.research_refuse(nope); end if;
      update blogs set status = 'review' where id = b.id; decided := 'started';
    when 'approve' then
      update blogs set status = 'approved', approved_version = version, held = false where id = b.id; decided := 'approved';
      perform private.blog_notify(b, 'blog_approved', desk);
    when 'revise' then
      update blogs set status = 'revision' where id = b.id; decided := 'revision';
      perform private.blog_notify(b, 'blog_revision', desk);
    when 'reject' then
      update blogs set status = 'rejected', held = true where id = b.id; decided := 'rejected';
      perform private.blog_notify(b, 'blog_rejected', desk);
    when 'publish', 'schedule' then
      if p_action = 'schedule' and (p_at is null or p_at <= now()) then perform private.research_refuse('Choose a date in the future.'); end if;
      -- Never something the author hasn't sent in: private drafts and unsent changes stay theirs.
      if b.status not in ('submitted', 'review', 'approved', 'unpublished', 'published', 'scheduled') or (b.status in ('unpublished', 'published') and not own and b.last_editor is not distinct from b.author_id
          and not exists (select 1 from blog_revisions where blog_id = b.id and version = b.version and kind = 'published')) then perform private.research_refuse('The author hasn''t sent this in.'); end if;
      if b.status = 'published' and exists (select 1 from blog_publications where blog_id = b.id and version = b.version) then perform private.research_refuse('There are no changes to publish.'); end if;
      if b.status in ('submitted', 'review') and not own then decided := 'approved'; end if;
      update blogs set approved_version = version where id = b.id;
      perform private.blog_revise(b, 'published', b.last_editor, null);
      perform private.blog_go_live(b, case when p_action = 'schedule' then p_at end);
      if not own then perform private.blog_notify(b, case when p_action = 'schedule' then 'blog_scheduled' else 'blog_published' end, case when p_action = 'schedule' then desk else '/blogs/' || b.slug end); end if;
    when 'unpublish' then
      if not live and b.status <> 'scheduled' then perform private.research_refuse(nope); end if;
      perform private.blog_take_down(b.id);
      update blogs set status = case when published_at is null then 'draft' else 'unpublished' end, held = not own where id = b.id; decided := 'unpublished';
      if not own then perform private.blog_notify(b, 'blog_unpublished', desk); end if;
    when 'archive' then
      if b.status = 'archived' or (b.status = 'draft' and not own) then perform private.research_refuse(nope); end if;
      perform private.blog_take_down(b.id);
      update blogs set status = 'archived', held = not own, approved_version = null where id = b.id; decided := 'archived';
      if not own then perform private.blog_notify(b, 'blog_unpublished', desk); end if;
    when 'unarchive' then
      if b.status <> 'archived' then perform private.research_refuse(nope); end if;
      update blogs set status = case when published_at is null then 'draft' else 'unpublished' end where id = b.id;
    when 'delete' then
      perform private.blog_take_down(b.id);
      update blogs set status = case when published_at is null then 'draft' else 'unpublished' end, deleted_at = now(), deleted_by = me, held = not own, approved_version = null where id = b.id; decided := 'deleted';
      if not own then perform private.blog_notify(b, 'blog_removed', '/blogs/write?show=trash'); end if;
    when 'restore' then
      update blogs set deleted_at = null, deleted_by = null where id = b.id;
    when 'feature', 'unfeature' then
      if not live then perform private.research_refuse(nope); end if;
      update blogs set featured = p_action = 'feature' where id = b.id;
    else perform private.research_refuse('Unknown action.');
  end case;
  if decided is not null then insert into blog_reviews (blog_id, reviewer_id, version, decision, feedback) values (b.id, me, b.version, decided, note); end if;
  select * into b from blogs where id = p_id;
  perform private.blog_log(b.id, p_action, old_, private.blog_brief(b) || case when note is null then '{}'::jsonb else jsonb_build_object('feedback', left(note, 300)) end);
  return private.blog_state(b.id);
end $$;

create function public.blog_terms() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage');
begin
  return jsonb_build_object('categories', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug, 'description', description, 'parent', parent_id, 'position', position, 'active', active,
      'count', (select count(*) from blogs where category_id = c.id)) order by position, name), '[]'::jsonb) from blog_categories c),
    'tags', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug, 'count', n) order by lower(name)), '[]'::jsonb) from (select t.*, (select count(*) from blog_tag_relations where tag_id = t.id) as n from blog_tags t order by lower(t.name) limit 1000) t));
end $$;
create function public.blog_category_save(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage'); old_ jsonb; c blog_categories; up uuid := (p ->> 'parent')::uuid; s text := coalesce(private.research_text(p, 'slug', 60), private.blog_slugify(p ->> 'name', 60));
begin
  select to_jsonb(x) into old_ from blog_categories x where id = p_id;
  -- One level of sub-categories.
  if up is not null and (up = p_id or exists (select 1 from blog_categories where id = up and parent_id is not null) or exists (select 1 from blog_categories where parent_id = p_id)) then perform private.research_refuse('A sub-category can''t have its own sub-categories.'); end if;
  if exists (select 1 from blog_categories where (slug = s or lower(name) = lower(btrim(p ->> 'name'))) and id is distinct from p_id) then perform private.research_refuse('There is a category with this name or address.'); end if;
  if p_id is null then insert into blog_categories (name, slug, description, parent_id, position, active) values (btrim(p ->> 'name'), s, private.research_text(p, 'description', 400), up, coalesce((p ->> 'position')::integer, 100), coalesce((p ->> 'active')::boolean, true)) returning * into c;
  else update blog_categories set name = btrim(p ->> 'name'), slug = s, description = private.research_text(p, 'description', 400), parent_id = up, position = coalesce((p ->> 'position')::integer, 100), active = coalesce((p ->> 'active')::boolean, true) where id = p_id returning * into c; end if;
  perform private.blog_log(null, 'category_save', old_, to_jsonb(c));
end $$;
create function public.blog_category_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage'); old_ jsonb;
begin
  if exists (select 1 from blogs where category_id = p_id) or exists (select 1 from blog_publications where category_id = p_id) then perform private.research_refuse('Articles use this category. Switch it off instead, or move them first.'); end if;
  delete from blog_categories where id = p_id returning to_jsonb(blog_categories) into old_;
  if old_ is not null then perform private.blog_log(null, 'category_delete', old_, null); end if;
end $$;
-- Rename a tag, or join it with the tag that has the new name already.
create function public.blog_tag_save(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage'); n text := regexp_replace(btrim(p_name), '\s+', ' ', 'g'); other uuid; old_ jsonb;
begin
  select to_jsonb(t) into old_ from blog_tags t where id = p_id;
  if old_ is null then perform private.research_refuse('This isn''t possible any more.'); end if;
  select id into other from blog_tags where lower(name) = lower(n) and id <> p_id;
  if other is null then update blog_tags set name = n where id = p_id;
  else
    insert into blog_tag_relations select blog_id, other from blog_tag_relations where tag_id = p_id on conflict do nothing;
    update blog_publications set tag_ids = array(select distinct x from unnest(array_replace(tag_ids, p_id, other)) x) where tag_ids @> array[p_id];
    delete from blog_tags where id = p_id;
  end if;
  perform private.blog_log(null, case when other is null then 'tag_rename' else 'tag_merge' end, old_, jsonb_build_object('name', n));
end $$;
create function public.blog_tag_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage'); old_ jsonb;
begin
  update blog_publications set tag_ids = array_remove(tag_ids, p_id) where tag_ids @> array[p_id];
  delete from blog_tags where id = p_id returning to_jsonb(blog_tags) into old_;
  if old_ is not null then perform private.blog_log(null, 'tag_delete', old_, null); end if;
end $$;

create function public.blog_report_list(p_status text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'blog', x.blog_id, 'title', b.title, 'author', r.name, 'reason', x.reason, 'description', x.description, 'contact', x.contact, 'reporter', p.display_name, 'status', x.status, 'resolution', x.resolution, 'at', x.created_at) order by x.created_at desc), '[]'::jsonb)
    from (select * from blog_reports where (p_status = 'open') = (status = 'open') order by created_at desc limit 200) x join blogs b on b.id = x.blog_id join researchers r on r.user_id = b.author_id left join profiles p on p.id = x.reporter_id);
end $$;
create function public.blog_report_set(p_id uuid, p_status text, p_resolution text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage'); x blog_reports;
begin
  select * into x from blog_reports where id = p_id for update;
  if not found or p_status not in ('resolved', 'dismissed') then perform private.research_refuse('This isn''t possible any more.'); end if;
  if exists (select 1 from blogs where id = x.blog_id and author_id = me) then raise exception 'You can''t handle a report about your own work.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_resolution, ''))) < 5 then perform private.research_refuse('Please write down what was decided.'); end if;
  update blog_reports set status = p_status, resolution = left(btrim(p_resolution), 2000), reviewed_by = me, reviewed_at = now() where id = p_id;
  perform private.blog_log(x.blog_id, 'report_' || p_status, jsonb_build_object('status', x.status, 'reason', x.reason), jsonb_build_object('status', p_status));
end $$;

create function public.blog_author_list(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage'); part text := '%' || replace(replace(replace(coalesce(private.research_text(p, 'q', 100), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', user_id, 'name', name, 'slug', slug, 'publishing', publishing, 'note', note, 'articles', articles, 'published', published, 'approved', approved, 'rejected', rejected, 'reads', reads, 'last', last) order by last desc nulls last, name), '[]'::jsonb)
    from (select r.user_id, r.name, r.slug, coalesce(a.publishing, 'default') as publishing, a.note, count(b.id) as articles, count(l.blog_id) as published, coalesce(sum(b.read_count), 0) as reads, max(b.updated_at) as last,
        (select count(distinct v.blog_id) from blog_reviews v join blogs o on o.id = v.blog_id where o.author_id = r.user_id and v.decision = 'approved') as approved, count(*) filter (where b.status = 'rejected') as rejected
      from researchers r left join blogs b on b.author_id = r.user_id left join blog_publications l on l.blog_id = b.id left join blog_authors a on a.user_id = r.user_id
      where (r.name ilike part or r.slug ilike part) and (b.id is not null or a.user_id is not null or part <> '%%') group by r.user_id, a.user_id order by max(b.updated_at) desc nulls last limit 100) x);
end $$;
create function public.blog_author_set(p_user uuid, p_publishing text, p_note text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage'); old_ jsonb;
begin
  if p_user = me then perform private.research_refuse('You can''t change your own rights.'); end if;
  if p_publishing = 'blocked' and char_length(btrim(coalesce(p_note, ''))) < 10 then perform private.research_refuse('Please write down why, in at least 10 characters.'); end if;
  select jsonb_build_object('publishing', publishing) into old_ from blog_authors where user_id = p_user;
  insert into blog_authors (user_id, publishing, note, updated_by) values (p_user, p_publishing, nullif(left(btrim(p_note), 1000), ''), me)
    on conflict (user_id) do update set publishing = excluded.publishing, note = excluded.note, updated_by = me, updated_at = now();
  perform private.blog_log(null, 'author_rights', coalesce(old_, '{"publishing": "default"}'::jsonb) || jsonb_build_object('user', p_user), jsonb_build_object('user', p_user, 'publishing', p_publishing));
end $$;
create function public.blog_settings_get() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage');
begin return (select jsonb_build_object('writingOpen', writing_open, 'reviewAll', review_all, 'trustedAfter', trusted_after) from blog_settings); end $$;
create function public.blog_settings_set(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare old_ jsonb := public.blog_settings_get();
begin
  update blog_settings set writing_open = (p ->> 'writingOpen')::boolean, review_all = (p ->> 'reviewAll')::boolean, trusted_after = (p ->> 'trustedAfter')::integer, updated_at = now() where only_row;
  perform private.blog_log(null, 'settings', old_, public.blog_settings_get());
end $$;
create function public.blog_log_list(p_before bigint default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('blog.manage');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'admin', p.display_name, 'action', l.action, 'blog', b.id, 'title', b.title, 'old', l.previous_state, 'new', l.new_state, 'at', l.created_at) order by l.id desc), '[]'::jsonb)
    from (select * from blog_admin_actions where p_before is null or id < p_before order by id desc limit 50) l left join profiles p on p.id = l.admin_id left join blogs b on b.id = l.blog_id);
end $$;

-- ------------------------------------------------------------------------------- who may call what
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname as name, n.nspname as area from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where p.proname like 'blog\_%' and n.nspname in ('public', 'private') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if f.area = 'private' then continue; end if;
    if f.name in ('blog_list', 'blog_facets', 'blog_article', 'blog_sitemap', 'blog_read_add', 'blog_report_add', 'blog_asset_add', 'blog_asset_public', 'blog_orphans', 'blog_trash_list', 'blog_trash_done') then
      execute format('grant execute on function %s to service_role', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

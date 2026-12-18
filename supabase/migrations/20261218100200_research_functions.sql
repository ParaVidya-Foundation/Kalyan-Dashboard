-- =====================================================================================
-- KALYAN Research, part 3 of 3: everything the website may do, as permission-checked functions.
-- Who may call what is at the end of the file; every function also checks for itself.
-- Errors: 42501 = not allowed, P0001 = a sentence for the user, 54000 = too often.
-- =====================================================================================

-- ------------------------------------------------------------------------------- public reading
create function public.research_facets() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.name, 'description', c.description,
        'count', (select count(*) from research_papers p where p.status = 'published' and p.categories @> array[c.slug])) order by c.position, c.name)
      from research_categories c where c.active), '[]'::jsonb),
    'tags', coalesce((select jsonb_agg(jsonb_build_object('slug', t.slug, 'name', t.name) order by t.name) from research_tags t where t.active), '[]'::jsonb),
    'total', (select count(*) from research_papers where status = 'published'));
$$;

create function public.research_search(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  q text := coalesce(private.research_text(p, 'q', 200), '');
  query tsquery := websearch_to_tsquery('pg_catalog.english', q) || websearch_to_tsquery('pg_catalog.simple', q);
  part text := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  sort text := coalesce(p ->> 'sort', 'new');
  skip integer := (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * 12;
  result jsonb;
begin
  with found as (
    -- Only ids are sorted; the papers themselves are read for the twelve that are shown.
    select r.id, count(*) over () as total, row_number() over (order by case when q <> '' and sort = 'relevance' then ts_rank(r.search, query) end desc nulls last,
      case when sort = 'read' then r.read_count end desc nulls last, case when sort = 'title' then lower(r.title) end, r.published_at desc, r.id) as place
    from research_papers r
    where r.status = 'published'
      and (q = '' or r.search @@ query or r.title ilike part)
      and (p ->> 'category' is null or r.categories @> array[p ->> 'category'])
      and (p ->> 'tag' is null or r.tags @> array[p ->> 'tag'])
      and (p ->> 'type' is null or r.research_type = p ->> 'type')
      and (p ->> 'licence' is null or r.licence = p ->> 'licence')
      and (p ->> 'year' is null or extract(year from r.published_at)::text = p ->> 'year')
      and (p ->> 'reviewed' is null or r.peer_reviewed)
    order by place limit 12 offset skip)
  select jsonb_build_object('total', coalesce(max(total), 0), 'items', coalesce(jsonb_agg(private.research_card(r) order by place), '[]'::jsonb)) into result from found join research_papers r using (id);
  return result;
end $$;

create function public.research_paper(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  r research_papers;
begin
  select * into r from research_papers where slug = p_slug and status in ('published', 'archived') and published_at is not null;
  if not found then return null; end if;
  if r.status = 'archived' then
    return jsonb_build_object('archived', true, 'title', r.title, 'slug', r.slug, 'authors', private.research_author_list(r.id), 'reason', r.archive_reason, 'publishedAt', r.published_at);
  end if;
  return private.research_card(r) || jsonb_build_object(
    'archived', false, 'abstract', r.abstract, 'keywords', r.keywords, 'methodology', r.methodology, 'references', r.refs, 'funding', r.funding,
    'competingInterests', r.competing_interests, 'aiUsed', r.ai_used, 'aiStatement', r.ai_statement, 'updatedAt', r.updated_at, 'retractedAt', r.retracted_at,
    'reviewCount', (select review_count from research_versions where id = r.published_version_id),
    'downloadable', r.licence <> 'all-rights-reserved' and exists (select 1 from research_versions where id = r.published_version_id and scan = 'clean'),
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('no', public_no, 'publishedAt', published_at, 'note', note, 'pages', page_count, 'peerReviewed', peer_reviewed) order by public_no desc), '[]'::jsonb)
                 from research_versions where paper_id = r.id and published_at is not null),
    'corrections', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'body', body, 'createdAt', created_at) order by created_at desc), '[]'::jsonb) from research_corrections where paper_id = r.id),
    'supplements', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'filename', filename, 'bytes', bytes) order by created_at), '[]'::jsonb) from research_supplements where paper_id = r.id),
    'related', (select coalesce(jsonb_agg(private.research_card(x.paper) order by x.score desc), '[]'::jsonb) from (
        select o as paper, 3 * cardinality(array(select unnest(o.categories) intersect select unnest(r.categories)))
             + 2 * cardinality(array(select unnest(o.tags) intersect select unnest(r.tags)))
             + 2 * cardinality(array(select lower(k) from unnest(o.keywords) k intersect select lower(k) from unnest(r.keywords) k)) as score
        from research_papers o where o.status = 'published' and o.id <> r.id and o.retracted_at is null and (o.categories && r.categories or o.tags && r.tags or o.keywords && r.keywords)
        order by score desc, o.published_at desc limit 3) x),
    'bookmarked', auth.uid() is not null and exists (select 1 from research_bookmarks where user_id = auth.uid() and paper_id = r.id),
    'lastPage', (select page_no from research_reading where user_id = auth.uid() and paper_id = r.id));
end $$;

-- One page, or the reason it is refused. This is the only way to a page's text or picture.
-- Pages 1 and 2 of a published paper are open to everyone; the rest need an active account.
create function public.research_page(p_paper uuid, p_page integer, p_version uuid default null, p_no integer default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  r research_papers;
  v research_versions;
  pg research_pages;
  access text;
begin
  select * into r from research_papers where id = p_paper;
  if not found then return jsonb_build_object('allow', false, 'reason', 'missing'); end if;
  select * into v from research_versions where paper_id = p_paper and status = 'ready'
    and case when p_version is not null then id = p_version when p_no is not null then public_no = p_no else id = r.published_version_id end;
  if not found then return jsonb_build_object('allow', false, 'reason', 'missing'); end if;

  if r.status = 'published' and v.published_at is not null then
    if p_page > 2 and not private.is_active() then
      return jsonb_build_object('allow', false, 'reason', case when auth.uid() is null then 'sign-in' else 'account' end);
    end if;
  else
    access := private.research_access(p_paper);
    if access is null or (access = 'reviewer' and not exists (
        select 1 from research_reviews where version_id = v.id and reviewer_id = auth.uid() and status in ('accepted', 'submitted'))) then
      return jsonb_build_object('allow', false, 'reason', 'missing');
    end if;
  end if;
  select * into pg from research_pages where version_id = v.id and page_no = p_page;
  if not found then return jsonb_build_object('allow', false, 'reason', 'missing'); end if;
  return jsonb_build_object('allow', true, 'version', v.id, 'page', p_page, 'text', pg.text, 'width', pg.width, 'height', pg.height);
end $$;

create function public.research_policy_list() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'policies', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'title', title, 'body', body, 'updatedAt', updated_at) order by position, slug) from research_policies), '[]'::jsonb),
    'minReviewers', s.min_reviewers, 'submissionsOpen', s.submissions_open, 'maxFileMb', s.max_file_mb, 'maxPages', s.max_pages)
  from research_settings s;
$$;

create function private.research_person_card(r public.researchers) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('slug', r.slug, 'name', r.name, 'headline', r.headline, 'affiliation', r.affiliation, 'country', r.country, 'expertise', r.expertise,
    'identityVerified', r.identity_verified_at is not null, 'affiliationVerified', r.affiliation_verified_at is not null,
    'papers', (select count(distinct p.id) from research_papers p join research_authors a on a.paper_id = p.id where a.user_id = r.user_id and a.consent = 'confirmed' and p.status = 'published'));
$$;

create function public.research_people(p jsonb) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with found as (
    select private.research_person_card(r) as card, r.name, count(*) over () as total
    from researchers r
    where r.is_public and r.restricted_at is null
      and (private.research_text(p, 'q', 100) is null
        or position(lower(btrim(p ->> 'q')) in lower(r.name || ' ' || coalesce(r.affiliation, '') || ' ' || coalesce(r.headline, '') || ' ' || array_to_string(r.expertise || r.interests, ' '))) > 0)
    order by (r.identity_verified_at is not null) desc, r.name, r.user_id
    limit 24 offset (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * 24)
  select jsonb_build_object('total', coalesce(max(total), 0), 'items', coalesce(jsonb_agg(card), '[]'::jsonb)) from found;
$$;

create function public.research_person(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  r researchers;
  me uuid := auth.uid();
begin
  select * into r from researchers where slug = p_slug;
  if not found then return null; end if;
  if me is distinct from r.user_id and (not r.is_public or r.restricted_at is not null
      or exists (select 1 from research_blocks where blocker_id = r.user_id and blocked_id = me)) then return null; end if;
  return private.research_person_card(r) || jsonb_build_object(
    'id', r.user_id, 'biography', r.biography, 'interests', r.interests, 'orcid', r.orcid, 'links', r.links, 'joinedAt', r.created_at,
    'own', me is not distinct from r.user_id, 'isPublic', r.is_public, 'allowFollow', r.allow_follow,
    'following', me is not null and exists (select 1 from research_follows where follower_id = me and researcher_id = r.user_id),
    'blocked', me is not null and exists (select 1 from research_blocks where blocker_id = me and blocked_id = r.user_id),
    'reads', case when r.show_metrics then (select coalesce(sum(p.read_count), 0) from research_papers p where p.status = 'published'
        and exists (select 1 from research_authors a where a.paper_id = p.id and a.user_id = r.user_id and a.consent = 'confirmed')) end,
    'followers', case when r.show_metrics then (select count(*) from research_follows where researcher_id = r.user_id) end,
    'publications', (select coalesce(jsonb_agg(private.research_card(p) order by p.published_at desc), '[]'::jsonb) from research_papers p where p.status = 'published'
        and exists (select 1 from research_authors a where a.paper_id = p.id and a.user_id = r.user_id and a.consent = 'confirmed')),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', title, 'summary', summary, 'publishedAt', published_at) order by published_at desc), '[]'::jsonb)
        from research_posts where author_id = r.user_id and status = 'published'));
end $$;

create function public.research_post(p_slug text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', s.id, 'slug', s.slug, 'title', s.title, 'summary', s.summary, 'body', s.body, 'publishedAt', s.published_at, 'updatedAt', s.updated_at,
    'author', jsonb_build_object('name', r.name, 'slug', case when r.is_public then r.slug end, 'verified', r.identity_verified_at is not null))
  from research_posts s join researchers r on r.user_id = s.author_id
  where s.slug = p_slug and s.status = 'published' and r.restricted_at is null;
$$;

create function public.research_sitemap() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'papers', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'at', updated_at)), '[]'::jsonb) from (select slug, updated_at from research_papers where status = 'published' order by published_at desc limit 5000) p),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'at', updated_at)), '[]'::jsonb) from (select slug, updated_at from researchers where is_public and restricted_at is null limit 5000) r),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('slug', s.slug, 'at', s.updated_at)), '[]'::jsonb) from research_posts s join researchers r on r.user_id = s.author_id where s.status = 'published' and r.restricted_at is null));
$$;

-- ------------------------------------------------------------------------------- the signed-in reader
-- Who am I here: permissions, whether two-step sign-in is missing, and what is waiting.
create function public.research_me() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when private.is_active() then jsonb_build_object(
    'id', auth.uid(),
    'permissions', coalesce((select jsonb_agg(distinct rp.permission) from user_roles ur join role_permissions rp on rp.role = ur.role
        where ur.user_id = auth.uid() and (rp.permission like 'research.%' or rp.permission in ('roles.grant', 'audit.read'))), '[]'::jsonb),
    'needsMfa', private.has_permission('research.moderate') and not private.research_can('research.moderate'),
    'profile', (select jsonb_build_object('slug', slug, 'name', name, 'headline', headline, 'biography', biography, 'expertise', expertise, 'interests', interests, 'affiliation', affiliation,
        'country', country, 'orcid', orcid, 'links', links, 'isPublic', is_public, 'showMetrics', show_metrics, 'allowFollow', allow_follow, 'restricted', restricted_at is not null,
        'identityVerified', identity_verified_at is not null, 'affiliationVerified', affiliation_verified_at is not null) from researchers where user_id = auth.uid()),
    'unread', (select count(*) from research_notifications where user_id = auth.uid() and read_at is null)) end;
$$;

create function public.research_bookmark(p_paper uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  if not p_on then delete from research_bookmarks where user_id = me and paper_id = p_paper; return; end if;
  if not exists (select 1 from research_papers where id = p_paper and status = 'published') then perform private.research_refuse('This paper isn''t available.'); end if;
  if (select count(*) from research_bookmarks where user_id = me) >= 2000 then perform private.research_refuse('You can save up to 2,000 papers.'); end if;
  insert into research_bookmarks (user_id, paper_id) values (me, p_paper) on conflict do nothing;
end $$;

create function public.research_progress(p_paper uuid, p_page integer) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into research_reading (user_id, paper_id, page_no)
  select auth.uid(), p.id, p_page from research_papers p join research_versions v on v.id = p.published_version_id
  where p.id = p_paper and p.status = 'published' and p_page between 1 and v.page_count and private.is_active()
  on conflict (user_id, paper_id) do update set page_no = excluded.page_no, updated_at = now();
$$;

create function public.research_shelf() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  return jsonb_build_object(
    'bookmarks', (select coalesce(jsonb_agg(private.research_card(p) order by b.created_at desc), '[]'::jsonb) from research_bookmarks b join research_papers p on p.id = b.paper_id and p.status = 'published' where b.user_id = me),
    'history', (select coalesce(jsonb_agg(private.research_card(p) || jsonb_build_object('page', h.page_no, 'readAt', h.updated_at) order by h.updated_at desc), '[]'::jsonb)
                from research_reading h join research_papers p on p.id = h.paper_id and p.status = 'published' where h.user_id = me));
end $$;

create function public.research_history_clear(p_paper uuid default null) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from research_reading where user_id = auth.uid() and (p_paper is null or paper_id = p_paper);
$$;

create function public.research_notification_list(p_mark boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'href', href, 'read', read_at is not null, 'createdAt', created_at) order by id desc), '[]'::jsonb) into result
  from (select * from research_notifications where user_id = me order by id desc limit 50) n;
  if p_mark then update research_notifications set read_at = now() where user_id = me and read_at is null; end if;
  return result;
end $$;

create function public.research_follow(p_researcher uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  if not p_on then delete from research_follows where follower_id = me and researcher_id = p_researcher; return; end if;
  perform private.research_throttle('follow', 100, 3600);
  if p_researcher = me then perform private.research_refuse('You can''t follow yourself.'); end if;
  if not exists (select 1 from researchers r where r.user_id = p_researcher and r.is_public and r.allow_follow and r.restricted_at is null)
     or exists (select 1 from research_blocks where (blocker_id, blocked_id) in ((p_researcher, me), (me, p_researcher))) then
    perform private.research_refuse('This researcher can''t be followed.');
  end if;
  insert into research_follows (follower_id, researcher_id) values (me, p_researcher) on conflict do nothing;
end $$;

create function public.research_block(p_researcher uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  if not p_on then delete from research_blocks where blocker_id = me and blocked_id = p_researcher; return; end if;
  if p_researcher = me or not exists (select 1 from researchers where user_id = p_researcher) then perform private.research_refuse('This researcher can''t be blocked.'); end if;
  insert into research_blocks (blocker_id, blocked_id) values (me, p_researcher) on conflict do nothing;
  delete from research_follows where (follower_id, researcher_id) in ((me, p_researcher), (p_researcher, me));
end $$;

create function private.research_report_add(p jsonb, p_reporter uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  kind text := p ->> 'targetType';
  target uuid := (p ->> 'targetId')::uuid;
begin
  if not (case kind when 'paper' then exists (select 1 from research_papers where id = target and status in ('published', 'archived'))
                    when 'researcher' then exists (select 1 from researchers where user_id = target and is_public)
                    when 'post' then exists (select 1 from research_posts where id = target and status = 'published') else false end) then
    perform private.research_refuse('That page is no longer available.');
  end if;
  insert into research_reports (reporter_id, target_type, target_id, reason, details, contact_name, contact_email)
  values (p_reporter, kind, target, p ->> 'reason', private.research_text(p, 'details', 5000), private.research_text(p, 'contactName', 120), private.research_text(p, 'contactEmail', 254));
end $$;

create function public.research_report(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  perform private.research_throttle('report', 10, 86400);
  perform private.research_report_add(p, me);
end $$;
-- Rights holders need no account. The server calls this with a keyed hash of the address, to limit it.
create function public.research_report_guest(p jsonb, p_key text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not private.research_count('guest-report:' || p_key, 5, 86400) or not private.research_count('guest-report', 200, 86400) then
    raise exception 'Too many reports were sent today. Please try again tomorrow.' using errcode = '54000';
  end if;
  if private.research_text(p, 'contactEmail', 254) is null then perform private.research_refuse('Please give an e-mail address, so we can reply.'); end if;
  perform private.research_report_add(p, null);
end $$;

-- ------------------------------------------------------------------------------- authors
create function public.research_join(p_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  insert into researchers (user_id, slug, name) values (me, private.research_slug(btrim(p_name), 'researcher'), left(btrim(p_name), 100)) on conflict (user_id) do nothing;
  if not exists (select 1 from researchers where user_id = me and restricted_at is not null) then
    insert into user_roles (user_id, role) values (me, 'author') on conflict do nothing;
  end if;
end $$;

create function public.research_profile_save(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  perform private.research_throttle('profile', 60, 3600);
  -- A changed name or affiliation has not been verified.
  update researchers set
    identity_verified_at = case when name = private.research_text(p, 'name', 100) and orcid is not distinct from private.research_text(p, 'orcid', 19) then identity_verified_at end,
    affiliation_verified_at = case when affiliation is not distinct from private.research_text(p, 'affiliation', 200) then affiliation_verified_at end,
    name = private.research_text(p, 'name', 100), headline = private.research_text(p, 'headline', 160), biography = private.research_text(p, 'biography', 4000),
    expertise = private.research_list(p -> 'expertise', 12, 60), interests = private.research_list(p -> 'interests', 12, 60),
    affiliation = private.research_text(p, 'affiliation', 200), country = private.research_text(p, 'country', 80), orcid = private.research_text(p, 'orcid', 19),
    links = coalesce(p -> 'links', '[]'::jsonb), is_public = coalesce((p ->> 'isPublic')::boolean, false),
    show_metrics = coalesce((p ->> 'showMetrics')::boolean, true), allow_follow = coalesce((p ->> 'allowFollow')::boolean, true)
  where user_id = me;
  if not found then perform private.research_refuse('Accept the author terms first.'); end if;
end $$;

create function private.research_author_must() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.submit');
begin
  if exists (select 1 from researchers where user_id = me and restricted_at is not null) then
    raise exception 'Your account can''t submit at the moment. Please contact the editors.' using errcode = '42501';
  end if;
  return me;
end $$;

-- Lock a paper for a change by its submitter or an editor. Anyone else learns nothing about it.
create function private.research_open(p_id uuid) returns public.research_papers
language plpgsql security definer set search_path = public, pg_temp as $$
declare r research_papers;
begin
  select * into r from research_papers where id = p_id for update;
  if r.id is null or private.research_access(p_id) is null then raise exception 'This paper wasn''t found.' using errcode = '42501'; end if;
  return r;
end $$;

create function public.research_draft_save(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r research_papers;
  me uuid;
  staff boolean := false;
  item jsonb;
  place integer := 0;
  kept uuid[] := '{}';
  a research_authors;
  mail text;
  mine boolean := false;
begin
  if p_id is null then
    me := private.research_author_must();
    perform private.research_throttle('draft', 20, 86400);
    if not (select submissions_open from research_settings) and not private.research_can('research.edit') then perform private.research_refuse('New submissions are closed at the moment.'); end if;
    insert into research_papers (slug, owner_id, title)
    values (private.research_slug(p ->> 'title', 'paper'), me, coalesce(private.research_text(p, 'title', 300), 'Untitled')) returning * into r;
    perform private.research_event(r.id, 'created', null, 'draft', null, null, false);
  else
    r := private.research_open(p_id);
    me := auth.uid();
    if r.owner_id = me and r.status in ('draft', 'revision') then perform private.research_author_must();
    elsif r.status in ('rejected', 'withdrawn', 'archived') then perform private.research_refuse('This paper can''t be edited any more.');
    elsif private.has_permission('research.edit') then
      perform private.research_must('research.edit');
      if private.research_is_author(p_id, me) then raise exception 'You can''t edit your own paper while the editors have it.' using errcode = '42501'; end if;
      staff := true;
    else raise exception 'You can''t edit this paper now.' using errcode = '42501';
    end if;
    perform private.research_throttle('save', 600, 3600);
  end if;

  if exists (select 1 from unnest(private.research_list(p -> 'categories', 4, 60)) s where not exists (select 1 from research_categories c where c.slug = s and (c.active or r.categories @> array[s])))
     or exists (select 1 from unnest(private.research_list(p -> 'tags', 10, 60)) s where not exists (select 1 from research_tags t where t.slug = s and (t.active or r.tags @> array[s]))) then
    perform private.research_refuse('Choose categories and tags from the list.');
  end if;
  update research_papers set
    title = coalesce(private.research_text(p, 'title', 300), 'Untitled'), abstract = coalesce(private.research_text(p, 'abstract', 5000), ''),
    keywords = private.research_list(p -> 'keywords', 12, 60), research_type = private.research_text(p, 'type', 20),
    categories = private.research_list(p -> 'categories', 4, 60), tags = private.research_list(p -> 'tags', 10, 60),
    language = coalesce(private.research_text(p, 'language', 3), 'en'), licence = private.research_text(p, 'licence', 30),
    methodology = coalesce(p -> 'methodology', '{}'::jsonb), refs = coalesce(p -> 'references', '[]'::jsonb),
    funding = private.research_text(p, 'funding', 1000), competing_interests = private.research_text(p, 'competingInterests', 1000),
    ai_used = (p ->> 'aiUsed')::boolean, ai_statement = private.research_text(p, 'aiStatement', 2000),
    -- The address is fixed once the paper has been public.
    slug = case when r.published_at is null and r.title <> coalesce(private.research_text(p, 'title', 300), 'Untitled') then private.research_slug(p ->> 'title', 'paper') else slug end
  where id = r.id;

  for item in select value from jsonb_array_elements(coalesce(p -> 'authors', '[]'::jsonb)) limit 20 loop
    place := place + 1;
    mail := lower(private.research_text(item, 'email', 254));
    a := null;
    select * into a from research_authors where id = (item ->> 'id')::uuid and paper_id = r.id;
    if coalesce((item ->> 'me')::boolean, false) and not staff then
      mine := true;
      if a.id is null then select * into a from research_authors where paper_id = r.id and user_id = me; end if;
      mail := private.research_email();
    end if;
    if a.id is null then
      insert into research_authors (paper_id, position, name, email, affiliation, orcid, corresponding)
      values (r.id, place, private.research_text(item, 'name', 120), mail, private.research_text(item, 'affiliation', 300), private.research_text(item, 'orcid', 19), coalesce((item ->> 'corresponding')::boolean, false))
      returning * into a;
    else
      -- Someone who agreed as one person has not agreed as another.
      if a.email is distinct from mail or a.name is distinct from private.research_text(item, 'name', 120) then
        update research_authors set consent = 'pending', consent_at = null, consent_note = null, user_id = case when email is not distinct from mail then user_id end where id = a.id;
      end if;
      update research_authors set position = place, name = private.research_text(item, 'name', 120), email = mail, affiliation = private.research_text(item, 'affiliation', 300),
        orcid = private.research_text(item, 'orcid', 19), corresponding = coalesce((item ->> 'corresponding')::boolean, false) where id = a.id;
    end if;
    if coalesce((item ->> 'me')::boolean, false) and not staff then
      update research_authors set user_id = me, consent = 'confirmed', consent_at = coalesce(consent_at, now()) where id = a.id;
    end if;
    kept := kept || a.id;
  end loop;
  delete from research_authors where paper_id = r.id and not (id = any (kept));
  if not staff and not mine and not private.research_can('research.edit') then perform private.research_refuse('You must be one of the authors of a paper you submit.'); end if;
  if staff then
    perform private.research_event(r.id, 'edited', null, null, null, private.research_text(p, 'note', 500), true);
    perform private.record_audit('research.paper_edited', 'research_paper', r.id::text);
  end if;
  perform private.research_index(r.id);
  return r.id;
end $$;

create function public.research_declare(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r research_papers := private.research_open(p_id);
begin
  if r.owner_id is distinct from auth.uid() or r.status not in ('draft', 'revision') then raise exception 'You can''t change this now.' using errcode = '42501'; end if;
  if not (coalesce((p ->> 'original')::boolean, false) and coalesce((p ->> 'rights')::boolean, false) and coalesce((p ->> 'ethics')::boolean, false) and private.research_text(p, 'holder', 200) is not null) then
    perform private.research_refuse('Please confirm every declaration and name the copyright holder.');
  end if;
  update research_papers set declarations = jsonb_build_object('original', true, 'rights', true, 'ethics', true, 'holder', private.research_text(p, 'holder', 200), 'by', auth.uid(), 'at', now()) where id = p_id;
end $$;

-- A place for a new PDF. The paper keeps its present file until the new one has been processed.
create function public.research_version_start(p_paper uuid, p_note text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare r research_papers := private.research_open(p_paper); new_id uuid;
begin
  if r.owner_id = auth.uid() and r.status in ('draft', 'revision', 'published') then perform private.research_author_must();
  elsif r.status in ('rejected', 'withdrawn', 'archived') then perform private.research_refuse('This paper can''t be changed any more.');
  else perform private.research_must('research.edit');
  end if;
  perform private.research_throttle('upload', 20, 86400);
  insert into research_versions (paper_id, note, created_by) values (p_paper, nullif(left(btrim(p_note), 1000), ''), auth.uid()) returning id into new_id;
  return new_id;
end $$;

-- The server asks this, as the user, before it touches a file being uploaded.
create function public.research_version_mine(p_version uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', v.id, 'paper', v.paper_id, 'status', v.status, 'error', v.error, 'pages', v.page_count, 'done', v.pages_done, 'maxMb', s.max_file_mb, 'maxPages', s.max_pages)
  from research_versions v, research_settings s where v.id = p_version and v.created_by = auth.uid() and private.is_active();
$$;

create function public.research_supplement_allowed(p_paper uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare r research_papers := private.research_open(p_paper);
begin
  if r.owner_id = auth.uid() and r.status in ('draft', 'revision') then perform private.research_author_must();
  else perform private.research_must('research.edit'); end if;
  if (select count(*) from research_supplements where paper_id = p_paper) >= 10 then perform private.research_refuse('A paper can have up to 10 supplementary files.'); end if;
  perform private.research_throttle('upload', 20, 86400);
  return true;
end $$;
create function public.research_supplement_remove(p_id uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare s research_supplements; r research_papers;
begin
  select * into s from research_supplements where id = p_id;
  if not found then raise exception 'This file wasn''t found.' using errcode = '42501'; end if;
  r := private.research_open(s.paper_id);
  if not (r.owner_id = auth.uid() and r.status in ('draft', 'revision')) then perform private.research_must('research.edit'); end if;
  delete from research_supplements where id = p_id;
  return s.path;
end $$;
-- A supplementary file or the original PDF, for this reader. The server streams it; no link to storage is given out.
create function public.research_file(p_paper uuid, p_supplement uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r research_papers; access text;
begin
  if not private.is_active() then return jsonb_build_object('reason', 'sign-in'); end if;
  select * into r from research_papers where id = p_paper;
  if r.id is null then return jsonb_build_object('reason', 'missing'); end if;
  if r.status <> 'published' then
    access := private.research_access(p_paper);
    if access is null then return jsonb_build_object('reason', 'missing'); end if;
  end if;
  if p_supplement is not null then
    return coalesce((select jsonb_build_object('path', path, 'filename', filename, 'mime', mime) from research_supplements where id = p_supplement and paper_id = p_paper), '{"reason":"missing"}'::jsonb);
  end if;
  if r.status <> 'published' then return jsonb_build_object('reason', 'missing'); end if;
  return coalesce((select jsonb_build_object('path', v.original_path, 'filename', r.slug || '-v' || v.public_no || '.pdf', 'mime', 'application/pdf')
    from research_versions v where v.id = r.published_version_id and v.scan = 'clean' and r.licence <> 'all-rights-reserved'), '{"reason":"licence"}'::jsonb);
end $$;

create function public.research_submit(p_id uuid, p_message text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r research_papers := private.research_open(p_id); a research_authors;
begin
  if r.owner_id is distinct from auth.uid() then raise exception 'Only the submitting author can do this.' using errcode = '42501'; end if;
  perform private.research_author_must();
  if r.status not in ('draft', 'revision') then perform private.research_refuse('This paper has already been submitted.'); end if;
  if r.status = 'draft' and not (select submissions_open from research_settings) then perform private.research_refuse('New submissions are closed at the moment.'); end if;
  if cardinality(private.research_missing(r)) > 0 then perform private.research_refuse('Some required parts are still missing.'); end if;
  if r.status = 'revision' and nullif(btrim(p_message), '') is null then perform private.research_refuse('Please describe what you changed, so the editors can follow.'); end if;
  perform private.research_throttle('submit', 10, 86400);
  update research_papers set status = 'submitted', submitted_at = now(), approved_by = null, approved_at = null where id = p_id;
  perform private.research_event(p_id, case r.status when 'draft' then 'submitted' else 'resubmitted' end, r.status, 'submitted', p_message, null, false);
  for a in select * from research_authors where paper_id = p_id and consent = 'pending' loop
    perform private.research_notify((select id from auth.users u where lower(u.email) = a.email and u.email_confirmed_at is not null), 'consent_needed', r.title, '/research/my');
  end loop;
end $$;

create function public.research_withdraw(p_id uuid, p_message text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r research_papers := private.research_open(p_id);
begin
  if r.owner_id is distinct from auth.uid() then raise exception 'Only the submitting author can do this.' using errcode = '42501'; end if;
  if r.status not in ('draft', 'submitted', 'screening', 'review', 'revision', 'approved') then perform private.research_refuse('A published paper can''t be withdrawn here. Please contact the editors.'); end if;
  update research_papers set status = 'withdrawn' where id = p_id;
  update research_reviews set status = 'cancelled' where paper_id = p_id and status in ('invited', 'accepted');
  perform private.research_event(p_id, 'withdrawn', r.status, 'withdrawn', p_message, null, false);
end $$;

create function public.research_consent(p_author uuid, p_agree boolean, p_note text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); a research_authors; r research_papers;
begin
  select * into a from research_authors where id = p_author for update;
  if a.id is null or not (a.user_id is not distinct from me or (a.user_id is null and a.email = private.research_email())) then
    raise exception 'This request wasn''t found.' using errcode = '42501';
  end if;
  select * into r from research_papers where id = a.paper_id;
  if r.status in ('published', 'archived', 'withdrawn', 'rejected') then perform private.research_refuse('This paper is closed. Please contact the editors.'); end if;
  if r.owner_id = me then perform private.research_refuse('You submitted this paper yourself.'); end if;
  update research_authors set user_id = me, consent = case when p_agree then 'confirmed' else 'declined' end, consent_at = now(), consent_note = nullif(left(btrim(p_note), 500), '') where id = p_author;
  perform private.research_event(r.id, case when p_agree then 'consent_given' else 'consent_declined' end, null, null, a.name, null, false);
  perform private.research_notify(r.owner_id, case when p_agree then 'consent_given' else 'consent_declined' end, r.title, '/research/my/submissions/' || r.id);
end $$;

create function public.research_mine() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); mail text := private.research_email();
begin
  return jsonb_build_object(
    'papers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'status', p.status, 'slug', p.slug, 'updatedAt', p.updated_at, 'owner', p.owner_id is not distinct from me,
        'reads', p.read_count, 'missing', cardinality(private.research_missing(p))) order by p.updated_at desc), '[]'::jsonb)
      from research_papers p where p.owner_id = me or exists (select 1 from research_authors a where a.paper_id = p.id and a.user_id = me and a.consent = 'confirmed')),
    'consents', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'paper', p.id, 'title', p.title, 'abstract', left(p.abstract, 500), 'name', a.name, 'affiliation', a.affiliation,
        'authors', private.research_author_list(p.id))), '[]'::jsonb)
      from research_authors a join research_papers p on p.id = a.paper_id
      where a.consent = 'pending' and p.owner_id is distinct from me and (a.user_id = me or a.email = mail) and p.status in ('submitted', 'screening', 'review', 'revision', 'approved')),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'title', p.title, 'abstract', left(p.abstract, 500), 'status', v.status, 'dueOn', v.due_on) order by v.created_at desc), '[]'::jsonb)
      from research_reviews v join research_papers p on p.id = v.paper_id where v.reviewer_id = me and v.status <> 'cancelled' and private.research_can('research.review')),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'status', status, 'slug', slug, 'staffNote', staff_note, 'updatedAt', updated_at) order by updated_at desc), '[]'::jsonb) from research_posts where author_id = me));
end $$;

-- One paper with everything this person may see of it.
create function public.research_submission(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  r research_papers;
  access text := private.research_access(p_id);
  staff boolean := access = 'staff';
  s research_settings;
begin
  if access is null then return null; end if;
  select * into r from research_papers where id = p_id;
  select * into s from research_settings;
  return jsonb_build_object('access', access, 'id', r.id, 'slug', r.slug, 'status', r.status, 'owner', r.owner_id is not distinct from auth.uid(),
    'title', r.title, 'abstract', r.abstract, 'keywords', r.keywords, 'type', r.research_type, 'categories', r.categories, 'tags', r.tags, 'language', r.language, 'licence', r.licence,
    'methodology', r.methodology, 'references', r.refs, 'funding', r.funding, 'competingInterests', r.competing_interests, 'aiUsed', r.ai_used, 'aiStatement', r.ai_statement,
    'declared', r.declarations is not null, 'holder', r.declarations ->> 'holder', 'missing', private.research_missing(r), 'peerReviewed', r.peer_reviewed, 'retracted', r.retracted_at is not null,
    'currentVersion', r.current_version_id, 'publishedVersion', r.published_version_id, 'submittedAt', r.submitted_at, 'publishedAt', r.published_at, 'approvedAt', r.approved_at, 'minReviewers', s.min_reviewers,
    'requireScan', s.require_scan, 'maxFileMb', s.max_file_mb, 'maxPages', s.max_pages,
    'authors', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'email', case when access <> 'reviewer' then a.email end, 'affiliation', a.affiliation, 'orcid', a.orcid,
        'corresponding', a.corresponding, 'consent', a.consent, 'consentNote', case when staff then a.consent_note end, 'me', a.user_id is not distinct from auth.uid()) order by a.position), '[]'::jsonb) from research_authors a where a.paper_id = p_id),
    'versions', case when access = 'reviewer' then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'status', v.status, 'error', v.error, 'pages', v.page_count, 'done', v.pages_done, 'scan', v.scan, 'note', v.note,
        'no', v.public_no, 'bytes', v.bytes, 'sha256', case when staff then v.sha256 end, 'createdAt', v.created_at, 'publishedAt', v.published_at) order by v.created_at desc), '[]'::jsonb) from research_versions v where v.paper_id = p_id) end,
    'supplements', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'filename', filename, 'bytes', bytes) order by created_at), '[]'::jsonb) from research_supplements where paper_id = p_id),
    'corrections', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'body', body, 'createdAt', created_at) order by created_at desc), '[]'::jsonb) from research_corrections where paper_id = p_id),
    -- Authors read the reports once the editors have decided, and never learn who wrote them.
    'reviews', case
      when staff then (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'reviewer', n.display_name, 'status', v.status, 'noConflict', v.no_conflict, 'dueOn', v.due_on, 'recommendation', v.recommendation,
          'commentsAuthor', v.comments_author, 'commentsEditor', v.comments_editor, 'submittedAt', v.submitted_at, 'version', v.version_id) order by v.created_at), '[]'::jsonb) from research_reviews v left join profiles n on n.id = v.reviewer_id where v.paper_id = p_id)
      when access = 'author' and r.status in ('revision', 'approved', 'published', 'rejected') then (select coalesce(jsonb_agg(jsonb_build_object('recommendation', v.recommendation, 'commentsAuthor', v.comments_author) order by v.submitted_at), '[]'::jsonb)
          from research_reviews v where v.paper_id = p_id and v.status = 'submitted')
      else '[]'::jsonb end,
    'events', case when access = 'reviewer' then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('kind', e.kind, 'from', e.from_status, 'to', e.to_status, 'message', e.message,
        'internal', case when staff then e.internal end, 'actor', case when staff or not e.by_staff then n.display_name end, 'byStaff', e.by_staff, 'createdAt', e.created_at) order by e.id desc), '[]'::jsonb)
      from research_events e left join profiles n on n.id = e.actor_id where e.paper_id = p_id and (staff or e.kind not like 'reviewer%')) end);
end $$;

-- ------------------------------------------------------------------------------- articles
create function public.research_post_save(p_id uuid, p jsonb, p_submit boolean) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_author_must(); s research_posts; title_ text := private.research_text(p, 'title', 200); body_ text := coalesce(private.research_text(p, 'body', 20000), '');
begin
  if not exists (select 1 from researchers where user_id = me) then perform private.research_refuse('Accept the author terms first.'); end if;
  if title_ is null or char_length(title_) < 3 then perform private.research_refuse('Please give the article a title.'); end if;
  if p_submit and (char_length(body_) < 300 or private.research_text(p, 'summary', 400) is null) then perform private.research_refuse('An article needs a summary and at least 300 characters of text.'); end if;
  perform private.research_throttle('post', 120, 3600);
  if p_id is null then
    if (select count(*) from research_posts where author_id = me and status = 'draft') >= 50 then perform private.research_refuse('You can keep up to 50 drafts.'); end if;
    insert into research_posts (author_id, slug, title) values (me, private.research_slug(title_, 'article'), title_) returning * into s;
  else
    select * into s from research_posts where id = p_id and author_id = me for update;
    if not found then raise exception 'This article wasn''t found.' using errcode = '42501'; end if;
    if s.status not in ('draft', 'rejected') then perform private.research_refuse('This article can''t be edited while it is with the editors or published.'); end if;
  end if;
  update research_posts set title = title_, summary = coalesce(private.research_text(p, 'summary', 400), ''), body = body_, status = case when p_submit then 'submitted' else 'draft' end where id = s.id;
  return s.id;
end $$;
create function public.research_post_mine(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', id, 'title', title, 'summary', summary, 'body', body, 'status', status, 'staffNote', staff_note, 'slug', slug) from research_posts
  where id = p_id and private.is_active() and (author_id = auth.uid() or (status <> 'draft' and private.research_can('research.moderate')));
$$;

-- ------------------------------------------------------------------------------- reviewers
create function public.research_review(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', v.id, 'paper', p.id, 'version', v.version_id, 'status', v.status, 'dueOn', v.due_on, 'title', p.title, 'abstract', p.abstract, 'type', p.research_type,
    'pages', f.page_count, 'recommendation', v.recommendation, 'commentsAuthor', v.comments_author, 'commentsEditor', v.comments_editor,
    'authors', (select coalesce(jsonb_agg(jsonb_build_object('name', a.name, 'affiliation', a.affiliation) order by a.position), '[]'::jsonb) from research_authors a where a.paper_id = p.id))
  from research_reviews v join research_papers p on p.id = v.paper_id join research_versions f on f.id = v.version_id
  where v.id = p_id and v.reviewer_id = auth.uid() and v.status <> 'cancelled' and private.research_can('research.review');
$$;

create function public.research_review_answer(p_id uuid, p_accept boolean, p_no_conflict boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.review'); v research_reviews;
begin
  select * into v from research_reviews where id = p_id and reviewer_id = me for update;
  if not found then raise exception 'This review wasn''t found.' using errcode = '42501'; end if;
  if v.status <> 'invited' then perform private.research_refuse('You have already answered this invitation.'); end if;
  if p_accept and not coalesce(p_no_conflict, false) then perform private.research_refuse('You can only review a paper when you have no conflict of interest.'); end if;
  if private.research_is_author(v.paper_id, me) then raise exception 'You are an author of this paper.' using errcode = '42501'; end if;
  update research_reviews set status = case when p_accept then 'accepted' else 'declined' end, no_conflict = p_accept where id = p_id;
  perform private.research_event(v.paper_id, case when p_accept then 'reviewer_accepted' else 'reviewer_declined' end, null, null, null, null, false);
end $$;

create function public.research_review_send(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.review'); v research_reviews;
begin
  select * into v from research_reviews where id = p_id and reviewer_id = me for update;
  if not found then raise exception 'This review wasn''t found.' using errcode = '42501'; end if;
  if v.status <> 'accepted' then perform private.research_refuse('This review is already closed.'); end if;
  if char_length(coalesce(private.research_text(p, 'commentsAuthor', 20000), '')) < 100 then perform private.research_refuse('Please write at least 100 characters for the authors.'); end if;
  if p ->> 'recommendation' is null then perform private.research_refuse('Please choose a recommendation.'); end if;
  update research_reviews set status = 'submitted', submitted_at = clock_timestamp(), recommendation = p ->> 'recommendation',
    comments_author = private.research_text(p, 'commentsAuthor', 20000), comments_editor = private.research_text(p, 'commentsEditor', 10000) where id = p_id;
  perform private.research_event(v.paper_id, 'reviewer_reported', null, null, null, null, false);
  perform private.research_notify(v.assigned_by, 'review_in', (select title from research_papers where id = v.paper_id), '/admin/research/papers/' || v.paper_id);
end $$;

-- ------------------------------------------------------------------------------- moderation
create function public.research_desk(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare result jsonb; q text := lower(private.research_text(p, 'q', 200)); want text := p ->> 'status';
begin
  perform private.research_must('research.moderate');
  with found as (
    select r.*, count(*) over () as total from research_papers r
    where (case want when 'all' then r.status <> 'draft' when 'update' then r.status = 'published' and r.current_version_id is distinct from r.published_version_id
                     when 'open' then r.status in ('submitted', 'screening', 'review', 'approved') else r.status = want and r.status <> 'draft' end)
      and (q is null or position(q in lower(r.title)) > 0)
    order by r.updated_at desc limit 25 offset (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 400) - 1) * 25)
  select jsonb_build_object('total', coalesce(max(f.total), 0), 'items', coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'status', f.status, 'submittedAt', f.submitted_at, 'updatedAt', f.updated_at,
      'authors', private.research_author_list(f.id), 'own', private.research_is_author(f.id, auth.uid()),
      'reviews', (select count(*) from research_reviews v where v.paper_id = f.id and v.status in ('accepted', 'invited', 'submitted')),
      'reports', (select count(*) from research_reviews v where v.paper_id = f.id and v.status = 'submitted'),
      'consent', (select count(*) from research_authors a where a.paper_id = f.id and a.consent <> 'confirmed')) order by f.updated_at desc), '[]'::jsonb)) into result from found f;
  return result;
end $$;

-- Make the current file public. Used by every road to publication, so the conditions hold on all of them.
create function private.research_publish(r public.research_papers) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v research_versions;
  s research_settings;
  reports integer;
  reviewed boolean;
  no integer;
  f uuid;
begin
  select * into s from research_settings;
  select * into v from research_versions where id = r.current_version_id;
  if cardinality(private.research_missing(r)) > 0 then perform private.research_refuse('Required parts are missing: ' || array_to_string(private.research_missing(r), ', ') || '.'); end if;
  if exists (select 1 from research_authors where paper_id = r.id and consent <> 'confirmed') then perform private.research_refuse('Not every co-author has agreed yet.'); end if;
  if v.published_at is not null then perform private.research_refuse('This file is already published.'); end if;
  if v.scan = 'infected' or (s.require_scan and v.scan <> 'clean') then perform private.research_refuse('The file has not passed the malware scan.'); end if;

  -- The documented peer-review process: see docs/research-platform.md.
  select count(distinct x.reviewer_id) into reports from research_reviews x
    where x.paper_id = r.id and x.status = 'submitted' and x.no_conflict and x.reviewer_id is not null
      and x.reviewer_id is distinct from r.approved_by and not private.research_is_author(r.id, x.reviewer_id)
      and x.submitted_at <= r.approved_at and x.created_at > coalesce(r.published_at_last, '-infinity'::timestamptz);
  reviewed := coalesce(r.approved_by is not null and not private.research_is_author(r.id, r.approved_by) and reports >= greatest(2, s.min_reviewers), false);

  select coalesce(max(public_no), 0) + 1 into no from research_versions where paper_id = r.id;
  update research_versions set public_no = no, published_at = clock_timestamp(), peer_reviewed = reviewed, review_count = reports,
    snapshot = jsonb_build_object('title', r.title, 'abstract', r.abstract, 'authors', private.research_author_list(r.id), 'licence', r.licence, 'declarations', r.declarations - 'by') where id = v.id;
  update research_papers set status = 'published', published_version_id = v.id, published_at = coalesce(r.published_at, clock_timestamp()), published_at_last = clock_timestamp(), peer_reviewed = reviewed, archive_reason = null where id = r.id;
  update research_reviews set status = 'cancelled' where paper_id = r.id and status in ('invited', 'accepted');
  perform private.research_index(r.id);

  if no = 1 then
    for f in select distinct w.follower_id from research_follows w join research_authors a on a.user_id = w.researcher_id where a.paper_id = r.id
             and not exists (select 1 from research_blocks b where b.blocker_id = w.follower_id and b.blocked_id = w.researcher_id) loop
      perform private.research_notify(f, 'new_paper', r.title, '/research/research-papers/' || r.slug);
    end loop;
  end if;
end $$;

create function public.research_decide(p_id uuid, p_action text, p_message text default null, p_internal text default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  needs text := case p_action when 'screen' then 'research.moderate' when 'revise' then 'research.moderate' when 'review' then 'research.edit' when 'reject' then 'research.edit' when 'reopen' then 'research.edit'
                              when 'approve' then 'research.publish' when 'publish' then 'research.publish' when 'publish_direct' then 'research.publish' when 'publish_version' then 'research.publish'
                              when 'archive' then 'research.publish' when 'restore' then 'research.publish' when 'note' then 'research.moderate' end;
  me uuid;
  r research_papers;
  own boolean;
  said boolean := nullif(btrim(p_message), '') is not null;
  goal text;
begin
  if needs is null then perform private.research_refuse('Unknown action.'); end if;
  me := private.research_must(needs);
  r := private.research_open(p_id);
  own := private.research_is_author(p_id, me);
  if own and p_action not in ('publish_direct', 'publish_version') then raise exception 'You can''t decide on your own paper.' using errcode = '42501'; end if;
  if r.status = 'draft' and not own then raise exception 'This paper wasn''t found.' using errcode = '42501'; end if;
  goal := case
    when p_action = 'note' then r.status
    when p_action = 'screen' and r.status = 'submitted' then 'screening'
    when p_action = 'review' and r.status in ('submitted', 'screening') then 'review'
    when p_action = 'revise' and r.status in ('submitted', 'screening', 'review') then 'revision'
    when p_action = 'reject' and r.status in ('submitted', 'screening', 'review') then 'rejected'
    when p_action = 'reopen' and r.status = 'rejected' then 'screening'
    when p_action = 'approve' and r.status in ('screening', 'review') then 'approved'
    when p_action = 'publish' and r.status = 'approved' then 'published'
    when p_action = 'publish_direct' and r.status in ('draft', 'submitted', 'screening', 'review', 'revision') then 'published'
    when p_action = 'publish_version' and r.status = 'published' and r.current_version_id is distinct from r.published_version_id then 'published'
    when p_action = 'archive' and r.status = 'published' then 'archived'
    when p_action = 'restore' and r.status = 'archived' then 'published' end;
  if goal is null then perform private.research_refuse('This step isn''t possible from the paper''s present status.'); end if;
  if p_action in ('revise', 'reject', 'archive') and not said then perform private.research_refuse('Please explain the decision to the authors.'); end if;
  if p_action = 'publish_direct' and nullif(btrim(p_internal), '') is null then perform private.research_refuse('Please record why this paper skips the review.'); end if;

  if p_action = 'approve' then
    update research_papers set status = goal, approved_by = me, approved_at = clock_timestamp() where id = p_id;
    update research_reviews set status = 'cancelled' where paper_id = p_id and status in ('invited', 'accepted');
  elsif p_action = 'publish' then perform private.research_publish(r);
  elsif p_action = 'publish_direct' then
    update research_papers set approved_by = null, approved_at = null where id = p_id returning * into r;
    perform private.research_publish(r);
  elsif p_action = 'publish_version' then
    update research_papers set approved_by = case when own then null else me end, approved_at = case when own then null else clock_timestamp() end where id = p_id returning * into r;
    perform private.research_publish(r);
  elsif p_action = 'archive' then update research_papers set status = goal, archive_reason = left(btrim(p_message), 1000) where id = p_id;
  elsif p_action <> 'note' then update research_papers set status = goal, archive_reason = null where id = p_id;
  end if;
  if goal in ('rejected', 'revision') then update research_reviews set status = 'cancelled' where paper_id = p_id and status in ('invited', 'accepted'); end if;

  perform private.research_event(p_id, p_action, r.status, goal, p_message, p_internal, true);
  perform private.record_audit('research.' || p_action, 'research_paper', p_id::text, jsonb_build_object('from', r.status, 'to', goal));
  if p_action <> 'note' or said then perform private.research_notify(r.owner_id, 'decision_' || p_action, r.title, '/research/my/submissions/' || p_id); end if;
  return goal;
end $$;

create function public.research_reviewer_list(p_paper uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.edit');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(r.name, p.display_name, 'Unnamed'), 'expertise', coalesce(r.expertise, '{}'),
      'open', (select count(*) from research_reviews v where v.reviewer_id = p.id and v.status in ('invited', 'accepted'))) order by coalesce(r.name, p.display_name)), '[]'::jsonb)
    from profiles p left join researchers r on r.user_id = p.id
    where p.status = 'active' and exists (select 1 from user_roles u join role_permissions q on q.role = u.role where u.user_id = p.id and q.permission = 'research.review')
      and not private.research_is_author(p_paper, p.id) and p.id <> auth.uid());
end $$;

create function public.research_assign(p_paper uuid, p_reviewer uuid, p_due date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.edit'); r research_papers := private.research_open(p_paper);
begin
  if private.research_is_author(p_paper, me) then raise exception 'You can''t choose reviewers for your own paper.' using errcode = '42501'; end if;
  if not (r.status = 'review' or (r.status = 'published' and r.current_version_id is distinct from r.published_version_id)) then perform private.research_refuse('Move the paper to review first.'); end if;
  if r.current_version_id is null then perform private.research_refuse('This paper has no file yet.'); end if;
  if p_reviewer = me or private.research_is_author(p_paper, p_reviewer)
     or not exists (select 1 from user_roles u join role_permissions q on q.role = u.role join profiles p on p.id = u.user_id and p.status = 'active' where u.user_id = p_reviewer and q.permission = 'research.review') then
    perform private.research_refuse('This person can''t review this paper.');
  end if;
  insert into research_reviews (paper_id, version_id, reviewer_id, assigned_by, due_on) values (p_paper, r.current_version_id, p_reviewer, me, p_due)
    on conflict (version_id, reviewer_id) do update set status = 'invited', no_conflict = false, due_on = excluded.due_on, assigned_by = me where research_reviews.status in ('cancelled', 'declined');
  if not found then perform private.research_refuse('This person is already reviewing this version.'); end if;
  perform private.research_event(p_paper, 'reviewer_invited', null, null, null, null, true);
  perform private.record_audit('research.reviewer_assigned', 'research_paper', p_paper::text, jsonb_build_object('reviewer', p_reviewer));
  perform private.research_notify(p_reviewer, 'review_invited', r.title, '/research/my');
end $$;

create function public.research_unassign(p_review uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.edit'); v research_reviews;
begin
  select * into v from research_reviews where id = p_review for update;
  if v.id is null or private.research_is_author(v.paper_id, me) then raise exception 'This review wasn''t found.' using errcode = '42501'; end if;
  if v.status not in ('invited', 'accepted') then perform private.research_refuse('This review is already closed.'); end if;
  update research_reviews set status = 'cancelled' where id = p_review;
  perform private.research_event(v.paper_id, 'reviewer_removed', null, null, null, null, true);
  perform private.record_audit('research.reviewer_removed', 'research_paper', v.paper_id::text);
end $$;

-- For authors who can't use the site: an editor who holds their written agreement records it, with where it is kept.
create function public.research_consent_record(p_author uuid, p_note text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.edit'); a research_authors;
begin
  select * into a from research_authors where id = p_author for update;
  if a.id is null or private.research_access(a.paper_id) is null then raise exception 'This author wasn''t found.' using errcode = '42501'; end if;
  if exists (select 1 from research_authors where paper_id = a.paper_id and user_id = me) then raise exception 'You can''t record this for your own paper.' using errcode = '42501'; end if;
  if a.consent = 'declined' then perform private.research_refuse('This author declined. Only they can change that.'); end if;
  if char_length(btrim(coalesce(p_note, ''))) < 10 then perform private.research_refuse('Please say where the written agreement is kept.'); end if;
  update research_authors set consent = 'confirmed', consent_at = now(), consent_note = left(btrim(p_note), 500) where id = p_author;
  perform private.research_event(a.paper_id, 'consent_recorded', null, null, a.name, p_note, true);
  perform private.record_audit('research.consent_recorded', 'research_paper', a.paper_id::text, jsonb_build_object('author', p_author));
end $$;

create function public.research_correct(p_paper uuid, p_kind text, p_body text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.edit'); r research_papers := private.research_open(p_paper);
begin
  if r.status <> 'published' then perform private.research_refuse('Notices belong to published papers.'); end if;
  if p_kind = 'retraction' then
    perform private.research_must('research.publish');
    update research_papers set retracted_at = now() where id = p_paper;
  end if;
  insert into research_corrections (paper_id, kind, body, created_by) values (p_paper, p_kind, btrim(p_body), me);
  perform private.research_event(p_paper, 'notice', null, null, p_kind, null, true);
  perform private.record_audit('research.notice_added', 'research_paper', p_paper::text, jsonb_build_object('kind', p_kind));
  perform private.research_notify(r.owner_id, 'notice', r.title, '/research/research-papers/' || r.slug);
end $$;

create function public.research_post_desk() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.moderate');
  return (select coalesce(jsonb_agg(x order by x ->> 'updatedAt' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', s.id, 'title', s.title, 'summary', s.summary, 'status', s.status, 'slug', s.slug, 'author', r.name, 'own', s.author_id = auth.uid(), 'updatedAt', s.updated_at) as x
    from research_posts s join researchers r on r.user_id = s.author_id where s.status <> 'draft' order by (s.status = 'submitted') desc, s.updated_at desc limit 100) y);
end $$;
create function public.research_post_decide(p_id uuid, p_action text, p_note text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid; s research_posts; goal text;
begin
  me := private.research_must(case when p_action = 'reject' then 'research.edit' else 'research.publish' end);
  select * into s from research_posts where id = p_id and status <> 'draft' for update;
  if not found then raise exception 'This article wasn''t found.' using errcode = '42501'; end if;
  goal := case when p_action = 'publish' and s.status in ('submitted', 'archived') then 'published' when p_action = 'reject' and s.status = 'submitted' then 'rejected' when p_action = 'archive' and s.status = 'published' then 'archived' end;
  if goal is null then perform private.research_refuse('This step isn''t possible from the article''s present status.'); end if;
  if goal <> 'published' and nullif(btrim(p_note), '') is null then perform private.research_refuse('Please explain the decision to the author.'); end if;
  update research_posts set status = goal, staff_note = nullif(left(btrim(p_note), 1000), ''), published_at = case when goal = 'published' then coalesce(published_at, now()) else published_at end where id = p_id;
  perform private.record_audit('research.article_' || p_action, 'research_post', p_id::text);
  perform private.research_notify(s.author_id, 'article_' || goal, s.title, '/research/my');
end $$;

-- ------------------------------------------------------------------------------- people, reports, settings
create function public.research_people_admin(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q text := lower(btrim(coalesce(p_q, '')));
begin
  perform private.research_must('research.people');
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', p.id, 'name', coalesce(r.name, p.display_name), 'email', u.email, 'status', p.status, 'slug', r.slug, 'affiliation', r.affiliation, 'orcid', r.orcid,
      'researcher', r.user_id is not null, 'identityVerified', r.identity_verified_at is not null, 'affiliationVerified', r.affiliation_verified_at is not null, 'restricted', r.restricted_at is not null,
      'roles', (select coalesce(jsonb_agg(role order by role), '[]'::jsonb) from user_roles where user_id = p.id and role <> 'user'),
      'papers', (select count(*) from research_papers where owner_id = p.id and status <> 'draft')) as x
    from profiles p join auth.users u on u.id = p.id left join researchers r on r.user_id = p.id
    where case when q = '' then r.user_id is not null or exists (select 1 from user_roles where user_id = p.id and role <> 'user')
               else position(q in lower(coalesce(r.name, '') || ' ' || coalesce(p.display_name, '') || ' ' || coalesce(u.email, ''))) > 0 end
    order by p.created_at desc limit 50) y);
end $$;

create function public.research_person_set(p_user uuid, p_what text, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.people');
begin
  if p_user = me then raise exception 'You can''t verify or restrict yourself.' using errcode = '42501'; end if;
  if p_what = 'identity' then update researchers set identity_verified_at = case when p_on then now() end where user_id = p_user;
  elsif p_what = 'affiliation' then update researchers set affiliation_verified_at = case when p_on then now() end where user_id = p_user and (affiliation is not null or not p_on);
  elsif p_what = 'restrict' then
    if private.user_has_role(p_user, 'super_admin') then raise exception 'A super admin can''t be restricted.' using errcode = '42501'; end if;
    update researchers set restricted_at = case when p_on then now() end where user_id = p_user;
  else perform private.research_refuse('Unknown action.');
  end if;
  if not found then perform private.research_refuse('This person has no researcher profile, or nothing to verify.'); end if;
  perform private.record_audit('research.person_' || p_what, 'user', p_user::text, jsonb_build_object('on', p_on));
end $$;

-- Roles through the existing, audited functions, with two-step sign-in on top.
create function public.research_role_set(p_user uuid, p_role public.app_role, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('roles.grant');
  if p_role not in ('author', 'reviewer', 'moderator', 'editor', 'admin') then raise exception 'This role can''t be given here.' using errcode = '42501'; end if;
  if p_on then perform public.admin_grant_role(p_user, p_role); else perform public.admin_revoke_role(p_user, p_role); end if;
end $$;

create function public.research_report_list(p_status text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.moderate');
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', c.id, 'targetType', c.target_type, 'targetId', c.target_id, 'reason', c.reason, 'details', c.details, 'contactName', c.contact_name, 'contactEmail', c.contact_email,
      'reporter', n.display_name, 'status', c.status, 'resolution', c.resolution, 'createdAt', c.created_at,
      'title', case c.target_type when 'paper' then (select title from research_papers where id = c.target_id) when 'post' then (select title from research_posts where id = c.target_id) else (select name from researchers where user_id = c.target_id) end,
      'slug', case c.target_type when 'paper' then (select slug from research_papers where id = c.target_id) when 'post' then (select slug from research_posts where id = c.target_id) else (select slug from researchers where user_id = c.target_id) end) as x
    from research_reports c left join profiles n on n.id = c.reporter_id
    where (p_status = 'copyright' and c.reason = 'copyright') or (p_status = 'open' and c.status in ('open', 'investigating')) or c.status = p_status or p_status = 'all'
    order by c.created_at desc limit 100) y);
end $$;
create function public.research_report_set(p_id uuid, p_status text, p_resolution text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.moderate'); c research_reports;
begin
  select * into c from research_reports where id = p_id for update;
  if not found then raise exception 'This report wasn''t found.' using errcode = '42501'; end if;
  if (c.target_type = 'paper' and private.research_is_author(c.target_id, me)) or (c.target_type = 'researcher' and c.target_id = me)
     or (c.target_type = 'post' and exists (select 1 from research_posts where id = c.target_id and author_id = me)) then raise exception 'You can''t handle a report about your own work.' using errcode = '42501'; end if;
  if p_status in ('resolved', 'dismissed') and nullif(btrim(p_resolution), '') is null then perform private.research_refuse('Please write down the outcome.'); end if;
  update research_reports set status = p_status, resolution = nullif(left(btrim(p_resolution), 2000), ''), handled_by = me where id = p_id;
  perform private.record_audit('research.report_handled', 'research_report', p_id::text, jsonb_build_object('status', p_status));
  if p_status in ('resolved', 'dismissed') then perform private.research_notify(c.reporter_id, 'report_closed', 'Your report was reviewed', '/research/my'); end if;
end $$;

create function public.research_overview() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.moderate');
  return jsonb_build_object(
    'status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) as n from research_papers where status <> 'draft' group by status) x),
    'updates', (select count(*) from research_papers where status = 'published' and current_version_id is distinct from published_version_id),
    'articles', (select count(*) from research_posts where status = 'submitted'),
    'reports', (select count(*) from research_reports where status in ('open', 'investigating')),
    'overdue', (select count(*) from research_reviews where status in ('invited', 'accepted') and due_on < current_date),
    'researchers', (select count(*) from researchers),
    'reads', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'count', (select count(*) from research_reads where day = d::date)) order by d), '[]'::jsonb) from generate_series(current_date - 29, current_date, interval '1 day') d),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'slug', slug, 'reads', read_count)), '[]'::jsonb) from (select title, slug, read_count from research_papers where status = 'published' and read_count > 0 order by read_count desc limit 5) t));
end $$;

create function public.research_audit(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('audit.read');
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', l.id, 'actor', p.display_name, 'action', l.action, 'targetType', l.target_type, 'targetId', l.target_id, 'metadata', l.metadata, 'createdAt', l.created_at) as x
    from audit_logs l left join profiles p on p.id = l.actor_id
    where (l.action like 'research.%' or l.action like 'role.%' or l.action like 'account.%') and (p_before is null or l.id < p_before) order by l.id desc limit 50) y);
end $$;

create function public.research_settings_read() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.edit');
  return (select jsonb_build_object('submissionsOpen', submissions_open, 'requireStaffMfa', require_staff_mfa, 'requireScan', require_scan, 'minReviewers', min_reviewers, 'maxFileMb', max_file_mb, 'maxPages', max_pages) from research_settings)
    || jsonb_build_object('categories', (select coalesce(jsonb_agg(to_jsonb(c) order by position, name), '[]'::jsonb) from research_categories c), 'tags', (select coalesce(jsonb_agg(to_jsonb(t) order by name), '[]'::jsonb) from research_tags t));
end $$;
create function public.research_settings_save(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.settings');
  -- Only someone who signed in with two steps can switch the requirement on or off.
  if (p ->> 'requireStaffMfa')::boolean is distinct from (select require_staff_mfa from research_settings)
     and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') <> 'aal2' then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  update research_settings set submissions_open = (p ->> 'submissionsOpen')::boolean, require_staff_mfa = (p ->> 'requireStaffMfa')::boolean, require_scan = (p ->> 'requireScan')::boolean,
    min_reviewers = (p ->> 'minReviewers')::integer, max_file_mb = (p ->> 'maxFileMb')::integer, max_pages = (p ->> 'maxPages')::integer, updated_at = now();
  perform private.record_audit('research.settings_changed', 'research_settings', null, p);
end $$;
create function public.research_policy_save(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.settings');
  update research_policies set title = private.research_text(p, 'title', 120), body = private.research_text(p, 'body', 20000), updated_at = now() where slug = p ->> 'slug';
  if not found then perform private.research_refuse('This policy wasn''t found.'); end if;
  perform private.record_audit('research.policy_changed', 'research_policy', p ->> 'slug');
end $$;
create function public.research_term_save(p_kind text, p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s text := p ->> 'slug'; n text := private.research_text(p, 'name', 60); on_ boolean := coalesce((p ->> 'active')::boolean, true);
begin
  perform private.research_must('research.edit');
  if p_kind = 'category' then
    insert into research_categories (slug, name, description, position, active) values (s, n, private.research_text(p, 'description', 400), coalesce((p ->> 'position')::integer, 100), on_)
      on conflict (slug) do update set name = excluded.name, description = excluded.description, position = excluded.position, active = excluded.active;
  elsif p_kind = 'tag' then
    insert into research_tags (slug, name, active) values (s, n, on_) on conflict (slug) do update set name = excluded.name, active = excluded.active;
  else perform private.research_refuse('Unknown action.');
  end if;
  perform private.record_audit('research.' || p_kind || '_saved', 'research_' || p_kind, s);
end $$;

-- ------------------------------------------------------------------------------- the server itself
create function public.research_version_ready(p_version uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v research_versions;
begin
  update research_versions set status = 'ready', error = null where id = p_version and status = 'processing' and pages_done = page_count and scan <> 'infected' returning * into v;
  if not found then raise exception 'This file is not finished' using errcode = '55000'; end if;
  update research_papers set current_version_id = p_version where id = v.paper_id and (current_version_id is null or (select created_at from research_versions where id = current_version_id) < v.created_at);
  -- An approval covers the file that was approved.
  update research_papers set status = 'review', approved_by = null, approved_at = null where id = v.paper_id and status = 'approved';
  if found then perform private.research_event(v.paper_id, 'new_file', 'approved', 'review', null, null, true); end if;
end $$;
-- Count a read. The authors' own reading does not count.
create function public.research_read_add(p_paper uuid, p_reader text, p_user uuid default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from research_papers where id = p_paper and status = 'published') or (p_user is not null and private.research_is_author(p_paper, p_user)) then return; end if;
  insert into research_reads (paper_id, day, reader) values (p_paper, current_date, p_reader) on conflict do nothing;
  if found then update research_papers set read_count = read_count + 1 where id = p_paper; end if;
end $$;
create function public.research_take(p_key text, p_max integer, p_seconds integer) returns boolean
language sql security definer set search_path = public, pg_temp as $$ select private.research_count(p_key, p_max, p_seconds); $$;

-- ------------------------------------------------------------------------------- who may call what
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname as name, n.nspname as area from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where p.proname like 'research\_%' and n.nspname in ('public', 'private') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if f.area = 'private' then continue; end if;
    if f.name in ('research_version_ready', 'research_read_add', 'research_take', 'research_report_guest', 'research_sitemap') then
      execute format('grant execute on function %s to service_role', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
      if f.name in ('research_facets', 'research_search', 'research_paper', 'research_page', 'research_policy_list', 'research_people', 'research_person', 'research_post') then
        execute format('grant execute on function %s to anon', f.sig);
      end if;
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------------------------- starting content
insert into public.research_categories (slug, name, description, position) values
  ('parashari', 'Parashari', 'The tradition of Brihat Parashara Hora Shastra: houses, lords, aspects and results.', 10),
  ('jaimini', 'Jaimini', 'Karakas, sign aspects, arudhas and sign-based dashas.', 20),
  ('nakshatra', 'Nakshatra', 'The lunar mansions, their lords, padas and use in judgement.', 30),
  ('dasha', 'Dasha', 'Planetary periods: Vimshottari, Yogini, Chara and others.', 40),
  ('divisional-charts', 'Divisional Charts', 'Navamsa, Dashamsa and the other vargas.', 50),
  ('yogas', 'Yogas', 'Planetary combinations, their conditions and their results.', 60),
  ('remedial-studies', 'Remedial Studies', 'Remedies in the texts and in practice.', 70),
  ('vastu', 'Vastu', 'Vastu Shastra and its relation to astrology.', 80),
  ('comparative-research', 'Comparative Research', 'Comparisons between schools, traditions or methods.', 90);

insert into public.research_policies (slug, title, body, position) values
  ('submission', 'Submitting a paper', E'Any registered reader can become an author. A paper needs a title, an abstract, keywords, a category, a licence, a PDF, the author details and the declarations below.\n\n## What happens next\n\n1. **Submitted.** The editors have your paper.\n2. **Screening.** They check that it is complete, in scope and lawful to publish.\n3. **Review.** An editor reads it. Independent reviewers may be asked to report on it.\n4. **Revision.** You may be asked for changes. You send a new version with a note on what changed.\n5. **Approved and published.** An administrator approves every paper before it appears.\n\nYou can follow each step on your research page, and withdraw a paper at any time before it is published.\n\n## Co-authors\n\nEvery co-author must agree before a paper is published. They sign in with the e-mail address you gave and confirm it themselves.', 10),
  ('peer-review', 'Review and the words "Peer reviewed"', E'Not every paper here is peer reviewed, and we say which is which.\n\nA paper carries the label **Peer reviewed** only when all of this is true:\n\n- The required number of independent reviewers, never fewer than two, each sent a report on it.\n- Each of them declared that they have no conflict of interest.\n- None of them is an author, the submitter or the person who approved the paper.\n- The paper was approved after the last report came in, by someone who is not one of its authors.\n\nThe label is set by the system from these records. Nobody can add it by hand. All other papers are marked **Editorially published**: an editor checked them, but they did not go through this process.\n\nReviewers see who the authors are. Authors read the reports without learning who wrote them.', 20),
  ('copyright', 'Copyright and licences', E'Authors keep their copyright and choose the licence under which their paper may be used. You may submit only work that is yours, or that you have the right to publish.\n\nThe first two pages of every paper can be read by anyone. The rest needs a free account. The original file can be downloaded only where the licence allows copying.\n\n## If your work is here without permission\n\nUse **Report** on the paper and choose *Copyright*. You don''t need an account. Tell us which work is yours, where it first appeared and how to reach you. We may take the paper down while we look into it.', 30),
  ('ai', 'Use of AI tools', E'Authors must say whether AI tools were used for the text, images, analysis or data, and for what. The statement appears with the paper.\n\nAn AI tool can''t be an author. The authors are responsible for everything in the paper, including checking that every reference exists and says what is claimed.', 40),
  ('corrections', 'Corrections and retractions', E'Published papers are not changed silently.\n\n- **New version.** Earlier versions stay readable and listed.\n- **Correction or addendum.** A dated note on the paper''s page.\n- **Expression of concern.** A note that a serious question is being looked into.\n- **Retraction.** The paper stays readable, clearly marked as retracted, with the reason.\n\nA paper is removed completely only for legal reasons or to protect a person. Its page then says so.', 50);

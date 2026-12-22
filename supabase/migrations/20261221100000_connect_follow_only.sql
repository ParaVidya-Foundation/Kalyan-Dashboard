-- =====================================================================================
-- KALYAN Connect: follows instead of connection requests (docs/connect.md).
--
--   * Following is the only relationship. Two people who follow each other are "mutual".
--   * Audiences are public, members, followers and private. Birth details take public,
--     followers or private only. Existing connections become mutual follows.
--   * A username (researchers.slug) can be changed; old usernames keep leading to the profile.
--   * Optional state or region in the location.
--   * Live updates: the database announces "something changed" to a private Realtime channel
--     per person ('user:<id>'). Nothing else is in the message; the page asks the server again.
-- Runs after 20261219100100_connect_functions.sql. Only replaces and adds; the data is kept.
-- =====================================================================================

-- ---------------------------------------------------------------- connections become follows
alter table public.research_follows disable trigger research_follows_connect;
insert into public.research_follows (follower_id, researcher_id)
  select c.requester_id, c.addressee_id from public.connect_connections c join public.researchers r on r.user_id = c.addressee_id where c.status = 'accepted'
  union select c.addressee_id, c.requester_id from public.connect_connections c join public.researchers r on r.user_id = c.requester_id where c.status = 'accepted'
  on conflict do nothing;
alter table public.research_follows enable trigger research_follows_connect;
delete from public.research_notifications where kind in ('connect_request', 'connect_accepted');

drop function public.connect_request(uuid);
drop function public.connect_answer(uuid, boolean);
drop function public.connect_remove(uuid);
drop table public.connect_connections;

-- ---------------------------------------------------------------- audiences
do $$
declare c record;
begin
  -- The checks written in the earlier migration list 'connections'.
  for c in select con.conname, rel.relname from pg_catalog.pg_constraint con join pg_catalog.pg_class rel on rel.oid = con.conrelid
           join pg_catalog.pg_namespace n on n.oid = rel.relnamespace
           where n.nspname = 'public' and rel.relname in ('researchers', 'connect_birth', 'connect_preferences') and con.contype = 'c' and pg_catalog.pg_get_constraintdef(con.oid) like '%connections%' loop
    execute format('alter table public.%I drop constraint %I', c.relname, c.conname);
  end loop;
end $$;

-- A whole profile can't be for followers only: nobody could find it to follow it.
update public.researchers set audience = 'members' where audience = 'connections';
update public.researchers set privacy = (select coalesce(jsonb_object_agg(key, case when value = '"connections"' then '"followers"'::jsonb else value end), '{}'::jsonb) from jsonb_each(privacy))
  where privacy::text like '%connections%';
-- Birth details: anything that wasn't public narrows to followers.
update public.connect_birth set
  date_to = case when date_to in ('members', 'connections') then 'followers' else date_to end, time_to = case when time_to in ('members', 'connections') then 'followers' else time_to end,
  place_to = case when place_to in ('members', 'connections') then 'followers' else place_to end, chart_to = case when chart_to in ('members', 'connections') then 'followers' else chart_to end,
  placements_to = case when placements_to in ('members', 'connections') then 'followers' else placements_to end;
update public.connect_preferences set muted = array_remove(muted, 'connections');

alter table public.researchers
  add constraint researchers_audience_check check (audience in ('public', 'members', 'private')),
  add column region text check (char_length(region) <= 80),
  drop column allow_connect;
alter table public.connect_birth
  add constraint connect_birth_date_to_check check (date_to in ('public', 'followers', 'private')),
  add constraint connect_birth_time_to_check check (time_to in ('public', 'followers', 'private')),
  add constraint connect_birth_place_to_check check (place_to in ('public', 'followers', 'private')),
  add constraint connect_birth_chart_to_check check (chart_to in ('public', 'followers', 'private')),
  add constraint connect_birth_placements_to_check check (placements_to in ('public', 'followers', 'private'));
alter table public.connect_preferences add constraint connect_preferences_muted_check check (muted <@ array['followers', 'endorsements', 'research', 'updates', 'projects']);

-- Usernames given up stay with their owner, so old links don't lead to somebody else.
create table public.connect_old_slugs (
  slug        text primary key,
  user_id     uuid not null references public.researchers (user_id) on delete cascade,
  changed_at  timestamptz not null default now()
);
create index connect_old_slugs_user_idx on public.connect_old_slugs (user_id);
revoke all on public.connect_old_slugs from public, anon, authenticated, service_role;
alter table public.connect_old_slugs enable row level security;

-- ---------------------------------------------------------------- who sees what
create or replace function private.connect_rank(p text) returns integer
language sql immutable set search_path = '' as $$ select case p when 'public' then 0 when 'members' then 1 when 'followers' then 2 when 'connections' then 2 else 3 end; $$;

-- 3 the owner, 2 a follower, 1 a signed-in member, 0 anyone, -1 nothing at all.
create or replace function private.connect_level(p_owner uuid, p_viewer uuid) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_owner = p_viewer then 3
    when not exists (select 1 from researchers r join profiles p on p.id = r.user_id where r.user_id = p_owner and r.restricted_at is null and p.status = 'active') then -1
    when p_viewer is null or not exists (select 1 from profiles where id = p_viewer and status = 'active') then 0
    when exists (select 1 from research_blocks where blocker_id = p_owner and blocked_id = p_viewer) then -1
    when exists (select 1 from research_blocks where blocker_id = p_viewer and blocked_id = p_owner) then 0
    when exists (select 1 from research_follows where follower_id = p_viewer and researcher_id = p_owner) then 2
    else 1 end;
$$;

-- People who follow each other.
create or replace function private.connect_peers(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select f.researcher_id from research_follows f join research_follows b on b.follower_id = f.researcher_id and b.researcher_id = f.follower_id where f.follower_id = p_user;
$$;
-- Mutual followers: people the viewer follows who follow this person, and whom the viewer may see.
create function private.connect_mutual(p_user uuid, p_viewer uuid, p_limit integer) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('count', count(*), 'names', coalesce((jsonb_agg(jsonb_build_object('name', name, 'slug', slug) order by name) filter (where n <= p_limit)), '[]'::jsonb))
  from (select m.name, m.slug, row_number() over (order by m.name) as n from researchers m
        where m.user_id in (select researcher_id from research_follows where follower_id = p_viewer intersect select follower_id from research_follows where researcher_id = p_user)
          and m.user_id <> p_viewer and private.connect_sees(m.user_id, p_viewer)) x;
$$;

create or replace function private.connect_topic(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case when p_kind = 'follower' then 'followers' when p_kind = 'endorsed' then 'endorsements'
    when p_kind in ('new_paper', 'new_article') then 'research' when p_kind = 'profile_update' then 'updates' when p_kind in ('project_apply', 'project_invited', 'project_answer', 'project_credit') then 'projects' end;
$$;
create or replace function private.research_notify(p_user uuid, p_kind text, p_title text, p_href text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into research_notifications (user_id, kind, title, href, actor_id)
  select p_user, p_kind, left(p_title, 300), p_href, case when private.connect_topic(p_kind) in ('followers', 'endorsements', 'updates', 'projects') then auth.uid() end
  where p_user is not null and p_user is distinct from auth.uid()
    and not exists (select 1 from connect_preferences where user_id = p_user and private.connect_topic(p_kind) = any (muted))
    and (private.connect_topic(p_kind) is null or not exists (select 1 from research_blocks where blocker_id = p_user and blocked_id = auth.uid()));
$$;

create or replace function private.connect_blocked() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare a uuid := new.blocker_id; b uuid := new.blocked_id;
begin
  delete from research_follows where (follower_id, researcher_id) in ((a, b), (b, a));
  delete from connect_endorsements where (user_id, endorser_id) in ((a, b), (b, a));
  delete from connect_project_people x using connect_projects p where p.id = x.project_id and x.state in ('interested', 'applied', 'invited') and (p.owner_id, x.user_id) in ((a, b), (b, a));
  delete from research_notifications where (user_id, actor_id) in ((a, b), (b, a));
  return null;
end $$;

-- ---------------------------------------------------------------- public shapes
create or replace function private.connect_card(r public.researchers, p_level integer) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', r.user_id, 'slug', r.slug, 'name', r.name, 'kind', r.kind, 'headline', r.headline,
    'affiliation', case when private.connect_shown(r, 'affiliations', p_level) then r.affiliation end,
    'city', case when private.connect_shown(r, 'location', p_level) then r.city end, 'region', case when private.connect_shown(r, 'location', p_level) then r.region end,
    'country', case when private.connect_shown(r, 'location', p_level) then r.country end,
    'systems', case when private.connect_shown(r, 'fields', p_level) then to_jsonb(r.systems) else '[]'::jsonb end, 'expertise', case when private.connect_shown(r, 'fields', p_level) then to_jsonb(r.expertise) else '[]'::jsonb end,
    'photo', case when private.connect_shown(r, 'photo', p_level) then private.connect_photo_tag(r.user_id) end, 'marks', private.connect_marks(r.user_id)
      || case when private.connect_shown(r, 'affiliations', p_level) then '{}'::jsonb else '{"affiliation": false}'::jsonb end,
    'papers', (select count(distinct a.paper_id) from research_authors a join research_papers p on p.id = a.paper_id where a.user_id = r.user_id and a.consent = 'confirmed' and p.status = 'published'));
$$;

create or replace function public.connect_person(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r researchers; me uuid := auth.uid(); lvl integer;
begin
  select * into r from researchers where slug = p_slug;
  if not found then
    -- A username that was changed: say where it went, to those who may see the profile.
    select x.* into r from connect_old_slugs o join researchers x on x.user_id = o.user_id where o.slug = p_slug;
    if found and private.connect_level(r.user_id, me) >= private.connect_rank(r.audience) then return jsonb_build_object('moved', r.slug); end if;
    return null;
  end if;
  lvl := private.connect_level(r.user_id, me);
  if lvl < private.connect_rank(r.audience) then return null; end if;
  return private.connect_profile(r, lvl, me);
end $$;

-- The owner's own profile as a visitor would see it: 0 anyone, 1 a member, 2 a follower.
create function public.connect_preview(p_level integer) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r researchers;
begin
  select * into r from researchers where user_id = private.research_member();
  if not found or p_level not in (0, 1, 2) then return null; end if;
  if r.restricted_at is not null or p_level < private.connect_rank(r.audience) then return jsonb_build_object('hidden', true); end if;
  return private.connect_profile(r, p_level, null);
end $$;

-- What `me` may see of a profile at level `lvl`. Only called after the level was checked.
create function private.connect_profile(r public.researchers, lvl integer, me uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare own boolean := lvl = 3; network boolean := r.show_metrics or lvl = 3;
begin
  return private.connect_card(r, lvl) || jsonb_build_object(
    'own', own, 'audience', case when own then r.audience end, 'restricted', own and r.restricted_at is not null, 'indexed', r.is_public, 'joinedAt', r.created_at,
    'cover', case when private.connect_shown(r, 'cover', lvl) and r.cover_path is not null then left(md5(r.cover_path), 10) end,
    'biography', case when private.connect_shown(r, 'about', lvl) then r.biography end,
    'interests', case when private.connect_shown(r, 'fields', lvl) then to_jsonb(r.interests) else '[]'::jsonb end,
    'education', case when private.connect_shown(r, 'education', lvl) then r.education else '[]'::jsonb end,
    'experience', case when private.connect_shown(r, 'experience', lvl) then r.experience else '[]'::jsonb end,
    'affiliations', case when private.connect_shown(r, 'affiliations', lvl) then r.affiliations else '[]'::jsonb end,
    'languages', case when private.connect_shown(r, 'languages', lvl) then to_jsonb(r.languages) else '[]'::jsonb end,
    'links', case when private.connect_shown(r, 'links', lvl) then r.links else '[]'::jsonb end, 'orcid', case when private.connect_shown(r, 'links', lvl) then r.orcid end,
    'credentials', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'issuer', issuer, 'year', year, 'checkedAt', decided_at) order by year desc nulls last), '[]'::jsonb)
        from connect_credentials where user_id = r.user_id and kind = 'qualification' and status = 'verified'))
  || jsonb_build_object(
    'skills', case when private.connect_shown(r, 'skills', lvl) then (select coalesce(jsonb_agg(jsonb_build_object('skill', s.v,
          'count', (select count(*) from connect_endorsements e where e.user_id = r.user_id and e.skill = s.v and not e.hidden and private.connect_level(e.endorser_id, null) = 0),
          'mine', exists (select 1 from connect_endorsements e where e.user_id = r.user_id and e.skill = s.v and e.endorser_id = me),
          'by', (select coalesce(jsonb_agg(jsonb_build_object('id', x.user_id, 'name', x.name, 'slug', x.slug) order by x.at desc), '[]'::jsonb) from (
              select w.user_id, w.name, w.slug, e.created_at as at from connect_endorsements e join researchers w on w.user_id = e.endorser_id
              where e.user_id = r.user_id and e.skill = s.v and not e.hidden and private.connect_sees(w.user_id, me) order by e.created_at desc limit 5) x)) order by s.o), '[]'::jsonb)
        from unnest(r.skills) with ordinality s(v, o)) else '[]'::jsonb end,
    'birth', private.connect_birth_view(r.user_id, lvl),
    'allowFollow', r.allow_follow and r.audience in ('public', 'members'),
    'following', me is not null and not own and exists (select 1 from research_follows where follower_id = me and researcher_id = r.user_id),
    'followsYou', me is not null and not own and exists (select 1 from research_follows where follower_id = r.user_id and researcher_id = me),
    'blocked', me is not null and exists (select 1 from research_blocks where blocker_id = me and blocked_id = r.user_id),
    'followers', case when network then (select count(*) from research_follows where researcher_id = r.user_id) end,
    'followingCount', case when network then (select count(*) from research_follows f join researchers x on x.user_id = f.researcher_id where f.follower_id = r.user_id) end,
    'lists', private.connect_shown(r, 'network', lvl),
    'reads', case when network then (select coalesce(sum(p.read_count), 0) from research_papers p where p.status = 'published' and private.connect_author(p.id, r.user_id)) end,
    'mutual', case when not own and me is not null and lvl > 0 and private.connect_shown(r, 'mutual', lvl) then private.connect_mutual(r.user_id, me, 3) else jsonb_build_object('count', 0, 'names', '[]'::jsonb) end,
    'publications', (select coalesce(jsonb_agg(private.research_card(p) order by p.published_at desc), '[]'::jsonb) from research_papers p where p.status = 'published' and private.connect_author(p.id, r.user_id)),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', title, 'summary', summary, 'publishedAt', published_at) order by published_at desc), '[]'::jsonb) from research_posts where author_id = r.user_id and status = 'published'),
    'coauthors', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'slug', c.slug, 'papers', c.n) order by c.n desc, c.name), '[]'::jsonb) from (
        select w.name, w.slug, count(*) as n from research_authors a join research_authors b on b.paper_id = a.paper_id and b.user_id <> a.user_id and b.consent = 'confirmed'
          join research_papers p on p.id = a.paper_id and p.status = 'published' join researchers w on w.user_id = b.user_id
        where a.user_id = r.user_id and a.consent = 'confirmed' and private.connect_sees(w.user_id, me) group by w.user_id order by n desc limit 12) c),
    'projects', case when private.connect_shown(r, 'projects', lvl) then (select coalesce(jsonb_agg(x order by x ->> 'updatedAt' desc), '[]'::jsonb) from (
        select jsonb_build_object('slug', p.slug, 'title', p.title, 'status', p.status, 'lead', true, 'credits', '[]'::jsonb, 'updatedAt', p.updated_at) as x from connect_projects p where p.owner_id = r.user_id and p.status in ('open', 'active', 'completed')
        union all select jsonb_build_object('slug', p.slug, 'title', p.title, 'status', p.status, 'lead', false, 'role', x.role, 'credits', to_jsonb(x.credits), 'updatedAt', p.updated_at) from connect_project_people x join connect_projects p on p.id = x.project_id
          where x.user_id = r.user_id and x.state = 'accepted' and x.confirmed_at is not null and p.status in ('active', 'completed') and private.connect_level(p.owner_id, me) >= 0) y) else '[]'::jsonb end,
    'achievements', case when private.connect_shown(r, 'achievements', lvl) then private.connect_achievements(r.user_id) else '[]'::jsonb end);
end $$;

-- People: only those the viewer may see, by what the viewer may see. Never ranked by followers.
create or replace function public.connect_people(p jsonb) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with ask as (select lower(ltrim(private.research_text(p, 'q', 100), '@')) as q, p ->> 'kind' as kind, p ->> 'system' as system, p ->> 'language' as language, lower(private.research_text(p, 'field', 60)) as field,
      lower(private.research_text(p, 'interest', 60)) as interest, lower(private.research_text(p, 'place', 80)) as place, coalesce((p ->> 'verified')::boolean, false) as verified),
  found as (
    select private.connect_card(r, l.lvl) as card, r.name, r.identity_verified_at, r.user_id, count(*) over () as total
    from ask a, researchers r cross join lateral (select private.connect_level(r.user_id, auth.uid()) as lvl) l
    where r.restricted_at is null and r.audience <> 'private' and r.user_id is distinct from auth.uid() and l.lvl >= private.connect_rank(r.audience)
      and not exists (select 1 from research_blocks where blocker_id = auth.uid() and blocked_id = r.user_id)
      and (a.kind is null or r.kind = a.kind)
      and (a.system is null or (a.system = any (r.systems) and private.connect_shown(r, 'fields', l.lvl)))
      and (a.language is null or (a.language = any (r.languages) and private.connect_shown(r, 'languages', l.lvl)))
      and (a.field is null or (position(a.field in lower(array_to_string(r.expertise, ' '))) > 0 and private.connect_shown(r, 'fields', l.lvl))
        or (position(a.field in lower(array_to_string(r.skills, ' '))) > 0 and private.connect_shown(r, 'skills', l.lvl)))
      and (a.interest is null or (position(a.interest in lower(array_to_string(r.interests, ' '))) > 0 and private.connect_shown(r, 'fields', l.lvl)))
      and (a.place is null or (position(a.place in lower(concat_ws(' ', r.city, r.region, r.country))) > 0 and private.connect_shown(r, 'location', l.lvl)))
      and (not a.verified or r.identity_verified_at is not null or (r.affiliation_verified_at is not null and private.connect_shown(r, 'affiliations', l.lvl))
        or exists (select 1 from connect_credentials c where c.user_id = r.user_id and c.kind = 'qualification' and c.status = 'verified'))
      and (a.q is null or position(a.q in lower(r.name || ' ' || r.slug || ' ' || coalesce(r.headline, ''))) > 0
        or (private.connect_shown(r, 'affiliations', l.lvl) and position(a.q in lower(coalesce(r.affiliation, ''))) > 0)
        or (private.connect_shown(r, 'fields', l.lvl) and position(a.q in lower(array_to_string(r.expertise || r.interests, ' '))) > 0)
        or (private.connect_shown(r, 'skills', l.lvl) and position(a.q in lower(array_to_string(r.skills, ' '))) > 0))
    order by (r.identity_verified_at is not null) desc, r.name, r.user_id
    limit 24 offset (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * 24)
  select jsonb_build_object('total', coalesce(max(total), 0), 'items', coalesce(jsonb_agg(card || jsonb_build_object(
      'following', auth.uid() is not null and exists (select 1 from research_follows f where f.follower_id = auth.uid() and f.researcher_id = found.user_id),
      'mutual', case when auth.uid() is null then 0 else (private.connect_mutual(found.user_id, auth.uid(), 0) ->> 'count')::integer end)
    order by (identity_verified_at is not null) desc, name, user_id), '[]'::jsonb)) from found;
$$;

-- Suggestions, with the reason for each. Never ranked by follower count.
create or replace function public.connect_suggest() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s researchers;
begin
  select * into s from researchers where user_id = me;
  if not found then return jsonb_build_object('people', '[]'::jsonb, 'papers', '[]'::jsonb); end if;
  return jsonb_build_object('people', (select coalesce(jsonb_agg(card || jsonb_build_object('why', why, 'following', false, 'mutual', x_mutual) order by score desc, name), '[]'::jsonb) from (
      select private.connect_card(r, l.lvl) as card, r.name, x.mutual as x_mutual,
        jsonb_build_object('mutual', x.mutual, 'coauthor', x.coauthor, 'systems', to_jsonb(x.systems), 'topics', to_jsonb(x.topics), 'place', x.place) as why,
        x.mutual * 3 + x.coauthor::integer * 8 + cardinality(x.systems) * 2 + cardinality(x.topics) * 2 + x.place::integer as score
      from researchers r cross join lateral (select private.connect_level(r.user_id, me) as lvl) l cross join lateral (select
          case when private.connect_shown(r, 'mutual', l.lvl) then (private.connect_mutual(r.user_id, me, 0) ->> 'count')::integer else 0 end as mutual,
          exists (select 1 from research_authors a join research_authors b on b.paper_id = a.paper_id join research_papers p on p.id = a.paper_id and p.status = 'published'
            where a.user_id = me and b.user_id = r.user_id and a.consent = 'confirmed' and b.consent = 'confirmed') as coauthor,
          case when private.connect_shown(r, 'fields', l.lvl) then array(select unnest(r.systems) intersect select unnest(s.systems)) else '{}'::text[] end as systems,
          case when private.connect_shown(r, 'fields', l.lvl) then array(select lower(v) from unnest(r.expertise || r.interests) v intersect select lower(v) from unnest(s.expertise || s.interests) v) else '{}'::text[] end as topics,
          coalesce(private.connect_shown(r, 'location', l.lvl) and lower(r.country) = lower(s.country), false) as place) x
      where r.user_id <> me and r.restricted_at is null and r.audience in ('public', 'members') and l.lvl >= private.connect_rank(r.audience) and r.allow_follow
        and not exists (select 1 from research_follows f where f.follower_id = me and f.researcher_id = r.user_id)
        and not exists (select 1 from research_blocks b where b.blocker_id = me and b.blocked_id = r.user_id)
      order by score desc, r.name limit 6) y where score > 1),
    'papers', (select coalesce(jsonb_agg(card), '[]'::jsonb) from (select private.research_card(p) as card from research_papers p
      where p.status = 'published' and p.retracted_at is null and not private.research_is_author(p.id, me) and not exists (select 1 from research_reading h where h.user_id = me and h.paper_id = p.id)
        and exists (select 1 from unnest(p.categories || p.tags || p.keywords) k where lower(k) in (select lower(v) from unnest(s.systems || s.expertise || s.interests) v))
      order by p.published_at desc limit 4) z));
end $$;

-- ---------------------------------------------------------------- my profile
create or replace function public.connect_me() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is null or not private.is_active() then null else jsonb_build_object('id', auth.uid(),
    'email', private.research_email() is not null,
    'hasChart', exists (select 1 from birth_charts where user_id = auth.uid() and is_self),
    'photo', private.connect_photo_tag(auth.uid()),
    'profile', (select jsonb_build_object('slug', slug, 'name', name, 'kind', kind, 'headline', headline, 'biography', biography, 'expertise', expertise, 'interests', interests, 'systems', systems, 'skills', skills,
        'languages', languages, 'affiliation', affiliation, 'affiliations', affiliations, 'education', education, 'experience', experience, 'city', city, 'region', region, 'country', country, 'orcid', orcid, 'links', links,
        'audience', audience, 'privacy', privacy, 'showMetrics', show_metrics, 'allowFollow', allow_follow, 'cover', left(md5(cover_path), 10), 'restricted', restricted_at is not null,
        'marks', private.connect_marks(user_id)) from researchers where user_id = auth.uid()),
    'birth', (select jsonb_build_object('date', date_to, 'time', time_to, 'place', place_to, 'chart', chart_to, 'placements', placements_to, 'show', placements, 'current', chart is not null) from connect_birth where user_id = auth.uid()),
    'credentials', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'issuer', issuer, 'year', year, 'status', status, 'note', note, 'createdAt', created_at) order by created_at desc), '[]'::jsonb)
        from connect_credentials where user_id = auth.uid())) end;
$$;

create or replace function public.connect_profile_save(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); old_ researchers; new_ researchers; c uuid;
begin
  perform private.research_throttle('profile', 60, 3600);
  select * into old_ from researchers where user_id = me for update;
  if not found then perform private.research_refuse('Create your professional profile first.'); end if;
  if coalesce(p ->> 'audience', '') not in ('public', 'members', 'private') then perform private.research_refuse('Please choose who can see your profile.'); end if;
  update researchers set
    identity_verified_at = case when name = private.research_text(p, 'name', 100) and orcid is not distinct from private.research_text(p, 'orcid', 19) then identity_verified_at end,
    affiliation_verified_at = case when affiliation is not distinct from private.research_text(p, 'affiliation', 200) then affiliation_verified_at end,
    name = private.research_text(p, 'name', 100), kind = p ->> 'kind', headline = private.research_text(p, 'headline', 160), biography = private.research_text(p, 'biography', 4000),
    expertise = private.research_list(p -> 'expertise', 12, 60), interests = private.research_list(p -> 'interests', 12, 60), systems = private.research_list(p -> 'systems', 8, 40),
    skills = private.research_list(p -> 'skills', 20, 60), languages = private.research_list(p -> 'languages', 10, 8),
    affiliation = private.research_text(p, 'affiliation', 200), affiliations = private.connect_entries(p -> 'affiliations', array['name', 'role'], 6),
    education = private.connect_entries(p -> 'education', array['title', 'place', 'from', 'to'], 12), experience = private.connect_entries(p -> 'experience', array['title', 'place', 'from', 'to'], 12),
    city = private.research_text(p, 'city', 80), region = private.research_text(p, 'region', 80), country = private.research_text(p, 'country', 80), orcid = private.research_text(p, 'orcid', 19),
    links = private.connect_entries(p -> 'links', array['label', 'url'], 6), audience = p ->> 'audience',
    privacy = (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each_text(coalesce(p -> 'privacy', '{}'::jsonb))
      where key in ('photo', 'cover', 'about', 'fields', 'skills', 'education', 'experience', 'affiliations', 'location', 'languages', 'links', 'network', 'mutual', 'projects', 'achievements') and value in ('public', 'members', 'followers', 'private')),
    show_metrics = coalesce((p ->> 'showMetrics')::boolean, true), allow_follow = coalesce((p ->> 'allowFollow')::boolean, true)
  where user_id = me returning * into new_;
  delete from connect_endorsements where user_id = me and not skill = any (new_.skills);
  -- A new place of work is news for mutual followers, once a day at most, if they may see it.
  if new_.affiliation is not null and new_.affiliation is distinct from old_.affiliation and new_.restricted_at is null and private.connect_shown(new_, 'affiliations', 2)
     and exists (select 1 from private.connect_peers(me)) and private.research_count('profile-news:' || me, 1, 86400) then
    for c in select private.connect_peers(me) loop
      perform private.research_notify(c, 'profile_update', new_.name, '/people/' || new_.slug);
    end loop;
  end if;
end $$;

-- Who can see the profile at all, on its own (used when someone first sets up their profile).
create function public.connect_audience_set(p_audience text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  if coalesce(p_audience, '') not in ('public', 'members', 'private') then perform private.research_refuse('Please choose who can see your profile.'); end if;
  update researchers set audience = p_audience where user_id = me;
  if not found then perform private.research_refuse('Create your professional profile first.'); end if;
end $$;

create function public.connect_username_set(p_slug text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s text := lower(btrim(coalesce(p_slug, ''))); old_ text;
begin
  if s !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(s) not between 3 and 30 then
    perform private.research_refuse('A username has 3 to 30 letters, digits or single hyphens.'); end if;
  select slug into old_ from researchers where user_id = me for update;
  if not found then perform private.research_refuse('Create your professional profile first.'); end if;
  if old_ = s then return s; end if;
  if s in ('admin', 'administrator', 'kalyan', 'support', 'help', 'staff', 'editor', 'editors', 'moderator', 'official', 'team', 'root', 'system', 'security', 'me', 'new', 'edit', 'settings', 'network', 'people')
     or exists (select 1 from researchers where slug = s) or exists (select 1 from connect_old_slugs where slug = s and user_id <> me) then
    perform private.research_refuse('That username is taken.'); end if;
  perform private.research_throttle('username', 3, 2592000);
  delete from connect_old_slugs where slug = s;
  insert into connect_old_slugs (slug, user_id) values (old_, me) on conflict (slug) do update set user_id = me, changed_at = now();
  update researchers set slug = s where user_id = me;
  return s;
end $$;

create or replace function public.connect_birth_save(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.research_member();
  bodies constant text[] := array['Ascendant', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
  signs jsonb;
begin
  perform private.research_throttle('birth-sharing', 60, 3600);
  if not exists (select 1 from researchers where user_id = me) then perform private.research_refuse('Create your professional profile first.'); end if;
  if exists (select 1 from unnest(array[p ->> 'date', p ->> 'time', p ->> 'place', p ->> 'chart', p ->> 'placements']) v where coalesce(v, 'private') not in ('public', 'followers', 'private')) then
    perform private.research_refuse('Choose public, followers or private for each detail.'); end if;
  if least(private.connect_rank(p ->> 'date'), private.connect_rank(p ->> 'time'), private.connect_rank(p ->> 'place'), private.connect_rank(p ->> 'chart'), private.connect_rank(p ->> 'placements')) = 3 then
    delete from connect_birth where user_id = me; return;
  end if;
  if not exists (select 1 from birth_charts c join profile_details d on d.user_id = c.user_id where c.user_id = me and c.is_self and d.birth_consent_at is not null) then
    perform private.research_refuse('Add your birth details to your account first.');
  end if;
  if least(private.connect_rank(p ->> 'chart'), private.connect_rank(p ->> 'placements')) < 3 then
    select jsonb_object_agg(k, (p -> 'signs' ->> k)::integer) into signs from unnest(bodies) k where p -> 'signs' ->> k ~ '^([0-9]|1[01])$';
    if signs is null or (select count(*) from jsonb_object_keys(signs)) <> 10 then perform private.research_refuse('Your chart couldn''t be read. Please try again.'); end if;
  end if;
  insert into connect_birth as b (user_id, date_to, time_to, place_to, chart_to, placements_to, placements, chart)
  values (me, coalesce(p ->> 'date', 'private'), coalesce(p ->> 'time', 'private'), coalesce(p ->> 'place', 'private'), coalesce(p ->> 'chart', 'private'), coalesce(p ->> 'placements', 'private'), private.research_list(p -> 'show', 10, 12), signs)
  on conflict (user_id) do update set date_to = excluded.date_to, time_to = excluded.time_to, place_to = excluded.place_to, chart_to = excluded.chart_to, placements_to = excluded.placements_to,
    placements = excluded.placements, chart = excluded.chart, updated_at = now();
end $$;

-- ---------------------------------------------------------------- network
-- Follow or unfollow, then the state as stored, so a button shows what the database holds.
-- Following twice or unfollowing twice changes nothing (the pair is the primary key).
create function public.connect_follow(p_user uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); r researchers;
begin
  perform public.research_follow(p_user, p_on);
  select * into r from researchers where user_id = p_user;
  return jsonb_build_object(
    'following', exists (select 1 from research_follows where follower_id = me and researcher_id = p_user),
    'followsYou', exists (select 1 from research_follows where follower_id = p_user and researcher_id = me),
    'followers', case when r.show_metrics then (select count(*) from research_follows where researcher_id = p_user) end);
end $$;

-- Someone who follows you, removed by you. They aren't told.
create function public.connect_follower_remove(p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  delete from research_follows where follower_id = p_user and researcher_id = me;
end $$;

drop function public.connect_network(text, integer);
create function public.connect_network(p_view text, p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); result jsonb;
begin
  if p_view not in ('followers', 'following', 'mutual', 'blocked') then return null; end if;
  with who as (
    select x.id, x.at from (
      select follower_id as id, created_at as at from research_follows where p_view = 'followers' and researcher_id = me
      union all select researcher_id, created_at from research_follows where p_view = 'following' and follower_id = me
      union all select researcher_id, created_at from research_follows f where p_view = 'mutual' and follower_id = me and researcher_id in (select private.connect_peers(me))
      union all select blocked_id, created_at from research_blocks where p_view = 'blocked' and blocker_id = me) x),
  seen as (
    select w.at, r.user_id, case
      when private.connect_sees(r.user_id, me) then private.connect_card(r, private.connect_level(r.user_id, me))
      -- Enough to unfollow, remove or unblock someone whose profile isn't shown. A follower who hides
      -- their profile stays unnamed, as in the notification about them.
      else jsonb_build_object('id', r.user_id, 'slug', null, 'name', case when p_view = 'followers' then null else r.name end, 'kind', r.kind, 'headline', null) end as card
    from who w join researchers r on r.user_id = w.id
    where p_view in ('blocked', 'following', 'followers') or private.connect_sees(r.user_id, me))
  select jsonb_build_object('total', (select count(*) from who), 'shown', (select count(*) from seen),
    'items', coalesce((select jsonb_agg(card || jsonb_build_object('since', at,
        'following', exists (select 1 from research_follows f where f.follower_id = me and f.researcher_id = z.user_id),
        'followsYou', exists (select 1 from research_follows f where f.follower_id = z.user_id and f.researcher_id = me)) order by at desc, user_id)
      from (select * from seen order by at desc, user_id limit 30 offset (least(greatest(p_page, 1), 500) - 1) * 30) z), '[]'::jsonb)) into result;
  return result;
end $$;

create or replace function public.connect_lists(p_slug text, p_view text, p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); r researchers;
begin
  select * into r from researchers where slug = p_slug;
  if not found or p_view not in ('followers', 'following') or not private.connect_shown(r, 'network', private.connect_level(r.user_id, me)) then return null; end if;
  return (with who as (
      select follower_id as w from research_follows where p_view = 'followers' and researcher_id = r.user_id
      union all select researcher_id from research_follows where p_view = 'following' and follower_id = r.user_id),
    seen as (select private.connect_card(x, private.connect_level(x.user_id, me)) as card, x.name, x.user_id from who join researchers x on x.user_id = who.w where private.connect_sees(x.user_id, me))
    select jsonb_build_object('name', r.name, 'total', (select count(*) from who), 'shown', (select count(*) from seen),
      'items', coalesce((select jsonb_agg(card || jsonb_build_object('following', exists (select 1 from research_follows f where f.follower_id = me and f.researcher_id = z.user_id)) order by name, user_id)
        from (select * from seen order by name, user_id limit 30 offset (least(greatest(p_page, 1), 500) - 1) * 30) z), '[]'::jsonb)));
end $$;

-- ---------------------------------------------------------------- endorsements, projects, reports
create or replace function public.connect_endorse(p_user uuid, p_skill text, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s researchers; r researchers;
begin
  if not p_on then delete from connect_endorsements where user_id = p_user and skill = p_skill and endorser_id = me and not hidden; return; end if;
  s := private.connect_self();
  perform private.research_throttle('endorse', 20, 86400);
  select * into r from researchers where user_id = p_user;
  if not found or private.connect_level(p_user, me) <> 2 or not exists (select 1 from research_follows where follower_id = p_user and researcher_id = me)
     or not private.connect_shown(r, 'skills', 2) or not p_skill = any (r.skills) then
    perform private.research_refuse('You can endorse the skills of people who follow you back.'); end if;
  if private.research_email() is null then perform private.research_refuse('Confirm your e-mail address first.'); end if;
  -- Accounts made only to endorse each other have to wait.
  if exists (select 1 from research_follows where (follower_id, researcher_id) in ((p_user, me), (me, p_user)) and created_at > now() - interval '7 days') then
    perform private.research_refuse('You can endorse someone once you have followed each other for a week.'); end if;
  insert into connect_endorsements (user_id, skill, endorser_id) values (p_user, p_skill, me) on conflict do nothing;
  if found then perform private.research_notify(p_user, 'endorsed', s.name || ': ' || p_skill, '/people/' || r.slug); end if;
end $$;

-- An unfollow ends what the mutual follow allowed.
create or replace function private.connect_follow_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare f researchers; named boolean;
begin
  if tg_op = 'DELETE' then
    delete from research_notifications where user_id = old.researcher_id and actor_id = old.follower_id and kind = 'follower';
    delete from connect_endorsements where (user_id, endorser_id) in ((old.researcher_id, old.follower_id), (old.follower_id, old.researcher_id));
  elsif private.research_count('follow-note:' || new.follower_id || ':' || new.researcher_id, 1, 86400) then
    -- A follower is named only if they let this person see their profile.
    select * into f from researchers where user_id = new.follower_id;
    named := found and private.connect_sees(new.follower_id, new.researcher_id);
    perform private.research_notify(new.researcher_id, 'follower', case when named then f.name else 'A reader' end, case when named then '/people/' || f.slug else '/network/followers' end);
  end if;
  return null;
end $$;

create or replace function public.connect_project_invite(p_id uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p connect_projects := private.connect_project_own(p_id);
begin
  perform private.research_throttle('invite', 30, 86400);
  if p.approved_at is null or p.status not in ('open', 'active') then perform private.research_refuse('People can be invited once the project is listed.'); end if;
  if not exists (select 1 from private.connect_peers(p.owner_id) w where w = p_user) or private.connect_level(p_user, p.owner_id) < 1 then
    perform private.research_refuse('You can invite people who follow you and whom you follow.'); end if;
  if not exists (select 1 from jsonb_array_elements(p.roles) r where r ->> 'name' = p_role) then perform private.research_refuse('Please choose one of the project''s roles.'); end if;
  insert into connect_project_people (project_id, user_id, state, role) values (p_id, p_user, 'invited', p_role)
    on conflict (project_id, user_id) do update set state = 'invited', role = excluded.role, note = null
      where connect_project_people.state in ('withdrawn', 'declined', 'removed') and connect_project_people.updated_at < now() - interval '30 days';
  if not found then perform private.research_refuse('This person can''t be invited at the moment.'); end if;
  perform private.research_notify(p_user, 'project_invited', p.title, '/projects/' || p.slug);
end $$;

create or replace function private.research_report_add(p jsonb, p_reporter uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  kind text := p ->> 'targetType';
  target uuid := (p ->> 'targetId')::uuid;
begin
  if not (case kind when 'paper' then exists (select 1 from research_papers where id = target and status in ('published', 'archived'))
                    -- Also someone who follows you, even when their own profile is hidden from you.
                    when 'researcher' then private.connect_sees(target, p_reporter) or exists (select 1 from research_follows where follower_id = target and researcher_id = p_reporter)
                    when 'project' then exists (select 1 from connect_projects where id = target and status in ('open', 'active', 'completed', 'closed'))
                    when 'post' then exists (select 1 from research_posts where id = target and status = 'published') else false end) then
    perform private.research_refuse('That page is no longer available.');
  end if;
  insert into research_reports (reporter_id, target_type, target_id, reason, details, contact_name, contact_email)
  values (p_reporter, kind, target, p ->> 'reason', private.research_text(p, 'details', 5000), private.research_text(p, 'contactName', 120), private.research_text(p, 'contactEmail', 254));
end $$;

-- ---------------------------------------------------------------- live updates
-- "Something changed for you": the event name only. Each person's channel is private: Realtime lets
-- a signed-in person read only their own (policy below). Without Realtime (local tests) nothing is sent.
create function private.connect_live(p_user uuid, p_event text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_user is null or to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return; end if;
  execute 'select realtime.send($1, $2, $3, true)' using '{}'::jsonb, p_event, 'user:' || p_user::text;
exception when others then
  -- A message that can't be sent must never undo the change itself.
  null;
end $$;

create function private.connect_bell_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid;
begin
  if tg_op = 'INSERT' then for u in select distinct user_id from new_rows loop perform private.connect_live(u, 'bell'); end loop;
  elsif tg_op = 'UPDATE' then for u in select distinct user_id from new_rows loop perform private.connect_live(u, 'bell'); end loop;
  else for u in select distinct user_id from old_rows loop perform private.connect_live(u, 'bell'); end loop; end if;
  return null;
end $$;
create trigger research_notifications_live_insert after insert on public.research_notifications referencing new table as new_rows for each statement execute function private.connect_bell_changed();
create trigger research_notifications_live_update after update on public.research_notifications referencing new table as new_rows for each statement execute function private.connect_bell_changed();
create trigger research_notifications_live_delete after delete on public.research_notifications referencing old table as old_rows for each statement execute function private.connect_bell_changed();

create function private.connect_follow_live() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.connect_live(coalesce(new.follower_id, old.follower_id), 'network');
  perform private.connect_live(coalesce(new.researcher_id, old.researcher_id), 'network');
  return null;
end $$;
create trigger research_follows_live after insert or delete on public.research_follows for each row execute function private.connect_follow_live();

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists "kalyan: own live updates" on realtime.messages';
    execute $p$create policy "kalyan: own live updates" on realtime.messages for select to authenticated
      using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'user:' || (select auth.uid())::text)$p$;
  end if;
end $$;

-- ---------------------------------------------------------------- who may call what
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname as name, n.nspname as area from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where p.proname in ('connect_follow', 'connect_preview', 'connect_profile', 'connect_mutual', 'connect_audience_set', 'connect_username_set', 'connect_follower_remove', 'connect_network', 'connect_live', 'connect_bell_changed', 'connect_follow_live')
             and n.nspname in ('public', 'private') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if f.area = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

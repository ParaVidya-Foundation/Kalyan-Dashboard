-- =====================================================================================
-- KALYAN Connect, part 2 of 2: what people may do and see. See docs/connect.md.
-- Every function finds out who is asking from auth.uid(), never from an argument.
-- =====================================================================================

-- ------------------------------------------------------------------------------- who sees what
create function private.connect_rank(p text) returns integer
language sql immutable set search_path = '' as $$ select case p when 'public' then 0 when 'members' then 1 when 'connections' then 2 else 3 end; $$;

-- How close the viewer is: 3 the owner, 2 a connection, 1 a signed-in member, 0 anyone,
-- -1 nothing at all (the owner blocked them, or the profile is restricted or suspended).
create function private.connect_level(p_owner uuid, p_viewer uuid) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_owner = p_viewer then 3
    when not exists (select 1 from researchers r join profiles p on p.id = r.user_id where r.user_id = p_owner and r.restricted_at is null and p.status = 'active') then -1
    when p_viewer is null or not exists (select 1 from profiles where id = p_viewer and status = 'active') then 0
    when exists (select 1 from research_blocks where blocker_id = p_owner and blocked_id = p_viewer) then -1
    when exists (select 1 from research_blocks where blocker_id = p_viewer and blocked_id = p_owner) then 0
    when exists (select 1 from connect_connections where status = 'accepted' and (requester_id, addressee_id) in ((p_owner, p_viewer), (p_viewer, p_owner))) then 2
    else 1 end;
$$;

-- Is this section shown at this level? Sections follow the profile unless the owner narrowed them;
-- the photo and the lists of people start private.
create function private.connect_shown(r public.researchers, p_key text, p_level integer) returns boolean
language sql stable set search_path = '' as $$
  select p_level >= private.connect_rank(r.audience) and p_level >= private.connect_rank(coalesce(r.privacy ->> p_key,
    case p_key when 'photo' then 'private' when 'network' then 'private' when 'mutual' then 'members' else 'public' end));
$$;
create function private.connect_sees(p_owner uuid, p_viewer uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select private.connect_level(p_owner, p_viewer) >= private.connect_rank(audience) from researchers where user_id = p_owner), false);
$$;

-- The signed-in person's own profile, for anything that reaches other people.
create function private.connect_self() returns public.researchers
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); r researchers;
begin
  select * into r from researchers where user_id = me;
  if not found then perform private.research_refuse('Create your professional profile first.'); end if;
  if r.restricted_at is not null then raise exception 'Your profile is restricted at the moment.' using errcode = '42501'; end if;
  if r.audience = 'private' then perform private.research_refuse('Your profile is private. Let other people see it first.'); end if;
  return r;
end $$;

create function private.connect_peers(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select addressee_id from connect_connections where requester_id = p_user and status = 'accepted'
  union all select requester_id from connect_connections where addressee_id = p_user and status = 'accepted';
$$;

-- ------------------------------------------------------------------------------- notifications
create function private.connect_topic(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case when p_kind = 'follower' then 'followers' when p_kind in ('connect_request', 'connect_accepted') then 'connections' when p_kind = 'endorsed' then 'endorsements'
    when p_kind in ('new_paper', 'new_article') then 'research' when p_kind = 'profile_update' then 'updates' when p_kind in ('project_apply', 'project_invited', 'project_answer', 'project_credit') then 'projects' end;
$$;
-- The research function, plus the reader's choices: muted topics, and nothing from people they blocked.
create or replace function private.research_notify(p_user uuid, p_kind text, p_title text, p_href text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into research_notifications (user_id, kind, title, href, actor_id)
  select p_user, p_kind, left(p_title, 300), p_href, case when private.connect_topic(p_kind) in ('followers', 'connections', 'endorsements', 'updates', 'projects') then auth.uid() end
  where p_user is not null and p_user is distinct from auth.uid()
    and not exists (select 1 from connect_preferences where user_id = p_user and private.connect_topic(p_kind) = any (muted))
    and (private.connect_topic(p_kind) is null or not exists (select 1 from research_blocks where blocker_id = p_user and blocked_id = auth.uid()));
$$;

create function private.connect_follow_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare f researchers; named boolean;
begin
  if tg_op = 'DELETE' then
    delete from research_notifications where user_id = old.researcher_id and actor_id = old.follower_id and kind = 'follower';
  elsif private.research_count('follow-note:' || new.follower_id || ':' || new.researcher_id, 1, 86400) then
    -- A follower is named only if they let this person see their profile.
    select * into f from researchers where user_id = new.follower_id;
    named := found and private.connect_sees(new.follower_id, new.researcher_id);
    perform private.research_notify(new.researcher_id, 'follower', case when named then f.name else 'A reader' end, case when named then '/people/' || f.slug else '/network/followers' end);
  end if;
  return null;
end $$;
create trigger research_follows_connect after insert or delete on public.research_follows for each row execute function private.connect_follow_changed();

-- Followers hear about an article once, when it is first published.
create function private.connect_article_published() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare f uuid;
begin
  for f in select follower_id from research_follows where researcher_id = new.author_id loop
    perform private.research_notify(f, 'new_article', new.title, '/research/posts/' || new.slug);
  end loop;
  return null;
end $$;
create trigger research_posts_connect after update of status on public.research_posts
  for each row when (new.status = 'published' and old.published_at is null) execute function private.connect_article_published();

-- Verification and restriction, whichever screen it was done on.
create function private.connect_marks_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or auth.uid() = new.user_id then return null; end if;
  if (new.identity_verified_at is null) <> (old.identity_verified_at is null) then
    perform private.research_notify(new.user_id, case when new.identity_verified_at is null then 'mark_removed' else 'mark_added' end, 'Identity', '/people/' || new.slug); end if;
  if (new.affiliation_verified_at is null) <> (old.affiliation_verified_at is null) then
    perform private.research_notify(new.user_id, case when new.affiliation_verified_at is null then 'mark_removed' else 'mark_added' end, 'Affiliation', '/people/' || new.slug); end if;
  if (new.restricted_at is null) <> (old.restricted_at is null) then
    perform private.research_notify(new.user_id, case when new.restricted_at is null then 'restriction_lifted' else 'restricted' end, 'Your professional profile', '/account/appeal'); end if;
  return null;
end $$;
create trigger researchers_connect_marks after update of identity_verified_at, affiliation_verified_at, restricted_at on public.researchers
  for each row execute function private.connect_marks_changed();

-- A block ends everything between two people, in both directions.
create function private.connect_blocked() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare a uuid := new.blocker_id; b uuid := new.blocked_id;
begin
  delete from connect_connections where (requester_id, addressee_id) in ((a, b), (b, a));
  delete from connect_endorsements where (user_id, endorser_id) in ((a, b), (b, a));
  delete from connect_project_people x using connect_projects p where p.id = x.project_id and x.state in ('interested', 'applied', 'invited') and (p.owner_id, x.user_id) in ((a, b), (b, a));
  delete from research_notifications where (user_id, actor_id) in ((a, b), (b, a));
  return null;
end $$;
create trigger research_blocks_connect after insert on public.research_blocks for each row execute function private.connect_blocked();

-- ------------------------------------------------------------------------------- public shapes
create function private.connect_marks(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('email', u.email_confirmed_at is not null, 'identity', r.identity_verified_at is not null, 'affiliation', r.affiliation is not null and r.affiliation_verified_at is not null,
    'qualification', exists (select 1 from connect_credentials c where c.user_id = r.user_id and c.kind = 'qualification' and c.status = 'verified'))
  from researchers r join auth.users u on u.id = r.user_id where r.user_id = p_user;
$$;
create function private.connect_photo_tag(p_user uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select left(md5(avatar_path), 10) from profile_details where user_id = p_user and avatar_path is not null;
$$;
create function private.connect_card(r public.researchers, p_level integer) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', r.user_id, 'slug', r.slug, 'name', r.name, 'kind', r.kind, 'headline', r.headline,
    'affiliation', case when private.connect_shown(r, 'affiliations', p_level) then r.affiliation end,
    'city', case when private.connect_shown(r, 'location', p_level) then r.city end, 'country', case when private.connect_shown(r, 'location', p_level) then r.country end,
    'systems', case when private.connect_shown(r, 'fields', p_level) then to_jsonb(r.systems) else '[]'::jsonb end, 'expertise', case when private.connect_shown(r, 'fields', p_level) then to_jsonb(r.expertise) else '[]'::jsonb end,
    'photo', case when private.connect_shown(r, 'photo', p_level) then private.connect_photo_tag(r.user_id) end, 'marks', private.connect_marks(r.user_id)
      || case when private.connect_shown(r, 'affiliations', p_level) then '{}'::jsonb else '{"affiliation": false}'::jsonb end,
    'papers', (select count(distinct a.paper_id) from research_authors a join research_papers p on p.id = a.paper_id where a.user_id = r.user_id and a.consent = 'confirmed' and p.status = 'published'));
$$;

-- The only place birth details leave an account. One permission for each; null when nothing is shown.
-- Private means it isn't sent at all: the owner's own page holds what others can see, no more.
create function private.connect_birth_view(p_owner uuid, p_level integer) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select nullif(jsonb_strip_nulls(jsonb_build_object(
    'date', case when least(p_level, 2) >= private.connect_rank(b.date_to) then c.birth_date end,
    'time', case when least(p_level, 2) >= private.connect_rank(b.time_to) then left(c.birth_time, 5) end,
    'place', case when least(p_level, 2) >= private.connect_rank(b.place_to) then c.place_name end,
    'chart', case when least(p_level, 2) >= private.connect_rank(b.chart_to) then b.chart end,
    'placements', case when least(p_level, 2) >= private.connect_rank(b.placements_to) and b.chart is not null then
      (select jsonb_object_agg(k, b.chart -> k) from unnest(b.placements) k) end)), '{}'::jsonb)
  from connect_birth b join birth_charts c on c.user_id = b.user_id and c.is_self where b.user_id = p_owner;
$$;

create function private.connect_author(p_paper uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from research_authors where paper_id = p_paper and user_id = p_user and consent = 'confirmed');
$$;

-- Earned from what really happened here. Nobody can set these.
create function private.connect_achievements(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with mine as (select p.* from research_papers p where p.status = 'published' and p.retracted_at is null and private.connect_author(p.id, p_user)),
  got as (
    select 'first_paper' as key, min(published_at) as at, count(*) >= 1 as yes from mine
    union all select 'five_papers', null, count(*) >= 5 from mine
    union all select 'peer_reviewed', null, count(*) filter (where peer_reviewed) >= 1 from mine
    union all select 'hundred_readers', null, coalesce(sum(read_count), 0) >= 100 from mine
    union all select 'three_coauthors', null, count(distinct a.user_id) >= 3 from research_authors a where a.paper_id in (select id from mine) and a.consent = 'confirmed' and a.user_id <> p_user
    union all select 'first_article', min(published_at), count(*) >= 1 from research_posts where author_id = p_user and status = 'published'
    union all select 'led_project', min(completed_at), count(*) >= 1 from connect_projects p where p.owner_id = p_user and p.status = 'completed'
      -- A project completed alone proves nothing: somebody else confirmed a credit in it.
      and exists (select 1 from connect_project_people x where x.project_id = p.id and x.state = 'accepted' and x.confirmed_at is not null)
    union all select 'project_credit', min(x.confirmed_at), count(*) >= 1 from connect_project_people x join connect_projects p on p.id = x.project_id and p.status = 'completed'
      where x.user_id = p_user and x.state = 'accepted' and x.confirmed_at is not null and cardinality(x.credits) > 0)
  select coalesce(jsonb_agg(jsonb_build_object('key', key, 'at', at)), '[]'::jsonb) from got where yes;
$$;

create function public.connect_person(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r researchers; me uuid := auth.uid(); lvl integer; own boolean;
begin
  select * into r from researchers where slug = p_slug;
  if not found then return null; end if;
  lvl := private.connect_level(r.user_id, me);
  own := lvl = 3;
  if lvl < private.connect_rank(r.audience) then return null; end if;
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
    'allowFollow', r.allow_follow and r.audience in ('public', 'members'), 'following', me is not null and exists (select 1 from research_follows where follower_id = me and researcher_id = r.user_id),
    'blocked', me is not null and exists (select 1 from research_blocks where blocker_id = me and blocked_id = r.user_id),
    'allowConnect', r.allow_connect, 'relation', case when me is null or own then 'none' else coalesce((select case when c.status = 'accepted' then 'connected' when c.status = 'pending' and c.requester_id = me then 'sent'
        when c.status = 'pending' then 'received' end from connect_connections c where (c.requester_id, c.addressee_id) in ((me, r.user_id), (r.user_id, me))), 'none') end,
    'followers', case when r.show_metrics or own then (select count(*) from research_follows where researcher_id = r.user_id) end,
    'connections', case when private.connect_shown(r, 'network', lvl) then (select count(*) from private.connect_peers(r.user_id)) end,
    'reads', case when r.show_metrics or own then (select coalesce(sum(p.read_count), 0) from research_papers p where p.status = 'published' and private.connect_author(p.id, r.user_id)) end,
    'mutual', case when not own and me is not null and lvl > 0 and private.connect_shown(r, 'mutual', lvl) then (select coalesce(jsonb_agg(jsonb_build_object('name', m.name, 'slug', m.slug) order by m.name), '[]'::jsonb) from researchers m
        where m.user_id in (select private.connect_peers(me) intersect select private.connect_peers(r.user_id)) and private.connect_sees(m.user_id, me)) else '[]'::jsonb end,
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

-- People: only those the viewer may see, and only by what the viewer may see about them.
create function public.connect_people(p jsonb) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with ask as (select lower(private.research_text(p, 'q', 100)) as q, p ->> 'kind' as kind, p ->> 'system' as system, p ->> 'language' as language, lower(private.research_text(p, 'field', 60)) as field,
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
      and (a.place is null or (position(a.place in lower(coalesce(r.city, '') || ' ' || coalesce(r.country, ''))) > 0 and private.connect_shown(r, 'location', l.lvl)))
      and (not a.verified or r.identity_verified_at is not null or (r.affiliation_verified_at is not null and private.connect_shown(r, 'affiliations', l.lvl))
        or exists (select 1 from connect_credentials c where c.user_id = r.user_id and c.kind = 'qualification' and c.status = 'verified'))
      and (a.q is null or position(a.q in lower(r.name || ' ' || coalesce(r.headline, ''))) > 0
        or (private.connect_shown(r, 'affiliations', l.lvl) and position(a.q in lower(coalesce(r.affiliation, ''))) > 0)
        or (private.connect_shown(r, 'fields', l.lvl) and position(a.q in lower(array_to_string(r.expertise || r.interests, ' '))) > 0)
        or (private.connect_shown(r, 'skills', l.lvl) and position(a.q in lower(array_to_string(r.skills, ' '))) > 0))
    order by (r.identity_verified_at is not null) desc, r.name, r.user_id
    limit 24 offset (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * 24)
  select jsonb_build_object('total', coalesce(max(total), 0), 'items', coalesce(jsonb_agg(card order by (identity_verified_at is not null) desc, name, user_id), '[]'::jsonb)) from found;
$$;

-- People and papers for the signed-in person, with the reason for each. Only from what they may see.
create function public.connect_suggest() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s researchers;
begin
  select * into s from researchers where user_id = me;
  if not found then return jsonb_build_object('people', '[]'::jsonb, 'papers', '[]'::jsonb); end if;
  return jsonb_build_object('people', (select coalesce(jsonb_agg(card || jsonb_build_object('why', why) order by score desc, name), '[]'::jsonb) from (
      select private.connect_card(r, l.lvl) as card, r.name, jsonb_build_object('mutual', x.mutual, 'coauthor', x.coauthor, 'systems', to_jsonb(x.systems), 'topics', to_jsonb(x.topics), 'place', x.place) as why,
        x.mutual * 3 + x.coauthor::integer * 8 + cardinality(x.systems) * 2 + cardinality(x.topics) * 2 + x.place::integer as score
      from researchers r cross join lateral (select private.connect_level(r.user_id, me) as lvl) l cross join lateral (select
          case when private.connect_shown(r, 'mutual', l.lvl) then (select count(*) from researchers m where m.user_id in (select private.connect_peers(me) intersect select private.connect_peers(r.user_id)) and private.connect_sees(m.user_id, me)) else 0 end as mutual,
          exists (select 1 from research_authors a join research_authors b on b.paper_id = a.paper_id join research_papers p on p.id = a.paper_id and p.status = 'published'
            where a.user_id = me and b.user_id = r.user_id and a.consent = 'confirmed' and b.consent = 'confirmed') as coauthor,
          case when private.connect_shown(r, 'fields', l.lvl) then array(select unnest(r.systems) intersect select unnest(s.systems)) else '{}'::text[] end as systems,
          case when private.connect_shown(r, 'fields', l.lvl) then array(select lower(v) from unnest(r.expertise || r.interests) v intersect select lower(v) from unnest(s.expertise || s.interests) v) else '{}'::text[] end as topics,
          coalesce(private.connect_shown(r, 'location', l.lvl) and lower(r.country) = lower(s.country), false) as place) x
      where r.user_id <> me and r.restricted_at is null and r.audience <> 'private' and l.lvl >= private.connect_rank(r.audience) and r.allow_connect
        and not exists (select 1 from connect_connections c where (c.requester_id, c.addressee_id) in ((me, r.user_id), (r.user_id, me)))
        and not exists (select 1 from research_blocks b where b.blocker_id = me and b.blocked_id = r.user_id)
      order by score desc, r.name limit 6) y where score > 1),
    'papers', (select coalesce(jsonb_agg(card), '[]'::jsonb) from (select private.research_card(p) as card from research_papers p
      where p.status = 'published' and p.retracted_at is null and not private.research_is_author(p.id, me) and not exists (select 1 from research_reading h where h.user_id = me and h.paper_id = p.id)
        and exists (select 1 from unnest(p.categories || p.tags || p.keywords) k where lower(k) in (select lower(v) from unnest(s.systems || s.expertise || s.interests) v))
      order by p.published_at desc limit 4) z));
end $$;

-- ------------------------------------------------------------------------------- my profile
create function private.connect_entries(p jsonb, p_keys text[], p_max integer) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(o order by ord), '[]'::jsonb) from (
    select x.ord, (select jsonb_object_agg(k, left(btrim(x.e ->> k), 500)) from unnest(p_keys) k where nullif(btrim(x.e ->> k), '') is not null) as o
    from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality x(e, ord) where jsonb_typeof(x.e) = 'object') y
  where o is not null and ord <= p_max;
$$;

create function public.connect_me() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is null or not private.is_active() then null else jsonb_build_object('id', auth.uid(),
    'email', private.research_email() is not null,
    'hasChart', exists (select 1 from birth_charts where user_id = auth.uid() and is_self),
    'photo', private.connect_photo_tag(auth.uid()),
    'requests', (select count(*) from connect_connections where addressee_id = auth.uid() and status = 'pending'),
    'profile', (select jsonb_build_object('slug', slug, 'name', name, 'kind', kind, 'headline', headline, 'biography', biography, 'expertise', expertise, 'interests', interests, 'systems', systems, 'skills', skills,
        'languages', languages, 'affiliation', affiliation, 'affiliations', affiliations, 'education', education, 'experience', experience, 'city', city, 'country', country, 'orcid', orcid, 'links', links,
        'audience', audience, 'privacy', privacy, 'showMetrics', show_metrics, 'allowFollow', allow_follow, 'allowConnect', allow_connect, 'cover', left(md5(cover_path), 10), 'restricted', restricted_at is not null,
        'marks', private.connect_marks(user_id)) from researchers where user_id = auth.uid()),
    'birth', (select jsonb_build_object('date', date_to, 'time', time_to, 'place', place_to, 'chart', chart_to, 'placements', placements_to, 'show', placements, 'current', chart is not null) from connect_birth where user_id = auth.uid()),
    'credentials', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'issuer', issuer, 'year', year, 'status', status, 'note', note, 'createdAt', created_at) order by created_at desc), '[]'::jsonb)
        from connect_credentials where user_id = auth.uid())) end;
$$;

create function public.connect_join(p_name text, p_kind text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s text;
begin
  insert into researchers (user_id, slug, name, kind) values (me, private.research_slug(btrim(p_name), 'person'), left(btrim(p_name), 100), p_kind) on conflict (user_id) do nothing;
  select slug into s from researchers where user_id = me;
  return s;
end $$;
-- As before, and it records when the author terms were accepted.
create or replace function public.research_join(p_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  insert into researchers (user_id, slug, name, terms_accepted_at) values (me, private.research_slug(btrim(p_name), 'researcher'), left(btrim(p_name), 100), now())
    on conflict (user_id) do update set terms_accepted_at = coalesce(researchers.terms_accepted_at, now());
  if not exists (select 1 from researchers where user_id = me and restricted_at is not null) then
    insert into user_roles (user_id, role) values (me, 'author') on conflict do nothing;
  end if;
end $$;

create function public.connect_profile_save(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); old_ researchers; new_ researchers; c uuid;
begin
  perform private.research_throttle('profile', 60, 3600);
  select * into old_ from researchers where user_id = me for update;
  if not found then perform private.research_refuse('Create your professional profile first.'); end if;
  update researchers set
    -- What staff checked no longer holds once it is changed.
    identity_verified_at = case when name = private.research_text(p, 'name', 100) and orcid is not distinct from private.research_text(p, 'orcid', 19) then identity_verified_at end,
    affiliation_verified_at = case when affiliation is not distinct from private.research_text(p, 'affiliation', 200) then affiliation_verified_at end,
    name = private.research_text(p, 'name', 100), kind = p ->> 'kind', headline = private.research_text(p, 'headline', 160), biography = private.research_text(p, 'biography', 4000),
    expertise = private.research_list(p -> 'expertise', 12, 60), interests = private.research_list(p -> 'interests', 12, 60), systems = private.research_list(p -> 'systems', 8, 40),
    skills = private.research_list(p -> 'skills', 20, 60), languages = private.research_list(p -> 'languages', 10, 8),
    affiliation = private.research_text(p, 'affiliation', 200), affiliations = private.connect_entries(p -> 'affiliations', array['name', 'role'], 6),
    education = private.connect_entries(p -> 'education', array['title', 'place', 'from', 'to'], 12), experience = private.connect_entries(p -> 'experience', array['title', 'place', 'from', 'to'], 12),
    city = private.research_text(p, 'city', 80), country = private.research_text(p, 'country', 80), orcid = private.research_text(p, 'orcid', 19),
    links = private.connect_entries(p -> 'links', array['label', 'url'], 6), audience = p ->> 'audience',
    privacy = (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each_text(coalesce(p -> 'privacy', '{}'::jsonb))
      where key in ('photo', 'cover', 'about', 'fields', 'skills', 'education', 'experience', 'affiliations', 'location', 'languages', 'links', 'network', 'mutual', 'projects', 'achievements') and value in ('public', 'members', 'connections', 'private')),
    show_metrics = coalesce((p ->> 'showMetrics')::boolean, true), allow_follow = coalesce((p ->> 'allowFollow')::boolean, true), allow_connect = coalesce((p ->> 'allowConnect')::boolean, true)
  where user_id = me returning * into new_;
  delete from connect_endorsements where user_id = me and not skill = any (new_.skills);
  -- A new place of work is news for connections, once a day at most, if they may see it.
  if new_.affiliation is not null and new_.affiliation is distinct from old_.affiliation and new_.restricted_at is null and private.connect_shown(new_, 'affiliations', 2)
     and exists (select 1 from private.connect_peers(me)) and private.research_count('profile-news:' || me, 1, 86400) then
    for c in select private.connect_peers(me) loop perform private.research_notify(c, 'profile_update', new_.name, '/people/' || new_.slug); end loop;
  end if;
end $$;

create function public.connect_birth_save(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := private.research_member();
  bodies constant text[] := array['Ascendant', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
  signs jsonb;
begin
  perform private.research_throttle('birth-sharing', 60, 3600);
  if not exists (select 1 from researchers where user_id = me) then perform private.research_refuse('Create your professional profile first.'); end if;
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

-- ------------------------------------------------------------------------------- network
create or replace function public.research_follow(p_researcher uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  if not p_on then delete from research_follows where follower_id = me and researcher_id = p_researcher; return; end if;
  perform private.research_throttle('follow', 100, 3600);
  if p_researcher = me then perform private.research_refuse('You can''t follow yourself.'); end if;
  -- Level 1 or 2: the profile is in good standing and neither blocked the other.
  if exists (select 1 from researchers where user_id = me and restricted_at is not null)
     or not exists (select 1 from researchers r where r.user_id = p_researcher and r.audience in ('public', 'members') and r.allow_follow) or private.connect_level(p_researcher, me) < 1 then
    perform private.research_refuse('This researcher can''t be followed.');
  end if;
  insert into research_follows (follower_id, researcher_id) values (me, p_researcher) on conflict do nothing;
end $$;

create function public.connect_request(p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s researchers := private.connect_self(); c connect_connections; lvl integer := private.connect_level(p_user, s.user_id);
begin
  perform private.research_throttle('connect', 40, 86400);
  select * into c from connect_connections where (requester_id, addressee_id) in ((s.user_id, p_user), (p_user, s.user_id)) for update;
  if c.status = 'accepted' or (c.status = 'pending' and c.requester_id = s.user_id) then return; end if;
  -- They asked too: that is a yes from both.
  if c.status = 'pending' then perform public.connect_answer(p_user, true); return; end if;
  if lvl <> 1 or not private.connect_sees(p_user, s.user_id) or not (select allow_connect from researchers where user_id = p_user)
     -- Someone who said no isn't asked again for a month, and the answer itself is not revealed.
     or (c.status = 'declined' and c.requester_id = s.user_id and c.answered_at > now() - interval '30 days') then
    perform private.research_refuse('You can''t send this person a request at the moment.');
  end if;
  if (select count(*) from connect_connections where requester_id = s.user_id and status = 'pending') >= 200 then perform private.research_refuse('Too many of your requests are still waiting for an answer.'); end if;
  delete from connect_connections where (requester_id, addressee_id) in ((s.user_id, p_user), (p_user, s.user_id));
  insert into connect_connections (requester_id, addressee_id) values (s.user_id, p_user);
  perform private.research_notify(p_user, 'connect_request', s.name, '/network/requests');
end $$;

create function public.connect_answer(p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s researchers;
begin
  if p_accept then s := private.connect_self(); end if;
  update connect_connections set status = case when p_accept then 'accepted' else 'declined' end, answered_at = now()
    where requester_id = p_user and addressee_id = me and status = 'pending' and (not p_accept or private.connect_level(p_user, me) > 0);
  if not found then perform private.research_refuse('This request is no longer there.'); end if;
  if p_accept then perform private.research_notify(p_user, 'connect_accepted', s.name, '/people/' || s.slug); end if;
end $$;

-- Take back a request, or end a connection.
create function public.connect_remove(p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  delete from connect_connections where (requester_id, addressee_id) in ((me, p_user), (p_user, me)) and (status = 'accepted' or (status = 'pending' and requester_id = me));
  if not found then return; end if;
  delete from connect_endorsements where (user_id, endorser_id) in ((me, p_user), (p_user, me));
  delete from research_notifications where user_id = p_user and actor_id = me and kind = 'connect_request';
end $$;

create function public.connect_network(p_view text, p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); result jsonb;
begin
  with who as (
    select x.id, x.at from (
      select case when requester_id = me then addressee_id else requester_id end as id, answered_at as at from connect_connections where p_view = 'connections' and status = 'accepted' and me in (requester_id, addressee_id)
      union all select requester_id, created_at from connect_connections where p_view = 'received' and status = 'pending' and addressee_id = me
      union all select addressee_id, created_at from connect_connections where p_view = 'sent' and status = 'pending' and requester_id = me
      union all select follower_id, created_at from research_follows where p_view = 'followers' and researcher_id = me
      union all select researcher_id, created_at from research_follows where p_view = 'following' and follower_id = me
      union all select blocked_id, created_at from research_blocks where p_view = 'blocked' and blocker_id = me) x),
  seen as (
    select w.at, r.user_id, case
      when private.connect_sees(r.user_id, me) then private.connect_card(r, private.connect_level(r.user_id, me))
      -- Enough to answer a request, end a connection or undo a block, even when the profile isn't shown.
      else jsonb_build_object('id', r.user_id, 'slug', null, 'name', r.name, 'kind', r.kind, 'headline', case when p_view = 'received' then r.headline end) end as card
    from who w join researchers r on r.user_id = w.id
    where p_view in ('blocked', 'sent', 'connections', 'following') or (p_view = 'received' and private.connect_level(r.user_id, me) >= 0) or private.connect_sees(r.user_id, me))
  select jsonb_build_object('total', (select count(*) from who), 'shown', (select count(*) from seen),
    'items', coalesce((select jsonb_agg(card || jsonb_build_object('since', at) order by at desc, user_id) from (select * from seen order by at desc, user_id limit 30 offset (least(greatest(p_page, 1), 500) - 1) * 30) z), '[]'::jsonb)) into result;
  return result;
end $$;

-- Somebody else's lists, if they share them.
create function public.connect_lists(p_slug text, p_view text, p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); r researchers;
begin
  select * into r from researchers where slug = p_slug;
  if not found or not private.connect_shown(r, 'network', private.connect_level(r.user_id, me)) then return null; end if;
  return (with who as (
      select w from private.connect_peers(r.user_id) w where p_view = 'connections'
      union all select follower_id from research_follows where p_view = 'followers' and researcher_id = r.user_id
      union all select researcher_id from research_follows where p_view = 'following' and follower_id = r.user_id),
    seen as (select private.connect_card(x, private.connect_level(x.user_id, me)) as card, x.name, x.user_id from who join researchers x on x.user_id = who.w where private.connect_sees(x.user_id, me))
    select jsonb_build_object('name', r.name, 'total', (select count(*) from who), 'shown', (select count(*) from seen),
      'items', coalesce((select jsonb_agg(card order by name, user_id) from (select * from seen order by name, user_id limit 30 offset (least(greatest(p_page, 1), 500) - 1) * 30) z), '[]'::jsonb)));
end $$;

-- ------------------------------------------------------------------------------- endorsements
create function public.connect_endorse(p_user uuid, p_skill text, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s researchers; r researchers;
begin
  if not p_on then delete from connect_endorsements where user_id = p_user and skill = p_skill and endorser_id = me and not hidden; return; end if;
  s := private.connect_self();
  perform private.research_throttle('endorse', 20, 86400);
  select * into r from researchers where user_id = p_user;
  if not found or private.connect_level(p_user, me) <> 2 or not private.connect_shown(r, 'skills', 2) or not p_skill = any (r.skills) then
    perform private.research_refuse('You can endorse only the skills of your connections.'); end if;
  if private.research_email() is null then perform private.research_refuse('Confirm your e-mail address first.'); end if;
  -- Accounts made or connected only to endorse each other have to wait.
  if not exists (select 1 from connect_connections where status = 'accepted' and (requester_id, addressee_id) in ((p_user, me), (me, p_user)) and answered_at < now() - interval '7 days') then
    perform private.research_refuse('You can endorse someone once you have been connected for a week.'); end if;
  insert into connect_endorsements (user_id, skill, endorser_id) values (p_user, p_skill, me) on conflict do nothing;
  if found then perform private.research_notify(p_user, 'endorsed', s.name || ': ' || p_skill, '/people/' || r.slug); end if;
end $$;
-- The owner can take an endorsement off their profile for good.
create function public.connect_endorsement_hide(p_endorser uuid, p_skill text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  update connect_endorsements set hidden = true where user_id = me and endorser_id = p_endorser and skill = p_skill;
end $$;

-- ------------------------------------------------------------------------------- the bell
create function private.connect_notes(p_user uuid, p_before bigint, p_unread boolean, p_limit integer) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'href', href, 'read', read_at is not null, 'createdAt', created_at) order by id desc), '[]'::jsonb)
  from (select * from research_notifications where user_id = p_user and (p_before is null or id < p_before) and (not p_unread or read_at is null) order by id desc limit p_limit) n;
$$;
create function public.connect_bell() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  return jsonb_build_object('unread', (select count(*) from research_notifications where user_id = me and read_at is null), 'items', private.connect_notes(me, null, false, 8));
end $$;
create function public.connect_notifications(p_before bigint default null, p_unread boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  return jsonb_build_object('unread', (select count(*) from research_notifications where user_id = me and read_at is null), 'items', private.connect_notes(me, p_before, p_unread, 30),
    'muted', coalesce((select to_jsonb(muted) from connect_preferences where user_id = me), '[]'::jsonb));
end $$;
create function public.connect_notification_read(p_id bigint default null, p_read boolean default true) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  update research_notifications set read_at = case when p_read then now() end where user_id = me and (p_id is null or id = p_id) and (read_at is null) = p_read;
end $$;
create function public.connect_mute(p_muted text[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  insert into connect_preferences (user_id, muted) values (me, p_muted) on conflict (user_id) do update set muted = excluded.muted, updated_at = now();
end $$;

-- ------------------------------------------------------------------------------- credentials
create function public.connect_credential_add(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s researchers;
begin
  select * into s from researchers where user_id = me;
  if not found then perform private.research_refuse('Create your professional profile first.'); end if;
  if s.restricted_at is not null then raise exception 'Your profile is restricted at the moment.' using errcode = '42501'; end if;
  perform private.research_throttle('credential', 10, 86400);
  if (select count(*) from connect_credentials where user_id = me) >= 30 then perform private.research_refuse('You can send up to 30 credentials.'); end if;
  if private.research_text(p, 'evidence', 1000) is null then perform private.research_refuse('Please say where we can check this.'); end if;
  if p ->> 'kind' = 'affiliation' and s.affiliation is null then perform private.research_refuse('Add your main affiliation to your profile first.'); end if;
  insert into connect_credentials (user_id, kind, title, issuer, year, evidence)
  values (me, p ->> 'kind', case when p ->> 'kind' = 'affiliation' then s.affiliation else private.research_text(p, 'title', 200) end, private.research_text(p, 'issuer', 200), (p ->> 'year')::integer, private.research_text(p, 'evidence', 1000));
end $$;
create function public.connect_credential_remove(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  delete from connect_credentials where id = p_id and user_id = me;
end $$;

create function public.connect_credential_list(p_status text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.people');
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', c.id, 'kind', c.kind, 'title', c.title, 'issuer', c.issuer, 'year', c.year, 'evidence', c.evidence, 'status', c.status, 'note', c.note, 'createdAt', c.created_at,
      'person', jsonb_build_object('id', r.user_id, 'name', r.name, 'affiliation', r.affiliation), 'own', r.user_id = auth.uid()) as x
    from connect_credentials c join researchers r on r.user_id = c.user_id where p_status = 'all' or c.status = p_status order by c.created_at desc limit 100) y);
end $$;
create function public.connect_credential_decide(p_id uuid, p_status text, p_note text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.people'); c connect_credentials;
begin
  select * into c from connect_credentials where id = p_id for update;
  if not found then perform private.research_refuse('This credential is no longer there.'); end if;
  if c.user_id = me then raise exception 'You can''t decide about your own credentials.' using errcode = '42501'; end if;
  if not ((c.status = 'pending' and p_status in ('verified', 'declined')) or (c.status = 'verified' and p_status = 'revoked')) then perform private.research_refuse('This step isn''t possible any more.'); end if;
  if p_status <> 'verified' and nullif(btrim(p_note), '') is null then perform private.research_refuse('Please explain the decision.'); end if;
  if c.kind = 'affiliation' and p_status <> 'declined' then
    update researchers set affiliation_verified_at = case when p_status = 'verified' then now() end where user_id = c.user_id and affiliation = c.title;
    if not found and p_status = 'verified' then perform private.research_refuse('This person has changed their affiliation since.'); end if;
  end if;
  update connect_credentials set status = p_status, note = nullif(left(btrim(p_note), 1000), ''), evidence = null, decided_by = me, decided_at = now() where id = p_id;
  perform private.record_audit('connect.credential_' || p_status, 'user', c.user_id::text, jsonb_build_object('credential', p_id, 'kind', c.kind));
  perform private.research_notify(c.user_id, 'credential_' || p_status, c.title, '/account/professional/verification');
end $$;

-- ------------------------------------------------------------------------------- safety desk
create or replace function private.research_report_add(p jsonb, p_reporter uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  kind text := p ->> 'targetType';
  target uuid := (p ->> 'targetId')::uuid;
begin
  if not (case kind when 'paper' then exists (select 1 from research_papers where id = target and status in ('published', 'archived'))
                    when 'researcher' then private.connect_sees(target, p_reporter)
                      or exists (select 1 from connect_connections where requester_id = target and addressee_id = p_reporter)
                    when 'project' then exists (select 1 from connect_projects where id = target and status in ('open', 'active', 'completed', 'closed'))
                    when 'post' then exists (select 1 from research_posts where id = target and status = 'published') else false end) then
    perform private.research_refuse('That page is no longer available.');
  end if;
  insert into research_reports (reporter_id, target_type, target_id, reason, details, contact_name, contact_email)
  values (p_reporter, kind, target, p ->> 'reason', private.research_text(p, 'details', 5000), private.research_text(p, 'contactName', 120), private.research_text(p, 'contactEmail', 254));
end $$;
create or replace function public.research_report_list(p_status text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.moderate');
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', c.id, 'targetType', c.target_type, 'targetId', c.target_id, 'reason', c.reason, 'details', c.details, 'contactName', c.contact_name, 'contactEmail', c.contact_email,
      'reporter', n.display_name, 'status', c.status, 'resolution', c.resolution, 'createdAt', c.created_at,
      'title', case c.target_type when 'paper' then (select title from research_papers where id = c.target_id) when 'post' then (select title from research_posts where id = c.target_id)
        when 'project' then (select title from connect_projects where id = c.target_id) else (select name from researchers where user_id = c.target_id) end,
      'slug', case c.target_type when 'paper' then (select slug from research_papers where id = c.target_id) when 'post' then (select slug from research_posts where id = c.target_id)
        when 'project' then (select slug from connect_projects where id = c.target_id) else (select slug from researchers where user_id = c.target_id) end) as x
    from research_reports c left join profiles n on n.id = c.reporter_id
    where (p_status = 'copyright' and c.reason = 'copyright') or (p_status = 'open' and c.status in ('open', 'investigating')) or c.status = p_status or p_status = 'all'
    order by c.created_at desc limit 100) y);
end $$;
create or replace function public.research_report_set(p_id uuid, p_status text, p_resolution text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.moderate'); c research_reports;
begin
  select * into c from research_reports where id = p_id for update;
  if not found then raise exception 'This report wasn''t found.' using errcode = '42501'; end if;
  if (c.target_type = 'paper' and private.research_is_author(c.target_id, me)) or (c.target_type = 'researcher' and c.target_id = me)
     or (c.target_type = 'project' and exists (select 1 from connect_projects where id = c.target_id and owner_id = me))
     or (c.target_type = 'post' and exists (select 1 from research_posts where id = c.target_id and author_id = me)) then raise exception 'You can''t handle a report about your own work.' using errcode = '42501'; end if;
  if p_status in ('resolved', 'dismissed') and nullif(btrim(p_resolution), '') is null then perform private.research_refuse('Please write down the outcome.'); end if;
  update research_reports set status = p_status, resolution = nullif(left(btrim(p_resolution), 2000), ''), handled_by = me where id = p_id;
  perform private.record_audit('research.report_handled', 'research_report', p_id::text, jsonb_build_object('status', p_status));
  if p_status in ('resolved', 'dismissed') then perform private.research_notify(c.reporter_id, 'report_closed', 'Your report was reviewed', '/notifications'); end if;
end $$;

-- One person's case. Moderators get it only while there is a report about the person. It shows the
-- professional profile, never birth details, phone numbers or photos, and each look is logged.
create function public.connect_case(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.moderate'); r researchers; st text;
begin
  select * into r from researchers where user_id = p_user;
  select status::text into st from profiles where id = p_user;
  if st is null or not (private.research_can('research.people') or exists (select 1 from research_reports where target_type = 'researcher' and target_id = p_user)) then
    raise exception 'You don''t have access to this.' using errcode = '42501'; end if;
  perform private.record_audit('connect.case_opened', 'user', p_user::text);
  return jsonb_build_object('id', p_user, 'name', coalesce(r.name, (select display_name from profiles where id = p_user)), 'slug', r.slug, 'kind', r.kind, 'headline', r.headline, 'biography', r.biography, 'affiliation', r.affiliation,
    'audience', r.audience, 'links', coalesce(r.links, '[]'::jsonb), 'joinedAt', r.created_at, 'status', st, 'restricted', r.restricted_at is not null,
    'canRestrict', r.user_id is not null and private.research_can('research.people') and p_user <> me, 'canSuspend', private.research_can('users.suspend') and p_user <> me,
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'reason', reason, 'status', status, 'details', details, 'resolution', resolution, 'createdAt', created_at) order by created_at desc), '[]'::jsonb)
        from research_reports where target_type = 'researcher' and target_id = p_user),
    'sanctions', (select coalesce(jsonb_agg(jsonb_build_object('kind', s.kind, 'reason', s.reason, 'by', b.display_name, 'createdAt', s.created_at, 'liftedAt', s.lifted_at) order by s.created_at desc), '[]'::jsonb)
        from connect_sanctions s left join profiles b on b.id = s.by_id where s.user_id = p_user));
end $$;

create function public.connect_restrict(p_user uuid, p_kind text, p_on boolean, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid;
begin
  if p_kind is null or p_kind not in ('restriction', 'suspension') then perform private.research_refuse('Unknown action.'); end if;
  me := private.research_must(case when p_kind = 'suspension' then 'users.suspend' else 'research.people' end);
  if p_on and char_length(coalesce(btrim(p_reason), '')) < 10 then perform private.research_refuse('Please give the reason in at least 10 characters. The person will read it.'); end if;
  -- The existing functions make the change, with their own checks and log entries.
  if p_kind = 'suspension' then perform public.admin_set_account_status(p_user, (case when p_on then 'suspended' else 'active' end)::public.account_status);
  else perform public.research_person_set(p_user, 'restrict', p_on); end if;
  update connect_sanctions set lifted_at = now() where user_id = p_user and kind = p_kind and lifted_at is null;
  if p_on then insert into connect_sanctions (user_id, kind, reason, by_id) values (p_user, p_kind, left(btrim(p_reason), 1000), me); end if;
  perform private.record_audit('connect.' || p_kind || case when p_on then '_set' else '_lifted' end, 'user', p_user::text);
end $$;

-- For the person concerned. It has to work for a suspended account too, so it doesn't ask for an active one.
create function public.connect_standing() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when p.id is null then null else jsonb_build_object('suspended', p.status = 'suspended', 'restricted', r.restricted_at is not null,
    'reason', (select reason from connect_sanctions where user_id = p.id and lifted_at is null order by (kind = 'suspension') desc, created_at desc limit 1),
    'appeals', (select coalesce(jsonb_agg(jsonb_build_object('status', status, 'message', message, 'note', note, 'createdAt', created_at, 'decidedAt', decided_at) order by created_at desc), '[]'::jsonb) from connect_appeals where user_id = p.id)) end
  from (select 1) x left join profiles p on p.id = auth.uid() left join researchers r on r.user_id = p.id;
$$;
create function public.connect_appeal(p_message text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); what text;
begin
  if me is null then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  select case when p.status = 'suspended' then 'suspension' when r.restricted_at is not null then 'restriction' end into what from profiles p left join researchers r on r.user_id = p.id where p.id = me;
  if what is null then perform private.research_refuse('Nothing on your account needs an appeal.'); end if;
  if exists (select 1 from connect_appeals where user_id = me and status = 'open') then perform private.research_refuse('Your appeal is already being looked at.'); end if;
  if (select count(*) from connect_appeals where user_id = me and created_at > now() - interval '30 days') >= 3 then perform private.research_refuse('You have sent three appeals this month. Please wait before sending another.'); end if;
  insert into connect_appeals (user_id, kind, message) values (me, what, btrim(p_message));
end $$;
create function public.connect_appeal_list(p_status text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.people');
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', a.id, 'kind', a.kind, 'message', a.message, 'status', a.status, 'note', a.note, 'createdAt', a.created_at, 'person', jsonb_build_object('id', p.id, 'name', coalesce(r.name, p.display_name)),
      'reason', s.reason, 'by', b.display_name, 'own', p.id = auth.uid()) as x
    from connect_appeals a join profiles p on p.id = a.user_id left join researchers r on r.user_id = a.user_id
      left join lateral (select * from connect_sanctions where user_id = a.user_id and kind = a.kind and created_at < a.created_at order by created_at desc limit 1) s on true left join profiles b on b.id = s.by_id
    where p_status = 'all' or a.status = p_status order by a.created_at desc limit 100) y);
end $$;
create function public.connect_appeal_decide(p_id uuid, p_grant boolean, p_note text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must('research.people'); a connect_appeals;
begin
  select * into a from connect_appeals where id = p_id and status = 'open' for update;
  if not found then perform private.research_refuse('This appeal is already decided.'); end if;
  if a.user_id = me then raise exception 'You can''t decide your own appeal.' using errcode = '42501'; end if;
  -- A second pair of eyes: not the person who set it, unless they are a super admin.
  if exists (select 1 from connect_sanctions where user_id = a.user_id and kind = a.kind and lifted_at is null and by_id = me) and not private.has_role('super_admin') then
    raise exception 'Someone other than the person who took this decision has to look at the appeal.' using errcode = '42501'; end if;
  if nullif(btrim(p_note), '') is null then perform private.research_refuse('Please explain the decision.'); end if;
  update connect_appeals set status = case when p_grant then 'granted' else 'refused' end, note = left(btrim(p_note), 2000), decided_by = me, decided_at = now() where id = p_id;
  if p_grant then perform public.connect_restrict(a.user_id, a.kind, false, null); end if;
  perform private.record_audit('connect.appeal_' || case when p_grant then 'granted' else 'refused' end, 'user', a.user_id::text, jsonb_build_object('appeal', p_id));
  perform private.research_notify(a.user_id, 'appeal_' || case when p_grant then 'granted' else 'refused' end, 'Your appeal', '/account/appeal');
end $$;

create or replace function public.research_audit(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('audit.read');
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', l.id, 'actor', p.display_name, 'action', l.action, 'targetType', l.target_type, 'targetId', l.target_id, 'metadata', l.metadata, 'createdAt', l.created_at) as x
    from audit_logs l left join profiles p on p.id = l.actor_id
    where (l.action like 'research.%' or l.action like 'connect.%' or l.action like 'role.%' or l.action like 'account.%') and (p_before is null or l.id < p_before) order by l.id desc limit 50) y);
end $$;

-- ------------------------------------------------------------------------------- projects
create function private.connect_project_card(p public.connect_projects) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', p.id, 'slug', p.slug, 'title', p.title, 'summary', p.summary, 'status', p.status, 'expertise', p.expertise, 'systems', p.systems, 'roles', p.roles, 'updatedAt', p.updated_at,
    'lead', jsonb_build_object('name', r.name, 'slug', case when private.connect_sees(r.user_id, auth.uid()) then r.slug end, 'identity', r.identity_verified_at is not null),
    'contributors', (select count(*) from connect_project_people where project_id = p.id and state = 'accepted'))
  from researchers r where r.user_id = p.owner_id;
$$;
-- Listed: approved by staff, and its lead is neither restricted, suspended nor blocking the reader.
create function private.connect_project_listed(p public.connect_projects) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p.approved_at is not null and p.status in ('open', 'active', 'completed') and private.connect_level(p.owner_id, auth.uid()) >= 0;
$$;
create function private.connect_project_slug(p_title text) returns text
language plpgsql set search_path = '' as $$
declare base text := btrim(left(btrim(regexp_replace(lower(p_title), '[^a-z0-9]+', '-', 'g'), '-'), 80), '-');
begin
  return case when char_length(coalesce(base, '')) < 4 then 'project' else base end || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
end $$;

create function public.connect_projects(p jsonb) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with found as (
    select private.connect_project_card(x) as card, x.status, x.updated_at, count(*) over () as total from connect_projects x
    where private.connect_project_listed(x) and (p ->> 'status' is null or x.status = p ->> 'status') and (p ->> 'system' is null or p ->> 'system' = any (x.systems))
      and not exists (select 1 from research_blocks where blocker_id = auth.uid() and blocked_id = x.owner_id)
      and (private.research_text(p, 'q', 100) is null or position(lower(btrim(p ->> 'q')) in lower(x.title || ' ' || x.summary || ' ' || array_to_string(x.expertise, ' '))) > 0)
    order by (x.status = 'open') desc, x.updated_at desc, x.id limit 20 offset (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * 20)
  select jsonb_build_object('total', coalesce(max(total), 0), 'items', coalesce(jsonb_agg(card order by (status = 'open') desc, updated_at desc), '[]'::jsonb)) from found;
$$;

create function public.connect_project(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p connect_projects; me uuid := auth.uid(); own boolean; mine connect_project_people; inside boolean;
begin
  select * into p from connect_projects where slug = p_slug;
  if not found then return null; end if;
  own := me is not null and p.owner_id = me and private.is_active();
  if me is not null and private.is_active() then select * into mine from connect_project_people where project_id = p.id and user_id = me; end if;
  inside := own or (coalesce(mine.state in ('invited', 'accepted'), false) and p.status in ('open', 'active', 'completed', 'closed') and private.connect_level(p.owner_id, me) > 0);
  if not inside and not private.connect_project_listed(p) then return null; end if;
  return private.connect_project_card(p) || jsonb_build_object('objectives', p.objectives, 'own', own, 'staffNote', case when own then p.staff_note end, 'approved', p.approved_at is not null, 'completedAt', p.completed_at,
    'mine', case when mine.user_id is not null then jsonb_build_object('state', mine.state, 'role', mine.role, 'credits', mine.credits, 'confirmed', mine.confirmed_at is not null) end,
    'people', (select coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'slug', r.slug, 'role', x.role, 'credits', case when x.confirmed_at is not null then to_jsonb(x.credits) else '[]'::jsonb end) order by x.created_at), '[]'::jsonb)
      from connect_project_people x join researchers r on r.user_id = x.user_id where x.project_id = p.id and x.state = 'accepted' and private.connect_sees(r.user_id, me)),
    -- Only the lead sees who applied, and what they wrote.
    'queue', case when own then (select coalesce(jsonb_agg(jsonb_build_object('id', r.user_id, 'name', r.name, 'slug', case when private.connect_sees(r.user_id, me) then r.slug end, 'headline', r.headline, 'state', x.state, 'role', x.role, 'note', x.note,
        'credits', x.credits, 'confirmed', x.confirmed_at is not null, 'at', x.updated_at) order by x.updated_at desc), '[]'::jsonb) from connect_project_people x join researchers r on r.user_id = x.user_id
        where x.project_id = p.id and x.state in ('interested', 'applied', 'invited', 'accepted')) end);
end $$;

create function public.connect_projects_mine() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  return jsonb_build_object(
    'led', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'slug', p.slug, 'title', p.title, 'status', p.status, 'staffNote', p.staff_note, 'updatedAt', p.updated_at,
        'waiting', (select count(*) from connect_project_people where project_id = p.id and state in ('interested', 'applied'))) order by p.updated_at desc), '[]'::jsonb) from connect_projects p where p.owner_id = me),
    'joined', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'slug', p.slug, 'title', p.title, 'status', p.status, 'state', x.state, 'role', x.role, 'credits', x.credits, 'confirmed', x.confirmed_at is not null, 'updatedAt', x.updated_at) order by x.updated_at desc), '[]'::jsonb)
        from connect_project_people x join connect_projects p on p.id = x.project_id where x.user_id = me and x.state <> 'removed' and p.status in ('open', 'active', 'completed', 'closed')));
end $$;

-- The lead's own project, locked for a change. Anyone else learns nothing about it.
create function private.connect_project_own(p_id uuid) returns public.connect_projects
language plpgsql security definer set search_path = public, pg_temp as $$
declare s researchers := private.connect_self(); p connect_projects;
begin
  select * into p from connect_projects where id = p_id and owner_id = s.user_id for update;
  if not found then raise exception 'This project wasn''t found.' using errcode = '42501'; end if;
  return p;
end $$;

create function public.connect_project_save(p_id uuid, p jsonb, p_submit boolean) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare s researchers := private.connect_self(); x connect_projects;
begin
  perform private.research_throttle('project', 60, 86400);
  if p_id is null then
    if private.research_email() is null then perform private.research_refuse('Confirm your e-mail address first.'); end if;
    if (select count(*) from connect_projects where owner_id = s.user_id and status not in ('completed', 'closed', 'removed')) >= 10 then perform private.research_refuse('You can run up to 10 projects at a time.'); end if;
    insert into connect_projects (owner_id, slug, title, summary) values (s.user_id, private.connect_project_slug(p ->> 'title'), private.research_text(p, 'title', 160), private.research_text(p, 'summary', 600)) returning * into x;
  else
    x := private.connect_project_own(p_id);
    -- What staff approved can't be swapped for something else: changing it takes a new check.
    if x.status not in ('draft', 'rejected', 'open') then perform private.research_refuse('This project can''t be changed at the moment.'); end if;
  end if;
  update connect_projects set title = private.research_text(p, 'title', 160), summary = private.research_text(p, 'summary', 600), objectives = private.research_list(p -> 'objectives', 8, 300),
    expertise = private.research_list(p -> 'expertise', 12, 60), systems = private.research_list(p -> 'systems', 8, 40), roles = private.connect_entries(p -> 'roles', array['name', 'about'], 8),
    status = case when p_submit then 'submitted' else 'draft' end, approved_at = null, staff_note = null where id = x.id returning * into x;
  if p_submit and (cardinality(x.objectives) = 0 or jsonb_array_length(x.roles) = 0) then perform private.research_refuse('Add at least one objective and one role before you send it.'); end if;
  return x.slug;
end $$;

create function public.connect_project_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p connect_projects := private.connect_project_own(p_id);
begin
  if p.approved_at is null or (p.status, p_status) not in (('open', 'active'), ('active', 'open'), ('open', 'completed'), ('active', 'completed'), ('open', 'closed'), ('active', 'closed')) then
    perform private.research_refuse('This step isn''t possible from the project''s present status.'); end if;
  update connect_projects set status = p_status, completed_at = case when p_status = 'completed' then now() end where id = p_id;
  if p_status in ('completed', 'closed') then update connect_project_people set state = 'declined', note = null where project_id = p_id and state in ('interested', 'applied', 'invited'); end if;
end $$;
create function public.connect_project_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  delete from connect_projects where id = p_id and owner_id = me and status in ('draft', 'rejected', 'submitted') and not exists (select 1 from connect_project_people where project_id = p_id and state = 'accepted');
  if not found then perform private.research_refuse('Only a project that isn''t listed, with no contributors, can be deleted.'); end if;
end $$;

create function public.connect_project_desk(p_status text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.research_must('research.moderate');
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select private.connect_project_card(p) || jsonb_build_object('objectives', p.objectives, 'staffNote', p.staff_note, 'own', p.owner_id = auth.uid()) as x
    from connect_projects p where p.status <> 'draft' and (p_status = 'all' or p.status = p_status) order by (p.status = 'submitted') desc, p.updated_at desc limit 100) y);
end $$;
create function public.connect_project_decide(p_id uuid, p_action text, p_note text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_must(case when p_action = 'reject' then 'research.edit' else 'research.publish' end); p connect_projects; goal text;
begin
  select * into p from connect_projects where id = p_id and status <> 'draft' for update;
  if not found then raise exception 'This project wasn''t found.' using errcode = '42501'; end if;
  if p.owner_id = me then raise exception 'You can''t decide about your own project.' using errcode = '42501'; end if;
  goal := case when p_action = 'approve' and p.status = 'submitted' then 'open' when p_action = 'reject' and p.status = 'submitted' then 'rejected' when p_action = 'remove' and p.status in ('open', 'active', 'completed', 'closed') then 'removed' end;
  if goal is null then perform private.research_refuse('This step isn''t possible from the project''s present status.'); end if;
  if goal <> 'open' and nullif(btrim(p_note), '') is null then perform private.research_refuse('Please explain the decision.'); end if;
  update connect_projects set status = goal, staff_note = nullif(left(btrim(p_note), 1000), ''), approved_at = case when goal = 'open' then now() end where id = p_id;
  perform private.record_audit('connect.project_' || goal, 'project', p_id::text);
  perform private.research_notify(p.owner_id, 'project_decision_' || goal, p.title, '/projects/mine');
end $$;

-- Interest is a raised hand; an application names a role and may carry one note for the lead.
create function public.connect_project_apply(p_id uuid, p_role text, p_note text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s researchers := private.connect_self(); p connect_projects; x connect_project_people;
begin
  perform private.research_throttle('apply', 20, 86400);
  select * into p from connect_projects where id = p_id;
  if not found or p.status <> 'open' or not private.connect_project_listed(p) or p.owner_id = s.user_id or private.connect_level(p.owner_id, s.user_id) < 1 then perform private.research_refuse('This project isn''t taking applications.'); end if;
  if p_role is not null and not exists (select 1 from jsonb_array_elements(p.roles) r where r ->> 'name' = p_role) then perform private.research_refuse('Please choose one of the project''s roles.'); end if;
  select * into x from connect_project_people where project_id = p_id and user_id = s.user_id for update;
  if x.state = 'accepted' then return; end if;
  if x.state = 'invited' then perform private.research_refuse('You are invited already. Please answer the invitation.'); end if;
  if x.state = 'removed' or (x.state = 'declined' and x.updated_at > now() - interval '30 days') then perform private.research_refuse('This project isn''t taking applications.'); end if;
  insert into connect_project_people (project_id, user_id, state, role, note)
    values (p_id, s.user_id, case when p_role is null then 'interested' else 'applied' end, p_role, case when p_role is not null then nullif(left(btrim(p_note), 1000), '') end)
    on conflict (project_id, user_id) do update set state = excluded.state, role = excluded.role, note = excluded.note, credits = '{}', confirmed_at = null;
  if private.research_count('apply-note:' || s.user_id || ':' || p_id, 2, 86400) then perform private.research_notify(p.owner_id, 'project_apply', p.title, '/projects/' || p.slug); end if;
end $$;
create function public.connect_project_leave(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  update connect_project_people set state = 'withdrawn', note = null, credits = '{}', confirmed_at = null where project_id = p_id and user_id = me and state in ('interested', 'applied', 'accepted');
end $$;
create function public.connect_project_invite(p_id uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p connect_projects := private.connect_project_own(p_id);
begin
  perform private.research_throttle('invite', 30, 86400);
  if p.approved_at is null or p.status not in ('open', 'active') then perform private.research_refuse('People can be invited once the project is listed.'); end if;
  if private.connect_level(p_user, p.owner_id) <> 2 then perform private.research_refuse('You can invite your connections.'); end if;
  if not exists (select 1 from jsonb_array_elements(p.roles) r where r ->> 'name' = p_role) then perform private.research_refuse('Please choose one of the project''s roles.'); end if;
  insert into connect_project_people (project_id, user_id, state, role) values (p_id, p_user, 'invited', p_role)
    on conflict (project_id, user_id) do update set state = 'invited', role = excluded.role, note = null
      where connect_project_people.state in ('withdrawn', 'declined', 'removed') and connect_project_people.updated_at < now() - interval '30 days';
  if not found then perform private.research_refuse('This person can''t be invited at the moment.'); end if;
  perform private.research_notify(p_user, 'project_invited', p.title, '/projects/' || p.slug);
end $$;
create function public.connect_project_reply(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s researchers; p connect_projects;
begin
  if p_accept then s := private.connect_self(); end if;
  select * into p from connect_projects where id = p_id;
  if p_accept and (p.status is null or p.status not in ('open', 'active') or private.connect_level(p.owner_id, me) < 1) then perform private.research_refuse('This invitation is no longer there.'); end if;
  update connect_project_people set state = case when p_accept then 'accepted' else 'declined' end where project_id = p_id and user_id = me and state = 'invited';
  if not found then perform private.research_refuse('This invitation is no longer there.'); end if;
  perform private.research_notify(p.owner_id, 'project_answer', p.title, '/projects/' || p.slug);
end $$;
-- The lead answers an application, takes back an invitation or removes a contributor.
create function public.connect_project_person(p_id uuid, p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p connect_projects := private.connect_project_own(p_id); x connect_project_people;
begin
  select * into x from connect_project_people where project_id = p_id and user_id = p_user for update;
  if x.state is null or x.state not in ('interested', 'applied', 'invited', 'accepted') or (p_accept and (x.state not in ('interested', 'applied') or p.status not in ('open', 'active'))) then perform private.research_refuse('This isn''t possible any more.'); end if;
  update connect_project_people set state = case when p_accept then 'accepted' when x.state = 'accepted' then 'removed' when x.state = 'invited' then 'withdrawn' else 'declined' end, note = null,
    credits = case when p_accept then credits else '{}' end, confirmed_at = null where project_id = p_id and user_id = p_user;
  if x.state in ('interested', 'applied') then perform private.research_notify(p_user, 'project_answer', p.title, '/projects/mine'); end if;
end $$;
-- A credit counts once the contributor confirmed it. Changing it asks again.
create function public.connect_project_credit(p_id uuid, p_user uuid, p_credits text[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p connect_projects := private.connect_project_own(p_id);
begin
  if p.status not in ('active', 'completed') then perform private.research_refuse('Credits can be given once the work has started.'); end if;
  update connect_project_people set credits = array(select distinct unnest(p_credits) order by 1), confirmed_at = null where project_id = p_id and user_id = p_user and state = 'accepted';
  if not found then perform private.research_refuse('This isn''t possible any more.'); end if;
  if cardinality(p_credits) > 0 then perform private.research_notify(p_user, 'project_credit', p.title, '/projects/mine'); end if;
end $$;
create function public.connect_project_credit_confirm(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  update connect_project_people set confirmed_at = case when p_on then now() end where project_id = p_id and user_id = me and state = 'accepted' and cardinality(credits) > 0;
  if not found then perform private.research_refuse('This isn''t possible any more.'); end if;
end $$;

-- ------------------------------------------------------------------------------- the research functions, with the new privacy settings
create or replace function private.research_person_card(r public.researchers) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('slug', c ->> 'slug', 'name', c ->> 'name', 'headline', c -> 'headline', 'affiliation', c -> 'affiliation', 'country', c -> 'country', 'expertise', c -> 'expertise',
    'identityVerified', c -> 'marks' -> 'identity', 'affiliationVerified', c -> 'marks' -> 'affiliation', 'papers', c -> 'papers')
  from (select private.connect_card(r, private.connect_level(r.user_id, auth.uid())) as c) x;
$$;
create or replace function public.research_people(p jsonb) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with found as (
    select private.research_person_card(r) as card, count(*) over () as total
    from researchers r cross join lateral (select private.connect_level(r.user_id, auth.uid()) as lvl) l
    where r.is_public and r.restricted_at is null and l.lvl >= 0
      and (private.research_text(p, 'q', 100) is null
        or position(lower(btrim(p ->> 'q')) in lower(r.name || ' ' || coalesce(r.headline, '') || case when private.connect_shown(r, 'affiliations', l.lvl) then ' ' || coalesce(r.affiliation, '') else '' end
          || case when private.connect_shown(r, 'fields', l.lvl) then ' ' || array_to_string(r.expertise || r.interests, ' ') else '' end)) > 0)
    order by (r.identity_verified_at is not null) desc, r.name, r.user_id
    limit 24 offset (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * 24)
  select jsonb_build_object('total', coalesce(max(total), 0), 'items', coalesce(jsonb_agg(card), '[]'::jsonb)) from found;
$$;
create or replace function public.research_person(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r researchers; x jsonb := public.connect_person(p_slug);
begin
  if x is null then return null; end if;
  select * into r from researchers where slug = p_slug;
  return private.research_person_card(r) || jsonb_build_object('id', r.user_id, 'biography', x -> 'biography', 'interests', x -> 'interests', 'orcid', x -> 'orcid', 'links', x -> 'links',
    'joinedAt', r.created_at, 'own', x -> 'own', 'isPublic', r.is_public, 'allowFollow', x -> 'allowFollow', 'following', x -> 'following', 'blocked', x -> 'blocked',
    'reads', case when r.show_metrics then x -> 'reads' end, 'followers', case when r.show_metrics then x -> 'followers' end, 'publications', x -> 'publications', 'posts', x -> 'posts');
end $$;
-- A suspended account's profile isn't linked from papers either.
create or replace function private.research_author_list(p_paper uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', a.name, 'affiliation', a.affiliation, 'orcid', a.orcid, 'corresponding', a.corresponding,
    'profile', case when a.consent = 'confirmed' then r.slug end,
    'verified', a.consent = 'confirmed' and r.identity_verified_at is not null) order by a.position), '[]'::jsonb)
  from research_authors a left join researchers r on r.user_id = a.user_id and r.is_public and private.connect_level(r.user_id, null) = 0
  where a.paper_id = p_paper;
$$;

-- ------------------------------------------------------------------------------- the server itself
-- Where a photo or cover is stored, if this viewer may see it. The server streams the file; the path is never sent on.
create function public.connect_image(p_slug text, p_kind text, p_viewer uuid default null) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_kind = 'cover' and private.connect_shown(r, 'cover', l.lvl) then r.cover_path
              when p_kind = 'photo' and private.connect_shown(r, 'photo', l.lvl) then (select avatar_path from profile_details where user_id = r.user_id) end
  from researchers r cross join lateral (select private.connect_level(r.user_id, p_viewer) as lvl) l where r.slug = p_slug;
$$;
-- Records a stored cover and returns the one it replaces, for the server to delete.
create function public.connect_cover_set(p_user uuid, p_path text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare old_ text;
begin
  select cover_path into old_ from researchers where user_id = p_user for update;
  if not found then perform private.research_refuse('Create your professional profile first.'); end if;
  update researchers set cover_path = p_path where user_id = p_user;
  return old_;
end $$;

-- ------------------------------------------------------------------------------- who may call what
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname as name, n.nspname as area from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where p.proname like 'connect\_%' and n.nspname in ('public', 'private') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if f.area = 'private' then continue; end if;
    if f.name in ('connect_image', 'connect_cover_set') then
      execute format('grant execute on function %s to service_role', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
      if f.name in ('connect_people', 'connect_person', 'connect_projects', 'connect_project') then execute format('grant execute on function %s to anon', f.sig); end if;
    end if;
  end loop;
end $$;

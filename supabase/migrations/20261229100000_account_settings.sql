-- The settings page: the devices an account is signed in on, and a copy of everything it holds.
-- Both find out who is asking from auth.uid(), never from an argument.

-- Supabase Auth keeps a session per sign-in; its tables aren't reachable through the Data API.
create function public.account_sessions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id,
      'agent', left(s.user_agent, 300),
      'since', s.created_at,
      -- refreshed_at has no time zone and is in UTC.
      'seen', greatest(s.created_at, coalesce(s.refreshed_at at time zone 'utc', s.created_at)),
      'current', s.id::text = coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id', '')
    ) order by coalesce(s.refreshed_at at time zone 'utc', s.created_at) desc), '[]'::jsonb)
  from (select * from auth.sessions where user_id = (select auth.uid()) and (not_after is null or not_after > now())
        order by coalesce(refreshed_at at time zone 'utc', created_at) desc limit 50) s
$$;

-- Ends one session. Its refresh tokens go with it, so that device is signed out once its short-lived token runs out.
create function public.account_session_end(p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  delete from auth.sessions where id = p_id and user_id = auth.uid();
  return found;
end $$;

-- What the account holds, for "Download my data". Notes and decisions written by staff about somebody stay out,
-- and other people appear by username only.
create function public.account_export() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not private.is_active() then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'account', (select to_jsonb(p) - array['status'] from public.profiles p where p.id = me),
    'details', (select to_jsonb(d) - 'avatar_path' from public.profile_details d where d.user_id = me),
    'birthCharts', (select coalesce(jsonb_agg(to_jsonb(c) - 'user_id' order by c.created_at), '[]') from public.birth_charts c where c.user_id = me),
    'numerologyReports', (select coalesce(jsonb_agg(to_jsonb(n) - array['user_id', 'share_token'] order by n.created_at), '[]') from public.numerology_reports n where n.user_id = me),
    'publicProfile', (select to_jsonb(r) - 'user_id' from public.researchers r where r.user_id = me),
    'sharedBirthDetails', (select to_jsonb(b) - 'user_id' from public.connect_birth b where b.user_id = me),
    'notificationChoices', (select to_jsonb(m) - 'user_id' from public.connect_preferences m where m.user_id = me),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'title', n.title, 'read_at', n.read_at, 'created_at', n.created_at) order by n.created_at), '[]') from public.research_notifications n where n.user_id = me),
    'following', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'since', f.created_at) order by f.created_at), '[]') from public.research_follows f join public.profiles p on p.id = f.researcher_id where f.follower_id = me),
    'followers', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'since', f.created_at) order by f.created_at), '[]') from public.research_follows f join public.profiles p on p.id = f.follower_id where f.researcher_id = me),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username) order by p.username), '[]') from public.research_blocks b join public.profiles p on p.id = b.blocked_id where b.blocker_id = me),
    'credentials', (select coalesce(jsonb_agg(jsonb_build_object('kind', c.kind, 'title', c.title, 'issuer', c.issuer, 'year', c.year, 'evidence', c.evidence, 'status', c.status, 'created_at', c.created_at) order by c.created_at), '[]') from public.connect_credentials c where c.user_id = me),
    'endorsementsGiven', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'skill', e.skill, 'created_at', e.created_at) order by e.created_at), '[]') from public.connect_endorsements e join public.profiles p on p.id = e.user_id where e.endorser_id = me),
    'appeals', (select coalesce(jsonb_agg(jsonb_build_object('message', a.message, 'status', a.status, 'created_at', a.created_at) order by a.created_at), '[]') from public.connect_appeals a where a.user_id = me),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('title', j.title, 'summary', j.summary, 'objectives', j.objectives, 'expertise', j.expertise, 'systems', j.systems, 'roles', j.roles, 'status', j.status, 'created_at', j.created_at) order by j.created_at), '[]') from public.connect_projects j where j.owner_id = me),
    'projectContributions', (select coalesce(jsonb_agg(jsonb_build_object('project', j.title, 'state', c.state, 'role', c.role, 'note', c.note, 'credits', c.credits, 'created_at', c.created_at) order by c.created_at), '[]') from public.connect_project_people c join public.connect_projects j on j.id = c.project_id where c.user_id = me),
    'papers', (select coalesce(jsonb_agg(jsonb_build_object('title', p.title, 'abstract', p.abstract, 'keywords', p.keywords, 'language', p.language, 'methodology', p.methodology, 'refs', p.refs, 'status', p.status, 'created_at', p.created_at, 'published_at', p.published_at) order by p.created_at), '[]') from public.research_papers p where p.owner_id = me),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('title', p.title, 'summary', p.summary, 'body', p.body, 'status', p.status, 'created_at', p.created_at, 'published_at', p.published_at) order by p.created_at), '[]') from public.research_posts p where p.author_id = me),
    'bookmarks', (select coalesce(jsonb_agg(jsonb_build_object('title', p.title, 'created_at', b.created_at) order by b.created_at), '[]') from public.research_bookmarks b join public.research_papers p on p.id = b.paper_id where b.user_id = me),
    'reading', (select coalesce(jsonb_agg(jsonb_build_object('title', p.title, 'page', r.page_no, 'updated_at', r.updated_at) order by r.updated_at), '[]') from public.research_reading r join public.research_papers p on p.id = r.paper_id where r.user_id = me),
    'reportsMade', (select coalesce(jsonb_agg(jsonb_build_object('about', r.target_type, 'reason', r.reason, 'details', r.details, 'status', r.status, 'created_at', r.created_at) order by r.created_at), '[]') from public.research_reports r where r.reporter_id = me),
    'articles', (select coalesce(jsonb_agg(jsonb_build_object('title', b.title, 'subtitle', b.subtitle, 'slug', b.slug, 'content', b.content_json, 'excerpt', b.excerpt, 'citations', b.citations, 'status', b.status, 'created_at', b.created_at, 'published_at', b.published_at) order by b.created_at), '[]') from public.blogs b where b.author_id = me and b.deleted_at is null),
    'lessonsRead', (select coalesce(jsonb_agg(to_jsonb(l) - 'user_id' order by l.read_at), '[]') from public.education_lessons l where l.user_id = me),
    'testAttempts', (select coalesce(jsonb_agg(to_jsonb(t) - 'user_id' order by t.taken_at), '[]') from public.education_attempts t where t.user_id = me),
    'bookChats', (select coalesce(jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'created_at', m.created_at) order by m.created_at), '[]') from public.book_messages m where m.user_id = me)
  );
end $$;

revoke all on function public.account_sessions(), public.account_session_end(uuid), public.account_export() from public, anon, service_role;
grant execute on function public.account_sessions(), public.account_session_end(uuid), public.account_export() to authenticated;

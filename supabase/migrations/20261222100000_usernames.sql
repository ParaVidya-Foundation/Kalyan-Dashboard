-- =====================================================================================
-- KALYAN: a username for every account (docs/connect.md).
--
--   * profiles.username is the address of the person's profile: kalyan.com/<username>.
--     Every account gets one when it is made; existing accounts get one here.
--   * researchers.slug (the name used by the profile functions) is always the same as the username.
--   * Names of pages can't be taken. lib/server/connect/__tests__/usernames.test.ts compares the list
--     with the app folder.
--   * Usernames given up stay with their owner and lead to the new address.
-- Runs after 20261221100000_connect_follow_only.sql. Only adds and replaces; the data is kept.
-- =====================================================================================

create function private.username_reserved(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p = any (array[
    -- pages, and folders of files
    'account', 'admin', 'advanced', 'ai', 'api', 'auth', 'calculations', 'cart', 'charts', 'contact', 'dasha', 'dashboard', 'education', 'forgot-password', 'kundlicloud', 'login', 'match-making', 'muhurta',
    'network', 'notifications', 'panchang', 'paper-view', 'people', 'privacy', 'profile', 'projects', 'research', 'savedpaper', 'settings', 'signup', 'store', 'terms', 'welcome',
    'accessories', 'blogs', 'font', 'fonts', 'gems', 'logo', 'poster', 'images', 'books', 'og', 'icon', 'favicon', 'robots', 'sitemap', 'manifest',
    -- pages there may be one day, and names that could mislead
    'about', 'article', 'articles', 'assets', 'app', 'blog', 'book', 'chat', 'community', 'data', 'discover', 'edit', 'editor', 'editors', 'explore', 'feed', 'follow', 'followers', 'following', 'health', 'help',
    'home', 'horoscope', 'kalyan', 'kundli', 'kundlis', 'legal', 'library', 'logout', 'mail', 'me', 'messages', 'moderator', 'new', 'next', 'null', 'official', 'paper', 'papers', 'paravidya', 'password', 'person',
    'pricing', 'public', 'register', 'root', 'search', 'security', 'sign-in', 'sign-out', 'sign-up', 'signin', 'signout', 'staff', 'static', 'status', 'submit', 'support', 'system', 'team', 'test', 'tests',
    'undefined', 'user', 'users', 'username', 'verify', 'www', 'administrator', 'moderators', 'reviewer', 'reviewers']);
$$;

alter table public.profiles add column username text;

-- A free username close to the name. Never made from the e-mail address. One at a time, so two people
-- signing up in the same moment can't be given the same one.
create function private.username_for(p_name text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  base text := btrim(left(btrim(regexp_replace(lower(regexp_replace(normalize(coalesce(p_name, ''), NFD), '[\u0300-\u036f]', '', 'g')), '[^a-z0-9]+', '-', 'g'), '-'), 23), '-');
  s text;
begin
  perform pg_advisory_xact_lock(hashtext('kalyan:usernames'));
  -- Too short, a page's name, or a name in a script without Latin letters.
  if char_length(base) < 3 or private.username_reserved(base) then base := 'member'; s := null; else s := base; end if;
  while s is null or exists (select 1 from profiles where username = s) or exists (select 1 from researchers where slug = s) or exists (select 1 from connect_old_slugs where slug = s) loop
    s := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  end loop;
  return s;
end $$;

-- Existing accounts. A professional profile keeps the address it has.
update public.researchers set slug = private.username_for(name) where private.username_reserved(slug);
update public.profiles p set username = r.slug from public.researchers r where r.user_id = p.id;
do $$
declare p record;
begin
  for p in select id, display_name from public.profiles where username is null order by created_at loop
    update public.profiles set username = private.username_for(p.display_name) where id = p.id;
  end loop;
end $$;
alter table public.profiles alter column username set not null,
  add constraint profiles_username_key unique (username),
  add constraint profiles_username_check check (username ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(username) <= 120 and not private.username_reserved(username));

create function private.username_new() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.username is null then new.username := private.username_for(new.display_name); end if;
  return new;
end $$;
create trigger profiles_username before insert on public.profiles for each row execute function private.username_new();

-- A professional profile takes the username of its account, however it is made.
create function private.username_slug() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.slug := coalesce((select username from profiles where id = new.user_id), new.slug);
  return new;
end $$;
create trigger researchers_username before insert or update of slug on public.researchers for each row execute function private.username_slug();

-- Accounts without a professional profile can change their username too.
alter table public.connect_old_slugs drop constraint connect_old_slugs_user_id_fkey,
  add constraint connect_old_slugs_user_id_fkey foreign key (user_id) references public.profiles (id) on delete cascade;

create or replace function public.connect_username_set(p_slug text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s text := lower(btrim(coalesce(p_slug, ''))); old_ text;
begin
  if s !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(s) not between 3 and 30 then
    perform private.research_refuse('A username has 3 to 30 letters, digits or single hyphens.'); end if;
  perform pg_advisory_xact_lock(hashtext('kalyan:usernames'));
  select username into old_ from profiles where id = me for update;
  if old_ = s then return s; end if;
  if private.username_reserved(s) or exists (select 1 from profiles where username = s) or exists (select 1 from connect_old_slugs where slug = s and user_id <> me) then
    perform private.research_refuse('That username is taken.'); end if;
  perform private.research_throttle('username', 3, 2592000);
  delete from connect_old_slugs where slug = s;
  insert into connect_old_slugs (slug, user_id) values (old_, me) on conflict (slug) do update set user_id = me, changed_at = now();
  update profiles set username = s where id = me;
  update researchers set slug = s where user_id = me;
  return s;
end $$;

create or replace function public.connect_person(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r researchers; me uuid := auth.uid(); lvl integer; own text;
begin
  select * into r from researchers where slug = p_slug;
  if not found then
    -- A username that was changed: say where it went, to its owner and to those who may see the profile.
    select p.username into own from connect_old_slugs o join profiles p on p.id = o.user_id where o.slug = p_slug and o.user_id = me;
    if own is not null then return jsonb_build_object('moved', own); end if;
    select x.* into r from connect_old_slugs o join researchers x on x.user_id = o.user_id where o.slug = p_slug;
    if found and private.connect_level(r.user_id, me) >= private.connect_rank(r.audience) then return jsonb_build_object('moved', r.slug); end if;
    return null;
  end if;
  lvl := private.connect_level(r.user_id, me);
  if lvl < private.connect_rank(r.audience) then return null; end if;
  return private.connect_profile(r, lvl, me);
end $$;

-- Notifications lead to the new addresses, whichever function wrote them.
create or replace function private.research_notify(p_user uuid, p_kind text, p_title text, p_href text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into research_notifications (user_id, kind, title, href, actor_id)
  select p_user, p_kind, left(p_title, 300), regexp_replace(p_href, '^/people/', '/'), case when private.connect_topic(p_kind) in ('followers', 'endorsements', 'updates', 'projects') then auth.uid() end
  where p_user is not null and p_user is distinct from auth.uid()
    and not exists (select 1 from connect_preferences where user_id = p_user and private.connect_topic(p_kind) = any (muted))
    and (private.connect_topic(p_kind) is null or not exists (select 1 from research_blocks where blocker_id = p_user and blocked_id = auth.uid()));
$$;
update public.research_notifications set href = regexp_replace(href, '^/people/', '/') where href like '/people/%';

revoke all on function private.username_reserved(text), private.username_for(text), private.username_new(), private.username_slug() from public, anon, authenticated, service_role;

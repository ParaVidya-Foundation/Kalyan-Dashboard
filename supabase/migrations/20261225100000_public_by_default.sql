-- Every account has a professional profile, and everyone can see it until its owner chooses otherwise
-- (/account/professional/privacy). It holds the name of the account and, if there is one, the photo.
-- Birth details keep their own settings and still start private, one by one. So do the lists of followers.
-- Profiles that exist already keep the audience they have.
alter table public.researchers alter column audience set default 'public';

-- Someone who hasn't said what they are is a member, not a student or a researcher.
alter table public.researchers drop constraint researchers_kind_check,
  add constraint researchers_kind_check check (kind in ('member', 'student', 'astrologer', 'researcher', 'teacher', 'author', 'institution'));

create or replace function private.connect_shown(r public.researchers, p_key text, p_level integer) returns boolean
language sql stable set search_path = '' as $$
  select p_level >= private.connect_rank(r.audience) and p_level >= private.connect_rank(coalesce(r.privacy ->> p_key,
    case p_key when 'network' then 'private' when 'mutual' then 'members' else 'public' end));
$$;

-- ------------------------------------------------------------------------------- one for every account
-- The name to show, or null when there is none fit to show. An e-mail address is never one.
create function private.public_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select case when char_length(n) >= 2 and position('@' in n) = 0 then n end
  from (select left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 100) as n) x;
$$;

-- Waits for a confirmed address, so nobody can publish a profile in a stranger's name with their address,
-- and for a name.
create function private.public_profile(p_user uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into researchers (user_id, slug, name, kind)
    select p.id, p.username, private.public_name(p.display_name), 'member' from profiles p join auth.users u on u.id = p.id
    where p.id = p_user and u.email_confirmed_at is not null and private.public_name(p.display_name) is not null
    on conflict (user_id) do nothing;
$$;

create function private.public_profile_named() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- A new account name reaches the profile as long as the profile had the old one. A changed name isn't a checked one.
  if tg_op = 'UPDATE' and private.public_name(new.display_name) is not null then
    update researchers set name = private.public_name(new.display_name), identity_verified_at = null
      where user_id = new.id and name = private.public_name(old.display_name) and name <> private.public_name(new.display_name);
  end if;
  perform private.public_profile(new.id);
  return new;
end $$;
create trigger profiles_public_insert after insert on public.profiles for each row execute function private.public_profile_named();
create trigger profiles_public_name after update of display_name on public.profiles
  for each row when (new.display_name is distinct from old.display_name) execute function private.public_profile_named();

create function private.public_profile_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.public_profile(new.id);
  return new;
end $$;
create trigger on_auth_user_confirmed after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null) execute function private.public_profile_confirmed();

revoke all on function private.public_name(text), private.public_profile(uuid), private.public_profile_named(), private.public_profile_confirmed() from public, anon, authenticated;

-- The accounts there are now.
do $$ begin perform private.public_profile(id) from public.profiles; end $$;

-- ------------------------------------------------------------------------------- saying who you are
-- Both of these used to make the profile. Now they complete the one that was made for the account; a
-- profile its owner has already completed keeps its name and kind.
create or replace function public.connect_join(p_name text, p_kind text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s text; n text := left(btrim(p_name), 100);
begin
  insert into researchers (user_id, slug, name, kind) values (me, private.research_slug(n, 'person'), n, p_kind)
    on conflict (user_id) do update set name = excluded.name, kind = excluded.kind,
      identity_verified_at = case when researchers.name = excluded.name then researchers.identity_verified_at end
      where researchers.kind = 'member';
  select slug into s from researchers where user_id = me;
  return s;
end $$;

create or replace function public.research_join(p_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); n text := left(btrim(p_name), 100);
begin
  update researchers set name = n, kind = 'researcher', identity_verified_at = case when name = n then identity_verified_at end where user_id = me and kind = 'member';
  insert into researchers (user_id, slug, name, terms_accepted_at) values (me, private.research_slug(n, 'researcher'), n, now())
    on conflict (user_id) do update set terms_accepted_at = coalesce(researchers.terms_accepted_at, now());
  if not exists (select 1 from researchers where user_id = me and restricted_at is not null) then
    insert into user_roles (user_id, role) values (me, 'author') on conflict do nothing;
  end if;
end $$;

-- As before, without the people whose account is suspended.
create or replace function public.research_sitemap() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'papers', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'at', updated_at)), '[]'::jsonb) from (select slug, updated_at from research_papers where status = 'published' order by published_at desc limit 5000) p),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'at', updated_at)), '[]'::jsonb) from (select r.slug, r.updated_at from researchers r join profiles p on p.id = r.user_id where r.is_public and r.restricted_at is null and p.status = 'active' limit 5000) r),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('slug', s.slug, 'at', s.updated_at)), '[]'::jsonb) from research_posts s join researchers r on r.user_id = s.author_id where s.status = 'published' and r.restricted_at is null));
$$;

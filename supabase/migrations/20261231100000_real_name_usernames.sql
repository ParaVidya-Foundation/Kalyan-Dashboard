-- =====================================================================================
-- KALYAN: usernames made from real names (docs/usernames.md).
--
--   * Suggestions are firstname-lastname, then combinations with the middle name or an initial. No numbers.
--   * A username chosen at sign-up is given when the e-mail address is confirmed. Until then the account has a
--     placeholder ("member-" and six letters), so nobody can hold names with addresses that aren't theirs, and
--     "taken" never tells whether an address has an account.
--   * New usernames have letters and hyphens only, and can't look like another one (ana-rao, anarao, ana-ra0).
--   * Names and usernames that pose as the site or its staff are refused.
-- Existing usernames, also with digits, stay as they are. The account's id never changes; a username is only its address.
-- Runs after 20261230100000_reserve_your_test.sql. Only adds and replaces; the data is kept.
-- =====================================================================================

do $$
declare def text := pg_get_functiondef('private.username_reserved(text)'::regprocedure);
begin
  if position('''reset-password''' in def) = 0 then execute replace(def, '''welcome'',', '''welcome'', ''reset-password'','); end if;
end $$;

-- What two usernames have in common when they are easily confused. The indexes below spell it out themselves:
-- an index on a private function would need rights that people saving their profile don't have.
create function private.username_shape(p text) returns text
language sql immutable set search_path = '' as $$ select translate(replace(p, '-', ''), '0135', 'oles'); $$;
create index profiles_username_shape on public.profiles (translate(replace(username, '-', ''), '0135', 'oles'));
create index connect_old_slugs_shape on public.connect_old_slugs (translate(replace(slug, '-', ''), '0135', 'oles'));

-- Names that pose as the site or its staff, and names that mix Latin letters with look-alikes from another script.
-- "Kalyan" alone is a first name, so only its use as a brand is refused.
create function private.name_misleads(p text) returns boolean
language sql immutable set search_path = '' as $$
  select n ~ '\m(admin|admins|administrator|superadmin|moderator|official|support|staff|helpdesk|webmaster|customer care)\M'
      or n ~ '\mparavidya\M'
      or n ~ '^(the |team |official |real )*kalyan( (team|help|care|app|site|service|services|desk|dashboard|astrology|research|foundation|official|support|security))+$'
      or n ~ '^(the|team|official) kalyan$'
      or (n ~ '[a-z]' and n ~ '[\u0370-\u052f]')
  from (select btrim(regexp_replace(lower(normalize(coalesce(p, ''), NFKC)), '[^[:alnum:]]+', ' ', 'g')) as n) x;
$$;

-- A name in Latin letters as part of a username; empty when it is written in another script.
create function private.username_part(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(translate(replace(replace(lower(
    regexp_replace(normalize(coalesce(p, ''), NFKD), '[\u0300-\u036f]', '', 'g')), 'ß', 'ss'), 'æ', 'ae'), 'łøđðı', 'loddi'),
    '[''’ʼ`]', '', 'g'), '[^a-z]+', '-', 'g'), '-');
$$;

-- 'free', 'taken', 'reserved' or 'invalid' for this person (null: somebody who has no account yet).
create function private.username_state(p text, p_me uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare shape text := private.username_shape(p);
begin
  if p is null or p !~ '^[a-z]+(-[a-z]+)*$' or char_length(p) not between 3 and 30 then return 'invalid'; end if;
  if private.username_reserved(p) or private.name_misleads(replace(p, '-', ' ')) or p ~ '^member(-|$)'
    or shape ~ '(administrator|superadmin|moderator|official|helpdesk|customercare|paravidya)'
    or shape ~ '^(the|team)?kalyan(team|help|care|app|site|support|admin|desk|services?|astrology|research|dashboard|security)?$' then return 'reserved'; end if;
  if exists (select 1 from profiles where translate(replace(username, '-', ''), '0135', 'oles') = shape and id is distinct from p_me)
    or exists (select 1 from connect_old_slugs where translate(replace(slug, '-', ''), '0135', 'oles') = shape and user_id is distinct from p_me)
    or exists (select 1 from researchers where slug = p and user_id is distinct from p_me) then return 'taken'; end if;
  return 'free';
end $$;

-- Free usernames for a name, the best first. None when the name isn't in Latin letters.
create function private.username_ideas(p_first text, p_middle text, p_last text, p_me uuid) returns text[]
language sql stable security definer set search_path = public, pg_temp as $$
  with n as (select private.username_part(p_first) f, private.username_part(p_middle) m, private.username_part(p_last) l),
  c as (
    select x.at, x.idea from n, lateral (values
      (1, case when f <> '' and l <> '' then f || '-' || l end),
      (2, case when f <> '' and l <> '' and m <> '' then f || '-' || left(m, 1) || '-' || l end),
      (3, case when f <> '' and l <> '' and m <> '' then f || '-' || m || '-' || l end),
      (4, case when f <> '' and l <> '' and m <> '' then f || '-' || m end),
      (5, case when f <> '' and l <> '' and m <> '' then left(f, 1) || '-' || m || '-' || l end),
      (6, case when f <> '' and l <> '' then left(f, 1) || '-' || l end),
      (7, case when f <> '' and l <> '' then f || '-' || left(l, 1) end),
      (8, case when f <> '' and l = '' and btrim(coalesce(p_last, '')) = '' then f end)) x (at, idea)
    where x.idea is not null)
  select coalesce(array_agg(idea order by at), '{}') from (
    select distinct on (idea) idea, at from c where private.username_state(idea, p_me) = 'free' order by idea, at) d;
$$;

create function private.username_placeholder() returns text
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare s text;
begin
  loop
    s := 'member-' || translate(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6), '0123456789', 'ghjkmnpqrs');
    exit when not exists (select 1 from profiles where username = s) and not exists (select 1 from connect_old_slugs where slug = s);
  end loop;
  return s;
end $$;

-- The first free suggestion for a whole name: first word, last word, and what is between them.
create or replace function private.username_for(p_name text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare w text[] := regexp_split_to_array(btrim(coalesce(p_name, '')), '\s+'); n integer := array_length(w, 1);
begin
  perform pg_advisory_xact_lock(hashtext('kalyan:usernames'));
  return coalesce((private.username_ideas(w[1], array_to_string(w[2:n - 1], ' '), case when n > 1 then w[n] end, null))[1], private.username_placeholder());
end $$;

-- What a new, confirmed account gets: the username chosen at sign-up if it is still free, or else a suggestion.
create function private.username_pick(p_user uuid, p_name text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare meta jsonb; wish text; ideas text[];
begin
  perform pg_advisory_xact_lock(hashtext('kalyan:usernames'));
  select coalesce(raw_user_meta_data, '{}'::jsonb) into meta from auth.users where id = p_user;
  wish := lower(btrim(meta ->> 'username'));
  if private.username_state(wish, p_user) = 'free' then return wish; end if;
  -- Only for the name the account really has, which isn't there when it was refused.
  if p_name is not null and meta ? 'first_name' then
    ideas := private.username_ideas(left(meta ->> 'first_name', 40), left(meta ->> 'middle_name', 40), left(meta ->> 'last_name', 40), p_user);
    if ideas[1] is not null then return ideas[1]; end if;
  end if;
  return private.username_for(p_name);
end $$;

create or replace function private.username_new() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.username is null then
    new.username := case when exists (select 1 from auth.users where id = new.id and email_confirmed_at is not null)
      then private.username_pick(new.id, new.display_name) else private.username_placeholder() end;
  end if;
  return new;
end $$;

create or replace function private.public_profile_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set username = private.username_pick(id, display_name) where id = new.id and username ~ '^member-[a-z0-9]{6}$';
  perform private.public_profile(new.id);
  return new;
end $$;

-- As before, but a name that poses as the site isn't kept. The account is still made.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  name text := nullif(left(btrim(coalesce(meta ->> 'full_name', meta ->> 'name', meta ->> 'display_name', '')), 80), '');
  avatar text := coalesce(meta ->> 'avatar_url', meta ->> 'picture');
  terms text := meta ->> 'terms_version';
begin
  if private.name_misleads(name) then name := null; end if;
  if avatar is not null and (avatar !~ '^https://' or char_length(avatar) > 2048) then avatar := null; end if;
  if terms is not null and terms !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then terms := null; end if;
  insert into public.profiles (id, display_name, avatar_url, terms_version, terms_accepted_at)
  values (new.id, name, avatar, terms, case when terms is null then null else now() end);
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end $$;

-- Changing a name to such a one is refused, on the account and on the public profile. Staff may.
create function private.name_checked() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare n text; owner_ uuid;
begin
  if tg_table_name = 'profiles' then n := new.display_name; owner_ := new.id; else n := new.name; owner_ := new.user_id; end if;
  if private.name_misleads(n) and not exists (select 1 from user_roles where user_id = owner_ and role::text in ('admin', 'super_admin')) then
    raise exception 'Please use your real name. This one could be mistaken for Kalyan or its staff.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger profiles_name_checked before update of display_name on public.profiles
  for each row when (new.display_name is distinct from old.display_name) execute function private.name_checked();
create trigger researchers_name_checked before update of name on public.researchers
  for each row when (new.name is distinct from old.name) execute function private.name_checked();
create trigger researchers_name_checked_new before insert on public.researchers for each row execute function private.name_checked();

-- A name that was there before these rules never stops an account from being confirmed; it just isn't published.
create or replace function private.public_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select case when char_length(n) >= 2 and position('@' in n) = 0 and not private.name_misleads(n) then n end
  from (select left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 100) as n) x;
$$;

create or replace function public.connect_username_set(p_slug text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s text := lower(btrim(coalesce(p_slug, ''))); old_ text; state text;
begin
  perform pg_advisory_xact_lock(hashtext('kalyan:usernames'));
  select username into old_ from profiles where id = me for update;
  if old_ = s then return s; end if;
  -- Going back to a username they had before is always possible, also to one with digits.
  state := case when exists (select 1 from connect_old_slugs where slug = s and user_id = me) and not exists (select 1 from profiles where username = s) then 'free' else private.username_state(s, me) end;
  if state = 'invalid' then perform private.research_refuse('A username has 3 to 30 letters or single hyphens.'); end if;
  if state = 'reserved' then perform private.research_refuse('That username is reserved.'); end if;
  if state = 'taken' then perform private.research_refuse('That username is taken.'); end if;
  -- Choosing the first one, in place of a placeholder, doesn't count as a change.
  if old_ !~ '^member-[a-z0-9]{6}$' then perform private.research_throttle('username', 3, 2592000); end if;
  delete from connect_old_slugs where slug = s;
  insert into connect_old_slugs (slug, user_id) values (old_, me) on conflict (slug) do update set user_id = me, changed_at = now();
  update profiles set username = s where id = me;
  update researchers set slug = s where user_id = me;
  return s;
end $$;

-- For the forms, through the server only, which limits how often one visitor can ask.
create function public.username_check(p_username text, p_first text, p_middle text, p_last text, p_user uuid default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('state', case when btrim(coalesce(p_username, '')) <> '' then private.username_state(lower(btrim(p_username)), p_user) end,
    'ideas', to_jsonb((private.username_ideas(left(p_first, 40), left(p_middle, 40), left(p_last, 40), p_user))[1:4]));
$$;

revoke all on function private.username_shape(text), private.name_misleads(text), private.username_part(text), private.username_state(text, uuid), private.username_ideas(text, text, text, uuid),
  private.username_placeholder(), private.username_pick(uuid, text), private.name_checked(), public.username_check(text, text, text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.username_check(text, text, text, text, uuid) to service_role;

-- Limits over a month never held: the clean-up dropped counters older than three days, and so also the one just
-- written when its month had begun earlier. Counters are now kept until the longest limit (30 days) is over.
create or replace function private.research_count(p_key text, p_max integer, p_seconds integer) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  insert into research_limits (key, window_start, count)
  values (p_key, to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds), 1)
  on conflict (key, window_start) do update set count = research_limits.count + 1 returning count into n;
  if n = 1 then delete from research_limits where window_start < now() - interval '32 days'; end if;
  return n <= p_max;
end $$;

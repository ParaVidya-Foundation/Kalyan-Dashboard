-- Phase 2: record terms consent at signup (DPDP Act: consent must be recorded).
-- The signup form sends `terms_version` in the user metadata; the trigger copies it to the
-- profile with the server time. Clients still cannot write these columns themselves.
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  name text := nullif(left(btrim(coalesce(meta ->> 'full_name', meta ->> 'name', meta ->> 'display_name', '')), 80), '');
  avatar text := coalesce(meta ->> 'avatar_url', meta ->> 'picture');
  terms text := meta ->> 'terms_version';
begin
  if avatar is not null and (avatar !~ '^https://' or char_length(avatar) > 2048) then
    avatar := null;
  end if;
  if terms is not null and terms !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    terms := null;
  end if;
  insert into public.profiles (id, display_name, avatar_url, terms_version, terms_accepted_at)
  values (new.id, name, avatar, terms, case when terms is null then null else now() end);
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

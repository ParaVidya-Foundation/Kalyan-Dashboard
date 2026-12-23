-- Signed-in members can open each other's lists of followers and following, unless the owner has chosen
-- otherwise in Settings > Privacy. Guests still can't, and people with a private profile are left out of every list.
create or replace function private.connect_shown(r public.researchers, p_key text, p_level integer) returns boolean
language sql stable set search_path = '' as $$
  select p_level >= private.connect_rank(r.audience) and p_level >= private.connect_rank(coalesce(r.privacy ->> p_key,
    case when p_key in ('network', 'mutual') then 'members' else 'public' end));
$$;

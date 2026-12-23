-- =====================================================================================
-- Kundli Cloud: every kundli made while signed in is kept in the account.
--   * tags: the person's own folders, so they are the same on every device.
--   * 500 kundlis for one account instead of 100, now that they are saved by themselves.
-- Only adds. Access rules stay: owner only, and nothing is written without consent on record.
-- =====================================================================================
create function private.are_tags(tags text[])
returns boolean
language sql immutable set search_path = ''
as $$
  select cardinality(tags) <= 10 and array_position(tags, null) is null
    and not exists (select 1 from unnest(tags) t where char_length(t) not between 1 and 40);
$$;
grant execute on function private.are_tags(text[]) to authenticated;

alter table public.birth_charts add column tags text[] not null default '{}' check (private.are_tags(tags));
grant insert (tags), update (tags) on public.birth_charts to authenticated;

create or replace function private.limit_birth_charts()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.birth_charts where user_id = new.user_id) >= 500 then
    raise exception 'Chart limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

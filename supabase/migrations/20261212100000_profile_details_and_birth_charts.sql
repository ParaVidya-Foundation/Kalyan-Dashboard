-- =====================================================================================
-- Onboarding and profile: private details, birth charts saved to the account, profile photos.
--
-- Why separate tables: admins with `users.read` can read every row of `profiles`. Phone
-- numbers and birth data are more sensitive, so they live here with owner-only policies:
-- no admin policy exists, and anon has no access at all.
-- =====================================================================================

-- ---------------------------------------------------------------- helper
create function private.is_active()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active');
$$;
revoke all on function private.is_active() from public, anon, authenticated;
grant execute on function private.is_active() to authenticated;

-- ---------------------------------------------------------------- profile_details
create table public.profile_details (
  user_id                uuid primary key references auth.users (id) on delete cascade,
  persona                text check (persona in ('student', 'enthusiast', 'professional', 'other')),
  profession             text check (char_length(profession) between 1 and 80),
  phone                  text check (phone ~ '^\+?[0-9]{7,15}$'),
  experience             text check (experience in ('new', 'learning', 'practising', 'expert')),
  interests              text[] not null default '{}' check (cardinality(interests) <= 12 and pg_column_size(interests) <= 1024),
  avatar_path            text check (avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$' and avatar_path like user_id::text || '/%'),
  birth_consent_version  text check (birth_consent_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  birth_consent_at       timestamptz,
  onboarded_at           timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
comment on table public.profile_details is 'Private profile details. Owner only: admins have no read policy on purpose.';

-- The consent time is the server's, never the client's.
create function private.stamp_birth_consent()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.birth_consent_version is null then
    new.birth_consent_at := null;
  elsif tg_op = 'INSERT' or new.birth_consent_version is distinct from old.birth_consent_version then
    new.birth_consent_at := now();
  end if;
  return new;
end;
$$;
create trigger profile_details_stamp_consent before insert or update on public.profile_details
  for each row execute function private.stamp_birth_consent();
create trigger profile_details_touch_updated_at before update on public.profile_details
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- birth_charts
-- Birth details and the options the chart was made with. The full chart is a pure function of
-- these, so it is recomputed by the engine when opened; only a short summary is stored.
create table public.birth_charts (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  is_self             boolean not null default false,
  name                text not null check (char_length(name) between 1 and 120),
  gender              text not null check (gender in ('male', 'female', 'other')),
  birth_date          date not null check (birth_date between '1800-01-01' and '2200-12-31'),
  birth_time          text not null check (birth_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$'),
  place_name          text not null check (char_length(place_name) between 1 and 200),
  latitude            double precision not null check (latitude between -90 and 90),
  longitude           double precision not null check (longitude between -180 and 180),
  timezone            text not null check (char_length(timezone) between 1 and 64),
  country             text check (char_length(country) <= 100),
  utc_offset_minutes  double precision check (utc_offset_minutes between -840 and 840),
  ayanamsa            text not null default 'lahiri' check (ayanamsa ~ '^[a-z_]{1,32}$'),
  node_type           text not null default 'mean' check (node_type in ('mean', 'true')),
  dasha_year          text not null default 'julian' check (dasha_year ~ '^[a-z_]{1,32}$'),
  sunrise             text check (sunrise ~ '^[a-z-]{1,32}$'),
  summary             jsonb not null default '{}'::jsonb check (jsonb_typeof(summary) = 'object' and pg_column_size(summary) <= 1024),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create unique index birth_charts_one_self_idx on public.birth_charts (user_id) where is_self;
create unique index birth_charts_no_duplicates_idx on public.birth_charts
  (user_id, lower(name), birth_date, birth_time, latitude, longitude, ayanamsa, node_type, dasha_year) where not is_self;
create index birth_charts_user_idx on public.birth_charts (user_id, created_at desc);
comment on table public.birth_charts is 'Birth details saved to an account. Owner only: admins have no read policy on purpose.';

create trigger birth_charts_touch_updated_at before update on public.birth_charts
  for each row execute function private.touch_updated_at();

create function private.limit_birth_charts()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.birth_charts where user_id = new.user_id) >= 100 then
    raise exception 'Chart limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;
create trigger birth_charts_limit before insert on public.birth_charts
  for each row execute function private.limit_birth_charts();

revoke all on function private.stamp_birth_consent(), private.limit_birth_charts() from public, anon, authenticated;

-- ---------------------------------------------------------------- privileges and RLS
revoke all on public.profile_details, public.birth_charts from anon, authenticated;
grant select, delete on public.profile_details, public.birth_charts to authenticated;
grant insert (user_id, persona, profession, phone, experience, interests, avatar_path, birth_consent_version, onboarded_at),
      update (user_id, persona, profession, phone, experience, interests, avatar_path, birth_consent_version, onboarded_at)
  on public.profile_details to authenticated;
grant insert (user_id, is_self, name, gender, birth_date, birth_time, place_name, latitude, longitude, timezone, country,
              utc_offset_minutes, ayanamsa, node_type, dasha_year, sunrise, summary),
      update (name, gender, birth_date, birth_time, place_name, latitude, longitude, timezone, country,
              utc_offset_minutes, ayanamsa, node_type, dasha_year, sunrise, summary)
  on public.birth_charts to authenticated;

alter table public.profile_details enable row level security;
alter table public.birth_charts    enable row level security;

create policy "profile_details: read own" on public.profile_details
  for select to authenticated using (user_id = (select auth.uid()));
create policy "profile_details: insert own" on public.profile_details
  for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active()));
create policy "profile_details: update own" on public.profile_details
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select private.is_active()));
create policy "profile_details: delete own" on public.profile_details
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "birth_charts: read own" on public.birth_charts
  for select to authenticated using (user_id = (select auth.uid()));
-- Birth data can only be written while the owner's consent is on record.
create policy "birth_charts: insert own with consent" on public.birth_charts
  for insert to authenticated with check (
    user_id = (select auth.uid()) and (select private.is_active())
    and exists (select 1 from public.profile_details d where d.user_id = (select auth.uid()) and d.birth_consent_at is not null));
create policy "birth_charts: update own with consent" on public.birth_charts
  for update to authenticated using (user_id = (select auth.uid())) with check (
    user_id = (select auth.uid()) and (select private.is_active())
    and exists (select 1 from public.profile_details d where d.user_id = (select auth.uid()) and d.birth_consent_at is not null));
create policy "birth_charts: delete own" on public.birth_charts
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- profile photos (private bucket)
-- Files are <user id>/<random id>.webp. The app re-encodes every upload and streams photos only
-- to their owner; there are no public URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "avatars: read own" on storage.objects
  for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: upload own" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_active()));
create policy "avatars: delete own" on storage.objects
  for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

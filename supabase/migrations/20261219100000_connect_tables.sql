-- =====================================================================================
-- KALYAN Connect, part 1 of 2: professional profiles, network, projects, reputation, safety.
-- See docs/connect.md. Needs the three 20261218* research migrations.
--
-- It extends KALYAN Research instead of repeating it: `researchers` is the one professional
-- profile, and follows, blocks, notifications, reports, roles, limits and the audit log are the
-- research ones.
--
-- Security model (the same as Research):
--   * anon and authenticated have no grant on any table. Everything goes through the
--     public.connect_* functions (part 2), which check the signed-in user themselves.
--   * A profile, and each section of it, has an audience: public, members, connections or private.
--     private.connect_level() and private.connect_shown() are the only places that decide it.
--   * Birth details stay in `birth_charts`, owner only. connect_birth holds one permission for each
--     of date, time, place, chart and placements, all private until the owner changes them.
-- =====================================================================================

-- ---------------------------------------------------------------- the professional profile
alter table public.researchers
  add column kind                text not null default 'researcher' check (kind in ('student', 'astrologer', 'researcher', 'teacher', 'author', 'institution')),
  add column audience            text not null default 'private' check (audience in ('public', 'members', 'connections', 'private')),
  add column privacy             jsonb not null default '{}'::jsonb check (jsonb_typeof(privacy) = 'object' and pg_column_size(privacy) <= 1024),
  add column systems             text[] not null default '{}' check (cardinality(systems) <= 8),
  add column skills              text[] not null default '{}' check (cardinality(skills) <= 20),
  add column languages           text[] not null default '{}' check (cardinality(languages) <= 10),
  add column city                text check (char_length(city) <= 80),
  add column education           jsonb not null default '[]'::jsonb check (jsonb_typeof(education) = 'array' and pg_column_size(education) <= 16384),
  add column experience          jsonb not null default '[]'::jsonb check (jsonb_typeof(experience) = 'array' and pg_column_size(experience) <= 16384),
  add column affiliations        jsonb not null default '[]'::jsonb check (jsonb_typeof(affiliations) = 'array' and pg_column_size(affiliations) <= 8192),
  add column cover_path          text check (cover_path ~ '^[0-9a-f-]{36}/cover/[0-9a-f-]{36}\.webp$' and cover_path like user_id::text || '/%'),
  add column allow_connect       boolean not null default true,
  -- Links are shown as links: only web addresses, whichever function wrote them.
  add constraint researchers_links_web check (not jsonb_path_exists(links, '$[*].url ? (!(@ like_regex "^https?://" flag "i"))'));
update public.researchers set audience = 'public' where is_public;
create index researchers_audience_idx on public.researchers (audience, kind) where restricted_at is null;

-- Someone can now have a profile without being an author, so without the author terms.
alter table public.researchers alter column terms_accepted_at drop not null, alter column terms_accepted_at drop default;

-- `is_public` (used by Research) and `audience` always agree, whichever of them was changed.
create function private.connect_sync_audience() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.is_public then new.audience := 'public'; end if;
  elsif new.audience is not distinct from old.audience and new.is_public is distinct from old.is_public then
    new.audience := case when new.is_public then 'public' when old.audience = 'public' then 'private' else old.audience end;
  end if;
  new.is_public := new.audience = 'public';
  return new;
end $$;
create trigger researchers_sync_audience before insert or update on public.researchers
  for each row execute function private.connect_sync_audience();

-- ---------------------------------------------------------------- birth details: one permission each
create table public.connect_birth (
  user_id        uuid primary key references public.researchers (user_id) on delete cascade,
  date_to        text not null default 'private' check (date_to in ('public', 'members', 'connections', 'private')),
  time_to        text not null default 'private' check (time_to in ('public', 'members', 'connections', 'private')),
  place_to       text not null default 'private' check (place_to in ('public', 'members', 'connections', 'private')),
  chart_to       text not null default 'private' check (chart_to in ('public', 'members', 'connections', 'private')),
  placements_to  text not null default 'private' check (placements_to in ('public', 'members', 'connections', 'private')),
  placements     text[] not null default '{}' check (placements <@ array['Ascendant', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']),
  -- Signs only (0 to 11), never degrees: {"Ascendant": 4, "Sun": 7, ...}
  chart          jsonb check (jsonb_typeof(chart) = 'object' and pg_column_size(chart) <= 1024),
  updated_at     timestamptz not null default now()
);
comment on table public.connect_birth is 'What a person chose to show of their own chart. Dates, times and places are read from birth_charts, never copied here.';

-- Changed birth details: the old picture of the chart must not stay up. Deleted ones: nothing may.
create function private.connect_birth_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.connect_birth where user_id = old.user_id;
  elsif (new.birth_date, new.birth_time, new.latitude, new.longitude, new.timezone, new.utc_offset_minutes, new.ayanamsa, new.node_type)
     is distinct from (old.birth_date, old.birth_time, old.latitude, old.longitude, old.timezone, old.utc_offset_minutes, old.ayanamsa, old.node_type) then
    update public.connect_birth set chart = null where user_id = old.user_id;
  end if;
  return null;
end $$;
create trigger birth_charts_connect after update or delete on public.birth_charts
  for each row when (old.is_self) execute function private.connect_birth_changed();

-- ---------------------------------------------------------------- network
create table public.connect_connections (
  requester_id  uuid not null references public.researchers (user_id) on delete cascade,
  addressee_id  uuid not null references public.researchers (user_id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at    timestamptz not null default now(),
  answered_at   timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create unique index connect_connections_pair_idx on public.connect_connections (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index connect_connections_addressee_idx on public.connect_connections (addressee_id, status);
create index connect_connections_requester_idx on public.connect_connections (requester_id, status);

create table public.connect_endorsements (
  user_id      uuid not null references public.researchers (user_id) on delete cascade,
  skill        text not null check (char_length(skill) between 1 and 60),
  endorser_id  uuid not null references public.researchers (user_id) on delete cascade,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now(),
  primary key (user_id, skill, endorser_id),
  check (user_id <> endorser_id)
);
create index connect_endorsements_endorser_idx on public.connect_endorsements (endorser_id);

-- ---------------------------------------------------------------- notifications
create table public.connect_preferences (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  muted       text[] not null default '{}' check (muted <@ array['followers', 'connections', 'endorsements', 'research', 'updates', 'projects']),
  updated_at  timestamptz not null default now()
);
-- Who caused it, for network notifications only (never for reviews or decisions). Not shown to
-- anybody: it lets a block, an unfollow or a cancelled request take its notification along.
alter table public.research_notifications add column actor_id uuid references auth.users (id) on delete cascade;
create index research_notifications_actor_idx on public.research_notifications (actor_id) where actor_id is not null;

-- ---------------------------------------------------------------- credentials checked by staff
create table public.connect_credentials (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.researchers (user_id) on delete cascade,
  kind        text not null check (kind in ('qualification', 'affiliation')),
  title       text not null check (char_length(title) between 2 and 200),
  issuer      text check (char_length(issuer) <= 200),
  year        integer check (year between 1900 and 2100),
  evidence    text check (char_length(evidence) <= 1000),
  status      text not null default 'pending' check (status in ('pending', 'verified', 'declined', 'revoked')),
  note        text check (char_length(note) <= 1000),
  decided_by  uuid references auth.users (id) on delete set null,
  decided_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index connect_credentials_user_idx on public.connect_credentials (user_id, status);
create index connect_credentials_status_idx on public.connect_credentials (status, created_at);
create index connect_credentials_decided_by_idx on public.connect_credentials (decided_by);
comment on column public.connect_credentials.evidence is 'Where staff can check it. Seen by its owner and the people who decide; erased with the decision.';

-- ---------------------------------------------------------------- restrictions and appeals
create table public.connect_sanctions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('restriction', 'suspension')),
  reason      text not null check (char_length(reason) between 10 and 1000),
  by_id       uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  lifted_at   timestamptz
);
create index connect_sanctions_user_idx on public.connect_sanctions (user_id, created_at desc);
create index connect_sanctions_by_idx on public.connect_sanctions (by_id);
create table public.connect_appeals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('restriction', 'suspension')),
  message     text not null check (char_length(message) between 20 and 3000),
  status      text not null default 'open' check (status in ('open', 'granted', 'refused')),
  note        text check (char_length(note) <= 2000),
  decided_by  uuid references auth.users (id) on delete set null,
  decided_at  timestamptz,
  created_at  timestamptz not null default now()
);
create unique index connect_appeals_one_open_idx on public.connect_appeals (user_id) where status = 'open';
create index connect_appeals_status_idx on public.connect_appeals (status, created_at);
create index connect_appeals_user_idx on public.connect_appeals (user_id, created_at desc);
create index connect_appeals_decided_by_idx on public.connect_appeals (decided_by);

-- Reports: projects can be reported too, and people for a few more reasons.
alter table public.research_reports drop constraint research_reports_target_type_check, drop constraint research_reports_reason_check;
alter table public.research_reports
  add constraint research_reports_target_type_check check (target_type in ('paper', 'researcher', 'post', 'project')),
  add constraint research_reports_reason_check check (reason in ('copyright', 'plagiarism', 'false-data', 'abuse', 'privacy', 'impersonation', 'harassment', 'spam', 'false-credentials', 'other'));

-- ---------------------------------------------------------------- research projects
create table public.connect_projects (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.researchers (user_id) on delete cascade,
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 110),
  title         text not null check (char_length(title) between 8 and 160),
  summary       text not null check (char_length(summary) between 20 and 600),
  objectives    text[] not null default '{}' check (cardinality(objectives) <= 8),
  expertise     text[] not null default '{}' check (cardinality(expertise) <= 12),
  systems       text[] not null default '{}' check (cardinality(systems) <= 8),
  roles         jsonb not null default '[]'::jsonb check (jsonb_typeof(roles) = 'array' and pg_column_size(roles) <= 8192),
  status        text not null default 'draft' check (status in ('draft', 'submitted', 'rejected', 'open', 'active', 'completed', 'closed', 'removed')),
  staff_note    text check (char_length(staff_note) <= 1000),
  approved_at   timestamptz,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index connect_projects_owner_idx on public.connect_projects (owner_id);
create index connect_projects_status_idx on public.connect_projects (status, updated_at desc);
create trigger connect_projects_touch before update on public.connect_projects for each row execute function private.touch_updated_at();

create table public.connect_project_people (
  project_id    uuid not null references public.connect_projects (id) on delete cascade,
  user_id       uuid not null references public.researchers (user_id) on delete cascade,
  state         text not null check (state in ('interested', 'applied', 'invited', 'accepted', 'declined', 'withdrawn', 'removed')),
  role          text check (char_length(role) <= 80),
  note          text check (char_length(note) <= 1000),
  credits       text[] not null default '{}' check (credits <@ array['conceptualization', 'data-curation', 'formal-analysis', 'investigation', 'methodology', 'administration', 'resources', 'software', 'supervision', 'validation', 'visualization', 'writing', 'editing', 'translation']),
  confirmed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index connect_project_people_user_idx on public.connect_project_people (user_id, state);
create trigger connect_project_people_touch before update on public.connect_project_people for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- privileges: nobody
do $$
declare t text;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' and tablename like 'connect\_%' loop
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

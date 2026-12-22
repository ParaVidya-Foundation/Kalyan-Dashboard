-- =====================================================================================
-- KALYAN: Lo Shu grid (docs/lo-shu.md).
--
--   * numerology_content: editors' changes to the interpretation content. One row per item (kind, key):
--     methods, numbers (with their missing and repeated readings), lines, themes, combinations, templates,
--     recommendations, remedies and sources. A published row replaces the built-in item in
--     lib/numerology/content; `draft` changes nothing until it is published.
--   * numerology_content_revisions: every save, never changed. The newest published id is part of the
--     content version that each report shows.
--   * numerology_reports: reports people chose to save, as they were on that day, so later changes to the
--     content don't alter them. Private: owners only, no admin policy. The server writes them after
--     calculating them itself, so nobody can store a made-up text and share it under this site's name.
-- Only adds. To undo: drop the three tables and private.limit_numerology_reports(), and delete the
-- role_permissions rows 'numerology.manage'.
-- =====================================================================================

create table public.numerology_content (
  kind        text not null check (kind in ('source', 'method', 'number', 'plane', 'aspect', 'combination', 'template', 'recommendation', 'remedy')),
  key         text not null check (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(key) <= 60),
  published   jsonb check (published is null or (jsonb_typeof(published) = 'object' and published->>'id' = key and pg_column_size(published) <= 32768)),
  draft       jsonb check (draft is null or (jsonb_typeof(draft) = 'object' and draft->>'id' = key and pg_column_size(draft) <= 32768)),
  hidden      boolean not null default false,
  updated_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (kind, key)
);
create trigger numerology_content_touch_updated_at before update on public.numerology_content
  for each row execute function private.touch_updated_at();

create table public.numerology_content_revisions (
  id          bigint generated always as identity primary key,
  kind        text not null,
  key         text not null,
  action      text not null check (action in ('draft', 'publish', 'hide', 'show', 'reset')),
  data        jsonb,
  actor_id    uuid references auth.users (id) on delete set null,
  note        text check (char_length(note) <= 300),
  created_at  timestamptz not null default now()
);
create index numerology_content_revisions_item_idx on public.numerology_content_revisions (kind, key, id desc);
create index numerology_content_updated_by_idx on public.numerology_content (updated_by);
create index numerology_content_revisions_actor_idx on public.numerology_content_revisions (actor_id);

create table public.numerology_reports (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  label            text not null check (char_length(btrim(label)) between 1 and 80),
  birth_date       date not null check (birth_date between '1800-01-01' and '2200-12-31'),
  method_id        text not null,
  method_version   integer not null check (method_version > 0),
  content_version  text not null check (char_length(content_version) <= 60),
  report           jsonb not null check (jsonb_typeof(report) = 'object' and pg_column_size(report) <= 262144),
  -- Set only when the owner shares the report. Taking it back makes the link useless.
  share_token      uuid unique,
  share_date       boolean not null default false,
  created_at       timestamptz not null default now()
);
create index numerology_reports_user_idx on public.numerology_reports (user_id, created_at desc);
comment on table public.numerology_reports is 'Saved numerology reports. Owner only: admins have no read policy on purpose.';

create function private.limit_numerology_reports() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One save at a time per person, so two at once can't both pass.
  perform pg_advisory_xact_lock(hashtextextended('numerology:' || new.user_id, 0));
  if (select count(*) from public.numerology_reports where user_id = new.user_id) >= 50 then
    raise exception 'You can keep up to 50 reports. Please delete one first.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.limit_numerology_reports() from public, anon, authenticated, service_role;
create trigger numerology_reports_limit before insert on public.numerology_reports
  for each row execute function private.limit_numerology_reports();

revoke all on public.numerology_content, public.numerology_content_revisions, public.numerology_reports from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.numerology_content to service_role;
grant select, insert on public.numerology_content_revisions to service_role;
grant select, insert on public.numerology_reports to service_role;
grant update (label, share_token, share_date) on public.numerology_reports to service_role;
grant select, delete on public.numerology_reports to authenticated;

alter table public.numerology_content enable row level security;
alter table public.numerology_content_revisions enable row level security;
alter table public.numerology_reports enable row level security;
create policy "Own reports: read" on public.numerology_reports for select to authenticated using (user_id = (select auth.uid()) and (select private.is_active()));
create policy "Own reports: delete" on public.numerology_reports for delete to authenticated using (user_id = (select auth.uid()) and (select private.is_active()));

insert into public.role_permissions (role, permission) values ('admin', 'numerology.manage'), ('super_admin', 'numerology.manage');

-- /numerology is a page now, so nobody can take it as a username. The rest of the list stays as it is.
do $$
declare def text := pg_get_functiondef('private.username_reserved(text)'::regprocedure);
begin
  if position('''numerology''' in def) = 0 then execute replace(def, '''muhurta'',', '''muhurta'', ''numerology'','); end if;
end $$;

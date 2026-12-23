-- =====================================================================================
-- KALYAN Notification Centre (docs/notifications.md): calendar and personal notices, reminders and
-- account security, delivered through the bell and history that papers and follows already use.
--
--   notice_preferences  one row per person: their choices (checked by the server, which falls back to the
--                       defaults), when their notices were last worked out, and the browsers they sign in with.
--   notice_queue        notices worked out for the next days. (user_id, key) is unique, and a delivered row stays
--                       for two months: this is what stops a notice from coming twice.
--   reminders           what people asked to be reminded of, as clock time in their time zone.
--   research_notifications gets `data` (the text in parts, so that it can be translated), `priority` and `grp`.
--
-- Nobody reads or writes these tables directly: people go through functions that only ever touch their own rows;
-- worked-out notices are written with the server's key. Nothing here can read other people's birth details.
-- Delivery is private.notices_deliver(): every minute by pg_cron where the project has it, and in any case
-- for a person when their bell asks for news.
-- To undo: unschedule 'kalyan-notices' and 'kalyan-notices-log', drop the three tables, the functions below and the
-- triggers; the added columns can stay.
-- =====================================================================================

alter table public.research_notifications
  add column data jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 8192),
  add column priority smallint not null default 1 check (priority between 0 and 2),
  add column grp text check (char_length(grp) <= 60);

create table public.notice_preferences (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  settings    jsonb not null default '{}' check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) <= 2048),
  -- Grows when choices or birth details change; notices worked out from older ones are refused.
  revision    integer not null default 0,
  planned_at  timestamptz,
  -- "Chrome|Windows". Null until the first visit, which is not announced.
  devices     text[] check (cardinality(devices) <= 20),
  updated_at  timestamptz not null default now()
);
create table public.notice_queue (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  key           text not null check (char_length(key) between 1 and 80),
  kind          text not null check (kind ~ '^(cal|own)_[a-z_]+$'),
  title         text not null check (char_length(title) <= 300),
  href          text not null check (href ~ '^/[a-z]' and char_length(href) <= 300),
  data          jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 8192),
  priority      smallint not null check (priority between 0 and 2),
  grp           text check (char_length(grp) <= 60),
  due_at        timestamptz not null,
  expires_at    timestamptz not null check (expires_at > due_at),
  delivered_at  timestamptz,
  primary key (user_id, key)
);
create index notice_queue_due_idx on public.notice_queue (due_at) where delivered_at is null;
create table public.reminders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('reminder', 'muhurta')),
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  starts      timestamp not null,
  timezone    text not null check (char_length(timezone) between 1 and 64),
  lead        integer not null check (lead in (0, 10, 30, 60, 1440)),
  repeat      text not null check (repeat in ('none', 'daily', 'weekly', 'monthly', 'yearly')),
  until_at    timestamptz,
  -- When it is delivered next. For repeating ones: worked out from `starts` again after each delivery.
  next_at     timestamptz not null,
  created_at  timestamptz not null default now()
);
create index reminders_due_idx on public.reminders (next_at);
create index reminders_user_idx on public.reminders (user_id, next_at);
comment on table public.reminders is 'What people asked to be reminded of. Owner only, through functions: admins have no way to read them on purpose.';

revoke all on public.notice_preferences, public.notice_queue, public.reminders from public, anon, authenticated, service_role;
alter table public.notice_preferences enable row level security;
alter table public.notice_queue enable row level security;
alter table public.reminders enable row level security;

-- ------------------------------------------------------------------------------- small helpers
create function private.notice_iso(p timestamptz) returns text
language sql immutable set search_path = '' as $$ select to_char(p at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') $$;

create function private.notice_area(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case split_part(p_kind, '_', 1) when 'cal' then 'calendar' when 'own' then 'personal' when 'reminder' then 'reminders' when 'security' then 'account' else 'work' end;
$$;

-- The first occurrence whose notice is due after `p_after`; its own time in `p_starts` steps, so a reminder for
-- the 31st falls on the last day of shorter months, and 7:00 stays 7:00 when the clocks change. Null: none left.
create function private.reminder_next(p_starts timestamp, p_zone text, p_repeat text, p_lead integer, p_after timestamptz, out at timestamptz, out due timestamptz)
language plpgsql stable set search_path = '' as $$
declare step interval; longest integer; n integer := 0;
begin
  if p_repeat <> 'none' then
    step := case p_repeat when 'daily' then interval '1 day' when 'weekly' then interval '7 days' when 'monthly' then interval '1 month' else interval '1 year' end;
    longest := case p_repeat when 'daily' then 1 when 'weekly' then 7 when 'monthly' then 31 else 366 end;
    n := greatest(0, ((p_after at time zone p_zone)::date - p_starts::date) / longest - 1);
  end if;
  loop
    at := (p_starts + n * coalesce(step, interval '0')) at time zone p_zone;
    due := at - make_interval(mins => p_lead);
    exit when due > p_after;
    if step is null then at := null; due := null; exit; end if;
    n := n + 1;
  end loop;
end $$;

-- ------------------------------------------------------------------------------- delivery
-- Everything due, for one person or for all. Rows being delivered by somebody else are skipped, so a notice
-- arrives once however many times this runs at the same moment.
create function private.notices_deliver(p_user uuid default null) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare q record; r record; o record; n integer := 0;
begin
  for q in
    select w.* from notice_queue w join profiles p on p.id = w.user_id and p.status = 'active'
    where w.delivered_at is null and w.due_at <= now() and w.expires_at > now() and (p_user is null or w.user_id = p_user)
    order by w.due_at, w.priority desc limit 2000 for update of w skip locked
  loop
    -- Yesterday's summary, still unread, makes way for today's.
    if q.grp is not null then delete from research_notifications where user_id = q.user_id and grp = q.grp and read_at is null; end if;
    insert into research_notifications (user_id, kind, title, href, data, priority, grp) values (q.user_id, q.kind, q.title, q.href, q.data, q.priority, q.grp);
    update notice_queue set delivered_at = now() where user_id = q.user_id and key = q.key;
    n := n + 1;
  end loop;

  for r in
    select m.* from reminders m join profiles p on p.id = m.user_id and p.status = 'active'
    where m.next_at <= now() and (p_user is null or m.user_id = p_user)
    order by m.next_at limit 2000 for update of m skip locked
  loop
    -- A Muhurta that is over is of no use any more; one's own reminder is shown even when it is late.
    if r.kind = 'reminder' or coalesce(r.until_at, now()) >= now() then
      if r.repeat <> 'none' then delete from research_notifications where user_id = r.user_id and grp = 'reminder:' || r.id and read_at is null; end if;
      insert into research_notifications (user_id, kind, title, href, data, priority, grp)
      values (r.user_id, case r.kind when 'muhurta' then 'reminder_muhurta' else 'reminder' end, r.title, case r.kind when 'muhurta' then '/muhurta' else '/notifications/reminders' end,
        jsonb_build_object('tz', r.timezone, 'lines', jsonb_build_array(
          case when r.until_at is null then jsonb_build_object('n', 'own', 'k', 'For {at}', 'v', jsonb_build_object('at', jsonb_build_object('at', private.notice_iso(r.next_at + make_interval(mins => r.lead)))))
          else jsonb_build_object('n', 'tradition', 'k', 'From {start} to {end}', 'v', jsonb_build_object('start', jsonb_build_object('at', private.notice_iso(r.next_at + make_interval(mins => r.lead))), 'end', jsonb_build_object('at', private.notice_iso(r.until_at)))) end)),
        2, 'reminder:' || r.id);
      n := n + 1;
    end if;
    -- Missed repeats are not made up for: the next one is in the future.
    select * into o from private.reminder_next(r.starts, r.timezone, r.repeat, r.lead, now());
    if o.due is null then delete from reminders where id = r.id; else update reminders set next_at = o.due where id = r.id; end if;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------------------- one's own
create function private.notice_row(p_user uuid) returns public.notice_preferences
language plpgsql security definer set search_path = public, pg_temp as $$
declare s notice_preferences;
begin
  insert into notice_preferences (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into s from notice_preferences where user_id = p_user for update;
  return s;
end $$;

-- Asked with the bell: delivers what is due, notices a new browser, and says whether it is time to work out the next
-- days again. Whoever is told so has ten minutes to do it before somebody else is asked.
create function public.notices_tick(p_device text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s notice_preferences; stale boolean; device text := left(p_device, 60);
begin
  -- The common case first, without locking anything.
  select * into s from notice_preferences where user_id = me;
  stale := s.planned_at is null or s.planned_at < now() - interval '20 hours';
  if s.user_id is null or stale or (device is not null and (s.devices is null or not device = any (s.devices))) then
    s := private.notice_row(me);
    stale := s.planned_at is null or s.planned_at < now() - interval '20 hours';
    if stale then update notice_preferences set planned_at = now() - interval '20 hours' + interval '10 minutes' where user_id = me; end if;
    if device is not null and (s.devices is null or not device = any (s.devices)) then
      update notice_preferences set devices = (coalesce(s.devices, '{}') || device)[greatest(1, cardinality(coalesce(s.devices, '{}')) - 18):] where user_id = me;
      if s.devices is not null then
        insert into research_notifications (user_id, kind, title, href, data, priority)
        values (me, 'security_signin', 'New sign-in: ' || replace(device, '|', ', '), '/settings/security', jsonb_build_object('tz', 'UTC',
          't', jsonb_build_object('k', 'New sign-in: {browser}, {system}', 'v', jsonb_build_object('browser', split_part(device, '|', 1), 'system', split_part(device, '|', 2))),
          'lines', jsonb_build_array(jsonb_build_object('n', 'own', 'k', 'If this wasn''t you, change your password.'))), 2);
      end if;
    end if;
  end if;
  perform private.notices_deliver(me);
  return jsonb_build_object('plan', stale, 'revision', s.revision);
end $$;

create function public.notices_centre() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); s notice_preferences;
begin
  s := private.notice_row(me);
  return jsonb_build_object('settings', s.settings, 'revision', s.revision,
    'consent', exists (select 1 from profile_details where user_id = me and birth_consent_at is not null),
    'reminders', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'kind', kind, 'at', private.notice_iso(next_at + make_interval(mins => lead)), 'timezone', timezone, 'lead', lead, 'repeat', repeat, 'until', private.notice_iso(until_at)) order by next_at), '[]') from reminders where user_id = me));
end $$;

create function private.notices_forget_plan(p_user uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  update notice_preferences set planned_at = null, revision = revision + 1 where user_id = p_user;
  delete from notice_queue where user_id = p_user and delivered_at is null;
$$;

create function public.notices_settings_save(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  perform private.research_throttle('notices', 120, 3600);
  perform private.notice_row(me);
  update notice_preferences set settings = p, updated_at = now() where user_id = me;
  perform private.notices_forget_plan(me);
end $$;

create function public.reminder_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); made uuid; o record; starts timestamp := ((p ->> 'date') || ' ' || (p ->> 'time'))::timestamp;
begin
  perform private.research_throttle('reminder', 60, 3600);
  perform pg_advisory_xact_lock(hashtextextended('reminders:' || me, 0));
  if (select count(*) from reminders where user_id = me) >= 50 then perform private.research_refuse('You can keep up to 50 reminders. Please delete one first.'); end if;
  if not exists (select 1 from pg_timezone_names where name = p ->> 'timezone') then perform private.research_refuse('Unknown time zone'); end if;
  if starts > now()::timestamp + interval '20 years' then perform private.research_refuse('Please choose a date in the next 20 years.'); end if;
  select * into o from private.reminder_next(starts, p ->> 'timezone', p ->> 'repeat', (p ->> 'lead')::integer, now());
  -- Asked for an hour before, with half an hour left: right away.
  if o.due is null and starts at time zone (p ->> 'timezone') > now() then o.due := now(); end if;
  if o.due is null then perform private.research_refuse('Please choose a time in the future.'); end if;
  if p ->> 'kind' = 'muhurta' and (p ->> 'repeat' <> 'none' or p ->> 'until' is null) then perform private.research_refuse('A Muhurta is reminded of once.'); end if;
  insert into reminders (user_id, kind, title, starts, timezone, lead, repeat, until_at, next_at)
  values (me, p ->> 'kind', btrim(p ->> 'title'), starts, p ->> 'timezone', (p ->> 'lead')::integer, p ->> 'repeat', case when p ->> 'kind' = 'muhurta' then (p ->> 'until')::timestamptz end, o.due) returning id into made;
  return made;
end $$;

create function public.reminder_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  delete from reminders where id = p_id and user_id = me;
end $$;

-- Said by the app after it changed a password or an e-mail address.
create function public.notices_security(p_what text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); said text := case p_what when 'password' then 'Your password was changed' when 'email' then 'Your email address was changed' end;
begin
  if said is null then raise exception 'Unknown' using errcode = '22P02'; end if;
  perform private.research_throttle('security-notice', 10, 3600);
  insert into research_notifications (user_id, kind, title, href, data, priority)
  values (me, 'security_password', said, '/settings/security', jsonb_build_object('tz', 'UTC', 't', jsonb_build_object('k', said), 'lines', jsonb_build_array(jsonb_build_object('n', 'own', 'k', 'If this wasn''t you, change your password.'))), 2);
end $$;

-- ------------------------------------------------------------------------------- the server's key only
-- Notices worked out for one person. Keys that were delivered already are left alone.
create function public.notices_store(p_user uuid, p_revision integer, p_notices jsonb) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare s notice_preferences;
begin
  select * into s from notice_preferences where user_id = p_user for update;
  if s.user_id is null or s.revision <> p_revision or jsonb_array_length(p_notices) > 100 then return 0; end if;
  delete from notice_queue where user_id = p_user and (delivered_at is null or expires_at < now() - interval '60 days');
  insert into notice_queue (user_id, key, kind, title, href, data, priority, grp, due_at, expires_at)
  select p_user, x.key, x.kind, x.title, x.href, x.data, x.priority, x.grp, x.due, x.expires
  from jsonb_to_recordset(p_notices) as x (key text, kind text, title text, href text, data jsonb, priority smallint, grp text, due timestamptz, expires timestamptz)
  on conflict (user_id, key) do nothing;
  update notice_preferences set planned_at = now() where user_id = p_user;
  -- The calendar of long ago isn't history anybody needs.
  delete from research_notifications where user_id = p_user and kind like 'cal\_%' and created_at < now() - interval '60 days';
  return private.notices_deliver(p_user);
end $$;

-- ------------------------------------------------------------------------------- birth details
create function private.notices_birth_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.notices_forget_plan(case when tg_op = 'DELETE' then old.user_id else new.user_id end);
  return null;
end $$;
create trigger birth_charts_notices_new after insert on public.birth_charts for each row when (new.is_self) execute function private.notices_birth_changed();
create trigger birth_charts_notices_changed after update on public.birth_charts for each row
  when (old.is_self and (old.birth_date, old.birth_time, old.latitude, old.longitude, old.timezone, old.place_name, old.utc_offset_minutes, old.ayanamsa, old.node_type, old.dasha_year, old.sunrise) is distinct from (new.birth_date, new.birth_time, new.latitude, new.longitude, new.timezone, new.place_name, new.utc_offset_minutes, new.ayanamsa, new.node_type, new.dasha_year, new.sunrise)) execute function private.notices_birth_changed();
create trigger birth_charts_notices_gone after delete on public.birth_charts for each row when (old.is_self) execute function private.notices_birth_changed();
-- Without the consent for birth data, everything worked out from it goes.
create function private.notices_forget_birth() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.notices_forget_plan(new.user_id);
  delete from notice_queue where user_id = new.user_id;
  delete from research_notifications where user_id = new.user_id and (kind like 'own\_%' or kind like 'cal\_%');
  return null;
end $$;
create trigger profile_details_forget_notices after update of birth_consent_version on public.profile_details
  for each row when (new.birth_consent_version is null) execute function private.notices_forget_birth();
create trigger profile_details_notices_consent after update of birth_consent_version on public.profile_details
  for each row when (old.birth_consent_version is null and new.birth_consent_version is not null) execute function private.notices_birth_changed();

-- ------------------------------------------------------------------------------- the bell and the history
drop function private.connect_notes(uuid, bigint, boolean, integer);
create function private.connect_notes(p_user uuid, p_before bigint, p_unread boolean, p_limit integer, p_area text default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'href', href, 'read', read_at is not null, 'createdAt', created_at, 'data', data, 'priority', priority) order by id desc), '[]'::jsonb)
  from (select * from research_notifications where user_id = p_user and (p_before is null or id < p_before) and (not p_unread or read_at is null) and (p_area is null or private.notice_area(kind) = p_area) order by id desc limit p_limit) n;
$$;
drop function public.connect_notifications(bigint, boolean);
create function public.connect_notifications(p_before bigint default null, p_unread boolean default false, p_area text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  return jsonb_build_object('unread', (select count(*) from research_notifications where user_id = me and read_at is null), 'items', private.connect_notes(me, p_before, p_unread, 30, p_area),
    'muted', coalesce((select to_jsonb(muted) from connect_preferences where user_id = me), '[]'::jsonb));
end $$;

-- ------------------------------------------------------------------------------- who may call what
revoke all on function private.notice_iso(timestamptz), private.notice_area(text), private.reminder_next(timestamp, text, text, integer, timestamptz), private.notices_deliver(uuid), private.notice_row(uuid),
  private.notices_forget_plan(uuid), private.notices_birth_changed(), private.notices_forget_birth(), private.connect_notes(uuid, bigint, boolean, integer, text) from public, anon, authenticated, service_role;
revoke all on function public.notices_tick(text), public.notices_centre(), public.notices_settings_save(jsonb), public.reminder_save(jsonb), public.reminder_delete(uuid), public.notices_security(text),
  public.connect_notifications(bigint, boolean, text), public.notices_store(uuid, integer, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.notices_tick(text), public.notices_centre(), public.notices_settings_save(jsonb), public.reminder_save(jsonb), public.reminder_delete(uuid), public.notices_security(text),
  public.connect_notifications(bigint, boolean, text) to authenticated;
grant execute on function public.notices_store(uuid, integer, jsonb) to service_role;

do $$
declare def text;
begin
  -- Part of the copy of one's data.
  def := pg_get_functiondef('public.account_export()'::regprocedure);
  if position('''reminders''' in def) = 0 then
    def := replace(def, '''publicProfile'',', '''reminders'', (select coalesce(jsonb_agg(to_jsonb(q) - ''user_id'' order by q.created_at), ''[]'') from public.reminders q where q.user_id = me),
    ''noticeSettings'', (select jsonb_build_object(''settings'', q.settings, ''browsers'', q.devices) from public.notice_preferences q where q.user_id = me),
    ''publicProfile'',');
    if position('''reminders''' in def) = 0 then raise exception 'account_export has changed: add reminders by hand'; end if;
    execute def;
  end if;
  -- On time, also for pages that are already open. Without pg_cron, the bell's own question delivers instead.
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('kalyan-notices', '* * * * *', 'select private.notices_deliver()');
    perform cron.schedule('kalyan-notices-log', '17 3 * * *', $c$delete from cron.job_run_details where end_time < now() - interval '2 days' and jobid in (select jobid from cron.job where jobname like 'kalyan-notices%')$c$);
  end if;
end $$;

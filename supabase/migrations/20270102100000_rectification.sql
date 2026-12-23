-- =====================================================================================
-- KALYAN: birth time rectification (docs/birth-time-rectification.md).
--
--   rectification_reports: reports people chose to save. `request` holds the birth details as they were given and the
--   life events; `result` what the server calculated from them, with the versions of the rules and the engine. Neither
--   can be changed afterwards. A confirmed time is kept beside them in its own columns, so the original birth time is
--   never overwritten.
--   Private: owners only, no admin policy, no sharing. The server writes them after calculating them itself.
--   They are part of "Download my data", and "Delete birth data" removes them.
-- Only adds. To undo: drop the table, private.limit_rectification_reports() and private.forget_rectification();
-- account_export() and private.username_reserved() keep working once their added line is taken out again.
-- =====================================================================================

create table public.rectification_reports (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  label           text not null check (char_length(btrim(label)) between 1 and 80),
  request         jsonb not null check (jsonb_typeof(request) = 'object' and pg_column_size(request) <= 65536),
  result          jsonb not null check (jsonb_typeof(result) = 'object' and pg_column_size(result) <= 524288),
  engine_version  text not null check (char_length(engine_version) <= 20),
  rules_version   text not null check (char_length(rules_version) <= 20),
  -- When the owner agreed to keep life events here.
  consent_at      timestamptz not null default now(),
  -- The time the owner chose, as clock time at the birthplace.
  confirmed_date  date,
  confirmed_time  text check (confirmed_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$'),
  confirmed_at    timestamptz,
  created_at      timestamptz not null default now(),
  check (num_nonnulls(confirmed_date, confirmed_time, confirmed_at) in (0, 3))
);
create index rectification_reports_user_idx on public.rectification_reports (user_id, created_at desc);
comment on table public.rectification_reports is 'Saved birth time rectifications with life events. Owner only: admins have no read policy on purpose.';

create function private.limit_rectification_reports() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One save at a time per person, so two at once can't both pass.
  perform pg_advisory_xact_lock(hashtextextended('rectification:' || new.user_id, 0));
  if (select count(*) from public.rectification_reports where user_id = new.user_id) >= 20 then
    raise exception 'You can keep up to 20 reports. Please delete one first.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger rectification_reports_limit before insert on public.rectification_reports
  for each row execute function private.limit_rectification_reports();

-- Withdrawing the consent for birth data removes these too.
create function private.forget_rectification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.rectification_reports where user_id = new.user_id;
  return null;
end $$;
create trigger profile_details_forget_rectification after update of birth_consent_version on public.profile_details
  for each row when (new.birth_consent_version is null) execute function private.forget_rectification();
revoke all on function private.limit_rectification_reports(), private.forget_rectification() from public, anon, authenticated, service_role;

revoke all on public.rectification_reports from public, anon, authenticated, service_role;
grant select, insert on public.rectification_reports to service_role;
grant update (confirmed_date, confirmed_time, confirmed_at) on public.rectification_reports to service_role;
grant select, delete on public.rectification_reports to authenticated;
alter table public.rectification_reports enable row level security;
create policy "Own reports: read" on public.rectification_reports for select to authenticated using (user_id = (select auth.uid()) and (select private.is_active()));
create policy "Own reports: delete" on public.rectification_reports for delete to authenticated using (user_id = (select auth.uid()) and (select private.is_active()));

do $$
declare def text;
begin
  -- Part of the copy of one's data.
  def := pg_get_functiondef('public.account_export()'::regprocedure);
  if position('rectificationReports' in def) = 0 then
    def := replace(def, '''publicProfile'',', '''rectificationReports'', (select coalesce(jsonb_agg(to_jsonb(q) - ''user_id'' order by q.created_at), ''[]'') from public.rectification_reports q where q.user_id = me),
    ''publicProfile'',');
    if position('rectificationReports' in def) = 0 then raise exception 'account_export has changed: add rectificationReports by hand'; end if;
    execute def;
  end if;
  -- /birth-time-rectification is a page, so nobody can take it as a username.
  def := pg_get_functiondef('private.username_reserved(text)'::regprocedure);
  if position('''birth-time-rectification''' in def) = 0 then
    def := replace(def, '''welcome'',', '''welcome'', ''birth-time-rectification'',');
    if position('''birth-time-rectification''' in def) = 0 then raise exception 'username_reserved has changed: add the page by hand'; end if;
    execute def;
  end if;
end $$;

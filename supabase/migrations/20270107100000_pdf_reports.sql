-- =====================================================================================
-- KALYAN: the history of the PDF Report Centre (docs/pdf-reports.md).
--
--   pdf_reports: which reports a person made, from which birth details, on which day and with which versions of the
--   rules. The PDF itself is made in the person's browser and never reaches the server; it is built again from this row.
--   Private: owners only, no admin policy, no sharing. The server writes rows after checking them.
--   They are part of "Download my data", and "Delete birth data" removes them.
-- Only adds. To undo: drop the table, private.limit_pdf_reports() and private.forget_pdf_reports(); account_export()
-- keeps working once its added line is taken out again.
-- =====================================================================================

create table public.pdf_reports (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  kinds            text[] not null check (cardinality(kinds) between 1 and 13 and array_position(kinds, null) is null
                     and kinds <@ array['full','career','wealth','health','marriage','gemstone','numerology','loshu','dasha','transits','yearly','yogas','match']),
  -- Birth details and calculation settings as the report used them; `partner` only for match making.
  input            jsonb not null check (jsonb_typeof(input) = 'object' and pg_column_size(input) <= 4096),
  options          jsonb not null default '{}' check (jsonb_typeof(options) = 'object' and pg_column_size(options) <= 1024),
  partner          jsonb check (jsonb_typeof(partner) = 'object' and pg_column_size(partner) <= 4096),
  engine_version   text not null check (char_length(engine_version) <= 20),
  reports_version  text not null check (char_length(reports_version) <= 20),
  pages            integer not null check (pages between 1 and 1000),
  created_at       timestamptz not null default now(),
  check (('match' = any (kinds)) = (partner is not null))
);
create index pdf_reports_user_idx on public.pdf_reports (user_id, created_at desc);
comment on table public.pdf_reports is 'History of PDF reports, without the files. Owner only: admins have no read policy on purpose.';

create function private.limit_pdf_reports() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One save at a time per person. The history keeps the newest 60; older entries make room.
  perform pg_advisory_xact_lock(hashtextextended('pdf_reports:' || new.user_id, 0));
  delete from public.pdf_reports where id in (
    select id from public.pdf_reports where user_id = new.user_id order by created_at desc, id offset 59);
  return new;
end $$;
create trigger pdf_reports_limit before insert on public.pdf_reports
  for each row execute function private.limit_pdf_reports();

-- Withdrawing the consent for birth data removes these too.
create function private.forget_pdf_reports() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.pdf_reports where user_id = new.user_id;
  return null;
end $$;
create trigger profile_details_forget_pdf_reports after update of birth_consent_version on public.profile_details
  for each row when (new.birth_consent_version is null) execute function private.forget_pdf_reports();
revoke all on function private.limit_pdf_reports(), private.forget_pdf_reports() from public, anon, authenticated, service_role;

revoke all on public.pdf_reports from public, anon, authenticated, service_role;
grant select, insert on public.pdf_reports to service_role;
grant select, delete on public.pdf_reports to authenticated;
alter table public.pdf_reports enable row level security;
create policy "Own PDF reports: read" on public.pdf_reports for select to authenticated using (user_id = (select auth.uid()) and (select private.is_active()));
create policy "Own PDF reports: delete" on public.pdf_reports for delete to authenticated using (user_id = (select auth.uid()) and (select private.is_active()));

do $$
declare def text;
begin
  -- Part of the copy of one's data.
  def := pg_get_functiondef('public.account_export()'::regprocedure);
  if position('pdfReports' in def) = 0 then
    def := replace(def, '''publicProfile'',', '''pdfReports'', (select coalesce(jsonb_agg(to_jsonb(q) - ''user_id'' order by q.created_at), ''[]'') from public.pdf_reports q where q.user_id = me),
    ''publicProfile'',');
    if position('pdfReports' in def) = 0 then raise exception 'account_export has changed: add pdfReports by hand'; end if;
    execute def;
  end if;
end $$;

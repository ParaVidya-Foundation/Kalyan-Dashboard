-- =====================================================================================
-- Book library, part two: a folder that is kept in step with the index, books that only
-- administrators can search, subjects, waiting for a free quota, and figures for /admin/books.
--
-- Adds to 20261214100000_book_library.sql and changes no existing row. Code from before this
-- migration keeps working: new arguments have defaults, and it sees public books only.
--
-- To undo: drop the functions and the table below, restore book_search and book_ingestion_claim
-- from 20261214100000, then drop the added columns.
-- =====================================================================================

alter table public.books
  -- 'staff': only people with books.manage can find or cite it. The safe default: a book becomes
  -- public only when somebody has recorded the right to use it that way.
  add column visibility    text not null default 'staff' check (visibility in ('staff', 'public')),
  add column subjects      text[] not null default '{}' check (cardinality(subjects) <= 12),
  -- Path inside the library folder on the processing computer. Null: uploaded in the browser.
  add column source_path   text check (char_length(source_path) between 1 and 280),
  -- Set while the file is gone from the folder. The book is not searched until it is back.
  add column missing_since timestamptz,
  -- Languages for reading scans: 'eng', 'hin' or 'hin+eng'.
  add column ocr_language  text not null default 'eng' check (ocr_language in ('eng', 'hin', 'hin+eng')),
  -- The file has a text layer, but a bad one: read the pictures instead.
  add column force_ocr     boolean not null default false,
  -- Chapters by hand, [{"page": 25, "title": "..."}], for books whose headings cannot be recognised.
  add column outline       jsonb not null default '[]'::jsonb check (jsonb_typeof(outline) = 'array');
create unique index books_source_path_idx on public.books (source_path) where source_path is not null;
create index books_subjects_idx on public.books using gin (subjects);

alter table public.book_ingestions
  add column file_size bigint check (file_size >= 0),
  -- Not before this moment: after a passing problem, or when a free daily quota is used up.
  add column run_after timestamptz;
create index book_ingestions_sha_idx on public.book_ingestions (file_sha256);

alter table public.book_ai_usage drop constraint book_ai_usage_purpose_check;
alter table public.book_ai_usage add constraint book_ai_usage_purpose_check check (purpose in ('chat', 'embed', 'rerank'));
create index book_ai_usage_created_idx on public.book_ai_usage (created_at);

-- What each run over the folder found, file by file, so nothing is skipped silently.
create table public.book_sync_runs (
  id           bigint generated always as identity primary key,
  host         text not null check (char_length(host) <= 100),
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  report       jsonb not null default '[]'::jsonb check (jsonb_typeof(report) = 'array')
);
revoke all on public.book_sync_runs from public, anon, authenticated;
grant select, insert, update, delete on public.book_sync_runs to service_role;
alter table public.book_sync_runs enable row level security;

-- ---------------------------------------------------------------- who may manage
-- The permission, plus two-step sign-in while the site requires it from staff.
create function public.book_manager() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('manage', m.ok, 'needsMfa', m.ok and coalesce((select require_staff_mfa from research_settings), true)
    and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') <> 'aal2')
  from (select private.has_permission('books.manage') as ok) m;
$$;
revoke all on function public.book_manager() from public, anon;
grant execute on function public.book_manager() to authenticated;

-- ---------------------------------------------------------------- search
drop function public.book_search(text, text, text, uuid, integer);
-- As before, now also limited to what the person may see and, if asked, to subjects.
create function public.book_search(p_embedding text, p_embedding_model text, p_keywords text, p_book uuid default null, p_limit integer default 10,
                                   p_subjects text[] default null, p_staff boolean default false)
returns table (id bigint, book_id uuid, slug text, title text, author text, chapter text, page_start integer, page_end integer,
               label_start text, label_end text, pages jsonb, content text, similarity real, keyword_rank real, score real)
-- The planner ignores the cost of unpacking each passage's word list, and would read them all.
language sql stable security definer set search_path = extensions, pg_temp set enable_seqscan = off
as $$
  with query as (
    select nullif(p_embedding, '')::halfvec(1024) as embedding
  ), library as materialized (
    select b.id, b.active_ingestion_id as ingestion_id, b.chunk_count
    from public.books b
    where b.status = 'published' and b.active_ingestion_id is not null and b.missing_since is null and (p_staff or b.visibility = 'public')
      and (p_book is null or b.id = p_book) and (coalesce(cardinality(p_subjects), 0) = 0 or b.subjects && p_subjects)
  ), scope as not materialized (
    -- Vectors of another model cannot be compared; such a book is found by its words only.
    select c.id, case when i.embedding_model = p_embedding_model then c.embedding end as embedding
    from library b join public.book_chunks c on c.ingestion_id = b.ingestion_id
    join public.book_ingestions i on i.id = b.ingestion_id
  ), by_meaning as (
    select s.id, row_number() over (order by s.embedding <=> q.embedding, s.id) as place
    from scope s, query q where q.embedding is not null and s.embedding is not null
    order by place limit 40
  ), words as materialized (
    select quote_literal(lexeme)::tsquery as word from unnest(to_tsvector('pg_catalog.english', left(coalesce(p_keywords, ''), 2000)))
  ), matches as materialized (
    -- The word index alone answers this; "offset 0" keeps it one index lookup per word.
    select f.id, w.word, count(*) over (partition by w.word::text) as found_in
    from words w cross join lateral (select c.id, c.ingestion_id from public.book_chunks c where c.search @@ w.word offset 0) f
    join library b on b.ingestion_id = f.ingestion_id
  ), weighted as (
    select m.id, m.word, ln(1 + t.total::float8 / m.found_in) as rarity
    from matches m cross join (select sum(b.chunk_count) as total from library b) t
  ), candidates as (
    -- Reading a passage's word list is the slow part, so only for the most promising ones.
    select w.id from weighted w group by w.id order by sum(w.rarity) desc, w.id limit 400
  ), by_words as (
    select w.id, sum(w.rarity * (1 + 3 * ts_rank(c.search, w.word, 1))) as rank,
           row_number() over (order by sum(w.rarity * (1 + 3 * ts_rank(c.search, w.word, 1))) desc, w.id) as place
    from candidates join weighted w using (id) join public.book_chunks c on c.id = w.id
    group by w.id
    order by place limit 40
  ), merged as (
    select coalesce(m.id, w.id) as id, w.rank,
           coalesce(1.0 / (60 + m.place), 0) + coalesce(1.0 / (60 + w.place), 0) as score
    from by_meaning m full join by_words w on w.id = m.id
  )
  select c.id, b.id, b.slug, b.title, b.author, c.chapter, c.page_start, c.page_end, c.label_start, c.label_end, c.pages, c.content,
         (1 - (s.embedding <=> q.embedding))::real, coalesce(r.rank, 0)::real, r.score::real
  from merged r join scope s on s.id = r.id join public.book_chunks c on c.id = r.id join public.books b on b.id = c.book_id cross join query q
  order by r.score desc, c.id
  limit least(greatest(p_limit, 1), 40);
$$;

-- ---------------------------------------------------------------- jobs
-- As before, but a job may have to wait (run_after).
create or replace function public.book_ingestion_claim(p_worker text, p_lease_seconds integer default 300)
returns setof public.book_ingestions
language plpgsql security definer set search_path = ''
as $$
declare
  v_job uuid;
begin
  update public.book_ingestions set status = 'failed', locked_until = null,
    error = 'The worker stopped three times while processing this file.'
  where status = 'running' and locked_until < now() and attempts >= 3;
  select i.id into v_job from public.book_ingestions i
    where (i.status = 'queued' and coalesce(i.run_after, '-infinity') <= now()) or (i.status = 'running' and i.locked_until < now())
    order by i.created_at limit 1 for update skip locked;
  if v_job is null then
    return;
  end if;
  return query
  update public.book_ingestions set status = 'running', worker = p_worker, attempts = attempts + 1,
    locked_until = now() + make_interval(secs => p_lease_seconds), error = null, run_after = null
  where id = v_job returning *;
end;
$$;

-- Build a book's index again, for example with another embedding model. The pages already read are
-- copied, so nothing is recognised twice; p_reread starts from the file instead. The current text
-- stays in use until the new one is complete. Null: there is nothing to do it from, or a job is waiting.
create function public.book_reprocess(p_book uuid, p_reread boolean default false, p_user uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.book_ingestions;
  v_new uuid;
begin
  perform 1 from public.books where id = p_book for update;
  if exists (select 1 from public.book_ingestions where book_id = p_book and status in ('queued', 'running')) then
    return null;
  end if;
  select i.* into v_old from public.book_ingestions i left join public.books b on b.active_ingestion_id = i.id
    where i.book_id = p_book and i.status in ('done', 'failed') order by (b.id is not null) desc, i.created_at desc limit 1;
  if v_old.id is null then
    return null;
  end if;
  insert into public.book_ingestions (book_id, storage_path, file_kind, file_sha256, file_size, status, created_by)
    values (p_book, v_old.storage_path, v_old.file_kind, v_old.file_sha256, v_old.file_size, 'queued', p_user) returning id into v_new;
  if not p_reread then
    insert into public.book_pages (ingestion_id, page_no, text, method, confidence, heading)
      select v_new, page_no, text, method, confidence, heading from public.book_pages where ingestion_id = v_old.id;
    -- With every page here, the worker does not even open the file.
    update public.book_ingestions set pages_total = v_old.pages_total, pages_done = (select count(*) from public.book_pages where ingestion_id = v_new) where id = v_new;
  end if;
  return v_new;
end;
$$;

-- ---------------------------------------------------------------- figures for administrators
create function public.book_library_stats() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'databaseBytes', pg_database_size(current_database()),
    'libraryBytes', (select sum(pg_total_relation_size(t)) from unnest(array['books', 'book_ingestions', 'book_pages', 'book_chunks', 'book_messages', 'book_answer_cache', 'book_ai_usage']::regclass[]) t),
    'pages', (select coalesce(sum(page_count), 0) from books), 'passages', (select coalesce(sum(chunk_count), 0) from books),
    'vectors', (select count(*) from books b join book_chunks c on c.ingestion_id = b.active_ingestion_id where c.embedding is not null),
    'jobs', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from book_ingestions group by status) j),
    'lastSync', (select jsonb_build_object('at', started_at, 'finished', finished_at, 'report', report) from book_sync_runs order by id desc limit 1),
    'usage', (select coalesce(jsonb_agg(to_jsonb(u) order by u.day desc, u.provider, u.model, u.purpose), '[]'::jsonb) from (
       select (created_at at time zone 'utc')::date as day, provider, model, purpose, count(*)::int as calls, count(*) filter (where outcome <> 'ok')::int as failed,
              sum(input_tokens)::bigint as input, sum(output_tokens)::bigint as output
       from book_ai_usage where created_at >= (date_trunc('day', now() at time zone 'utc') - interval '6 days') at time zone 'utc' group by 1, 2, 3, 4) u),
    'questionsToday', (select coalesce(sum(count), 0) from book_chat_usage where bucket = 'site' and window_start = date_trunc('day', now())));
$$;

-- Tokens of one provider since midnight UTC, per model, to stay inside a free daily allowance.
create function public.book_ai_today(p_provider text)
returns table (model text, input bigint, output bigint)
language sql stable security definer set search_path = '' as $$
  select u.model, sum(u.input_tokens)::bigint, sum(u.output_tokens)::bigint from public.book_ai_usage u
  where u.provider = p_provider and u.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc' group by u.model;
$$;

revoke all on function public.book_search(text, text, text, uuid, integer, text[], boolean), public.book_reprocess(uuid, boolean, uuid), public.book_library_stats(), public.book_ai_today(text)
  from public, anon, authenticated;
grant execute on function public.book_search(text, text, text, uuid, integer, text[], boolean), public.book_reprocess(uuid, boolean, uuid), public.book_library_stats(), public.book_ai_today(text)
  to service_role;

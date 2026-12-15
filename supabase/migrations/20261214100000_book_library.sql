-- =====================================================================================
-- Book library and Book AI Chat: books, background ingestion, search index, conversations,
-- rate limits and answer cache. See docs/book-chat.md.
--
-- Security model:
--   * Book text (book_pages, book_chunks) is readable by the server's secret key only. Signed-in
--     users have no grant on it, so nobody can download a whole book through the Data API; they
--     see short excerpts through the app, after a rate-limit check.
--   * Conversations are owner-only (RLS) and admins have no read policy on purpose. Users can read
--     and delete their own; only the server can write them, so answers cannot be forged.
--   * New tables get no automatic grants on this project, so every grant is explicit.
-- =====================================================================================

create extension if not exists vector with schema extensions;

-- ---------------------------------------------------------------- library
create table public.books (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  title                text not null check (char_length(title) between 1 and 300),
  author               text not null check (char_length(author) between 1 and 300),
  -- Why we may use the text: "public domain", "publisher licence 2026-…". Required on purpose.
  rights               text not null check (char_length(rights) between 3 and 500),
  status               text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  active_ingestion_id  uuid,
  page_count           integer not null default 0,
  chunk_count          integer not null default 0,
  created_by           uuid references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index books_created_by_idx on public.books (created_by);
comment on table public.books is 'Books available to Book AI Chat. Server access only.';

-- One row per attempt to load a file. A book keeps answering from its active ingestion while a
-- new file is processed.
create table public.book_ingestions (
  id            uuid primary key default gen_random_uuid(),
  book_id       uuid not null references public.books (id) on delete cascade,
  storage_path  text not null check (char_length(storage_path) <= 300),
  file_kind     text not null check (file_kind in ('pdf', 'epub', 'docx', 'txt')),
  file_sha256   text check (file_sha256 ~ '^[0-9a-f]{64}$'),
  status        text not null default 'uploading' check (status in ('uploading', 'queued', 'running', 'done', 'failed')),
  pages_total   integer,
  pages_done    integer not null default 0,
  attempts      integer not null default 0,
  embedding_model text,               -- which model made the vectors, e.g. "qwen/text-embedding-v4"
  worker        text,
  locked_until  timestamptz,
  error         text check (char_length(error) <= 1000),
  stats         jsonb not null default '{}'::jsonb,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index book_ingestions_book_idx on public.book_ingestions (book_id, created_at desc);
create index book_ingestions_queue_idx on public.book_ingestions (created_at) where status in ('queued', 'running');
create index book_ingestions_created_by_idx on public.book_ingestions (created_by);
alter table public.books add constraint books_active_ingestion_fk
  foreign key (active_ingestion_id) references public.book_ingestions (id) on delete set null;
create index books_active_ingestion_idx on public.books (active_ingestion_id);

-- Extracted text per page. Lets a stopped job resume, and a book be re-chunked without new OCR.
create table public.book_pages (
  ingestion_id  uuid not null references public.book_ingestions (id) on delete cascade,
  page_no       integer not null check (page_no > 0),
  text          text not null,
  method        text not null check (method in ('text', 'ocr')),
  confidence    real,
  heading       text,
  primary key (ingestion_id, page_no)
);

create table public.book_chunks (
  id            bigint generated always as identity primary key,
  book_id       uuid not null references public.books (id) on delete cascade,
  ingestion_id  uuid not null references public.book_ingestions (id) on delete cascade,
  ordinal       integer not null,
  chapter       text,
  page_start    integer,              -- position in the file
  page_end      integer,
  label_start   text,                 -- page number printed in the book
  label_end     text,
  -- Where each page begins in content: [{"at": 0, "no": 12, "label": "5"}, ...]
  pages         jsonb not null default '[]'::jsonb check (jsonb_typeof(pages) = 'array'),
  content       text not null check (char_length(content) between 1 and 8000),
  search        tsvector not null,
  embedding     extensions.halfvec(1024),
  unique (ingestion_id, ordinal)
);
create index book_chunks_book_idx on public.book_chunks (book_id);
create index book_chunks_search_idx on public.book_chunks using gin (search);
-- Vectors next to their row instead of in the side table for long values: faster to compare.
alter table public.book_chunks alter column embedding set storage plain;
-- No approximate (HNSW) vector index: reading every vector never misses a match and stays correct
-- with the per-book filter. Time grows with the library; docs/book-chat.md has measurements and
-- says when to add one.

-- ---------------------------------------------------------------- conversations
create table public.book_conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  book_id     uuid references public.books (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index book_conversations_user_idx on public.book_conversations (user_id, updated_at desc);
create index book_conversations_book_idx on public.book_conversations (book_id);

create table public.book_messages (
  id               bigint generated always as identity primary key,
  conversation_id  uuid not null references public.book_conversations (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  role             text not null check (role in ('user', 'assistant')),
  content          text not null check (char_length(content) between 1 and 20000),
  details          jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at       timestamptz not null default now()
);
create index book_messages_conversation_idx on public.book_messages (conversation_id, id);
create index book_messages_user_idx on public.book_messages (user_id);

-- ---------------------------------------------------------------- rate limits and cache
create table public.book_chat_usage (
  bucket        text not null,
  window_start  timestamptz not null,
  count         integer not null,
  primary key (bucket, window_start)
);
create index book_chat_usage_window_idx on public.book_chat_usage (window_start);

create table public.book_answer_cache (
  key         text primary key check (key ~ '^[0-9a-f]{64}$'),
  payload     jsonb not null,
  created_at  timestamptz not null default now()
);
create index book_answer_cache_created_idx on public.book_answer_cache (created_at);
comment on table public.book_answer_cache is 'Answers to first questions, keyed by a hash of question, scope, library contents, model and prompt.';

-- One row per model call: tokens, time and outcome. Never the question, the answer or the person.
create table public.book_ai_usage (
  id             bigint generated always as identity primary key,
  provider       text not null,
  model          text not null,
  purpose        text not null check (purpose in ('chat', 'embed')),
  input_tokens   integer not null check (input_tokens >= 0),
  output_tokens  integer not null check (output_tokens >= 0),
  duration_ms    integer not null,
  outcome        text not null,       -- 'ok', or the kind of error
  created_at     timestamptz not null default now()
);
create index book_ai_usage_model_idx on public.book_ai_usage (provider, model) include (input_tokens, output_tokens);

-- ---------------------------------------------------------------- privileges and RLS
revoke all on public.books, public.book_ingestions, public.book_pages, public.book_chunks,
  public.book_conversations, public.book_messages, public.book_chat_usage, public.book_answer_cache, public.book_ai_usage
  from public, anon, authenticated;
grant select, insert, update, delete on public.books, public.book_ingestions, public.book_pages,
  public.book_chunks, public.book_chat_usage, public.book_answer_cache to service_role;
grant select, insert on public.book_ai_usage to service_role;
-- The server writes conversations through book_chat_save only, and cannot read them.
revoke all on public.book_conversations, public.book_messages from service_role;
grant select, delete on public.book_conversations to authenticated;
grant select on public.book_messages to authenticated;

alter table public.books               enable row level security;
alter table public.book_ingestions     enable row level security;
alter table public.book_pages          enable row level security;
alter table public.book_chunks         enable row level security;
alter table public.book_conversations  enable row level security;
alter table public.book_messages       enable row level security;
alter table public.book_chat_usage     enable row level security;
alter table public.book_answer_cache   enable row level security;
alter table public.book_ai_usage       enable row level security;

create policy "book_conversations: read own" on public.book_conversations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "book_conversations: delete own" on public.book_conversations
  for delete to authenticated using (user_id = (select auth.uid()));
create policy "book_messages: read own" on public.book_messages
  for select to authenticated using (user_id = (select auth.uid()));

create trigger books_touch_updated_at before update on public.books
  for each row execute function private.touch_updated_at();
create trigger book_ingestions_touch_updated_at before update on public.book_ingestions
  for each row execute function private.touch_updated_at();

insert into public.role_permissions (role, permission) values
  ('admin', 'books.manage'), ('super_admin', 'books.manage');

-- ---------------------------------------------------------------- search
-- Hybrid search: vector similarity and keywords, merged by reciprocal rank fusion. Keywords are
-- weighted by how rare they are in the books searched (as in BM25), because Postgres' own ranking
-- counts "effects" as much as "Gajakesari".
-- Only published books, and only their active version, are ever searched.
create function public.book_search(p_embedding text, p_embedding_model text, p_keywords text, p_book uuid default null, p_limit integer default 10)
returns table (id bigint, book_id uuid, slug text, title text, author text, chapter text, page_start integer, page_end integer,
               label_start text, label_end text, pages jsonb, content text, similarity real, keyword_rank real, score real)
-- The planner ignores the cost of unpacking each passage's word list, and would read them all.
language sql stable security definer set search_path = extensions, pg_temp set enable_seqscan = off
as $$
  with query as (
    select nullif(p_embedding, '')::halfvec(1024) as embedding
  ), scope as not materialized (
    -- Vectors of another model cannot be compared; such a book is found by its words only.
    select c.id, case when i.embedding_model = p_embedding_model then c.embedding end as embedding, c.search
    from public.book_chunks c
    join public.books b on b.active_ingestion_id = c.ingestion_id and b.status = 'published'
    join public.book_ingestions i on i.id = c.ingestion_id
    where p_book is null or b.id = p_book
  ), by_meaning as (
    select s.id, 1 - (s.embedding <=> q.embedding) as similarity, row_number() over (order by s.embedding <=> q.embedding, s.id) as place
    from scope s, query q where q.embedding is not null and s.embedding is not null
    order by place limit 40
  ), words as materialized (
    select quote_literal(lexeme)::tsquery as word from unnest(to_tsvector('pg_catalog.english', left(coalesce(p_keywords, ''), 2000)))
  ), matches as materialized (
    -- The word index alone answers this; "offset 0" keeps it one index lookup per word.
    select f.id, w.word, count(*) over (partition by w.word::text) as found_in
    from words w cross join lateral (select c.id, c.ingestion_id from public.book_chunks c where c.search @@ w.word offset 0) f
    join public.books b on b.active_ingestion_id = f.ingestion_id and b.status = 'published'
    where p_book is null or b.id = p_book
  ), weighted as (
    select m.id, m.word, ln(1 + t.total::float8 / m.found_in) as rarity
    from matches m cross join (
      select sum(b.chunk_count) as total from public.books b where b.status = 'published' and (p_book is null or b.id = p_book)
    ) t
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

-- ---------------------------------------------------------------- ingestion queue
-- Hand one job to a worker. A job whose worker died becomes available again when its lease ends.
create function public.book_ingestion_claim(p_worker text, p_lease_seconds integer default 300)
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
    where i.status = 'queued' or (i.status = 'running' and i.locked_until < now())
    order by i.created_at limit 1 for update skip locked;
  if v_job is null then
    return;
  end if;
  return query
  update public.book_ingestions set status = 'running', worker = p_worker, attempts = attempts + 1,
    locked_until = now() + make_interval(secs => p_lease_seconds), error = null
  where id = v_job returning *;
end;
$$;

-- The search vector covers the book's headings and a spelling-normalised copy of the text.
create function public.book_chunks_add(p_ingestion uuid, p_chunks jsonb)
returns integer
language sql security definer set search_path = extensions, pg_temp
as $$
  with added as (
    insert into public.book_chunks (book_id, ingestion_id, ordinal, chapter, page_start, page_end, label_start, label_end, pages, content, search, embedding)
    select i.book_id, i.id, c.ordinal, c.chapter, c.page_start, c.page_end, c.label_start, c.label_end, coalesce(c.pages, '[]'::jsonb), c.content,
           setweight(to_tsvector('pg_catalog.english', coalesce(c.search_chapter, '')), 'A') || to_tsvector('pg_catalog.english', c.search), c.embedding::halfvec(1024)
    from public.book_ingestions i,
         jsonb_to_recordset(p_chunks) as c(ordinal integer, chapter text, page_start integer, page_end integer, label_start text, label_end text,
                                           pages jsonb, content text, search text, search_chapter text, embedding text)
    where i.id = p_ingestion and i.status = 'running'
    on conflict (ingestion_id, ordinal) do nothing
    returning 1)
  select count(*)::integer from added;
$$;

-- Switch a book to a finished ingestion in one step and drop the text of older versions.
create function public.book_ingestion_activate(p_ingestion uuid, p_stats jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_book uuid;
  v_chunks integer;
begin
  select count(*) into v_chunks from public.book_chunks where ingestion_id = p_ingestion;
  if v_chunks = 0 then
    raise exception 'No text was found in this file' using errcode = '22023';
  end if;
  update public.book_ingestions set status = 'done', locked_until = null, error = null, stats = p_stats
    where id = p_ingestion and status = 'running' returning book_id into v_book;
  if v_book is null then
    raise exception 'This job is not running' using errcode = '55000';
  end if;
  update public.books set active_ingestion_id = p_ingestion, chunk_count = v_chunks,
    page_count = (select count(*) from public.book_pages where ingestion_id = p_ingestion) where id = v_book;
  delete from public.book_chunks where book_id = v_book and ingestion_id <> p_ingestion;
  delete from public.book_pages p using public.book_ingestions i
    where p.ingestion_id = i.id and i.book_id = v_book and i.id <> p_ingestion;
end;
$$;

-- ---------------------------------------------------------------- chat
-- Count one question against the limits, all or nothing. Returns null when allowed, otherwise
-- which limit was hit and when it resets.
create function public.book_chat_take(p_user uuid, p_per_minute integer, p_per_day integer, p_site_per_day integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_minute timestamptz := date_trunc('minute', now());
  v_day timestamptz := date_trunc('day', now());
  v_limit record;
  v_count integer;
begin
  -- One question at a time for the whole site: cheap, and makes check-then-count safe.
  perform pg_advisory_xact_lock(hashtext('book_chat_take'));
  for v_limit in
    select * from (values ('minute', p_user || ':m', v_minute, p_per_minute, v_minute + interval '1 minute'),
                          ('day', p_user || ':d', v_day, p_per_day, v_day + interval '1 day'),
                          ('site', 'site', v_day, p_site_per_day, v_day + interval '1 day')) as l(scope, bucket, start, allowed, resets)
  loop
    select u.count into v_count from public.book_chat_usage u where u.bucket = v_limit.bucket and u.window_start = v_limit.start;
    if coalesce(v_count, 0) >= v_limit.allowed then
      return jsonb_build_object('scope', v_limit.scope, 'retryAfter', ceil(extract(epoch from v_limit.resets - now()))::integer);
    end if;
  end loop;
  insert into public.book_chat_usage (bucket, window_start, count)
  values (p_user || ':m', v_minute, 1), (p_user || ':d', v_day, 1), ('site', v_day, 1)
  on conflict (bucket, window_start) do update set count = public.book_chat_usage.count + 1;
  delete from public.book_chat_usage where window_start < now() - interval '2 days';
  return null;
end;
$$;

-- Save a question and its answer. `p_user` comes from the verified session; a conversation that
-- belongs to someone else is refused. Each person keeps their 50 most recent conversations.
create function public.book_chat_save(p_user uuid, p_conversation uuid, p_book uuid, p_question text, p_answer text, p_details jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := p_conversation;
begin
  if v_id is null then
    insert into public.book_conversations (user_id, book_id) values (p_user, p_book) returning id into v_id;
    delete from public.book_conversations where user_id = p_user and id in (
      select c.id from public.book_conversations c where c.user_id = p_user order by c.updated_at desc, c.id offset 50);
  else
    update public.book_conversations set updated_at = now() where id = v_id and user_id = p_user;
    if not found then
      raise exception 'Conversation not found' using errcode = 'P0002';
    end if;
  end if;
  insert into public.book_messages (conversation_id, user_id, role, content, details)
  values (v_id, p_user, 'user', p_question, '{}'::jsonb), (v_id, p_user, 'assistant', p_answer, p_details);
  return v_id;
end;
$$;

-- All tokens a model has used so far, for BOOK_AI_TOKEN_BUDGET.
create function public.book_ai_tokens(p_provider text, p_model text)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(input_tokens::bigint + output_tokens), 0)::bigint from public.book_ai_usage where provider = p_provider and model = p_model;
$$;

revoke all on function public.book_search(text, text, text, uuid, integer), public.book_ingestion_claim(text, integer),
  public.book_chunks_add(uuid, jsonb), public.book_ingestion_activate(uuid, jsonb),
  public.book_chat_take(uuid, integer, integer, integer), public.book_chat_save(uuid, uuid, uuid, text, text, jsonb), public.book_ai_tokens(text, text)
  from public, anon, authenticated;
grant execute on function public.book_search(text, text, text, uuid, integer), public.book_ingestion_claim(text, integer),
  public.book_chunks_add(uuid, jsonb), public.book_ingestion_activate(uuid, jsonb),
  public.book_chat_take(uuid, integer, integer, integer), public.book_chat_save(uuid, uuid, uuid, text, text, jsonb), public.book_ai_tokens(text, text)
  to service_role;

-- ---------------------------------------------------------------- original files (private bucket, server access only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-files', 'book-files', false, 52428800,
        array['application/pdf', 'application/epub+zip', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

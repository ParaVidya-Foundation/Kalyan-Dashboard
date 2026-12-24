-- =====================================================================================
-- Scripture AI: texts, translations and commentaries addressed verse by verse.
-- See docs/scripture-ai.md. Needs 20270106100000_book_library_sync.sql.
--
-- Shares with Book AI Chat: conversations, messages, rate limits, answer cache, usage figures, and the
-- permission books.manage with two-step sign-in (book_manager()).
--
-- Security model: texts are readable by the server's secret key only. The app shows them by verse.
-- `visibility = 'staff'` is the default: an edition becomes public only when the right to use it is clear.
--
-- To undo: drop the functions and tables below, restore book_chat_save from 20261214100000, then drop
-- book_conversations.library and book_messages.saved_at.
-- =====================================================================================

create table public.scripture_sources (
  key          text primary key check (key ~ '^[a-z0-9-]{2,60}$'),
  name         text not null check (char_length(name) between 1 and 200),
  url          text not null check (url ~ '^https://'),
  licence      text not null check (char_length(licence) between 2 and 200),
  licence_url  text check (licence_url ~ '^https://'),
  credit       text not null default '' check (char_length(credit) <= 500),
  -- store: its text may be kept and shown. link: only refer to it. rejected: not used, and why.
  use          text not null check (use in ('store', 'link', 'rejected')),
  note         text not null default '' check (char_length(note) <= 1000),
  checked_on   date not null
);

create table public.scripture_works (
  slug        text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title       text not null check (char_length(title) between 1 and 200),
  title_sa    text,
  collection  text not null check (collection in ('veda', 'upanishad', 'itihasa', 'purana', 'vedanta', 'darshana', 'dharma', 'agama', 'stotra')),
  sort        integer not null default 0,
  -- What is missing, for the public catalogue. Never empty for a work without text.
  gap         text not null default '' check (char_length(gap) <= 500),
  -- Verses per chapter of the main numbering, to tell a missing verse from one that does not exist.
  chapters    jsonb not null default '[]'::jsonb check (jsonb_typeof(chapters) = 'array')
);

create table public.scripture_editions (
  key              text primary key check (key ~ '^[a-z0-9-]{3,100}$'),
  work             text not null references public.scripture_works (slug) on update cascade,
  source           text not null references public.scripture_sources (key) on update cascade,
  kind             text not null check (kind in ('text', 'translation', 'commentary')),
  language         text not null check (language in ('sa', 'en', 'hi')),
  title            text not null check (char_length(title) between 1 and 300),
  -- Recorded by a person, never worked out by a model.
  school           text check (school in ('advaita', 'vishishtadvaita', 'dvaita', 'shuddhadvaita', 'kashmir-shaiva', 'shakta')),
  author           text,
  translator       text,
  year             text,
  rights           text not null check (char_length(rights) between 3 and 500),
  numbering        text not null default '' check (char_length(numbering) <= 300),
  visibility       text not null default 'staff' check (visibility in ('staff', 'public')),
  -- What is loaded: fingerprint of the source files, when, and what the importer noticed.
  version          text,
  imported_at      timestamptz,
  passage_count    integer not null default 0,
  embedding_model  text,
  error            text check (char_length(error) <= 1000),
  warnings         jsonb not null default '[]'::jsonb check (jsonb_typeof(warnings) = 'array'),
  updated_at       timestamptz not null default now()
);
create index scripture_editions_work_idx on public.scripture_editions (work);
create index scripture_editions_source_idx on public.scripture_editions (source);
create trigger scripture_editions_touch_updated_at before update on public.scripture_editions
  for each row execute function private.touch_updated_at();

create table public.scripture_passages (
  id          bigint generated always as identity primary key,
  edition     text not null references public.scripture_editions (key) on update cascade on delete cascade,
  ordinal     integer not null,
  chapter     integer not null,
  address     text not null check (char_length(address) <= 60),     -- the edition's own numbering
  part        smallint not null default 0,                            -- a long comment is cut into parts
  verses      text[] not null check (cardinality(verses) between 1 and 200), -- in the work's main numbering
  page        text,                                                   -- printed page
  content     text not null check (char_length(content) between 1 and 8000),
  roman       text,
  sounds      text,                                                   -- verses only: to find a typed verse
  search      tsvector not null,
  embedding   extensions.halfvec(1024),
  run         uuid not null,
  unique (edition, address, part)
);
create index scripture_passages_verses_idx on public.scripture_passages using gin (verses);
create index scripture_passages_search_idx on public.scripture_passages using gin (search);
create index scripture_passages_chapter_idx on public.scripture_passages (edition, chapter, ordinal);
create index scripture_passages_waiting_idx on public.scripture_passages (edition) where embedding is null;
alter table public.scripture_passages alter column embedding set storage plain;

create table public.scripture_links (
  work      text not null references public.scripture_works (slug) on update cascade on delete cascade,
  verse     text not null,
  to_work   text not null references public.scripture_works (slug) on update cascade on delete cascade,
  to_verse  text not null,
  basis     text not null check (char_length(basis) between 3 and 300),
  source    text not null references public.scripture_sources (key) on update cascade,
  primary key (work, verse, to_work, to_verse)
);
create index scripture_links_to_idx on public.scripture_links (to_work, to_verse);
create index scripture_links_source_idx on public.scripture_links (source);

revoke all on public.scripture_sources, public.scripture_works, public.scripture_editions, public.scripture_passages, public.scripture_links from public, anon, authenticated;
grant select, insert, update, delete on public.scripture_sources, public.scripture_works, public.scripture_editions, public.scripture_passages, public.scripture_links to service_role;
alter table public.scripture_sources  enable row level security;
alter table public.scripture_works    enable row level security;
alter table public.scripture_editions enable row level security;
alter table public.scripture_passages enable row level security;
alter table public.scripture_links    enable row level security;

-- /scripture is a page, so nobody can take it as a username.
do $$
declare def text := pg_get_functiondef('private.username_reserved(text)'::regprocedure);
begin
  if position('''scripture''' in def) = 0 then
    def := replace(def, '''welcome'',', '''welcome'', ''scripture'',');
    if position('''scripture''' in def) = 0 then raise exception 'username_reserved has changed: add the page by hand'; end if;
    execute def;
  end if;
end $$;

-- ---------------------------------------------------------------- import
-- Add or replace some passages of an edition. A passage whose words did not change keeps its vector, so
-- loading a text again costs nothing.
create function public.scripture_passages_put(p_edition text, p_run uuid, p_rows jsonb) returns integer
language sql security definer set search_path = extensions, pg_temp as $$
  with put as (
    insert into public.scripture_passages as old (edition, ordinal, chapter, address, part, verses, page, content, roman, sounds, search, run)
    select p_edition, r.ordinal, r.chapter, r.address, r.part, array(select jsonb_array_elements_text(r.verses)), r.page, r.content, r.roman, r.sounds, to_tsvector('pg_catalog.english', r.search), p_run
    from jsonb_to_recordset(p_rows) as r(ordinal integer, chapter integer, address text, part smallint, verses jsonb, page text, content text, roman text, sounds text, search text)
    on conflict (edition, address, part) do update set ordinal = excluded.ordinal, chapter = excluded.chapter, verses = excluded.verses, page = excluded.page, roman = excluded.roman,
      sounds = excluded.sounds, search = excluded.search, run = excluded.run, content = excluded.content, embedding = case when old.content = excluded.content then old.embedding end
    returning 1)
  select count(*)::integer from put;
$$;

-- All passages are here: remove those the source no longer has. A source that suddenly lost much of its
-- text is refused, because it is more likely broken than shorter.
create function public.scripture_edition_finish(p_edition text, p_run uuid, p_version text, p_warnings jsonb, p_force boolean default false) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_new integer;
  v_old integer;
begin
  select count(*) filter (where run = p_run), count(*) filter (where run <> p_run) into v_new, v_old from public.scripture_passages where edition = p_edition;
  if v_new = 0 or (v_old > v_new / 10 and not p_force) then
    raise exception 'The source has % passages and lacks % that were there before', v_new, v_old using errcode = '22023';
  end if;
  delete from public.scripture_passages where edition = p_edition and run <> p_run;
  update public.scripture_editions set passage_count = v_new, version = p_version, warnings = p_warnings, imported_at = now(), error = null where key = p_edition;
  return v_new;
end;
$$;

-- Vectors of another model cannot be compared with new ones, so they are dropped first.
create function public.scripture_vectors_start(p_edition text, p_model text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.scripture_passages p set embedding = null from public.scripture_editions e
    where e.key = p_edition and p.edition = e.key and p.embedding is not null and e.embedding_model is distinct from p_model;
  update public.scripture_editions set embedding_model = p_model where key = p_edition and embedding_model is distinct from p_model;
end;
$$;
create function public.scripture_vectors_put(p_rows jsonb) returns integer
language sql security definer set search_path = extensions, pg_temp as $$
  with put as (
    update public.scripture_passages p set embedding = r.embedding::halfvec(1024)
    from jsonb_to_recordset(p_rows) as r(id bigint, embedding text) where p.id = r.id returning 1)
  select count(*)::integer from put;
$$;

-- ---------------------------------------------------------------- search
create type public.scripture_hit as (
  id bigint, edition text, work text, kind text, language text, school text, chapter integer, address text, part smallint, verses text[], page text, content text, roman text,
  similarity real, keyword_rank real, score real);

-- Meaning and words, merged by reciprocal rank fusion, as in book_search. Rare words count more.
create function public.scripture_search(p_embedding text, p_embedding_model text, p_keywords text, p_works text[] default null, p_schools text[] default null,
                                        p_languages text[] default null, p_staff boolean default false, p_limit integer default 24)
returns setof public.scripture_hit
language sql stable security definer set search_path = extensions, pg_temp set enable_seqscan = off as $$
  with query as (
    select nullif(p_embedding, '')::halfvec(1024) as embedding
  ), library as materialized (
    select e.* from public.scripture_editions e
    where e.imported_at is not null and (p_staff or e.visibility = 'public')
      and (coalesce(cardinality(p_works), 0) = 0 or e.work = any (p_works))
      -- A school narrows the commentaries; the verses and their translations belong to all of them.
      and (coalesce(cardinality(p_schools), 0) = 0 or e.kind <> 'commentary' or e.school = any (p_schools))
      and (coalesce(cardinality(p_languages), 0) = 0 or e.language = any (p_languages))
  ), by_meaning as (
    select p.id, row_number() over (order by p.embedding <=> q.embedding, p.id) as place
    from query q cross join library e join public.scripture_passages p on p.edition = e.key
    where q.embedding is not null and p.embedding is not null and e.embedding_model = p_embedding_model
    order by place limit 40
  ), words as materialized (
    select quote_literal(lexeme)::tsquery as word from unnest(to_tsvector('pg_catalog.english', left(coalesce(p_keywords, ''), 2000)))
  ), matches as materialized (
    select f.id, w.word, count(*) over (partition by w.word::text) as found_in
    from words w cross join lateral (select p.id, p.edition from public.scripture_passages p where p.search @@ w.word offset 0) f
    join library e on e.key = f.edition
  ), weighted as (
    select m.id, m.word, ln(1 + t.total::float8 / m.found_in) as rarity from matches m cross join (select sum(passage_count) as total from library) t
  ), candidates as (
    select w.id from weighted w group by w.id order by sum(w.rarity) desc, w.id limit 400
  ), by_words as (
    select w.id, sum(w.rarity * (1 + 3 * ts_rank(p.search, w.word, 1))) as rank,
           row_number() over (order by sum(w.rarity * (1 + 3 * ts_rank(p.search, w.word, 1))) desc, w.id) as place
    from candidates join weighted w using (id) join public.scripture_passages p on p.id = w.id
    group by w.id order by place limit 40
  ), merged as (
    select coalesce(m.id, w.id) as id, w.rank, coalesce(1.0 / (60 + m.place), 0) + coalesce(1.0 / (60 + w.place), 0) as score
    from by_meaning m full join by_words w on w.id = m.id
  )
  select p.id, e.key, e.work, e.kind, e.language, e.school, p.chapter, p.address, p.part, p.verses, p.page, p.content, p.roman,
         case when e.embedding_model = p_embedding_model then (1 - (p.embedding <=> q.embedding))::real end, coalesce(r.rank, 0)::real, r.score::real
  from merged r join public.scripture_passages p on p.id = r.id join library e on e.key = p.edition cross join query q
  order by r.score desc, p.id limit least(greatest(p_limit, 1), 60);
$$;

-- Everything the library has on some verses of one work.
create function public.scripture_at(p_work text, p_verses text[], p_staff boolean default false) returns setof public.scripture_hit
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, e.key, e.work, e.kind, e.language, e.school, p.chapter, p.address, p.part, p.verses, p.page, p.content, p.roman, null::real, 0::real, 0::real
  from scripture_passages p join scripture_editions e on e.key = p.edition
  where p.verses && p_verses and e.work = p_work and e.imported_at is not null and (p_staff or e.visibility = 'public')
  order by p.chapter, p.ordinal, e.key, p.part limit 400;
$$;

-- One chapter of a work: verses and translations for reading, without the commentaries.
create function public.scripture_chapter(p_work text, p_chapter integer, p_staff boolean default false) returns setof public.scripture_hit
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, e.key, e.work, e.kind, e.language, e.school, p.chapter, p.address, p.part, p.verses, p.page, p.content, p.roman, null::real, 0::real, 0::real
  from scripture_editions e join scripture_passages p on p.edition = e.key
  where e.work = p_work and p.chapter = p_chapter and e.kind <> 'commentary' and e.imported_at is not null and (p_staff or e.visibility = 'public')
  order by p.ordinal, e.kind, e.key, p.part limit 2000;
$$;

-- Which verse is this? p_pieces are overlapping pieces of what somebody typed, by sound.
create function public.scripture_find(p_pieces text[], p_works text[] default null, p_staff boolean default false)
returns table (work text, verses text[], address text, found real)
language sql stable security definer set search_path = public, pg_temp as $$
  select h.work, h.verses, h.address, h.found from (
    select e.work, p.verses, p.address, p.ordinal, (select count(*) from unnest(p_pieces) piece where strpos(p.sounds, piece) > 0)::real / cardinality(p_pieces) as found
    from scripture_editions e join scripture_passages p on p.edition = e.key
    where cardinality(p_pieces) between 1 and 80 and e.kind = 'text' and p.sounds is not null and e.imported_at is not null and (p_staff or e.visibility = 'public')
      and (coalesce(cardinality(p_works), 0) = 0 or e.work = any (p_works))) h
  where h.found >= 0.5 order by h.found desc, h.work, h.ordinal limit 5;
$$;

-- Figures per edition for the catalogue.
create function public.scripture_stats() returns table (edition text, passages integer, verses integer, vectors integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.key, count(p.id)::integer, (select count(distinct v)::integer from scripture_passages q, unnest(q.verses) v where q.edition = e.key), count(p.embedding)::integer
  from scripture_editions e left join scripture_passages p on p.edition = e.key group by e.key;
$$;

-- ---------------------------------------------------------------- conversations, shared with Book AI Chat
alter table public.book_conversations add column library text not null default 'books' check (library in ('books', 'scripture'));
alter table public.book_messages add column saved_at timestamptz;
create index book_messages_saved_idx on public.book_messages (user_id, saved_at desc) where saved_at is not null;

drop function public.book_chat_save(uuid, uuid, uuid, text, text, jsonb);
-- As before; also for scriptures. The 50 most recent are kept per library, and any with a saved answer.
create function public.book_chat_save(p_user uuid, p_conversation uuid, p_book uuid, p_question text, p_answer text, p_details jsonb, p_library text default 'books')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_conversation;
begin
  if v_id is null then
    insert into public.book_conversations (user_id, book_id, library) values (p_user, p_book, p_library) returning id into v_id;
    delete from public.book_conversations where user_id = p_user and id in (
      select c.id from public.book_conversations c where c.user_id = p_user and c.library = p_library
        and not exists (select 1 from public.book_messages m where m.conversation_id = c.id and m.saved_at is not null)
      order by c.updated_at desc, c.id offset 50);
  else
    update public.book_conversations set updated_at = now() where id = v_id and user_id = p_user and library = p_library;
    if not found then
      raise exception 'Conversation not found' using errcode = 'P0002';
    end if;
  end if;
  insert into public.book_messages (conversation_id, user_id, role, content, details)
  values (v_id, p_user, 'user', p_question, '{}'::jsonb), (v_id, p_user, 'assistant', p_answer, p_details);
  return v_id;
end;
$$;

-- Keep an answer, or stop keeping it. Only one's own; up to 200.
create function public.book_answer_keep(p_message bigint, p_keep boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_keep and (select count(*) from public.book_messages where user_id = (select auth.uid()) and saved_at is not null) >= 200 then
    raise exception 'Too many saved answers' using errcode = '54000';
  end if;
  update public.book_messages set saved_at = case when p_keep then now() end where id = p_message and user_id = (select auth.uid()) and role = 'assistant';
  return found;
end;
$$;

revoke all on function public.scripture_passages_put(text, uuid, jsonb), public.scripture_edition_finish(text, uuid, text, jsonb, boolean), public.scripture_vectors_start(text, text), public.scripture_vectors_put(jsonb),
  public.scripture_search(text, text, text, text[], text[], text[], boolean, integer), public.scripture_at(text, text[], boolean), public.scripture_chapter(text, integer, boolean), public.scripture_find(text[], text[], boolean),
  public.scripture_stats(), public.book_chat_save(uuid, uuid, uuid, text, text, jsonb, text), public.book_answer_keep(bigint, boolean) from public, anon, authenticated;
grant execute on function public.scripture_passages_put(text, uuid, jsonb), public.scripture_edition_finish(text, uuid, text, jsonb, boolean), public.scripture_vectors_start(text, text), public.scripture_vectors_put(jsonb),
  public.scripture_search(text, text, text, text[], text[], text[], boolean, integer), public.scripture_at(text, text[], boolean), public.scripture_chapter(text, integer, boolean), public.scripture_find(text[], text[], boolean),
  public.scripture_stats(), public.book_chat_save(uuid, uuid, uuid, text, text, jsonb, text) to service_role;
grant execute on function public.book_answer_keep(bigint, boolean) to authenticated;

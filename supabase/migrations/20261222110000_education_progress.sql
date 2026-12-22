-- =====================================================================================
-- KALYAN: learning progress (docs/education-progress.md).
--
--   * education_lessons: material a person marked as read.
--   * education_attempts: results of the stage tests. The server grades them; people can't write them.
-- Both are private: a person reads their own through education_progress(), and nobody else can.
-- The stages, lessons and pass marks are in lib/education/course.ts.
-- Runs after 20261222100000_usernames.sql. Only adds.
-- =====================================================================================

create table public.education_lessons (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  stage    text not null check (stage ~ '^[a-z0-9-]{1,60}$'),
  lesson   text not null check (lesson ~ '^[a-z0-9-]{1,80}$'),
  read_at  timestamptz not null default now(),
  primary key (user_id, stage, lesson)
);
create table public.education_attempts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  stage       text not null check (stage ~ '^[a-z0-9-]{1,60}$'),
  score       smallint not null check (score >= 0),
  max_score   smallint not null check (max_score between 1 and 200),
  pass_score  smallint not null,
  answers     jsonb not null check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) <= 200),
  taken_at    timestamptz not null default now(),
  check (score <= max_score and pass_score between 1 and max_score)
);
create index education_attempts_user_idx on public.education_attempts (user_id, taken_at desc);
revoke all on public.education_lessons, public.education_attempts from public, anon, authenticated, service_role;
alter table public.education_lessons enable row level security;
alter table public.education_attempts enable row level security;

create function public.education_lesson_set(p_stage text, p_lesson text, p_read boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member();
begin
  perform private.research_throttle('education-lesson', 300, 3600);
  if not p_read then delete from education_lessons where user_id = me and stage = p_stage and lesson = p_lesson; return; end if;
  if (select count(*) from education_lessons where user_id = me) >= 500 then perform private.research_refuse('That is more material than the course has.'); end if;
  insert into education_lessons (user_id, stage, lesson) values (me, p_stage, p_lesson) on conflict do nothing;
end $$;

-- Only the server calls this, after grading the answers itself and finding out who is asking.
create function public.education_attempt_add(p_user uuid, p_stage text, p_score integer, p_max integer, p_pass integer, p_answers jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare made uuid;
begin
  if not exists (select 1 from profiles where id = p_user and status = 'active') then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  if not private.research_count('education-attempt:' || p_user, 40, 3600) then raise exception 'You have done this many times in a short while. Please try again later.' using errcode = '54000'; end if;
  insert into education_attempts (user_id, stage, score, max_score, pass_score, answers) values (p_user, p_stage, p_score, p_max, p_pass, p_answers) returning id into made;
  return made;
end $$;

-- Your own progress. Days are in your own timezone.
create function public.education_progress() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := private.research_member(); zone text;
begin
  select coalesce((select name from pg_catalog.pg_timezone_names where name = p.timezone), 'UTC') into zone from profiles p where p.id = me;
  return jsonb_build_object('today', (now() at time zone zone)::date,
    'lessons', (select coalesce(jsonb_agg(jsonb_build_object('stage', stage, 'lesson', lesson)), '[]'::jsonb) from education_lessons where user_id = me),
    'attempts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'stage', stage, 'score', score, 'max', max_score, 'pass', pass_score, 'at', taken_at) order by taken_at desc), '[]'::jsonb) from education_attempts where user_id = me),
    'days', (select coalesce(jsonb_agg(d order by d desc), '[]'::jsonb) from (
        select (read_at at time zone zone)::date as d from education_lessons where user_id = me union select (taken_at at time zone zone)::date from education_attempts where user_id = me) x));
end $$;

revoke all on function public.education_lesson_set(text, text, boolean), public.education_attempt_add(uuid, text, integer, integer, integer, jsonb), public.education_progress() from public, anon, authenticated, service_role;
grant execute on function public.education_lesson_set(text, text, boolean), public.education_progress() to authenticated;
grant execute on function public.education_attempt_add(uuid, text, integer, integer, integer, jsonb) to service_role;

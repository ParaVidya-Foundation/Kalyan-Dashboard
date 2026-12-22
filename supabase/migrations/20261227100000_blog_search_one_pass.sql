-- Blog searches count their matches while they look for them, instead of looking twice (scripts/bench-blogs.ts).
-- Same answers as before; rights are kept, because the function is replaced and not made anew.
-- The question is put together from fixed parts, so each kind of list is planned on its own and can walk its own index. Values only go in as parameters.
create or replace function public.blog_list(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  q text := coalesce(private.research_text(p, 'q', 200), '');
  query tsquery := websearch_to_tsquery('pg_catalog.english', q) || websearch_to_tsquery('pg_catalog.simple', q);
  parts text := (select string_agg(quote_literal(w) || ':*', ' & ') from regexp_split_to_table(lower(regexp_replace(q, '[''\\:&|!()<>*"]', ' ', 'g')), '\s+') w where char_length(w) > 1);
  sort text := coalesce(p ->> 'sort', 'new'); size integer := least(greatest(coalesce((p ->> 'size')::integer, 12), 1), 48);
  skip integer := (least(greatest(coalesce((p ->> 'page')::integer, 1), 1), 500) - 1) * size; cats uuid[]; tag uuid; writer uuid;
  wanted text := 'true'; place text := 'x.published_at desc, x.blog_id'; extra text := ''; items jsonb; total bigint;
begin
  perform private.blog_settle();
  -- The beginning of a word is enough.
  if parts is not null then query := query || to_tsquery('pg_catalog.simple', parts); end if;
  if q <> '' then wanted := wanted || ' and x.search @@ $1'; end if;
  if p ->> 'category' is not null then
    cats := array(select c.id from blog_categories c left join blog_categories up on up.id = c.parent_id where p ->> 'category' in (c.slug, up.slug));
    wanted := wanted || ' and x.category_id = any ($2)';
  end if;
  if p ->> 'tag' is not null then
    select id into tag from blog_tags where slug = p ->> 'tag';
    wanted := wanted || ' and x.tag_ids @> array[$3]';
  end if;
  if p ->> 'author' is not null then
    select user_id into writer from researchers where slug = p ->> 'author' and (is_public or p ->> 'own' = user_id::text);
    wanted := wanted || ' and x.author_id = $4';
  end if;
  if p ->> 'featured' is not null then wanted := wanted || ' and x.featured'; end if;
  if sort = 'relevance' and q <> '' then place := 'ts_rank(x.search, $1) desc, ' || place; end if;
  if sort = 'popular' then
    wanted := wanted || ' and x.read_count > 0';
    extra := ' left join (select blog_id, count(*) as n from public.blog_reads where day > current_date - 30 group by blog_id) r on r.blog_id = x.blog_id';
    place := 'coalesce(r.n, 0) desc, x.read_count desc, ' || place;
  end if;
  -- A search has to look at every match for its order anyway, so it counts them on the way. Lists can stop after a page, and count apart.
  -- Only the few that are shown are read in full.
  execute 'select max(total), coalesce(jsonb_agg(private.blog_card(blog_id) order by n), ''[]''::jsonb) from (select *, row_number() over () as n from (select x.blog_id, '
    || case when q = '' then 'null::bigint' else 'count(*) over ()' end || ' as total from private.blog_public x' || extra || ' where ' || wanted || ' order by ' || place || ' limit $5 offset $6) f) g'
    into total, items using query, cats, tag, writer, size, skip;
  if total is null then execute 'select count(*) from private.blog_public x where ' || wanted into total using query, cats, tag, writer; end if;
  return jsonb_build_object('total', total, 'items', items);
end $$;

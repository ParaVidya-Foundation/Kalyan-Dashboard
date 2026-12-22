/**
 * How long the blog's database functions take with 5,000 made-up articles: `npx tsx scripts/bench-blogs.ts`.
 * Everything is in memory. The same questions are asked without and with the indexes, to show what they are worth.
 * With a file (`… scripts/bench-blogs.ts other.sql`) the same is measured once more after running it, to compare another version of a function.
 */
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { startLocalSupabase } from "../test/support/local-supabase"

const COUNT = 5_000
const TOPICS = "moon sun mars mercury jupiter venus saturn rahu ketu lagna house sign dasha yoga transit nakshatra pada aspect lord chart harbour lantern method source verse reader example rule table note".split(" ")

async function main() {
  const local = await startLocalSupabase()
  const { pg } = local
  const users = [await local.createUser("a@kalyan.test"), await local.createUser("b@kalyan.test")]
  const as = async (u: { id: string } | null, sql: string) => (await pg.query(`select set_config('request.jwt.claim.sub', '${u?.id ?? ""}', false), set_config('request.jwt.claims', '${u ? JSON.stringify({ sub: u.id, aal: "aal2" }) : ""}', false)`), pg.query<Record<string, never>>(sql))
  for (const [i, u] of users.entries()) await as(u, `select public.connect_join('Bench Author ${i}', 'author')`)
  await pg.exec("update researchers set is_public = true, audience = 'public'")
  const arr = `array[${TOPICS.map((t) => `'${t}'`).join(",")}]`
  await pg.exec("set session_replication_role = replica")
  await pg.exec(`
    insert into blogs (id, author_id, title, slug, content_json, status, version, word_count, reading_time, category_id, published_at, last_editor)
      select gen_random_uuid(), case when n % 2 = 0 then '${users[0].id}' else '${users[1].id}' end::uuid, 'Article ' || n || ' on the ' || (${arr})[1 + n % 30] || ' and ' || (${arr})[1 + n * 7 % 30], 'article-' || n,
        jsonb_build_object('type', 'doc', 'content', (select jsonb_agg(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', (select string_agg((${arr})[1 + (n * p * w + w) % 30] || case when w % 9 = 0 then (n * w)::text else '' end, ' ') from generate_series(1, 60) w))))) from generate_series(1, 12) p)),
        'published', 1, 720, 4, (select id from blog_categories order by position offset n % 18 limit 1), now() - n * interval '1 hour', case when n % 2 = 0 then '${users[0].id}' else '${users[1].id}' end::uuid from generate_series(1, ${COUNT}) n;
    insert into blog_publications (blog_id, author_id, version, title, subtitle, slug, content_json, excerpt, citations, cover_alt, category_id, tag_ids, assets, seo_title, seo_description, reading_time, word_count, search, published_at)
      select id, author_id, 1, title, '', slug, content_json, 'An example.', '[]', '', category_id, '{}', '{}', '', '', 4, 720, setweight(to_tsvector('pg_catalog.english', title), 'A') || setweight(to_tsvector('pg_catalog.english', private.blog_text(content_json)) || to_tsvector('pg_catalog.simple', private.blog_text(content_json)), 'C'), published_at from blogs;
    insert into blog_reads (blog_id, day, reader) select id, current_date - (n % 60)::integer, md5(n::text || r::text) from (select id, row_number() over () as n from blogs) b, generate_series(1, 6) r;
    update blogs set read_count = 6;`)
  await pg.exec("set session_replication_role = origin; analyze")
  const one = ((await pg.query("select id from blogs where slug = 'article-40'")).rows[0] as { id: string }).id
  const list = (p: object) => () => as(null, `select public.blog_list('${JSON.stringify(p)}'::jsonb)`)
  const doc = JSON.stringify({ type: "doc", content: Array.from({ length: 30 }, () => ({ type: "paragraph", content: [{ type: "text", text: "harbour lantern method ".repeat(15).trim() }] })) })
  let version = 0
  const draft = randomUUID()
  const work: Record<string, () => Promise<unknown>> = {
    "latest 12": list({}), "page 100": list({ page: 100 }), "one category": list({ category: "nakshatras" }), "most read": list({ sort: "popular" }), "search, rare word": list({ q: "harbour 4410", sort: "relevance" }), "search, common word": list({ q: "moon", sort: "relevance" }),
    "categories and tags": () => as(null, "select public.blog_facets()"), "one article": () => as(null, "select public.blog_article('article-40')"), "my articles": () => as(users[0], `select public.blog_mine('{"show":"all"}')`), "open the editor": () => as(users[0], `select public.blog_editor('${one}')`),
    "autosave, 1,350 words": async () => {
      const r = await as(users[0], `select public.blog_save(${version ? `'${draftId}'` : "null"}, ${version}, '{"title":"Bench ${draft.slice(0, 8)}","content":${doc}}'::jsonb, '${randomUUID()}') as s`)
      const s = (r.rows[0] as unknown as { s: { id: string; version: number } }).s
      ;[draftId, version] = [s.id, s.version]
    },
  }
  let draftId = ""
  const measure = async () => {
    const out: Record<string, number> = {}
    for (const [name, f] of Object.entries(work)) {
      await f()
      const times: number[] = []
      for (let i = 0; i < 9; i++) {
        const t = performance.now()
        await f()
        times.push(performance.now() - t)
      }
      out[name] = Math.round(times.sort((a, b) => a - b)[4] * 10) / 10
    }
    return out
  }
  const withIndexes = await measure()
  let other: Record<string, number> | null = null
  if (process.argv[2]) {
    const mine = (await pg.query<{ d: string }>("select pg_get_functiondef('public.blog_list'::regproc) as d")).rows[0].d
    await pg.exec(readFileSync(process.argv[2], "utf8"))
    other = await measure()
    await pg.exec(mine)
  }
  for (const { indexname } of (await pg.query<{ indexname: string }>("select indexname from pg_indexes i where schemaname = 'public' and tablename like 'blog%' and not exists (select 1 from pg_constraint c where c.conname = i.indexname) and indexdef not like '%UNIQUE%'")).rows) await pg.exec(`drop index public."${indexname}"`)
  const without = await measure()
  console.table(Object.fromEntries(Object.keys(work).map((k) => [k, { "without indexes, ms": without[k], "with, ms": withIndexes[k], ...(other && { "other version, ms": other[k] }) }])))
  await local.close()
}
main().catch((e) => (console.error(String(e.message).slice(0, 400)), process.exit(1)))

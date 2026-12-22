import { readFileSync } from "node:fs"
import { expect, it, vi } from "vitest"
import { startLocalSupabase } from "@/test/support/local-supabase"

vi.setConfig({ testTimeout: 120_000 })

it("the blog can be taken out without a trace and put in again", async () => {
  const local = await startLocalSupabase()
  const left = async () =>
    (await local.pg.query<{ n: string }>(`select relname as n from pg_class c join pg_namespace s on s.oid = c.relnamespace where c.relkind in ('r', 'v') and s.nspname in ('public', 'private') and relname like 'blog%'
      union all select proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname in ('public', 'private') and proname like 'blog\\_%'
      union all select permission from role_permissions where permission like 'blog%' union all select id from storage.buckets where id = 'blogs'`)).rows.map((r) => r.n)
  const others = async () => (await local.pg.query("select relname from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname in ('public', 'private') and relname not like 'blog%' order by 1")).rows
  const [before, rest] = [(await left()).length, await others()]
  expect(before).toBeGreaterThan(50)
  await local.pg.exec(readFileSync("docs/blog-rollback.sql", "utf8"))
  expect(await left()).toEqual([])
  expect(await others()).toEqual(rest)
  for (const name of ["20261223100000_blog_tables", "20261223100100_blog_functions", "20261227100000_blog_search_one_pass"]) await local.pg.exec(readFileSync(`supabase/migrations/${name}.sql`, "utf8"))
  // Only the blog's own indexes: the library's are still there.
  const indexes = readFileSync("supabase/migrations/20261226100000_staff_link_indexes.sql", "utf8").split(/\r?\n/).filter((line) => line.startsWith("create index blog"))
  await local.pg.exec(indexes.join("\n"))
  expect((await left()).length).toBe(before)
  await local.close()
})

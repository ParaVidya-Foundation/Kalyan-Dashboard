import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { connectLab, type Lab, type User } from "@/test/support/connect"

/** AI Blogs: who may do what, asked of the real migrations and the real handlers. All people and texts are made up. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })
const jar = new Map<string, string>()
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void jar.set(name, value) }), headers: async () => new Headers() }))
const cleared: string[] = vi.hoisted(() => [])
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag: (tag: string) => cleared.push(tag) }))
const later: Promise<unknown>[] = []
vi.mock("next/server", async (real) => ({ ...(await real<object>()), after: (work: () => Promise<unknown>) => void later.push(Promise.resolve(work())) }))

type A = { id: string; version: number; slug: string; status: string }
let lab: Lab, one: User, two: User, admin: User, member: User, category: string
const words = Array.from({ length: 60 }, (_, i) => `beacon${i}`).join(" ")
const doc = (text = words, ...more: object[]) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }, ...more] })
const article = (title: string, over: object = {}) => ({ title, subtitle: "", content: doc(), excerpt: "", cover: null, coverAlt: "", category, tags: ["Vision"], seoTitle: "", seoDescription: "", references: [], slug: null, ...over })
const save = (who: User, id: string | null, version: number, body: object, over: object = {}, aal?: string) => lab.call(who, "ai_blog_save", { p_id: id, p_version: version, p: body, p_key: randomUUID(), ...over }, aal)
const make = async (title: string, over: object = {}, who = one) => (await save(who, null, 0, article(title, over))).data as A
const submit = (who: User, a: A, over: object = {}) => lab.call(who, "ai_blog_submit", { p_id: a.id, p_version: a.version, ...over })
const act = (who: User, a: { id: string }, action: string) => lab.call(who, "ai_blog_act", { p_id: a.id, p_action: action })
const listed = async () => ((await lab.good("server", "ai_blog_list")) as { slug: string }[]).map((x) => x.slug)
const read = (slug: string) => lab.good("server", "ai_blog_article", { p_slug: slug })
async function as(user: User | null) {
  jar.clear()
  if (!user) return
  const { createSupabaseServerClient } = await import("../../supabase")
  const { error } = await (await createSupabaseServerClient()).auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw error
}
let visitor = 0
const request = (init: RequestInit & { origin?: string } = {}) => new Request("http://localhost/x", { ...init, headers: { host: "localhost", "user-agent": "Mozilla/5.0 Test", "x-real-ip": `203.0.113.${++visitor}`, ...(init.method && { origin: init.origin ?? "http://localhost" }) } })

beforeAll(async () => {
  lab = await connectLab()
  for (const [name, value] of Object.entries(lab.local.env)) vi.stubEnv(name, value)
  await lab.noLimits()
  // Two named administrators without any role of the site, an administrator of the site who isn't named, and a member.
  one = await lab.local.createUser("one@kalyan.test", { name: "One Lister" })
  two = await lab.local.createUser("two@kalyan.test", { name: "Two Lister" })
  ;[admin, member] = [await lab.member("Ada Adler", {}, "super_admin"), await lab.member("Ben Writer")]
  await lab.sql("insert into ai_blog_admins (email) values ('one@kalyan.test'), ('two@kalyan.test')")
  category = (await lab.good(one, "ai_blog_choices")).categories.find((c: { slug: string }) => c.slug === "studio").id
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await lab?.close()
})

describe("who may", () => {
  it("no role touches a table; guests call nothing, members nothing of the server's", async () => {
    const tables = await lab.sql("select tablename as t, rowsecurity as s from pg_tables where schemaname = 'public' and (tablename like 'ai\\_blog\\_%' or tablename = 'ai_blogs')")
    expect(tables.length).toBe(9)
    expect(tables.every((t) => t.s)).toBe(true)
    for (const { t } of tables) for (const role of ["anon", "authenticated", "service_role"]) for (const right of ["select", "insert", "update", "delete"])
      expect([t, role, right, (await lab.sql(`select has_table_privilege('${role}', 'public.${t}', '${right}') as ok`))[0].ok]).toEqual([t, role, right, false])
    const fns = await lab.sql("select p.proname as name, n.nspname as area, p.prosecdef as definer, p.proconfig as config, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as member from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.proname like 'ai\\_blog\\_%'")
    expect(fns.filter((f) => f.anon || (f.area === "private" && f.member))).toEqual([])
    expect(fns.filter((f) => !String(f.config).includes("search_path"))).toEqual([])
    expect(fns.filter((f) => f.member).map((f) => f.name).sort()).toEqual(["act", "asset_may", "asset_private", "choices", "editor", "history", "me", "mine", "revision", "save", "submit"].map((n) => `ai_blog_${n}`))
  })

  it("only the named administrators; being an administrator of the site isn't enough", async () => {
    const a = await make("A draft nobody else may see")
    for (const who of [admin, member]) {
      expect(await lab.good(who, "ai_blog_me")).toMatchObject({ manage: false, needsMfa: false, profile: null, direct: false })
      const calls: [string, object][] = [["ai_blog_choices", {}], ["ai_blog_mine", { p: {} }], ["ai_blog_editor", { p_id: a.id }], ["ai_blog_history", { p_id: a.id }], ["ai_blog_revision", { p_id: a.id, p_no: 1 }], ["ai_blog_asset_may", { p_blog: a.id }],
        ["ai_blog_save", { p_id: a.id, p_version: a.version, p: article("Taken over"), p_key: randomUUID() }], ["ai_blog_save", { p_id: null, p_version: 0, p: article("A new one"), p_key: randomUUID() }], ["ai_blog_submit", { p_id: a.id, p_version: a.version }], ["ai_blog_act", { p_id: a.id, p_action: "delete" }]]
      for (const [fn, args] of calls) expect(await lab.refused(who, fn, args)).toBe("You don't have access to this.")
      // The same answer for an article that doesn't exist.
      expect(await lab.refused(who, "ai_blog_editor", { p_id: randomUUID() })).toBe("You don't have access to this.")
    }
    for (const fn of ["ai_blog_me", "ai_blog_list"]) expect((await lab.call("guest", fn)).code).toBe("42501")
    expect((await lab.call(member, "ai_blog_list")).code).toBe("42501")
    expect(await lab.good(one, "ai_blog_me")).toMatchObject({ manage: true, needsMfa: false, direct: true, profile: { name: "One Lister" } })
  })

  it("asks for the second step, and for a confirmed address", async () => {
    expect(await lab.good(one, "ai_blog_me", {}, "aal1")).toMatchObject({ manage: true, needsMfa: true, direct: false })
    expect(await lab.refused(one, "ai_blog_mine", { p: {} }, "42501", "aal1")).toBe("MFA_REQUIRED")
    expect((await save(one, null, 0, article("Without a second step"), {}, "aal1")).message).toBe("MFA_REQUIRED")
    await lab.sql(`update auth.users set email_confirmed_at = null where id = '${two.id}'`)
    await lab.refused(two, "ai_blog_mine", { p: {} })
    await lab.sql(`update auth.users set email_confirmed_at = now() where id = '${two.id}'`)
    await lab.sql(`update profiles set status = 'suspended' where id = '${two.id}'`)
    await lab.refused(two, "ai_blog_mine", { p: {} })
    await lab.sql(`update profiles set status = 'active' where id = '${two.id}'`)
    await lab.good(two, "ai_blog_mine", { p: {} })
  })
})

describe("an article's way", () => {
  it("draft, colleague, conflict, publish, change, take down, trash", async () => {
    let a = await make("How a beacon learned to see")
    expect(a.slug).toBe("how-a-beacon-learned-to-see")
    expect(await read(a.slug)).toBeNull()
    // The desk is shared: the second administrator goes on with it, and the first one's old version can't overwrite that.
    const old = a.version
    a = (await save(two, a.id, a.version, article("How a beacon learned to see", { excerpt: "Better words." }))).data
    expect((await save(one, a.id, old, article("Old words"))).code).toBe("BL001")
    expect((await submit(one, { ...a, version: old })).code).toBe("BL001")
    a = (await submit(one, a)).data
    expect(a.status).toBe("published")
    expect(await listed()).toEqual([a.slug])
    expect(await read(a.slug)).toMatchObject({ title: "How a beacon learned to see", excerpt: "Better words.", category: { slug: "studio" }, author: { name: "One Lister", slug: "one-lister" }, tags: [{ name: "Vision" }] })
    // Changes wait until they are published; an old address leads on.
    a = (await save(one, a.id, a.version, article("A beacon that sees", { slug: "beacon-that-sees" }))).data
    expect((await read("how-a-beacon-learned-to-see")).title).toBe("How a beacon learned to see")
    a = (await submit(one, a)).data
    expect(await read("how-a-beacon-learned-to-see")).toEqual({ moved: "beacon-that-sees" })
    const history = await lab.good(two, "ai_blog_history", { p_id: a.id })
    expect(history.filter((h: { kind: string }) => h.kind === "published").length).toBe(2)
    expect((await lab.good(two, "ai_blog_revision", { p_id: a.id, p_no: history.at(-1).no })).title).toBe("How a beacon learned to see")
    expect((await act(two, a, "unpublish")).data.status).toBe("unpublished")
    expect([await listed(), await read(a.slug)]).toEqual([[], null])
    await act(one, a, "delete")
    expect((await lab.good(one, "ai_blog_mine", { p: { show: "trash" } })).items.map((x: A) => x.id)).toContain(a.id)
    expect((await save(one, a.id, a.version, article("In the trash"))).code).toBe("P0001")
    await act(one, a, "purge")
    expect((await lab.call(one, "ai_blog_editor", { p_id: a.id })).code).toBe("P0001")
    const log = await lab.sql(`select action from ai_blog_actions where blog_id = '${a.id}' order by id`)
    expect(log.map((l) => l.action)).toEqual(["create", "publish", "publish", "unpublish", "delete", "purge"])
    await expect(lab.sql("delete from ai_blog_actions")).rejects.toThrow(/can't be changed/)
  })

  it("is refused when something is missing or unsafe, and waits for its date", async () => {
    const a = await make("Short", { content: doc("few words"), category: null })
    expect((await submit(one, a)).message).toBe("Still needed: at least 50 words, a category.")
    expect((await save(one, a.id, a.version, article("Short", { content: { type: "doc", content: [{ type: "script" }] } }))).code).toBe("P0001")
    expect((await save(one, a.id, a.version, article("Short", { slug: "aiblogpage" }))).message).toBe("That address is taken.")
    const b = await make("An article for tomorrow")
    expect((await submit(one, b, { p_at: new Date(Date.now() + 86_400_000).toISOString() })).data.status).toBe("scheduled")
    expect(await listed()).not.toContain(b.slug)
    await lab.sql(`update ai_blog_publications set published_at = now() - interval '1 minute' where blog_id = '${b.id}'; `)
    await lab.sql(`update ai_blogs set scheduled_at = now() - interval '1 minute', published_at = now() - interval '1 minute' where id = '${b.id}'`)
    expect(await listed()).toContain(b.slug)
    expect((await lab.good(one, "ai_blog_mine", { p: { show: "published" } })).items.map((x: A) => x.id)).toContain(b.id)
  })

  it("the two blogs never mix", async () => {
    const a = await make("Only among the AI Blogs")
    await submit(one, a)
    expect(await lab.good("server", "blog_article", { p_slug: a.slug })).toBeNull()
    expect((await lab.good("server", "blog_list", { p: { size: 48 } })).items).toEqual([])
    expect((await lab.call(one, "blog_editor", { p_id: a.id })).code).toBe("P0001")
    const own = (await lab.good(member, "blog_choices")).categories[0].id
    const m = await lab.good(member, "blog_save", { p_id: null, p_version: 0, p: { ...article("A member's own article"), category: own }, p_key: randomUUID() })
    expect(m.slug).toBe("a-member-s-own-article")
    expect((await lab.call(one, "ai_blog_editor", { p_id: m.id })).code).toBe("P0001")
    expect((await save(one, a.id, a.version, article("With a member's category", { category: own }))).code).toBe("P0001")
  })
})

describe("the handlers", () => {
  it("saving, pictures and publishing work for an administrator and nobody else", async () => {
    const { POST } = await import("@/app/api/aiblogs/save/route"), pictures = await import("@/app/api/aiblogs/[id]/pictures/route"), picture = await import("@/app/api/aiblogs/pictures/[id]/[size]/route"), me = await import("@/app/api/aiblogs/me/route"), { change, history } = await import("@/lib/blogs/actions")
    await lab.sql("update research_settings set require_staff_mfa = false")
    const body = () => JSON.stringify({ id: null, version: 0, key: randomUUID(), article: article("Pictures of a beacon") })
    const photo = new Uint8Array(await sharp({ create: { width: 900, height: 600, channels: 3, background: "#0369a1" } }).jpeg().toBuffer())
    const show = async (id: string) => (await picture.GET(request(), { params: Promise.resolve({ id, size: "640" }) })).status
    await as(one)
    expect(await (await me.GET()).json()).toEqual({ manage: true })
    expect((await POST(request({ method: "POST", body: body(), origin: "https://elsewhere.test" }))).status).toBe(403)
    const a = (await (await POST(request({ method: "POST", body: body() }))).json()) as A
    const added = await pictures.POST(request({ method: "POST", body: photo }), { params: Promise.resolve({ id: a.id }) })
    const p = await added.json()
    expect([added.status, p.ai, p.widths]).toEqual([201, true, [640, 900]])
    expect([...lab.local.files.keys()].filter((k) => k.includes(p.id)).every((k) => k.startsWith("ai-blogs/"))).toBe(true)
    const saved = (await save(one, a.id, a.version, article("Pictures of a beacon", { cover: p.id }))).data as A
    for (const who of [admin, member, null]) {
      await as(who)
      expect(await (await me.GET()).json()).toEqual({ manage: false })
      expect((await POST(request({ method: "POST", body: body() }))).status).toBe(who ? 403 : 401)
      expect((await pictures.POST(request({ method: "POST", body: photo }), { params: Promise.resolve({ id: a.id }) })).status).toBe(who ? 403 : 401)
      expect(await show(p.id)).toBe(404)
      expect((await change("aiSubmit", { p_id: a.id, p_version: saved.version, p_at: null, p_summary: null })).ok).toBe(false)
      expect((await change("aiAct", { p_id: a.id, p_action: "delete" })).ok).toBe(false)
      expect((await history(a.id, "ai")).ok).toBe(false)
    }
    expect(cleared).toEqual([])
    await as(one)
    expect(await show(p.id)).toBe(200)
    expect((await change("aiSubmit", { p_id: a.id, p_version: saved.version, p_at: null, p_summary: null })).ok).toBe(true)
    expect(cleared).toEqual(["ai-blogs"])
    await as(null)
    expect(await show(p.id)).toBe(200)
    // Gone for good: the files go too.
    await as(one)
    await change("aiAct", { p_id: a.id, p_action: "delete" })
    await change("aiAct", { p_id: a.id, p_action: "purge" })
    await Promise.all(later)
    expect([...lab.local.files.keys()].filter((k) => k.includes(p.id))).toEqual([])
  })
})

it("can be taken out without a trace and put in again", async () => {
  const left = async () => (await lab.sql("select relname from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname in ('public', 'private') and relname like 'ai\\_blog%' union all select proname from pg_proc where proname like 'ai\\_blog%' union all select id from storage.buckets where id = 'ai-blogs'")).length
  const before = await left()
  await lab.local.pg.exec(readFileSync("docs/ai-blogs-rollback.sql", "utf8"))
  expect(await left()).toBe(0)
  await lab.good("server", "blog_list", { p: {} })
  await lab.local.pg.exec(readFileSync("supabase/migrations/20270101100000_ai_blogs.sql", "utf8"))
  expect(await left()).toBe(before)
})

import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { connectLab, type Lab, type User, type Who } from "@/test/support/connect"

/** Every rule of the blog, asked of the real migrations the way a hand-made request would. All people and texts are made up. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })
type Member = User & { slug: string }
let lab: Lab
let ana: Member, ben: Member, admin: Member, editor: Member, newcomer: User
let category: string

const words = (n: number, word = "lantern") => Array.from({ length: n }, (_, i) => `${word}${i}`).join(" ")
const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })
const doc = (...content: object[]) => ({ type: "doc", content })
const draft = (title: string, over: object = {}) => ({ title, subtitle: "", content: doc(p(words(60))), excerpt: "", cover: null, coverAlt: "", category, tags: [], seoTitle: "", seoDescription: "", references: [], slug: null, ...over })
const save = (who: Who, id: string | null, version: number, body: object, over: object = {}) => lab.call(who, "blog_save", { p_id: id, p_version: version, p: body, p_key: randomUUID(), p_manual: false, ...over })
const make = async (who: Who, title: string, over: object = {}) => (await lab.good(who, "blog_save", { p_id: null, p_version: 0, p: draft(title, over), p_key: randomUUID() })) as { id: string; version: number; slug: string }
const submit = (who: Who, a: { id: string; version: number }, over: object = {}) => lab.call(who, "blog_submit", { p_id: a.id, p_version: a.version, ...over })
const act = (action: string, a: { id: string; version: number }, over: object = {}, who: Who = admin) => lab.call(who, "blog_admin_act", { p_id: a.id, p_action: action, p_version: a.version, p_feedback: "Because of the made-up reason.", ...over })
const mine = (action: string, a: { id: string }, who: Who = ana) => lab.call(who, "blog_author_act", { p_id: a.id, p_action: action })
const read = async (slug: string) => (await lab.good("server", "blog_article", { p_slug: slug })) as any
const listed = async (query: object = {}) => ((await lab.good("server", "blog_list", { p: { size: 48, ...query } })).items as { slug: string }[]).map((x) => x.slug)
const published = async (title: string, over: object = {}, who: Member = ana) => {
  const a = await make(who, title, over)
  expect((await submit(who, a)).message).toBeUndefined()
  expect((await act("publish", a)).message).toBeUndefined()
  return a
}

beforeAll(async () => {
  lab = await connectLab()
  await lab.noLimits()
  await lab.sql("create or replace function private.research_count(p_key text, p_max integer, p_seconds integer) returns boolean language sql as $$ select true $$")
  ;[ana, ben, admin, editor] = [await lab.member("Ana Author"), await lab.member("Ben Writer", { audience: "private" }), await lab.member("Ada Adler", {}, "admin"), await lab.member("Edi Editor", {}, "editor")]
  newcomer = await lab.local.createUser("new@kalyan.test", { name: "" })
  category = (await lab.good(ana, "blog_choices")).categories.find((c: { slug: string }) => c.slug === "nakshatras").id
  await lab.good(admin, "blog_settings_set", { p: { writingOpen: true, reviewAll: false, trustedAfter: 100 } })
})
afterAll(() => lab?.close())

describe("tables and functions", () => {
  it("no role can touch a table, and every table has row-level security", async () => {
    const tables = (await lab.sql("select tablename, rowsecurity from pg_tables where schemaname = 'public' and (tablename like 'blog\\_%' or tablename = 'blogs')")) as { tablename: string; rowsecurity: boolean }[]
    expect(tables.length).toBe(15)
    expect(tables.every((t) => t.rowsecurity)).toBe(true)
    const a = await make(ana, "A private draft of tables")
    for (const { tablename } of tables)
      for (const role of ["anon", "authenticated", "service_role"])
        for (const right of ["select", "insert", "update", "delete", "truncate"])
          expect([tablename, role, right, (await lab.sql(`select has_table_privilege('${role}', 'public.${tablename}', '${right}') as ok`))[0].ok]).toEqual([tablename, role, right, false])
    // Asked over the Data API, as Ben and as a guest.
    for (const token of [`Bearer ${ben.token}`, undefined]) {
      const r = await fetch(`${lab.local.url}/rest/v1/blogs?id=eq.${a.id}`, { headers: { apikey: lab.local.env.SUPABASE_PUBLISHABLE_KEY, ...(token && { authorization: token }) } })
      expect(r.status).toBe(403)
    }
  })
  it("guests can call nothing, members nothing of the server's", async () => {
    const fns = (await lab.sql("select p.proname as name, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as member, has_function_privilege('service_role', p.oid, 'execute') as server, n.nspname as area from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.proname like 'blog\\_%'")) as { name: string; anon: boolean; member: boolean; server: boolean; area: string }[]
    expect(fns.filter((f) => f.anon)).toEqual([])
    expect(fns.filter((f) => f.area === "private" && (f.member || f.server))).toEqual([])
    expect(fns.filter((f) => f.area === "public" && f.member === f.server)).toEqual([])
    for (const fn of ["blog_report_add", "blog_read_add", "blog_asset_add", "blog_trash_done"]) expect(fns.find((f) => f.name === fn)?.member).toBe(false)
  })
  it("the bucket is private and has no policy", async () => {
    expect(await lab.sql("select public from storage.buckets where id = 'blogs'")).toEqual([{ public: false }])
    expect(await lab.sql("select policyname from pg_policies where schemaname = 'storage' and (qual ~ 'blogs' or with_check ~ 'blogs')")).toEqual([])
  })
})

describe("whose article it is", () => {
  it("another author can't see, change, send in, take down or erase it", async () => {
    const a = await make(ana, "Only Ana can see this")
    const calls: [string, object][] = [
      ["blog_editor", { p_id: a.id }], ["blog_history", { p_id: a.id }], ["blog_revision", { p_id: a.id, p_no: 1 }], ["blog_asset_may", { p_blog: a.id }],
      ["blog_save", { p_id: a.id, p_version: a.version, p: draft("Mine now"), p_key: randomUUID() }], ["blog_submit", { p_id: a.id, p_version: a.version }],
      ...["withdraw", "unpublish", "archive", "delete", "restore", "purge"].map((p_action): [string, object] => ["blog_author_act", { p_id: a.id, p_action }]),
    ]
    for (const who of [ben, editor]) for (const [fn, args] of calls) expect([fn, (await lab.call(who, fn, args)).message]).toEqual([fn, "That article is no longer available."])
    for (const [fn, args] of calls) expect([fn, (await lab.call("guest", fn, args)).code]).toEqual([fn, "42501"])
    // An id that doesn't exist gets the same answer.
    expect((await lab.call(ben, "blog_editor", { p_id: randomUUID() })).message).toBe("That article is no longer available.")
    expect((await lab.good(ben, "blog_mine", { p: {} })).total).toBe(0)
    expect((await lab.good(ana, "blog_editor", { p_id: a.id })).title).toBe("Only Ana can see this")
  })
  it("someone without a professional profile, or suspended, can't write", async () => {
    expect((await save(newcomer, null, 0, draft("No profile yet"))).message).toBe("Create your professional profile first.")
    const gone = await lab.member("Sus Pended")
    await lab.sql(`update public.profiles set status = 'suspended' where id = '${gone.id}'`)
    expect((await save(gone, null, 0, draft("No access here"))).code).toBe("42501")
  })
  it("an admin sees drafts but can't change or publish them", async () => {
    const a = await make(ana, "A draft an admin looks at")
    expect((await lab.good(admin, "blog_desk_article", { p_id: a.id })).title).toBe("A draft an admin looks at")
    expect((await save(admin, a.id, a.version, draft("Changed behind her back"))).message).toMatch(/Only articles that were sent in/)
    expect((await act("publish", a)).message).toBe("The author hasn't sent this in.")
    expect((await act("approve", a)).message).toBe("This isn't possible any more.")
  })
})

describe("saving", () => {
  it("counts words and minutes itself, and gives a free address", async () => {
    const a = (await lab.good(ana, "blog_save", { p_id: null, p_version: 0, p_key: randomUUID(), p: draft("Čapters of the Moon", { content: doc(p(words(410)), { type: "paragraph", content: [{ type: "text", text: "bo", marks: [{ type: "bold" }] }, { type: "text", text: "ld — word" }] }) }) })) as any
    expect([a.wordCount, a.readingTime, a.slug, a.status, a.live]).toEqual([412, 3, "capters-of-the-moon", "draft", null])
    const b = await make(ben, "Čapters of the Moon")
    expect(b.slug).toMatch(/^capters-of-the-moon-[0-9a-f]{6}$/)
    expect((await make(ana, "नक्षत्र")).slug).toMatch(/^article-[0-9a-f]{6}$/)
    expect((await make(ana, "new")).slug).toMatch(/^article-/)
  })
  it("refuses taken, reserved and malformed addresses", async () => {
    const [a, b] = [await make(ana, "First address"), await make(ana, "Second address")]
    for (const slug of [a.slug, "write", "admin"]) expect((await save(ana, b.id, b.version, draft("Second address", { slug }))).message).toBe("That address is taken.")
    for (const slug of ["Two Words", "a--b", "ab", "../x"]) expect((await save(ana, b.id, b.version, draft("Second address", { slug }))).message).toMatch(/^An address has 3 to 100/)
    expect((await save(ana, b.id, b.version, draft("Second address", { slug: "my-own-address" }))).data.slug).toBe("my-own-address")
  })
  it("an old copy can't overwrite a newer one, and nothing changes when it tries", async () => {
    const a = await make(ana, "Two windows open")
    const one = await save(ana, a.id, a.version, draft("Two windows open", { subtitle: "from window one" }))
    expect(one.data.version).toBe(a.version + 1)
    const two = await save(ana, a.id, a.version, draft("Two windows open", { subtitle: "from window two" }))
    expect([two.code, two.message]).toEqual(["BL001", "This article was changed somewhere else."])
    expect((await lab.good(ana, "blog_editor", { p_id: a.id })).subtitle).toBe("from window one")
  })
  it("the same save sent twice counts once, also when it made the article", async () => {
    const key = randomUUID(), body = { p_id: null, p_version: 0, p: draft("Sent twice"), p_key: key }
    const [x, y] = [await lab.good(ana, "blog_save", body), await lab.good(ana, "blog_save", body)]
    expect(y.id).toBe(x.id)
    const again = { p_id: x.id, p_version: x.version, p: draft("Sent twice", { subtitle: "once" }), p_key: randomUUID() }
    expect([(await lab.good(ana, "blog_save", again)).version, (await lab.good(ana, "blog_save", again)).version]).toEqual([x.version + 1, x.version + 1])
    expect((await save(ana, x.id, x.version + 1, draft("Sent twice", { subtitle: "once" }))).data.version).toBe(x.version + 1)
  })
  it("two saves at the same moment: exactly one wins", async () => {
    const a = await make(ana, "At the same moment")
    const answers = await Promise.all([1, 2, 3].map((n) => save(ana, a.id, a.version, draft("At the same moment", { subtitle: `number ${n}` }))))
    expect(answers.filter((r) => !r.code).length).toBe(1)
    expect(answers.filter((r) => r.code === "BL001").length).toBe(2)
  })
  it("refuses unknown parts, scripts in links, outside pictures and texts that are too large", async () => {
    const link = (href: string) => doc({ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }] })
    const bad = [
      doc({ type: "iframe", attrs: { srcdoc: "<script>1</script>" } }), link("javascript:alert(1)"), link(" JaVaScRiPt:alert(1)"), link("data:text/html,x"), link("//evil.test"), link("/\\evil.test"),
      doc({ type: "image", attrs: { src: "https://evil.test/track.png" } }), { type: "script" }, doc(p("x".repeat(1_000_001))),
    ]
    for (const content of bad) expect((await save(ana, null, 0, draft("Bad content", { content }))).code).toMatch(/P0001|23514/)
    expect((await save(ana, null, 0, draft("Good links", { content: { type: "doc", content: [...link("https://example.test").content, ...link("/education/library").content, ...link("#part").content] } }))).code).toBeUndefined()
    expect((await save(ana, null, 0, draft("'; drop table public.blogs; --", { tags: ["'); delete from blogs; --"] }))).code).toBeUndefined()
    expect((await lab.sql("select count(*)::int as n from public.blogs"))[0].n).toBeGreaterThan(5)
  })
  it("keeps one automatic version in ten minutes, every version saved by hand, and can show them", async () => {
    let a = await make(ana, "Many versions")
    for (let i = 0; i < 5; i++) a = (await save(ana, a.id, a.version, draft("Many versions", { subtitle: `auto ${i}` }))).data
    expect((await lab.good(ana, "blog_history", { p_id: a.id })).length).toBe(1)
    a = (await save(ana, a.id, a.version, draft("Many versions", { subtitle: "by hand" }), { p_manual: true, p_summary: "New ending" })).data
    const history = await lab.good(ana, "blog_history", { p_id: a.id })
    expect(history.map((h: any) => [h.no, h.kind, h.summary])).toEqual([[2, "saved", "New ending"], [1, "auto", null]])
    expect((await lab.good(ana, "blog_revision", { p_id: a.id, p_no: 2 })).subtitle).toBe("by hand")
  })
  it("tags are shared whatever the capitals; a category that was switched off can't be chosen", async () => {
    await make(ana, "Tagged one", { tags: ["Moon Signs", "moon  signs", "Rohini"] })
    await make(ben, "Tagged two", { tags: ["MOON SIGNS"] })
    expect((await lab.sql("select name from public.blog_tags where lower(name) = 'moon signs'")).length).toBe(1)
    await lab.good(admin, "blog_category_save", { p_id: null, p: { name: "Switched Off", active: false } })
    const off = (await lab.good(admin, "blog_terms")).categories.find((c: any) => c.slug === "switched-off").id
    expect((await save(ana, null, 0, draft("Wrong place", { category: off }))).message).toBe("That category isn't available.")
  })
})

describe("from draft to published", () => {
  it("nothing is public before an admin approves it; the author is told once", async () => {
    const a = await make(ana, "Waiting for approval")
    expect((await submit(ana, a)).data.status).toBe("submitted")
    expect(await read(a.slug)).toBeNull()
    expect((await save(ana, a.id, a.version, draft("Changed while waiting"))).message).toBe("Take the article back before you change it.")
    expect((await act("start", a)).data.status).toBe("review")
    expect((await act("approve", a)).data.status).toBe("approved")
    expect(await read(a.slug)).toBeNull()
    expect(await listed()).not.toContain(a.slug)
    // Approved: the author may put it out, exactly as it was read.
    expect((await submit(ana, a)).data.status).toBe("published")
    expect((await read(a.slug)).title).toBe("Waiting for approval")
    expect(await listed()).toContain(a.slug)
    const notes = (await lab.notes(ana)).filter((n) => n.title === "Waiting for approval")
    expect(notes.map((n) => [n.kind, n.href])).toEqual([["blog_approved", `/blogs/edit/${a.id}`]])
  })
  it("says what is missing", async () => {
    const a = await make(ana, "Hm", { content: doc(p("Too short.")), category: null })
    expect((await submit(ana, a)).message).toBe("Still needed: a title, at least 50 words, a category.")
  })
  it("an admin approves the version that was read, not a later one", async () => {
    const a = await make(ana, "Changed after reading")
    await submit(ana, a)
    await mine("withdraw", a)
    const b = (await save(ana, a.id, a.version, draft("Changed after reading", { subtitle: "sneaked in" }))).data
    await submit(ana, b)
    expect((await act("approve", a)).code).toBe("BL001")
    expect((await act("publish", a)).code).toBe("BL001")
  })
  it("changes to a published article stay unseen until they are approved", async () => {
    const a = await published("Live and edited")
    const b = (await save(ana, a.id, a.version, draft("Live and edited, again", { content: doc(p(words(70, "changed"))) }))).data
    expect([b.status, b.live.version, b.version]).toEqual(["published", a.version, a.version + 1])
    expect(JSON.stringify(await read(a.slug))).not.toContain("changed")
    expect((await act("publish", b)).message).toBe("The author hasn't sent this in.")
    expect((await submit(ana, b)).data.status).toBe("submitted")
    expect((await read(a.slug)).title).toBe("Live and edited")
    expect((await act("publish", b)).data.status).toBe("published")
    expect((await read(a.slug)).title).toBe("Live and edited, again")
  })
  it("revision and rejection need a reason, which the author reads; a rejected article needs a new review", async () => {
    const a = await make(ana, "Needs more work")
    await submit(ana, a)
    expect((await act("revise", a, { p_feedback: "no" })).message).toMatch(/tell the author why/)
    expect((await act("revise", a, { p_feedback: "Please add your sources." })).data.status).toBe("revision")
    expect((await lab.good(ana, "blog_editor", { p_id: a.id })).reviews[0]).toMatchObject({ decision: "revision", feedback: "Please add your sources." })
    await lab.good(admin, "blog_author_set", { p_user: ana.id, p_publishing: "direct" })
    await lab.good(ana, "blog_author_act", { p_id: a.id, p_action: "archive" })
    const b = await make(ana, "Turned away once")
    await lab.good(admin, "blog_author_set", { p_user: ana.id, p_publishing: "review" })
    await submit(ana, b)
    expect((await act("reject", b)).data).toMatchObject({ status: "rejected", held: true })
    await lab.good(admin, "blog_author_set", { p_user: ana.id, p_publishing: "direct" })
    expect((await submit(ana, b)).data.status).toBe("submitted")
    await lab.good(admin, "blog_author_set", { p_user: ana.id, p_publishing: "default" })
    expect((await lab.notes(ana)).filter((n) => ["Needs more work", "Turned away once"].includes(n.title)).map((n) => n.kind).sort()).toEqual(["blog_rejected", "blog_revision"])
  })
  it("who may publish directly: new authors no, after enough approvals yes, never when everything is reviewed", async () => {
    const cy = await lab.member("Cy Newcomer")
    const direct = async () => (await lab.good(cy, "blog_me")).direct
    const settings = (over: object) => lab.good(admin, "blog_settings_set", { p: { writingOpen: true, reviewAll: false, trustedAfter: 2, ...over } })
    await settings({})
    expect(await direct()).toBe(false)
    await published("Cy writes one", {}, cy)
    expect(await direct()).toBe(false)
    await published("Cy writes two", {}, cy)
    expect(await direct()).toBe(true)
    const a = await make(cy, "Cy writes three")
    expect((await submit(cy, a)).data.status).toBe("published")
    await settings({ reviewAll: true })
    expect(await direct()).toBe(false)
    await lab.good(admin, "blog_author_set", { p_user: cy.id, p_publishing: "direct" })
    expect(await direct()).toBe(false)
    await settings({})
    expect(await direct()).toBe(true)
    await lab.good(admin, "blog_author_set", { p_user: cy.id, p_publishing: "blocked", p_note: "Copied other people's work." })
    expect((await save(cy, null, 0, draft("Cy writes four"))).message).toBe("You can't send in articles at the moment.")
    await settings({ trustedAfter: 100, writingOpen: false })
    expect((await save(ana, null, 0, draft("Writing is closed"))).message).toBe("New articles are closed at the moment.")
    await settings({ trustedAfter: 100 })
  })
  it("what an admin took down can't be put back by a trusted author without a review", async () => {
    await lab.good(admin, "blog_author_set", { p_user: ana.id, p_publishing: "direct" })
    const a = await make(ana, "Taken down by staff")
    await submit(ana, a)
    expect((await act("unpublish", a)).data).toMatchObject({ status: "unpublished", held: true, live: null })
    expect(await read(a.slug)).toBeNull()
    expect((await lab.notes(ana))[0]).toMatchObject({ kind: "blog_unpublished", title: "Taken down by staff" })
    expect((await submit(ana, a)).data.status).toBe("submitted")
    // Her own decision she can take back.
    const b = await make(ana, "Taken down by herself")
    await submit(ana, b)
    expect((await mine("unpublish", b)).data.status).toBe("unpublished")
    expect((await submit(ana, b)).data.status).toBe("published")
    await lab.good(admin, "blog_author_set", { p_user: ana.id, p_publishing: "default" })
  })
  it("a planned article appears when its date comes, not before, and the author is told once", async () => {
    const a = await make(ana, "Planned for later")
    await submit(ana, a)
    expect((await act("schedule", a, { p_at: "2020-01-01T00:00:00Z" })).message).toBe("Choose a date in the future.")
    expect((await act("schedule", a, { p_at: new Date(Date.now() + 86_400_000).toISOString() })).data.status).toBe("scheduled")
    expect(await read(a.slug)).toBeNull()
    expect(await listed()).not.toContain(a.slug)
    expect(JSON.stringify(await lab.good("server", "blog_sitemap"))).not.toContain(a.slug)
    await lab.sql(`update public.blogs set scheduled_at = now() - interval '1 minute' where id = '${a.id}'; `)
    await lab.sql(`update public.blog_publications set published_at = now() - interval '1 minute' where blog_id = '${a.id}'`)
    expect((await read(a.slug)).title).toBe("Planned for later")
    await listed()
    await listed()
    expect((await lab.good(ana, "blog_editor", { p_id: a.id })).status).toBe("published")
    expect((await lab.notes(ana)).filter((n) => n.title === "Planned for later").map((n) => n.kind)).toEqual(["blog_published"])
  })
  it("trash: out of sight at once, back again, erased only by its author", async () => {
    const a = await published("Into the trash")
    expect((await mine("delete", a)).data.deleted).toBe(true)
    expect(await read(a.slug)).toBeNull()
    expect((await save(ana, a.id, a.version, draft("Edited in the trash"))).message).toMatch(/in the trash/)
    expect((await lab.good(ana, "blog_mine", { p: { show: "trash" } })).items.map((x: any) => x.id)).toContain(a.id)
    expect((await mine("restore", a)).data).toMatchObject({ status: "unpublished", deleted: false })
    await act("delete", a)
    expect((await mine("restore", a)).message).toMatch(/An administrator deleted/)
    expect((await mine("purge", a)).message).toMatch(/An administrator deleted/)
    expect((await act("restore", a)).data.deleted).toBe(false)
    await mine("delete", a)
    await lab.good(ana, "blog_author_act", { p_id: a.id, p_action: "purge" })
    expect((await lab.call(ana, "blog_editor", { p_id: a.id })).code).toBe("P0001")
  })
  it("a changed address leads to the new one and can't be taken by anybody else", async () => {
    const a = await published("The old address")
    const b = (await save(ana, a.id, a.version, draft("The old address", { slug: "the-new-address" }))).data
    await submit(ana, b)
    await act("publish", b)
    expect((await read("the-new-address")).title).toBe("The old address")
    expect(await read("the-old-address")).toEqual({ moved: "the-new-address" })
    expect((await make(ben, "The old address")).slug).toMatch(/^the-old-address-/)
  })
})

describe("administrators", () => {
  it("nobody else can use a function of the desk, whatever they send; admins need two-step sign-in", async () => {
    const a = await published("Desk functions")
    const calls: [string, object][] = [
      ["blog_desk", { p: {} }], ["blog_overview", {}], ["blog_desk_article", { p_id: a.id }], ["blog_admin_act", { p_id: a.id, p_action: "unpublish", p_version: a.version, p_feedback: "A long enough reason" }], ["blog_terms", {}],
      ["blog_category_save", { p_id: null, p: { name: "Sneaky" } }], ["blog_category_delete", { p_id: category }], ["blog_tag_save", { p_id: randomUUID(), p_name: "x" }], ["blog_tag_delete", { p_id: randomUUID() }], ["blog_report_list", { p_status: "open" }],
      ["blog_report_set", { p_id: randomUUID(), p_status: "resolved", p_resolution: "done now" }], ["blog_author_list", { p: {} }], ["blog_author_set", { p_user: ana.id, p_publishing: "direct" }], ["blog_settings_get", {}],
      ["blog_settings_set", { p: { writingOpen: true, reviewAll: false, trustedAfter: 1 } }], ["blog_log_list", {}],
    ]
    const covered = new Set(calls.map(([fn]) => fn))
    const staff = (await lab.sql("select proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and proname like 'blog\\_%' and prosrc like '%blog.manage%' and proname not in ('blog_me', 'blog_save', 'blog_submit', 'blog_editor', 'blog_asset_private')")) as { name: string }[]
    expect(staff.map((f) => f.name).filter((n) => !covered.has(n))).toEqual([])
    for (const [fn, args] of calls) {
      for (const who of [ana, ben, editor, newcomer, "guest"] as Who[]) expect([fn, (await lab.call(who, fn, args)).code]).toEqual([fn, "42501"])
      expect([fn, (await lab.call(admin, fn, args, "aal1")).message]).toEqual([fn, "MFA_REQUIRED"])
    }
    expect((await read(a.slug)).title).toBe("Desk functions")
  })
  it("editing somebody's text keeps the author's version and tells them", async () => {
    const a = await published("Edited by staff")
    const b = await save(admin, a.id, a.version, draft("Edited by staff", { content: doc(p(words(60, "staff"))) }), { p_manual: true, p_summary: "Corrected a date" })
    expect(b.message).toBeUndefined()
    const history = (await lab.good(ana, "blog_history", { p_id: a.id })) as any[]
    expect(history[0]).toMatchObject({ kind: "admin", summary: "Corrected a date", editor: "editor" })
    expect(JSON.stringify((await lab.good(ana, "blog_revision", { p_id: a.id, p_no: history[1].no })).content)).toContain("lantern0")
    expect((await lab.notes(ana))[0]).toMatchObject({ kind: "blog_edited", title: "Edited by staff" })
    // The author's open window can't overwrite it unknowingly.
    expect((await save(ana, a.id, a.version, draft("Edited by staff", { subtitle: "older" }))).code).toBe("BL001")
    expect((await act("publish", b.data)).data.status).toBe("published")
  })
  it("can't review their own article, but may publish it", async () => {
    const a = await make(admin, "Written by an admin")
    expect((await submit(admin, a, {})).data.status).toBe("published")
    const b = await make(admin, "Another by an admin")
    expect((await act("approve", b)).message).toBe("You can't review your own article.")
    // Without the second step an admin is an author like the others.
    expect((await lab.call(admin, "blog_submit", { p_id: b.id, p_version: b.version }, "aal1")).data.status).toBe("submitted")
  })
  it("every action is recorded, and the record can't be changed", async () => {
    const a = await published("On the record")
    await act("feature", a)
    expect(await listed({ featured: "1" })).toContain(a.slug)
    const log = (await lab.good(admin, "blog_desk_article", { p_id: a.id })).log
    expect(log.map((l: any) => [l.action, l.from, l.to])).toEqual([["feature", "published", "published"], ["publish", "submitted", "published"]])
    await expect(lab.sql("update public.blog_admin_actions set action = 'nothing'")).rejects.toThrow(/can't be changed/)
    await expect(lab.sql("delete from public.blog_admin_actions")).rejects.toThrow(/can't be changed/)
  })
  it("a deleted account takes its articles along; the record stays", async () => {
    const [dee, boss] = [await lab.member("Dee Parting"), await lab.member("Bo Leaving", {}, "admin")]
    const a = await make(dee, "Leaving soon")
    await submit(dee, a)
    await act("publish", a, {}, boss)
    await lab.sql(`delete from auth.users where id in ('${dee.id}', '${boss.id}')`)
    expect(await read(a.slug)).toBeNull()
    expect(await lab.sql(`select admin_id, action from public.blog_admin_actions where blog_id = '${a.id}'`)).toEqual([{ admin_id: null, action: "publish" }])
  })
  it("filters the desk; categories in use can't be deleted; tags can be joined", async () => {
    const a = await published("Filter target", { tags: ["Joined Tag", "Kept Tag"] })
    const desk = async (query: object) => (await lab.good(admin, "blog_desk", { p: query })).items.map((x: any) => x.id)
    expect(await desk({ q: "filter tar" })).toEqual([a.id])
    expect(await desk({ q: "filter tar", author: ben.slug })).toEqual([])
    expect(await desk({ q: "filter tar", status: "live", category, from: "2020-01-01", to: "2999-01-01" })).toEqual([a.id])
    expect(await desk({ q: "100%" })).toEqual([])
    expect((await lab.call(admin, "blog_category_delete", { p_id: category })).message).toMatch(/Articles use this category/)
    const tags = (await lab.good(admin, "blog_terms")).tags as { id: string; name: string }[]
    await lab.good(admin, "blog_tag_save", { p_id: tags.find((t) => t.name === "Joined Tag")!.id, p_name: "kept tag" })
    expect((await read(a.slug)).tags).toEqual([{ slug: "kept-tag", name: "Kept Tag" }])
  })
})

describe("readers", () => {
  it("a private profile shows the name only; restricted and suspended authors disappear", async () => {
    const a = await published("By a private person", {}, ben)
    expect((await read(a.slug)).author).toEqual({ name: "Ben Writer", slug: null, headline: null, photo: null, verified: false })
    expect(await listed({ author: ben.slug })).toEqual([])
    const eva = await lab.member("Eva Restricted")
    const b = await published("By a restricted person", {}, eva)
    expect((await read(b.slug)).author.slug).toBe(eva.slug)
    await lab.sql(`update public.researchers set restricted_at = now() where user_id = '${eva.id}'`)
    expect(await read(b.slug)).toBeNull()
    await lab.sql(`update public.researchers set restricted_at = null where user_id = '${eva.id}'`)
    await lab.sql(`update public.profiles set status = 'suspended' where id = '${eva.id}'`)
    expect(await read(b.slug)).toBeNull()
  })
  it("never sends ids of people, addresses of files or notes of editors", async () => {
    const a = await published("Nothing extra", { cover: null })
    const text = JSON.stringify([await read(a.slug), await lab.good("server", "blog_list", { p: {} }), await lab.good("server", "blog_facets")])
    for (const secret of [ana.id, admin.id, ana.email, "storage_path", "held", "feedback", "last_save_key"]) expect(text).not.toContain(secret)
  })
  it("finds words, beginnings of words and tags, in titles first", async () => {
    const [a, b] = [await published("Zephyrine winds explained"), await published("Something else", { content: doc(p(`${words(60)} zephyrine`)), tags: ["Weathercock"] })]
    expect(await listed({ q: "zephyrine", sort: "relevance" })).toEqual([a.slug, b.slug])
    expect(await listed({ q: "zephy" })).toEqual(expect.arrayContaining([a.slug, b.slug]))
    expect(await listed({ q: "weathercock" })).toEqual([b.slug])
    expect(await listed({ tag: "weathercock" })).toEqual([b.slug])
    for (const q of ["'); drop table blogs", "a & | !", "%", ":*", "\\"]) expect(Array.isArray(await listed({ q }))).toBe(true)
    expect(await listed({ category: "no-such-category" })).toEqual([])
    expect((await listed({ category: "nakshatras" })).length).toBeGreaterThan(3)
  })
  it("pages through without gaps or repeats", async () => {
    const all = await listed()
    const pages = [] as string[]
    for (let page = 1; pages.length < all.length; page++) pages.push(...(await listed({ page, size: 5 })))
    expect(pages).toEqual(all)
  })
  it("counts a reader once a day, never the author, and ranks by real reads", async () => {
    const a = await published("Read by people")
    const reader = (n: number) => String(n).repeat(32)
    const count = (p_reader: string, p_user: string | null = null) => lab.good("server", "blog_read_add", { p_blog: a.id, p_reader, p_user })
    expect([await count(reader(1)), await count(reader(1)), await count(reader(2), ben.id), await count(reader(3), ana.id)]).toEqual([true, false, true, false])
    expect((await read(a.slug)).reads).toBe(2)
    expect(await listed({ sort: "popular" })).toEqual([a.slug])
    const hidden = await make(ana, "Not public at all")
    expect(await lab.good("server", "blog_read_add", { p_blog: hidden.id, p_reader: reader(1) })).toBe(false)
  })
  it("reports: one open report per person, not about yourself, decided by someone else", async () => {
    const a = await published("Reported article")
    const report = (p_reporter: string | null, p_description = "This text was copied from my site.") => lab.call("server", "blog_report_add", { p_blog: a.id, p_reason: "copyright", p_description, p_contact: null, p_reporter })
    expect((await report(ana.id)).message).toBe("You can't report your own article.")
    await report(ben.id)
    await report(ben.id, "The same thing, said once more.")
    const list = (await lab.good(admin, "blog_report_list", { p_status: "open" })).filter((r: any) => r.blog === a.id)
    expect(list).toMatchObject([{ description: "The same thing, said once more.", reporter: "Ben Writer" }])
    await mine("delete", a)
    expect((await mine("purge", a)).message).toMatch(/still open/)
    await lab.good(admin, "blog_report_set", { p_id: list[0].id, p_status: "dismissed", p_resolution: "Checked, it is original." })
    expect((await mine("purge", a)).code).toBeUndefined()
  })
  it("related articles share the subject or a tag", async () => {
    const other = (await lab.good(ana, "blog_choices")).categories.find((c: any) => c.slug === "vastu").id
    const [a, b, c] = [await published("House plans one", { category: other, tags: ["Doors"] }), await published("House plans two", { category: other }), await published("Doors elsewhere", { tags: ["Doors"] })]
    expect((await read(a.slug)).related.map((x: any) => x.slug)).toEqual([b.slug, c.slug])
  })
})

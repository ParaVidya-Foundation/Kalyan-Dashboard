import { randomUUID } from "node:crypto"
import sharp from "sharp"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { connectLab, type Lab, type User } from "@/test/support/connect"

/** Saving, pictures, reads, reports and the server actions, through the real handlers and the real migrations. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

const jar = new Map<string, string>()
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void jar.set(name, value) }), headers: async () => new Headers() }))
/** A small stand-in for the cache of Next.js: it keeps answers until their tag is cleared. */
const cached = vi.hoisted(() => ({ store: new Map<string, unknown>(), cleared: [] as string[] }))
vi.mock("next/cache", () => ({
  unstable_cache: <A extends unknown[], R>(fn: (...a: A) => Promise<R>, keys: string[]) => async (...a: A): Promise<R> => {
    const key = JSON.stringify([keys, a])
    if (!cached.store.has(key)) cached.store.set(key, await fn(...a))
    return structuredClone(cached.store.get(key)) as R
  },
  revalidateTag: (tag: string) => (cached.cleared.push(tag), cached.store.clear()),
}))
const later: Promise<unknown>[] = []
vi.mock("next/server", async (real) => ({ ...(await real<object>()), after: (work: () => Promise<unknown>) => void later.push(Promise.resolve(work())) }))

type Member = User & { slug: string }
let lab: Lab, ana: Member, ben: Member, admin: Member, category: string, photo: Uint8Array<ArrayBuffer>

const text = Array.from({ length: 60 }, (_, i) => `harbour${i}`).join(" ")
const doc = (...more: object[]) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }, ...more] })
const article = (title: string, over: object = {}) => ({ title, subtitle: "", content: doc(), excerpt: "", cover: null, coverAlt: "", category, tags: [], seoTitle: "", seoDescription: "", references: [], slug: null, ...over })
async function as(user: User | null) {
  jar.clear()
  if (!user) return
  const { createSupabaseServerClient } = await import("../../supabase")
  const { error } = await (await createSupabaseServerClient()).auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw error
}
let visitor = 0
const request = (init: RequestInit & { from?: string | null; agent?: string; ip?: string } = {}) =>
  new Request("http://localhost/x", { ...init, headers: { host: "localhost", "user-agent": init.agent ?? "Mozilla/5.0 Test", "x-real-ip": init.ip ?? `203.0.113.${++visitor % 250}`, ...(init.method && init.from !== null ? { origin: init.from ?? "http://localhost" } : {}) } })
const json = (body: unknown, over: object = {}) => request({ method: "POST", body: JSON.stringify(body), ...over })
const save = async (body: object, over: object = {}) => (await import("@/app/api/blogs/save/route")).POST(json({ id: null, version: 0, key: randomUUID(), ...body }, over))
const upload = async (id: string, body: BodyInit, over: object = {}) => (await import("@/app/api/blogs/[id]/pictures/route")).POST(request({ method: "POST", body, ...over }), { params: Promise.resolve({ id }) })
const show = async (id: string, size = "640") => (await import("@/app/api/blogs/pictures/[id]/[size]/route")).GET(request(), { params: Promise.resolve({ id, size }) })
const readIt = async (id: string, over: object = {}) => (await import("@/app/api/blogs/[id]/read/route")).POST(request({ method: "POST", ...over }), { params: Promise.resolve({ id }) })
const report = async (body: object, over: object = {}) => (await import("@/app/api/blogs/report/route")).POST(json(body, over))
const actions = () => import("@/lib/blogs/actions")
const reading = () => import("../read")
const make = async (title: string, over: object = {}) => (await (await save({ article: article(title, over) })).json()) as { id: string; version: number; slug: string }
async function publish(a: { id: string; version: number }) {
  await lab.good(ana, "blog_submit", { p_id: a.id, p_version: a.version })
  await lab.good(admin, "blog_admin_act", { p_id: a.id, p_action: "publish", p_version: a.version })
}
const stored = (id: string) => [...lab.local.files.keys()].filter((k) => k.startsWith("blogs/") && k.includes(id))

beforeAll(async () => {
  lab = await connectLab()
  for (const [name, value] of Object.entries(lab.local.env)) vi.stubEnv(name, value)
  await lab.noLimits()
  ;[ana, ben, admin] = [await lab.member("Ana Author"), await lab.member("Ben Writer"), await lab.member("Ada Adler", {}, "admin")]
  category = (await lab.good(ana, "blog_choices")).categories.find((c: { slug: string }) => c.slug === "nakshatras").id
  await lab.good(admin, "blog_settings_set", { p: { writingOpen: true, reviewAll: false, trustedAfter: 100 } })
  photo = new Uint8Array(await sharp({ create: { width: 1500, height: 900, channels: 3, background: "#b45309" } }).jpeg().withExif({ IFD0: { Copyright: "Hidden note" }, IFD3: { GPSLatitude: "12/1 0/1 0/1" } }).toBuffer())
})
beforeEach(() => as(ana))
afterAll(async () => {
  vi.unstubAllEnvs()
  await lab?.close()
})

describe("saving", () => {
  it("refuses guests, other sites, broken bodies and texts that are too long", async () => {
    expect((await save({ article: article("From elsewhere") }, { from: "https://evil.test" })).status).toBe(403)
    expect((await save({ article: { title: 5 } })).status).toBe(400)
    const { POST } = await import("@/app/api/blogs/save/route")
    expect((await POST(request({ method: "POST", body: "{" }))).status).toBe(400)
    expect((await POST(request({ method: "POST", body: "x".repeat(1_600_000) }))).status).toBe(413)
    await as(null)
    expect((await save({ article: article("From a guest") })).status).toBe(401)
  })
  it("creates, saves again, and answers 412 to an older version without changing anything", async () => {
    const a = await make("The first harbour")
    const next = await save({ id: a.id, version: a.version, article: article("The second harbour") })
    expect((await next.json()).version).toBe(a.version + 1)
    const old = await save({ id: a.id, version: a.version, article: article("From an old window") })
    expect(old.status).toBe(412)
    expect((await lab.good(ana, "blog_editor", { p_id: a.id })).title).toBe("The second harbour")
    // Kept on purpose over the newer one: the newer text stays in the list of versions.
    expect((await save({ id: a.id, version: a.version + 1, keep: true, manual: true, article: article("My own harbour") })).status).toBe(200)
    expect((await lab.good(ana, "blog_history", { p_id: a.id })).map((r: { title: string }) => r.title)).toEqual(["My own harbour", "The second harbour", "The first harbour"])
  })
  it("stores only the known parts of a document, whatever is sent", async () => {
    const bad = { type: "doc", onload: "x", content: [{ type: "script", content: [{ type: "text", text: "alert(1)" }] }, { type: "paragraph", attrs: { style: "x" }, content: [{ type: "text", text: "<img src=x onerror=alert(1)>", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }, { type: "image", attrs: { src: "https://evil.test/a.png" } }] }
    const a = await make("A text with traps", { content: bad })
    expect((await lab.good(ana, "blog_editor", { p_id: a.id })).content).toEqual({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "<img src=x onerror=alert(1)>" }] }] })
  })
  it("another author can neither open nor change it, and can't tell that it exists", async () => {
    const a = await make("Ana's private notes")
    await as(ben)
    const [there, nowhere] = [await save({ id: a.id, version: a.version, article: article("Taken over") }), await save({ id: randomUUID(), version: 1, article: article("Taken over") })]
    expect(there.status).toBe(nowhere.status)
    expect(await there.json()).toEqual(await nowhere.json())
    const { latest, history, revision, change } = await actions()
    for (const r of [await latest(a.id), await history(a.id), await revision(a.id, 1), await change("act", { p_id: a.id, p_action: "delete" }), await change("submit", { p_id: a.id, p_version: a.version, p_at: null, p_summary: null })]) expect(r.ok && r.data !== null).toBe(false)
  })
})

describe("pictures", () => {
  it("only pass by their contents and size, from the author", async () => {
    const a = await make("Pictures of the harbour")
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><script>alert(1)</script></svg>')
    const gif = new Uint8Array(await sharp({ create: { width: 300, height: 300, channels: 3, background: "red" } }).gif().toBuffer())
    const fake = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new TextEncoder().encode("<?php echo 1 ?><script>alert(1)</script>")])
    const tiny = new Uint8Array(await sharp({ create: { width: 20, height: 20, channels: 3, background: "red" } }).png().toBuffer())
    for (const body of [svg, gif, fake, tiny, photo.slice(0, 200), new TextEncoder().encode("<html>")]) expect((await upload(a.id, body)).status).toBe(415)
    expect((await upload(a.id, new Uint8Array(4_100_000))).status).toBe(413)
    expect((await upload(a.id, photo, { from: "https://evil.test" })).status).toBe(403)
    expect((await upload("../../etc", photo)).status).toBe(404)
    await as(ben)
    expect((await upload(a.id, photo)).status).toBe((await upload(randomUUID(), photo)).status)
    expect((await upload(a.id, photo)).ok).toBe(false)
    await as(null)
    expect((await upload(a.id, photo)).status).toBe(401)
    expect(stored(a.id)).toEqual([])
  })
  it("are drawn again in several sizes under a random name, without hidden data", async () => {
    const a = await make("A drawn harbour")
    const r = await upload(a.id, photo), p = await r.json()
    expect([r.status, p.error]).toEqual([201, undefined])
    expect(p).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/), width: 1500, height: 900, widths: [640, 1280, 1500] })
    expect(stored(a.id).length).toBe(4)
    for (const name of stored(a.id)) {
      const meta = await sharp(lab.local.files.get(name)!).metadata()
      expect([meta.exif, meta.iptc, meta.xmp]).toEqual([undefined, undefined, undefined])
      expect(lab.local.files.get(name)!.includes("Hidden note")).toBe(false)
    }
  })
  it("of a draft are for the author and administrators; of a published article for everyone; and private again afterwards", async () => {
    const a = await make("The public harbour")
    const p = await (await upload(a.id, photo)).json()
    const unused = await (await upload(a.id, photo)).json()
    const saved = await (await save({ id: a.id, version: a.version, article: article("The public harbour", { content: doc({ type: "image", attrs: { asset: p.id, alt: "Boats" } }) }) })).json()
    expect((await show(p.id)).headers.get("cache-control")).toContain("private")
    await as(ben)
    expect((await show(p.id)).status).toBe(404)
    await as(null)
    expect((await show(p.id)).status).toBe(404)
    await publish(saved)
    const open = await show(p.id)
    expect([open.status, open.headers.get("content-type"), open.headers.get("cache-control")?.startsWith("public")]).toEqual([200, "image/webp", true])
    expect((await show(p.id, "og")).headers.get("content-type")).toBe("image/jpeg")
    // In the article but never used in its text: still private.
    expect((await show(unused.id)).status).toBe(404)
    await lab.good(admin, "blog_admin_act", { p_id: a.id, p_action: "unpublish", p_version: saved.version, p_feedback: "Because of the made-up reason." })
    expect((await show(p.id)).status).toBe(404)
    // Straight from the storage, with a member's key: nothing.
    const [path] = stored(a.id)
    for (const token of [ben.token, ana.token]) expect((await fetch(`${lab.local.url}/storage/v1/object/${path}`, { headers: { apikey: lab.local.env.SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` } })).ok).toBe(false)
  })
  it("leave no files behind when the article is erased", async () => {
    const a = await make("A harbour that goes")
    await upload(a.id, photo)
    const { change } = await actions()
    expect((await change("act", { p_id: a.id, p_action: "delete" })).ok).toBe(true)
    expect((await change("act", { p_id: a.id, p_action: "purge" })).ok).toBe(true)
    await Promise.all(later)
    expect(stored(a.id)).toEqual([])
  })
})

describe("what the public sees", () => {
  it("never shows a draft, keeps answers, and forgets them as soon as something changes", async () => {
    const { publishedArticle, listArticles } = await reading()
    const a = await make("The cached harbour")
    expect(await publishedArticle(a.slug)).toBeNull()
    expect((await listArticles({ size: 48 })).items.some((x) => x.id === a.id)).toBe(false)
    const { change } = await actions()
    expect(await change("submit", { p_id: a.id, p_version: a.version, p_at: null, p_summary: null })).toMatchObject({ ok: true, data: { status: "submitted" } })
    expect(await publishedArticle(a.slug)).toBeNull()
    await as(admin)
    cached.cleared.length = 0
    // Signing in with a password alone isn't enough for the desk.
    expect(await change("adminAct", { p_id: a.id, p_action: "publish", p_version: a.version, p_feedback: null, p_at: null })).toMatchObject({ ok: false, needs: "two-step" })
    expect(cached.cleared).toEqual([])
    await lab.good(admin, "blog_admin_act", { p_id: a.id, p_action: "publish", p_version: a.version })
    // Still the kept answer: this change didn't come through the site.
    expect(await publishedArticle(a.slug)).toBeNull()
    await as(ana)
    await change("act", { p_id: (await make("Something else entirely")).id, p_action: "archive" })
    expect(cached.cleared).toEqual(["blogs"])
    expect(await publishedArticle(a.slug)).toMatchObject({ title: "The cached harbour" })
    await change("act", { p_id: a.id, p_action: "unpublish" })
    expect(await publishedArticle(a.slug)).toBeNull()
  })
  it("a failed answer isn't kept", async () => {
    const { blogFacets } = await reading()
    cached.store.clear()
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:9")
    await expect(blogFacets()).rejects.toThrow()
    vi.stubEnv("SUPABASE_URL", lab.local.env.SUPABASE_URL)
    expect((await blogFacets()).categories.length).toBe(18)
  })
})

describe("reads and reports", () => {
  it("count a reader once a day; not the author, not programs, not other sites", async () => {
    const a = await make("The harbour that is read")
    await as(ana)
    await publish(a)
    const reads = async () => Number((await lab.sql(`select read_count from blogs where id = '${a.id}'`))[0].read_count)
    expect((await readIt(a.id)).status).toBe(204)
    expect(await reads()).toBe(0)
    await as(null)
    await readIt(a.id, { ip: "198.51.100.1" })
    await readIt(a.id, { ip: "198.51.100.1" })
    expect(await reads()).toBe(1)
    await readIt(a.id, { ip: "198.51.100.2" })
    await readIt(a.id, { ip: "198.51.100.3", agent: "Googlebot/2.1" })
    expect((await readIt(a.id, { ip: "198.51.100.4", from: "https://evil.test" })).status).toBe(403)
    expect(await reads()).toBe(2)
    // Nothing that names a reader is stored.
    expect(JSON.stringify(await lab.sql("select * from blog_reads"))).not.toContain("198.51.100")
  })
  it("reports: some without an account, the rest signed in; never about a draft", async () => {
    const [a, hidden] = [await make("The reported harbour"), await make("A harbour nobody sees")]
    await publish(a)
    const body = { targetId: a.id, reason: "copyright", details: "This passage was copied from my own book." }
    await as(null)
    expect((await report({ ...body, reason: "plagiarism" })).status).toBe(401)
    expect((await report({ ...body, details: "short" })).status).toBe(400)
    const guest = await report(body)
    expect([guest.status, await guest.json()]).toEqual([201, { ok: true }])
    expect((await report({ ...body, targetId: hidden.id })).ok).toBe(false)
    await as(ben)
    expect((await report({ ...body, reason: "plagiarism" })).status).toBe(201)
    await as(ana)
    expect((await report({ ...body, reason: "plagiarism" })).ok).toBe(false)
    expect((await lab.good(admin, "blog_report_list", { p_status: "open" })).length).toBe(2)
  })
})

it("actions refuse unknown names and input that doesn't fit, and only administrators clean up", async () => {
  const { change, cleanFiles } = await actions()
  for (const name of ["toString", "__proto__", "blog_admin_act"]) expect(await change(name as never, {} as never)).toEqual({ ok: false, message: "Unknown action." })
  expect((await change("act", { p_id: "x", p_action: "delete" })).ok).toBe(false)
  expect((await change("category", { p_id: null, p: { name: "My own", slug: "", description: "", parent: null, position: 1, active: true } })).ok).toBe(false)
  expect((await cleanFiles()).ok).toBe(false)
})

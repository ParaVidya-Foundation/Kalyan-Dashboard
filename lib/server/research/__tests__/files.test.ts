import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { LANTERN_BOOK, textPdf } from "@/test/support/book-files"
import { startLocalSupabase } from "@/test/support/local-supabase"

/** Uploads, processing and reading through the real route handlers, with real PDFs, Postgres and storage calls. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void jar.set(name, value) }),
  headers: async () => new Headers(),
}))
const later: (() => unknown)[] = []
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (work: () => unknown) => void later.push(work) }))

type Local = Awaited<ReturnType<typeof startLocalSupabase>>
type User = Awaited<ReturnType<Local["createUser"]>>
let local: Local
let scanner: Server
let verdict = 200
let author: User, reader: User
let paper = ""

async function signIn(user: User | null) {
  jar.clear()
  if (!user) return
  const { createSupabaseServerClient } = await import("../../supabase")
  const { error } = await (await createSupabaseServerClient()).auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw error
}
const request = (path: string, init: RequestInit & { from?: string } = {}) =>
  new Request(`http://localhost${path}`, { ...init, headers: { host: "localhost", "user-agent": "Mozilla/5.0 Test", "x-real-ip": "203.0.113.7", ...(init.method ? { origin: init.from ?? "http://localhost" } : {}), ...init.headers } })
const at = <T extends object>(params: T) => ({ params: Promise.resolve(params) })
const change = async (name: any, input: any) => {
  const result = await (await import("@/lib/research/actions")).change(name as "submit", input)
  if (!result.ok) throw new Error(result.message)
  return result.data as string
}
async function upload(bytes: Uint8Array, parts = 1, from?: string) {
  const route = await import("@/app/api/research/versions/[id]/route")
  const id = await change("upload", { p_paper: paper, p_note: null })
  const size = Math.ceil(bytes.length / parts)
  for (let i = 0; i < parts; i++) {
    const put = await route.PUT(request(`/x?part=${i}`, { method: "PUT", body: new Uint8Array(bytes.subarray(i * size, (i + 1) * size)), from }), at({ id }))
    if (put.status !== 200) return { id, status: put.status, body: await put.json() }
  }
  const send = async (body: object) => route.POST(request("/x", { method: "POST", body: JSON.stringify(body), from }), at({ id }))
  let response = await send({ action: "finish", parts })
  let body = await response.json()
  while (body.status === "processing") {
    response = await send({ action: "process" })
    body = await response.json()
  }
  return { id, status: response.status, body }
}
const page = async (n: number | string, query = "", id = paper) =>
  (await import("@/app/api/research/papers/[id]/pages/[page]/route")).GET(request(`/x${query}`), at({ id, page: String(n) }))
const stored = () => [...local.files.keys()]

const PAGES = [...LANTERN_BOOK, ...LANTERN_BOOK].slice(0, 4).map((p, i) => ({ ...p, lines: [`Marker page ${i + 1}`, ...p.lines.slice(0, 5)] }))

beforeAll(async () => {
  local = await startLocalSupabase()
  scanner = createServer((req, res) => req.resume().on("end", () => res.writeHead(verdict).end()))
  await new Promise<void>((done) => scanner.listen(0, "127.0.0.1", done))
  for (const [name, value] of Object.entries(local.env)) vi.stubEnv(name, value)
  ;[author, reader] = [await local.createUser("author@kalyan.test"), await local.createUser("reader@kalyan.test")]
  await signIn(author)
  await change("join", { p_name: "Asha Test", accept: true })
  paper = await change("draft", {
    p_id: null,
    p: {
      title: "A paper with a real file", abstract: "Words for a test. ".repeat(10), keywords: ["a b", "c d", "e f"], type: "textual", categories: ["dasha"], tags: [], language: "en", licence: "cc-by-4.0",
      methodology: {}, references: [{ text: "A made-up reference for a test" }], aiUsed: false, authors: [{ me: true, name: "Asha Test" }],
    },
  })
})
afterAll(async () => {
  vi.unstubAllEnvs()
  scanner?.close()
  await local?.close()
})

describe("uploading", () => {
  it("draws every page, keeps its text, and removes the parts", async () => {
    const done = await upload(textPdf(PAGES), 3)
    expect(done.body).toEqual({ status: "ready", pages: 4, done: 4, error: null })
    expect(stored().filter((f) => f.includes(done.id)).sort()).toEqual([1, 2, 3, 4].map((n) => `research/papers/${done.id}/${n}.webp`).concat(`research/papers/${done.id}/original.pdf`))
    const picture = await sharp(local.files.get(`research/papers/${done.id}/2.webp`)!).metadata()
    expect([picture.format, picture.width]).toEqual(["webp", 1400])
    const { rows } = await local.pg.query<{ text: string }>(`select text from research_pages where version_id = '${done.id}' order by page_no`)
    expect(rows.map((r) => /Marker page \d/.exec(r.text)?.[0])).toEqual(["Marker page 1", "Marker page 2", "Marker page 3", "Marker page 4"])
  })
  it("refuses files that aren't plain PDFs, and keeps nothing of them", async () => {
    const plain = textPdf(PAGES.slice(0, 1))
    const add = (text: string) => Buffer.concat([plain, Buffer.from(`\n99 0 obj\n${text}\nendobj\n%%EOF\n`)])
    const before = stored().length
    for (const [bytes, words] of [
      [Buffer.from("<html>not a pdf</html>"), /not a complete PDF/],
      [plain.subarray(0, plain.length - 40), /not a complete PDF/],
      [Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.from("nothing in here\n%%EOF")]), /damaged/],
      [add("<< /S /JavaScript /JS (app.alert(1)) >>"), /scripts/],
      [add("<< /S /J#61vaScript /J#53 (app.alert(1)) >>"), /scripts/],
      [add("<< /S /Launch /F (cmd.exe) >>"), /scripts/],
    ] as [Uint8Array, RegExp][]) {
      const { body } = await upload(bytes)
      expect(body.status).toBe("failed")
      expect(body.error).toMatch(words)
    }
    expect(stored().length).toBe(before)
  })
  it("refuses papers that are too long", async () => {
    await local.pg.query("update research_settings set max_pages = 3")
    expect((await upload(textPdf(PAGES))).body.error).toMatch(/up to 3 pages/)
    await local.pg.query("update research_settings set max_pages = 120")
  })
  it("refuses other people, other sites, oversized parts and finished uploads", async () => {
    const route = await import("@/app/api/research/versions/[id]/route")
    const id = await change("upload", { p_paper: paper, p_note: null })
    const put = async (query: string, body: Uint8Array, from?: string) => (await route.PUT(request(`/x${query}`, { method: "PUT", body: new Uint8Array(body), from }), at({ id }))).status
    const small = new Uint8Array([1, 2, 3])
    expect(await put("?part=0", small, "https://evil.example")).toBe(403)
    expect(await put("?part=0", new Uint8Array(3 * 1024 * 1024 + 1))).toBe(413)
    expect([await put("?part=9", small), await put("?part=-1", small), await put("?part=../../x", small)]).toEqual([413, 413, 413])
    await signIn(reader)
    expect(await put("?part=0", small)).toBe(404)
    await signIn(null)
    expect(await put("?part=0", small)).toBe(401)
    await signIn(author)
    const { rows } = await local.pg.query<{ id: string }>("select id from research_versions where status = 'ready' limit 1")
    expect((await route.PUT(request("/x?part=0", { method: "PUT", body: small }), at({ id: rows[0].id }))).status).toBe(409)
  })
  it("asks the scanner when there is one: infected files are dropped, silence is not 'clean'", async () => {
    vi.stubEnv("RESEARCH_SCAN_URL", `http://127.0.0.1:${(scanner.address() as AddressInfo).port}/scan`)
    const scan = async () => (await local.pg.query<{ scan: string; status: string }>("select scan, status from research_versions order by created_at desc limit 1")).rows[0]
    verdict = 406
    expect((await upload(textPdf(PAGES))).body.error).toMatch(/scanner refused/)
    expect(await scan()).toEqual({ scan: "infected", status: "failed" })
    verdict = 500
    await upload(textPdf(PAGES))
    expect(await scan()).toEqual({ scan: "none", status: "ready" })
    verdict = 200
    await upload(textPdf(PAGES))
    expect(await scan()).toEqual({ scan: "clean", status: "ready" })
  })
  it("supplementary files: text and pictures only, and pictures are made again", async () => {
    const { POST } = await import("@/app/api/research/papers/[id]/supplements/route")
    const add = async (name: string, body: Uint8Array) => (await POST(request(`/x?title=Data&name=${encodeURIComponent(name)}`, { method: "POST", body: new Uint8Array(body) }), at({ id: paper }))).status
    const picture = await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } }).withExif({ IFD0: { Copyright: "PRIVATE-PLACE" } }).jpeg().toBuffer()
    expect([await add("data.csv", Buffer.from("a,b\n1,2")), await add("../../photo.jpg", picture)]).toEqual([201, 201])
    expect([await add("page.html", Buffer.from("<b>")), await add("tool.exe", Buffer.from("MZ")), await add("data.csv", Buffer.from([0xff, 0xfe, 0])), await add("x.json", Buffer.from("{")), await add("x.png", Buffer.from("no"))]).toEqual([415, 415, 415, 415, 415])
    const { rows } = await local.pg.query<{ filename: string; path: string }>("select filename, path from research_supplements order by created_at")
    expect(rows.map((r) => r.filename)).toEqual(["data.csv", "photo.webp"])
    expect(local.files.get(`research/${rows[1].path}`)!.includes("PRIVATE-PLACE")).toBe(false)
  })
})

describe("reading", () => {
  let supplement = ""
  beforeAll(async () => {
    await signIn(author)
    await change("declare", { p_id: paper, p: { original: true, rights: true, ethics: true, holder: "Asha Test" } })
    await change("submit", { p_id: paper, p_message: null })
    const admin = await local.createUser("admin@kalyan.test", { role: "admin" })
    // The local sign-in gives one-step sessions; two-step sign-in is tested in permissions.test.ts.
    await local.pg.query("update research_settings set require_staff_mfa = false")
    await signIn(admin)
    for (const p_action of ["screen", "approve", "publish"]) await change("decide", { p_id: paper, p_action, p_message: null, p_internal: null })
    supplement = (await local.pg.query<{ id: string }>("select id from research_supplements limit 1")).rows[0].id
  })

  it("a guest gets pages 1 and 2, as text and picture, and is asked to sign in for page 3", async () => {
    await signIn(null)
    for (const n of [1, 2]) {
      expect((await (await page(n)).json()).text).toContain(`Marker page ${n}`)
      const picture = await page(n, "?image=1")
      expect([picture.status, picture.headers.get("content-type"), picture.headers.get("cache-control")]).toEqual([200, "image/webp", "private, no-store"])
    }
    for (const query of ["", "?image=1", "?no=1", "?no=1&image=1", "?image=1&page=1", "?version="]) {
      const refused = await page(3, query)
      expect([query, refused.status === 401 || refused.status === 404]).toEqual([query, true])
      expect(await refused.text()).not.toContain("Marker")
    }
    for (const n of ["03", "3.0", "3e0", "0x3", "-3", "٣", "1/../3"]) expect([400, 401, 404]).toContain((await page(n)).status)
  })
  it("the same address works after signing in", async () => {
    await signIn(reader)
    expect((await (await page(3)).json()).text).toContain("Marker page 3")
    expect((await page(4, "?image=1")).status).toBe(200)
    expect((await page(5)).status).toBe(404)
  })
  it("a forged or ended session counts as a guest", async () => {
    await signIn(reader)
    for (const [name, value] of jar) jar.set(name, value.slice(0, -30) + "A".repeat(30))
    expect([401, 404]).toContain((await page(3)).status)
    await signIn(reader)
    await local.pg.query(`update profiles set status = 'suspended' where id = '${reader.id}'`)
    expect((await page(3)).status).toBe(403)
    await local.pg.query(`update profiles set status = 'active' where id = '${reader.id}'`)
  })
  it("the original downloads only for signed-in readers, as an attachment", async () => {
    const { GET } = await import("@/app/api/research/papers/[id]/file/route")
    const get = (query = "") => GET(request(`/x${query}`), at({ id: paper }))
    await signIn(null)
    expect([(await get()).status, (await get(`?supplement=${supplement}`)).status]).toEqual([401, 401])
    await signIn(reader)
    const file = await get()
    expect([file.status, file.headers.get("content-disposition")]).toEqual([200, 'attachment; filename="a-paper-with-a-real-file-v1.pdf"'])
    expect(Buffer.from(await file.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-")
    expect((await get(`?supplement=${supplement}`)).headers.get("content-type")).toBe("text/csv")
    expect((await get("?supplement=../../etc")).status).toBe(404)
  })
  it("counts real readers, not machines", async () => {
    later.length = 0
    await signIn(null)
    await page(1)
    await page(1)
    expect(later.length).toBe(2)
    for (const work of later) await work()
    expect((await local.pg.query<{ n: number }>(`select read_count as n from research_papers where id = '${paper}'`)).rows[0].n).toBe(1)
    const row = (await local.pg.query<{ reader: string }>("select reader from research_reads")).rows[0]
    expect(row.reader).not.toContain("203")
    later.length = 0
    const { GET } = await import("@/app/api/research/papers/[id]/pages/[page]/route")
    await GET(request("/x", { headers: { "user-agent": "Googlebot/2.1" } }), at({ id: paper, page: "1" }))
    expect(later.length).toBe(0)
  })
  it("changes are checked again on the server, whatever the browser sent", async () => {
    const { change: act } = await import("@/lib/research/actions")
    expect(await act("nothing" as "join", {} as never)).toMatchObject({ ok: false })
    expect(await act("__proto__" as "join", {} as never)).toMatchObject({ ok: false })
    expect(await act("bookmark", { p_paper: "x' or 1=1", p_on: true })).toMatchObject({ ok: false })
    await signIn(author)
    const profile = { name: "Asha Test", expertise: [], interests: [], links: [{ label: "Site", url: "javascript:alert(1)" }], isPublic: true, showMetrics: true, allowFollow: true }
    expect(await act("profile", { p: profile })).toMatchObject({ ok: false, message: expect.stringMatching(/web address/) })
    await signIn(null)
    expect(await act("bookmark", { p_paper: paper, p_on: true })).toMatchObject({ ok: false, needs: "sign-in" })
  })
})

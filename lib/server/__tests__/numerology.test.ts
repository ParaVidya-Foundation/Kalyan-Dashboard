import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { BUILT_IN } from "@/lib/numerology/content"
import { buildReport } from "@/lib/numerology/report"
import { connectLab, type Lab, type User } from "@/test/support/connect"

/** Saved Lo Shu reports, sharing and the editors' changes, through the real handlers and the real database rules. All people and dates are made up. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void jar.set(name, value) }),
  headers: async () => new Headers(),
}))
// Each call is a request of its own.
vi.mock("react", async (original) => ({ ...(await original<object>()), cache: <T>(fn: T) => fn }))

let lab: Lab
let asha: User, ravi: User, admin: User
async function as(user: User | null) {
  jar.clear()
  if (!user) return
  const { createSupabaseServerClient } = await import("../supabase")
  const { error } = await (await createSupabaseServerClient()).auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw error
}
let visitor = 0
const request = (method = "GET", body?: unknown, { from = "http://localhost", query = "" } = {}) =>
  new Request(`http://localhost/x${query}`, { method, headers: { host: "localhost", "x-real-ip": `203.0.113.${(visitor = (visitor + 1) % 250)}`, ...(method !== "GET" && { origin: from, "content-type": "application/json" }) }, ...(body !== undefined && { body: JSON.stringify(body) }) })
const reply = async (r: Response) => ({ status: r.status, body: await r.json(), cache: r.headers.get("cache-control") })
const reports = () => import("@/app/api/numerology/reports/route")
const save = async (body: object, from?: string) => reply(await (await reports()).POST(request("POST", body, { from })))
const list = async () => reply(await (await reports()).GET(request()))
const one = async (method: "GET" | "DELETE" | "PATCH", id: string, body?: object) => reply(await (await import("@/app/api/numerology/reports/[id]/route"))[method](request(method, body), { params: Promise.resolve({ id }) }))
const change = async (body: object) => reply(await (await import("@/app/api/admin/numerology/route")).POST(request("POST", body)))
const published = async () => (await import("../numerology")).publishedContent()
const shared = async (token: string) => (await import("../numerology")).sharedReport(token)
const rest = (user: User | null, path: string, init: RequestInit = {}) =>
  fetch(`${lab.local.url}/rest/v1/${path}`, { ...init, headers: { apikey: lab.local.env.SUPABASE_PUBLISHABLE_KEY!, ...(user && { authorization: `Bearer ${lab.local.token(user, "aal1")}` }), "content-type": "application/json" } })
const INPUT = { date: "1988-06-23", method: "date-only", label: "Example" }

beforeAll(async () => {
  lab = await connectLab()
  for (const [name, value] of Object.entries(lab.local.env)) vi.stubEnv(name, value)
  ;[asha, ravi, admin] = [await lab.local.createUser("asha@kalyan.test", { name: "Asha" }), await lab.local.createUser("ravi@kalyan.test", { name: "Ravi" }), await lab.local.createUser("ada@kalyan.test", { name: "Ada", role: "admin" } as never)]
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await lab?.close()
})

describe("saved reports", () => {
  it("are refused for guests, other sites and wrong dates", async () => {
    await as(null)
    expect((await save(INPUT)).status).toBe(401)
    expect((await list()).status).toBe(401)
    await as(asha)
    expect((await save(INPUT, "https://elsewhere.example")).status).toBe(403)
    for (const bad of [{ date: "2023-02-29" }, { date: "2999-01-01" }, { date: "" }, { method: "invented" }, { label: "  " }, { report: {} }]) expect((await save({ ...INPUT, ...bad })).status, JSON.stringify(bad)).toBe(400)
    expect((await list()).body.reports).toEqual([])
  })
  it("are calculated by the server, kept as they were, and seen by their owner only", async () => {
    await as(asha)
    const { status, body, cache } = await save(INPUT)
    expect([status, cache]).toEqual([200, "private, no-store"])
    const id = body.saved.id
    const opened = await one("GET", id)
    expect(opened.body.report).toEqual(JSON.parse(JSON.stringify(buildReport("1988-06-23", "date-only", BUILT_IN))))
    expect(opened.body.saved).toMatchObject({ label: "Example", date: "1988-06-23", method: "date-only", methodVersion: 1, content: BUILT_IN.version, shareToken: null })
    await as(ravi)
    expect([(await one("GET", id)).status, (await one("DELETE", id)).status, (await one("PATCH", id, { share: true })).status]).toEqual([404, 404, 404])
    expect((await list()).body.reports).toEqual([])
    // Nor by an administrator, nor through the Data API.
    expect(await (await rest(admin, "numerology_reports?select=id")).json()).toEqual([])
    expect((await rest(null, "numerology_reports?select=id")).ok).toBe(false)
    expect((await rest(asha, "numerology_reports", { method: "POST", body: JSON.stringify({ user_id: asha.id, label: "x", birth_date: "1990-01-01", method_id: "m", method_version: 1, content_version: "v", report: { fake: true } }) })).ok).toBe(false)
    expect((await rest(asha, `numerology_reports?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ report: { fake: true } }) })).ok).toBe(false)
  })
  it("are public only through a link the owner made, without the date unless it was included", async () => {
    await as(asha)
    const id = (await list()).body.reports[0].id
    const token = (await one("PATCH", id, { share: true })).body.saved.shareToken
    const hidden = await shared(token)
    expect(hidden!.result.counts[8]).toBe(2)
    expect(JSON.stringify(hidden)).not.toMatch(/1988|Example|"steps":\[\{/)
    expect(hidden!.result).toMatchObject({ date: "", digits: [], placed: [] })
    const second = (await one("PATCH", id, { share: true, withDate: true })).body.saved.shareToken
    expect(await shared(token)).toBeNull()
    expect((await shared(second))!.result.date).toBe("1988-06-23")
    await one("PATCH", id, { share: false })
    for (const t of [second, "not-a-token", crypto.randomUUID()]) expect(await shared(t)).toBeNull()
  })
  it("stop at 50, and can be deleted", async () => {
    await lab.sql(`insert into public.numerology_reports (user_id, label, birth_date, method_id, method_version, content_version, report) select '${ravi.id}', 'n' || i, '1990-01-01', 'm', 1, 'v', '{}' from generate_series(1, 50) i`)
    await as(ravi)
    expect(await save(INPUT)).toMatchObject({ status: 409, body: { error: expect.stringMatching(/up to 50/) } })
    expect((await one("DELETE", (await list()).body.reports[0].id)).status).toBe(200)
    expect((await save(INPUT)).status).toBe(200)
  })
})

describe("the content", () => {
  const first = BUILT_IN.number.find((n) => n.n === 1)!
  const edited = { ...first, meaning: "A changed meaning, for this test only." }
  it("can be changed by administrators only", async () => {
    for (const user of [null, asha]) {
      await as(user)
      expect((await change({ action: "publish", kind: "number", key: first.id, data: edited })).status).toBe(404)
    }
    for (const table of ["numerology_content", "numerology_content_revisions"]) for (const user of [null, asha, admin]) expect((await rest(user, `${table}?select=key`)).ok).toBe(false)
  })
  it("shows a draft to nobody, a published change to everybody, and leaves saved reports alone", async () => {
    await as(asha)
    const before = await one("GET", (await list()).body.reports[0].id)
    await as(admin)
    expect((await change({ action: "draft", kind: "number", key: first.id, data: edited })).status).toBe(200)
    expect((await published()).number.find((n) => n.n === 1)!.meaning).toBe(first.meaning)
    expect((await change({ action: "publish", kind: "number", key: first.id, data: edited, note: "Test" })).status).toBe(200)
    const now = await published()
    expect(now.number.find((n) => n.n === 1)!.meaning).toBe(edited.meaning)
    expect(now.version).not.toBe(BUILT_IN.version)
    await as(asha)
    expect((await one("GET", before.body.saved.id)).body).toEqual(before.body)
    await as(admin)
    const { body } = await reply(await (await import("@/app/api/admin/numerology/route")).GET(request("GET", undefined, { query: `?kind=number&key=${first.id}` })))
    expect(body.revisions.map((r: { action: string }) => r.action)).toEqual(["publish", "draft"])
    expect((await change({ action: "reset", kind: "number", key: first.id })).status).toBe(200)
    expect((await published()).number.find((n) => n.n === 1)!.meaning).toBe(first.meaning)
  })
  it("refuses changes that would break a report or change a calculation silently", async () => {
    await as(admin)
    const method = BUILT_IN.method[0]
    const bad: [string, object][] = [
      ["unfinished item", { action: "publish", kind: "number", key: first.id, data: { id: first.id } }],
      ["other id", { action: "publish", kind: "number", key: "number-2", data: edited }],
      ["a number twice", { action: "publish", kind: "number", key: first.id, data: { ...edited, n: 2 } }],
      ["unknown source", { action: "publish", kind: "number", key: first.id, data: { ...edited, sources: ["nowhere"] } }],
      ["same version, other rule", { action: "publish", kind: "method", key: method.id, data: { ...method, adds: ["driver"] } }],
      ["hiding a number", { action: "hide", kind: "number", key: first.id }],
      ["hiding a used source", { action: "hide", kind: "source", key: "kalyan-themes" }],
    ]
    for (const [why, body] of bad) expect((await change(body)).status, why).toBe(400)
    const other = BUILT_IN.method[1]
    expect((await change({ action: "hide", kind: "method", key: other.id })).status).toBe(200)
    expect((await change({ action: "hide", kind: "method", key: method.id })).status).toBe(400)
    await as(asha)
    expect((await save({ ...INPUT, method: other.id })).status).toBe(400)
  })
})

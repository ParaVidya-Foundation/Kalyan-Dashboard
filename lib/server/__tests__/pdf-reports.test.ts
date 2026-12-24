import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { connectLab, type Lab, type User } from "@/test/support/connect"

/** The report history through the real handlers and the real database rules. All people and dates are made up. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void jar.set(name, value) }),
  headers: async () => new Headers(),
}))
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
const request = (method = "GET", body?: unknown, from = "http://localhost") =>
  new Request("http://localhost/x", { method, headers: { host: "localhost", ...(method !== "GET" && { origin: from, "content-type": "application/json" }) }, ...(body !== undefined && { body: JSON.stringify(body) }) })
const reply = async (r: Response) => ({ status: r.status, body: await r.json(), cache: r.headers.get("cache-control") })
const keep = async (body: unknown, from?: string) => reply(await (await import("@/app/api/reports/route")).POST(request("POST", body, from)))
const list = async () => reply(await (await import("@/app/api/reports/route")).GET(request()))
const remove = async (id: string) => reply(await (await import("@/app/api/reports/[id]/route")).DELETE(request("DELETE"), { params: Promise.resolve({ id }) }))
const rest = (user: User | null, path: string, init: RequestInit = {}) =>
  fetch(`${lab.local.url}/rest/v1/${path}`, { ...init, headers: { apikey: lab.local.env.SUPABASE_PUBLISHABLE_KEY!, ...(user && { authorization: `Bearer ${lab.local.token(user, "aal1")}` }), "content-type": "application/json" } })

const INPUT = { name: "Example", gender: "female", date: "1988-06-23", time: "14:20", place: { name: "Pune", latitude: 18.5204, longitude: 73.8567, timezone: "Asia/Kolkata" } }
const ORDER = { kinds: ["wealth", "career"], input: INPUT, options: { ayanamsa: "lahiri" }, pages: 14 }

beforeAll(async () => {
  lab = await connectLab()
  for (const [name, value] of Object.entries(lab.local.env)) vi.stubEnv(name, value)
  ;[asha, ravi, admin] = [await lab.local.createUser("asha@kalyan.test", { name: "Asha" }), await lab.local.createUser("ravi@kalyan.test", { name: "Ravi" }), await lab.local.createUser("ada@kalyan.test", { name: "Ada", role: "admin" } as never)]
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await lab?.close()
})

describe("the history of PDF reports", () => {
  let id = ""
  it("is closed to guests and other sites, and refuses what isn't a report", async () => {
    await as(null)
    for (const r of [await list(), await keep(ORDER), await remove(crypto.randomUUID())]) expect(r.status).toBe(401)
    await as(asha)
    expect((await keep(ORDER, "https://elsewhere.example")).status).toBe(403)
    for (const bad of [{ ...ORDER, kinds: [] }, { ...ORDER, kinds: ["lottery"] }, { ...ORDER, kinds: ["match"] }, { ...ORDER, partner: INPUT }, { ...ORDER, pages: 0 }, { ...ORDER, file: "x" }, { ...ORDER, input: { ...INPUT, date: "1988-02-31" } }]) expect((await keep(bad)).status, JSON.stringify(bad)).toBe(400)
  })
  it("keeps what is needed to make the report again", async () => {
    await as(asha)
    const first = await keep(ORDER)
    expect(first).toMatchObject({ status: 200, cache: "private, no-store", body: { report: { kinds: ["career", "wealth"], input: INPUT, options: { ayanamsa: "lahiri" }, partner: null, pages: 14, current: true } } })
    id = first.body.report.id
    expect((await keep({ ...ORDER, kinds: ["match"], partner: { ...INPUT, name: "Other" } })).body.report.partner.name).toBe("Other")
    expect((await list()).body.reports.map((r: { kinds: string[] }) => r.kinds.join())).toEqual(["match", "career,wealth"])
    await lab.sql(`update public.pdf_reports set engine_version = '0.9' where id = '${id}'`)
    expect((await list()).body.reports[1].current).toBe(false)
  })
  it("is seen and deleted by its owner alone", async () => {
    for (const other of [ravi, admin]) {
      await as(other)
      expect((await list()).body.reports).toEqual([])
      expect((await remove(id)).status).toBe(404)
      expect(await (await rest(other, "pdf_reports?select=id")).json()).toEqual([])
    }
    expect((await rest(null, "pdf_reports?select=id")).ok).toBe(false)
    // Nobody writes past the server's checks.
    expect((await rest(asha, "pdf_reports", { method: "POST", body: JSON.stringify({ user_id: asha.id, kinds: ["full"], input: {}, engine_version: "1", reports_version: "1", pages: 1 }) })).ok).toBe(false)
    expect((await rest(asha, `pdf_reports?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ pages: 2 }) })).ok).toBe(false)
    await as(asha)
    expect((await remove("nonsense")).status).toBe(404)
    expect((await remove(id)).status).toBe(200)
    expect((await list()).body.reports).toHaveLength(1)
  })
  it("is part of the copy of one's data and goes with the birth data", async () => {
    await as(asha)
    const copy = await reply(await (await import("@/app/api/account/export/route")).GET())
    expect(copy.body.pdfReports).toHaveLength(1)
    expect(JSON.stringify(copy.body.pdfReports)).not.toContain(asha.id)
    await lab.sql(`insert into public.profile_details (user_id, birth_consent_version) values ('${asha.id}', '2026-12-12') on conflict (user_id) do update set birth_consent_version = '2026-12-12'`)
    expect((await list()).body.reports).toHaveLength(1)
    await lab.sql(`update public.profile_details set birth_consent_version = null where user_id = '${asha.id}'`)
    expect((await list()).body.reports).toEqual([])
  })
  it("holds the newest 60", async () => {
    await lab.sql(`insert into public.pdf_reports (user_id, kinds, input, engine_version, reports_version, pages, created_at) select '${ravi.id}', '{full}', '{}', '1', '1', i, now() - i * interval '1 hour' from generate_series(1, 60) i`)
    await as(ravi)
    const newest = await keep(ORDER)
    const all = (await list()).body.reports
    expect(all).toHaveLength(60)
    expect(all[0].id).toBe(newest.body.report.id)
    expect(all.at(-1).pages).toBe(59)
  })
})

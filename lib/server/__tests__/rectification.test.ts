import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { rectify } from "@/lib/astro/rectification/engine"
import type { RectificationInput } from "@/lib/astro/rectification/schema"
import { connectLab, type Lab, type User } from "@/test/support/connect"

/** Saved rectifications through the real handlers and the real database rules. All people and dates are made up. */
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
const reports = () => import("@/app/api/rectification/reports/route")
const calculate = async (body: unknown, from?: string) => reply(await (await import("@/app/api/rectification/route")).POST(request("POST", body, from)))
const save = async (body: unknown, from?: string) => reply(await (await reports()).POST(request("POST", body, from)))
const list = async () => reply(await (await reports()).GET(request()))
const one = async (method: "GET" | "DELETE" | "PATCH", id: string, body?: object) => reply(await (await import("@/app/api/rectification/reports/[id]/route"))[method](request(method, body), { params: Promise.resolve({ id }) }))
const rest = (user: User | null, path: string, init: RequestInit = {}) =>
  fetch(`${lab.local.url}/rest/v1/${path}`, { ...init, headers: { apikey: lab.local.env.SUPABASE_PUBLISHABLE_KEY!, ...(user && { authorization: `Bearer ${lab.local.token(user, "aal1")}` }), "content-type": "application/json" } })

const INPUT: RectificationInput = {
  birth: { name: "Example", gender: "female", date: "1984-03-09", place: { name: "Pune", latitude: 18.5204, longitude: 73.8567, timezone: "Asia/Kolkata" } },
  window: { mode: "around", time: "14:20", minutes: 15 },
  events: [{ kind: "job", date: "2006-08-01", precision: "day", note: "PRIVATE NOTE" }, { kind: "marriage", date: "2010-12-05", precision: "day" }, { kind: "child", date: "2013-02-19", precision: "weeks" }],
  methods: ["parashari"],
}
const SAVE = { request: INPUT, label: "First try", consent: true }

beforeAll(async () => {
  lab = await connectLab()
  for (const [name, value] of Object.entries(lab.local.env)) vi.stubEnv(name, value)
  ;[asha, ravi, admin] = [await lab.local.createUser("asha@kalyan.test", { name: "Asha" }), await lab.local.createUser("ravi@kalyan.test", { name: "Ravi" }), await lab.local.createUser("ada@kalyan.test", { name: "Ada", role: "admin" } as never)]
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await lab?.close()
})

describe("rectification", () => {
  let id = ""
  it("is refused for guests, other sites and impossible requests", async () => {
    await as(null)
    for (const r of [await calculate(INPUT), await save(SAVE), await list(), await one("GET", crypto.randomUUID())]) expect(r.status).toBe(401)
    await as(asha)
    expect((await calculate(INPUT, "https://elsewhere.example")).status).toBe(403)
    expect((await calculate({ ...INPUT, events: [] })).status).toBe(400)
    expect((await calculate({ ...INPUT, events: [{ kind: "job", date: "2150-01-01", precision: "day" }] })).status).toBe(400)
    for (const bad of [{ consent: false }, { label: " " }, { result: {} }]) expect((await save({ ...SAVE, ...bad })).status).toBe(400)
    expect((await list()).body.reports).toEqual([])
  })
  it("calculates without storing, and saves what the server calculated", async () => {
    const { status, body, cache } = await calculate(INPUT)
    expect([status, cache]).toEqual([200, "private, no-store"])
    expect(body).toEqual(JSON.parse(JSON.stringify(rectify(INPUT))))
    expect((await list()).body.reports).toEqual([])
    id = (await save(SAVE)).body.saved.id
    const kept = (await one("GET", id)).body
    expect(kept).toMatchObject({ request: INPUT, saved: { label: "First try", confirmed: null } })
    expect(kept.result).toEqual(body)
  })
  it("belongs to its owner only", async () => {
    await as(ravi)
    expect([(await one("GET", id)).status, (await one("DELETE", id)).status, (await one("PATCH", id, { confirm: null })).status]).toEqual([404, 404, 404])
    expect((await list()).body.reports).toEqual([])
    for (const user of [ravi, admin]) expect(await (await rest(user, "rectification_reports?select=id,request")).json()).toEqual([])
    expect((await rest(null, "rectification_reports?select=id")).ok).toBe(false)
    // Not even the owner can change it or store a made-up one past the server.
    expect((await rest(asha, `rectification_reports?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ confirmed_time: "01:00:00" }) })).ok).toBe(false)
    expect((await rest(asha, "rectification_reports", { method: "POST", body: JSON.stringify({ user_id: asha.id, label: "x", request: {}, result: {}, engine_version: "1", rules_version: "1" }) })).ok).toBe(false)
  })
  it("keeps a confirmed time beside the original, inside the searched range only", async () => {
    await as(asha)
    for (const time of ["14:00", "14:36", "25:00"]) expect((await one("PATCH", id, { confirm: { date: "1984-03-09", time } })).status, time).toBe(400)
    expect((await one("PATCH", id, { confirm: { date: "1984-03-09", time: "14:23:10" } })).body.saved.confirmed).toMatchObject({ date: "1984-03-09", time: "14:23:10" })
    const kept = (await one("GET", id)).body
    expect(kept.request.window.time).toBe("14:20")
    expect((await one("PATCH", id, { confirm: null })).body.saved.confirmed).toBeNull()
  })
  it("is part of the copy of one's data and goes with the birth data", async () => {
    const copy = await reply(await (await import("@/app/api/account/export/route")).GET())
    expect(copy.body.rectificationReports).toHaveLength(1)
    expect(copy.body.rectificationReports[0].request.events[0].note).toBe("PRIVATE NOTE")
    await as(ravi)
    expect(JSON.stringify((await reply(await (await import("@/app/api/account/export/route")).GET())).body)).not.toContain("PRIVATE NOTE")
    await as(asha)
    await lab.sql(`insert into public.profile_details (user_id, birth_consent_version) values ('${asha.id}', '2026-12-12') on conflict (user_id) do update set birth_consent_version = '2026-12-12'`)
    expect((await list()).body.reports).toHaveLength(1)
    await lab.sql(`update public.profile_details set birth_consent_version = null where user_id = '${asha.id}'`)
    expect((await list()).body.reports).toEqual([])
  })
  it("stops at 20, and can be deleted", async () => {
    await lab.sql(`insert into public.rectification_reports (user_id, label, request, result, engine_version, rules_version) select '${ravi.id}', 'n' || i, '{}', '{}', '1', '1' from generate_series(1, 20) i`)
    await as(ravi)
    expect(await save(SAVE)).toMatchObject({ status: 409, body: { error: expect.stringMatching(/up to 20/) } })
    expect((await one("DELETE", (await list()).body.reports[0].id)).status).toBe(200)
    expect((await save(SAVE)).status).toBe(200)
  })
})

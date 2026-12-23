import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { AccountChart } from "@/lib/account/details"
import { connectLab, type Lab, type User } from "@/test/support/connect"

/** Kundli Cloud through the real handlers and the real database rules. All people are made up. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })
const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void jar.set(name, value) }),
  headers: async () => new Headers(),
}))
vi.mock("react", async (original) => ({ ...(await original<object>()), cache: <T>(fn: T) => fn }))

let lab: Lab
let asha: User, ravi: User
/** Every call is a new sign-in, like another device. */
async function as(user: User | null) {
  jar.clear()
  if (!user) return
  const { createSupabaseServerClient } = await import("../supabase")
  const { error } = await (await createSupabaseServerClient()).auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw error
}
const request = (method: string, body?: unknown, origin = "http://localhost") => new Request("http://localhost/x", { method, headers: { host: "localhost", origin, "content-type": "application/json" }, ...(body !== undefined && { body: JSON.stringify(body) }) })
const reply = async (r: Response) => ({ status: r.status, body: (await r.json()) as { chart?: AccountChart; charts?: AccountChart[]; error?: string } })
const all = () => import("@/app/api/account/charts/route")
const post = async (body: unknown, origin?: string) => reply(await (await all()).POST(request("POST", body, origin)))
const list = async () => (await reply(await (await all()).GET())).body.charts!
const one = async (method: "PATCH" | "DELETE", id: string, body?: unknown) => reply(await (await import("@/app/api/account/charts/[id]/route"))[method](request(method, body), { params: Promise.resolve({ id }) }))
const kundli = (name: string, time = "05:45", tags?: string[]) => ({ input: { name, gender: "female", date: "1990-06-15", time, place: { name: "Jaipur", latitude: 26.9124, longitude: 75.7873, timezone: "Asia/Kolkata" } }, options: { ayanamsa: "raman", nodeType: "true" }, tags })

beforeAll(async () => {
  lab = await connectLab()
  for (const [name, value] of Object.entries(lab.local.env)) vi.stubEnv(name, value)
  asha = await lab.local.createUser("asha@kalyan.test", { name: "Asha" })
  ravi = await lab.local.createUser("ravi@kalyan.test", { name: "Ravi" })
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await lab?.close()
})

describe("Kundli Cloud", () => {
  it("refuses guests, other sites and impossible births", async () => {
    await as(null)
    expect((await post(kundli("Meera"))).status).toBe(401)
    await as(asha)
    expect((await post(kundli("Meera"), "https://elsewhere.example")).status).toBe(403)
    expect((await post(kundli("Meera", "25:99"))).status).toBe(400)
    expect(await list()).toEqual([])
  })

  it("keeps a kundli with its settings and folders, once, for every sign-in of its owner", async () => {
    await as(asha)
    expect((await post(kundli("Meera", "05:45", ["family", " family ", ""]))).status).toBe(200)
    await post(kundli("Dev"))
    // The same one again only moves to the top.
    await post(kundli("meera"))
    await as(asha)
    const charts = await list()
    expect(charts.map((c) => c.input.name)).toEqual(["Meera", "Dev"])
    expect(charts[0]).toMatchObject({ options: { ayanamsa: "raman", nodeType: "true" }, tags: ["family"], input: { time: "05:45", place: { latitude: 26.9124 } } })
    expect(charts[0].summary?.lagna).toBeTruthy()
  })

  it("changes in place, and refuses a second copy", async () => {
    const [meera, dev] = await list()
    const changed = await one("PATCH", meera.id, { chart: kundli("Meera", "06:10"), tags: ["client"] })
    expect(changed.body.chart).toMatchObject({ id: meera.id, input: { time: "06:10" }, tags: ["client"] })
    expect((await one("PATCH", dev.id, { chart: kundli("Meera", "06:10") })).status).toBe(409)
    expect((await one("PATCH", dev.id, { tags: [] })).body.chart?.tags).toEqual([])
    expect(await list()).toHaveLength(2)
  })

  it("is closed to everybody else", async () => {
    const [mine] = await list()
    await as(ravi)
    expect(await list()).toEqual([])
    expect((await one("PATCH", mine.id, { tags: ["x"] })).status).toBe(404)
    expect((await one("DELETE", mine.id)).status).toBe(404)
    await as(asha)
    expect(await list()).toHaveLength(2)
  })

  it("holds 500 and then says so, and deletes", async () => {
    await lab.sql(`insert into birth_charts (user_id, name, gender, birth_date, birth_time, place_name, latitude, longitude, timezone) select '${asha.id}', 'Person ' || n, 'other', '1990-01-01', '10:00', 'Pune', 18.5, 73.9, 'Asia/Kolkata' from generate_series(1, 498) n`)
    const started = performance.now()
    const charts = await list()
    expect(charts).toHaveLength(500)
    expect(performance.now() - started).toBeLessThan(5000)
    expect((await post(kundli("One too many"))).status).toBe(409)
    expect((await one("DELETE", charts[0].id)).status).toBe(200)
    expect((await post(kundli("One too many"))).status).toBe(200)
  })
})

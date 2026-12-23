import { readFileSync } from "node:fs"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { REFUSALS, TITLES } from "@/lib/connect/messages"
import { connectLab, type Lab, type User } from "@/test/support/connect"

/** The bell, pictures, covers and the server actions, through the real handlers. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void jar.set(name, value) }),
  headers: async () => new Headers(),
}))

/** There is no request for work to follow here; planning has its own tests (lib/server/__tests__/notices.test.ts). */
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }))

type Member = User & { slug: string }
let lab: Lab
let owner: Member, friend: Member, stranger: Member, blocked: Member
let picture: Uint8Array<ArrayBuffer>

async function as(user: User | null) {
  jar.clear()
  if (!user) return
  const { createSupabaseServerClient } = await import("../../supabase")
  const { error } = await (await createSupabaseServerClient()).auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw error
}
const request = (init: RequestInit & { from?: string } = {}) =>
  new Request("http://localhost/x", { ...init, headers: { host: "localhost", "user-agent": "Mozilla/5.0 Test", "x-real-ip": "203.0.113.9", ...(init.method ? { origin: init.from ?? "http://localhost" } : {}) } })
const cover = async (method: "POST" | "DELETE", body?: Uint8Array<ArrayBuffer>, from?: string) => (await import("@/app/api/account/cover/route"))[method](request({ method, body, from }))
const image = async (kind: string, slug = owner.slug) => (await import("@/app/api/people/[slug]/[image]/route")).GET(request(), { params: Promise.resolve({ slug, image: kind }) })
const actions = () => import("@/lib/connect/actions")
const covers = () => [...lab.local.files.keys()].filter((k) => k.includes("/cover/"))

beforeAll(async () => {
  lab = await connectLab()
  for (const [name, value] of Object.entries(lab.local.env)) vi.stubEnv(name, value)
  await lab.noLimits()
  ;[owner, friend, stranger, blocked] = [await lab.member("Ola Owner"), await lab.member("Fia Friend"), await lab.member("Sten Stranger"), await lab.member("Bo Blocked")]
  await lab.connect(friend, owner)
  await lab.good(owner, "research_block", { p_researcher: blocked.id, p_on: true })
  picture = new Uint8Array(await sharp({ create: { width: 900, height: 700, channels: 3, background: "#b45309" } }).jpeg().withExif({ IFD0: { Copyright: "Hidden note" } }).toBuffer())
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await lab?.close()
})

describe("covers", () => {
  it("are refused from guests, other sites and for files that aren't pictures", async () => {
    await as(null)
    expect((await cover("POST", picture)).status).toBe(401)
    await as(owner)
    expect((await cover("POST", picture, "https://evil.test")).status).toBe(403)
    expect((await cover("POST", new TextEncoder().encode("<svg onload=alert(1)>"))).status).toBe(415)
    expect((await cover("POST", new Uint8Array(4_200_000))).status).toBe(413)
    expect(covers()).toEqual([])
  })
  it("are re-encoded without their hidden data, and replace the one before", async () => {
    await as(owner)
    expect((await cover("POST", picture)).status).toBe(200)
    const [first] = covers()
    const saved = await sharp(lab.local.files.get(first)!).metadata()
    expect([saved.format, saved.width, saved.height, saved.exif]).toEqual(["webp", 1600, 400, undefined])
    expect((await cover("POST", picture)).status).toBe(200)
    expect(covers()).toHaveLength(1)
    expect(covers()[0]).not.toBe(first)
  })
  it("are shown to exactly the people the profile is shown to", async () => {
    const seen = async () => {
      const out: number[] = []
      for (const who of [owner, friend, stranger, blocked, null]) {
        await as(who)
        out.push((await image("cover")).status)
      }
      return out
    }
    const save = (over: object) => lab.good(owner, "connect_profile_save", { p: lab.profile("Ola Owner", over) })
    expect(await seen()).toEqual([200, 200, 200, 404, 200])
    await save({ audience: "members" })
    expect(await seen()).toEqual([200, 200, 200, 404, 404])
    await save({ privacy: { cover: "followers" } })
    expect(await seen()).toEqual([200, 200, 404, 404, 404])
    await save({ audience: "private" })
    expect(await seen()).toEqual([200, 404, 404, 404, 404])
    await save({})
    const response = await image("cover")
    expect([response.headers.get("cache-control"), response.headers.get("x-content-type-options")]).toEqual(["private, max-age=300", "nosniff"])
    expect((await image("passport")).status).toBe(404)
  })
  it("can be removed, and go when the account goes", async () => {
    await as(owner)
    const { deleteCovers } = await import("../cover")
    lab.local.files.set(`avatars/${owner.id}/cover/left-over.webp`, Buffer.from("x"))
    lab.local.files.set(`avatars/${friend.id}/cover/other.webp`, Buffer.from("x"))
    expect((await cover("DELETE")).status).toBe(200)
    expect((await image("cover")).status).toBe(404)
    expect(await deleteCovers(owner.id)).toBe(true)
    expect(covers()).toEqual([`avatars/${friend.id}/cover/other.webp`])
  })
})

describe("the bell", () => {
  const bell = async () => (await import("@/app/api/notifications/route")).GET(request())
  it("answers only signed-in people, with their own news, and is never cached", async () => {
    await as(null)
    expect((await bell()).status).toBe(401)
    await as(friend)
    const response = await bell()
    const news = await response.json()
    expect(response.headers.get("cache-control")).toMatch(/no-store/)
    expect([news.unread, news.items.map((n: any) => n.kind)]).toEqual([1, ["follower"]])
    await as(stranger)
    expect((await (await bell()).json()).unread).toBe(0)
  })
  it("marks read, and only one's own", async () => {
    const [note] = await lab.notes(friend)
    const { change } = await actions()
    await as(stranger)
    await change("read", { p_id: note.id, p_read: true })
    expect((await lab.notes(friend))[0].read).toBe(false)
    await as(friend)
    expect((await change("read", { p_id: null, p_read: true })).ok).toBe(true)
    expect((await (await bell()).json()).unread).toBe(0)
  })
})

describe("actions", () => {
  it("check what they are sent, and don't let one person act for another", async () => {
    const { change } = await actions()
    await as(null)
    expect(await change("follow", { p_user: stranger.id, p_on: true })).toMatchObject({ ok: false, needs: "sign-in" })
    await as(stranger)
    expect((await change("toString" as "follow", { p_user: stranger.id, p_on: true })).ok).toBe(false)
    expect((await change("follow", { p_user: "not-an-id", p_on: true })).ok).toBe(false)
    expect((await change("username", { p_slug: "Not Valid!" })).ok).toBe(false)
    expect((await change("profileAudience", { p_audience: "followers" as never })).ok).toBe(false)
    // The answer is what the database stored.
    expect(await change("follow", { p_user: owner.id, p_on: true })).toMatchObject({ ok: true, data: { following: true } })
    expect(await change("follow", { p_user: owner.id, p_on: false })).toMatchObject({ ok: true, data: { following: false } })
    expect((await change("restrict", { p_user: owner.id, p_kind: "suspension", p_on: true, p_reason: "Because I say so" })).ok).toBe(false)
    expect((await change("profile", { p: { ...lab.profile("Sten"), links: [{ label: "x", url: "javascript:alert(1)" }] } as never })).ok).toBe(false)
  })

  it("work out a shared chart on the server, from the person's own saved details", async () => {
    const { shareBirth } = await actions()
    const share = (over: object) => ({ date: "private", time: "private", place: "private", chart: "private", placements: "private", show: [], ...over }) as Parameters<typeof shareBirth>[0]
    await as(owner)
    expect(await shareBirth(share({ chart: "public" }))).toMatchObject({ ok: false, message: "Add your birth details to your account first." })

    const { computeBirthChart } = await import("@/lib/astro/chart")
    const { saveAccountChart } = await import("../../profile-data")
    const input = { name: "Ola Test", gender: "female" as const, date: "1971-02-03", time: "04:56", place: { name: "Quietwater Bay", latitude: 12.3456, longitude: 76.5432, timezone: "Asia/Kolkata" } }
    const chart = computeBirthChart(input)
    await lab.sql(`insert into profile_details (user_id, birth_consent_at, birth_consent_version) values ('${owner.id}', now(), '2026-12-12') on conflict (user_id) do update set birth_consent_at = now(), birth_consent_version = '2026-12-12'`)
    expect(await saveAccountChart({ input, options: {} }, chart, true)).toBe("saved")
    // A sign sent along by the browser is ignored.
    expect((await shareBirth({ ...share({ chart: "followers", placements: "public", show: ["Moon"] }), signs: { Moon: 11 } } as never))).toMatchObject({ ok: true })

    const moon = chart.planets.find((p) => p.id === "Moon")!.sign
    const raw = async (who: User | "guest" | "server") => (await lab.call(who, "connect_person", { p_slug: owner.slug })).raw
    const guest = await raw("guest")
    expect(JSON.parse(guest).birth).toEqual({ placements: { Moon: moon } })
    expect(Object.keys(JSON.parse(await raw(friend)).birth.chart)).toHaveLength(10)
    for (const who of ["guest", stranger, friend, blocked, owner] as const) expect(await raw(who)).not.toMatch(/Quietwater|1971|12\.34|76\.54|04:56|4:56|Asia\/Kolkata/)
  })
})

it("live updates answer 204 without an account, so the browser stops asking and polls instead", async () => {
  await as(null)
  const { GET } = await import("@/app/api/live/route")
  expect((await GET(request())).status).toBe(204)
})

it("every translated answer is still one the database gives", () => {
  const sql = ["20261218100200_research_functions", "20261219100000_connect_tables", "20261219100100_connect_functions", "20261221100000_connect_follow_only", "20261231100000_real_name_usernames"].map((f) => readFileSync(`supabase/migrations/${f}.sql`, "utf8")).join("\n")
  expect([...REFUSALS, ...TITLES].filter((m) => !sql.includes(m.replace(/'/g, "''")))).toEqual([])
})

describe("live updates", () => {
  /** Reads the stream until every wanted text came, or `ms` passed. */
  async function hear(wanted: string[], act: () => Promise<unknown>, ms = 8000) {
    const stop = new AbortController()
    const { GET } = await import("@/app/api/live/route")
    const response = await GET(new Request("http://localhost/api/live", { signal: stop.signal, headers: { host: "localhost", "x-real-ip": "203.0.113.9" } }))
    if (response.status !== 200) return String(response.status)
    const reader = response.body!.getReader(), text = new TextDecoder()
    let heard = "", acted = false
    const late = setTimeout(() => stop.abort(), ms)
    while (!wanted.every((w) => heard.includes(w))) {
      const { value, done } = await reader.read()
      if (done) break
      heard += text.decode(value)
      if (!acted && heard.includes("event: ready")) { acted = true; await act() }
    }
    clearTimeout(late)
    stop.abort()
    return heard
  }
  it("tell the followed person at once, by name of the event only", async () => {
    await as(stranger)
    const heard = await hear(["event: bell", "event: network"], () => lab.good(friend, "connect_follow", { p_user: stranger.id, p_on: true }))
    expect(heard).toMatch(/event: bell\ndata: 1/)
    expect(heard).toMatch(/event: network\ndata: 1/)
    expect(heard.match(/^data: .*$/gm)!.every((d) => d === "data: 1")).toBe(true)
  })
  it("never reach anybody else, and need an account", async () => {
    await as(blocked)
    expect(await hear(["event: bell"], () => lab.good(stranger, "connect_follow", { p_user: friend.id, p_on: true }), 1500)).not.toMatch(/event: (bell|network)/)
    await as(null)
    expect(await hear([], async () => {})).toBe("204")
  })
  it("a channel of another person is refused by the database's own policy", async () => {
    const { createClient } = await import("@supabase/supabase-js")
    const listen = async (topic: string) => {
      const client = createClient(lab.local.env.SUPABASE_URL, lab.local.env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
      await client.realtime.setAuth(lab.local.token(stranger, "aal1"))
      const status = await new Promise<string>((resolve) => client.channel(topic, { config: { private: true } }).subscribe((s) => resolve(s)))
      await client.removeAllChannels()
      return status
    }
    expect(await listen(`user:${stranger.id}`)).toBe("SUBSCRIBED")
    expect(await listen(`user:${owner.id}`)).toBe("CHANNEL_ERROR")
  })
})

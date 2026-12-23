import { NextRequest } from "next/server"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { startLocalSupabase, type LocalSupabase } from "@/test/support/local-supabase"

/** The settings pages' server side, through the real actions, routes and database. Only Supabase's HTTP layer is imitated. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

type Jar = Map<string, string>
let jar: Jar = new Map()
let agent = ""
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void (value ? jar.set(name, value) : jar.delete(name)) }),
  headers: async () => new Headers({ host: "localhost:3000", "user-agent": agent }),
}))
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`) } }))

let local: LocalSupabase
const actions = () => import("@/lib/account/settings-actions")
const account = () => import("@/lib/account/actions")
const settings = () => import("../settings")
const form = (values: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(values)) f.set(k, v)
  return f
}
const PASSWORD = "made-up-pass-1"
async function signIn(email: string, on = CHROME): Promise<Jar> {
  jar = new Map()
  agent = on
  const { error } = await (await (await import("../supabase")).createRequestAuthClient()).signInWithPassword({ email, password: PASSWORD })
  expect(error).toBeNull()
  return jar
}
const visit = async (path: string) => (await (await import("@/app/auth/confirm/route")).GET(new NextRequest(`http://localhost:3000${path}`))).headers.get("location")!.replace("http://localhost:3000", "")
const sessionsOf = async (id: string) => (await local.pg.query<{ n: number }>("select count(*)::int as n from auth.sessions where user_id = $1", [id])).rows[0].n

beforeAll(async () => {
  local = await startLocalSupabase()
  for (const [name, value] of Object.entries(local.env)) vi.stubEnv(name, value)
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await local?.close()
})
beforeEach(() => {
  jar = new Map()
  agent = CHROME
})

describe("devices", () => {
  it("lists one's own only, marks this one, and ends another", async () => {
    const [asha, ravi] = [await local.createUser("asha@kalyan.test", { password: PASSWORD }), await local.createUser("ravi@kalyan.test", { password: PASSWORD })]
    const phone = await signIn(asha.email, PHONE)
    await signIn(ravi.email)
    const [theirs] = (await (await settings()).loadSessions())!
    const laptop = await signIn(asha.email)
    const mine = (await (await settings()).loadSessions())!
    expect(mine.map((s) => [s.agent, s.current])).toEqual(expect.arrayContaining([[`Kalyan ${CHROME}`, true], [`Kalyan ${PHONE}`, false]]))
    expect(mine).toHaveLength(2)

    // Somebody else's session is out of reach, whatever is sent.
    await (await actions()).endSessionAction(theirs.id)
    expect(await sessionsOf(ravi.id)).toBe(1)
    expect((await (await actions()).endSessionAction("nonsense")).ok).toBe(false)

    expect((await (await actions()).endSessionAction(mine.find((s) => !s.current)!.id)).ok).toBe(true)
    jar = phone
    const { error } = await (await (await import("../supabase")).createRequestAuthClient()).refreshSession()
    expect(error).toBeTruthy()
    jar = laptop
    expect(await (await settings()).loadSessions()).toHaveLength(1)
  })
  it("signs out everywhere else", async () => {
    const user = await local.createUser("many@kalyan.test", { password: PASSWORD })
    for (let i = 0; i < 3; i++) await signIn(user.email)
    expect((await (await account()).signOutOthersAction()).ok).toBe(true)
    expect((await (await settings()).loadSessions())!.map((s) => s.current)).toEqual([true])
  })
  it("shows guests nothing", async () => {
    expect(await (await settings()).loadSessions()).toBeNull()
    expect(await (await settings()).loadSignIn()).toBeNull()
    for (const fn of ["account_sessions", "account_export"]) expect((await fetch(`${local.url}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: local.env.SUPABASE_PUBLISHABLE_KEY, "content-type": "application/json" }, body: "{}" })).status).toBe(403)
  })
})

describe("changing the email address", () => {
  it("asks for the password, then waits for both links", async () => {
    const user = await local.createUser("old@kalyan.test", { password: PASSWORD })
    await signIn(user.email)
    const { changeEmailAction } = await actions()
    const ask = (values: Record<string, string>) => changeEmailAction({ ok: false }, form(values))
    expect(await ask({ email: "new@kalyan.test" })).toMatchObject({ ok: false, fieldErrors: { password: expect.any(String) } })
    expect(await ask({ email: "new@kalyan.test", password: "wrong-pass-1" })).toMatchObject({ ok: false, fieldErrors: { password: "That password is incorrect." } })
    expect(await ask({ email: "nonsense", password: PASSWORD })).toMatchObject({ ok: false, fieldErrors: { email: expect.any(String) } })
    expect(await ask({ email: "old@kalyan.test", password: PASSWORD })).toMatchObject({ ok: false, fieldErrors: { email: expect.any(String) } })
    expect(local.mails).toHaveLength(0)
    expect(await ask({ email: "New@Kalyan.test ", password: PASSWORD })).toMatchObject({ ok: true })
    // The password checks leave no extra devices behind.
    expect(await sessionsOf(user.id)).toBe(1)

    const [first, second] = [...local.mails]
    expect([first.to, second.to]).toEqual(["old@kalyan.test", "new@kalyan.test"])
    expect((await local.pg.query("select 1 from auth.users where email = 'new@kalyan.test'")).rows).toHaveLength(0)
    expect(await visit(`/auth/confirm?type=email_change&token_hash=${first.token_hash}`)).toBe("/settings?email=half")
    expect(await visit(`/auth/confirm?type=email_change&token_hash=${second.token_hash}`)).toBe("/settings?email=changed")
    expect((await local.pg.query<{ id: string }>("select id from auth.users where email = 'new@kalyan.test'")).rows[0].id).toBe(user.id)
    expect(await visit(`/auth/confirm?type=email_change&token_hash=${second.token_hash}`)).toBe("/settings?email=failed")
  })
  it("understands the default links, and leaves other links as they were", async () => {
    expect(await visit("/auth/confirm?next=%2Fsettings&message=Confirmation+link+accepted")).toBe("/settings?email=half")
    expect(await visit("/auth/confirm?next=%2Fsettings&error=access_denied")).toBe("/settings?email=failed")
    expect(await visit("/auth/confirm?type=signup&token_hash=x")).toBe("/login?error=link")
  })
})

describe("connected accounts", () => {
  const land = async (url: string) => (await (await import("@/app/auth/callback/route")).GET(new NextRequest(url, { headers: { host: "localhost:3000" } }))).headers.get("location")!.replace("http://localhost:3000", "")
  async function connect(email: string) {
    const r = await (await actions()).connectProviderAction({ ok: false }, form({ provider: "google", password: PASSWORD }))
    expect(r).toMatchObject({ ok: true, url: expect.stringContaining("/auth/v1/") })
    const q = new URL(r.url!).searchParams
    const back = await fetch(`${local.url}/auth/v1/callback?${new URLSearchParams({ provider: "google", redirect_to: q.get("redirect_to")!, code_challenge: q.get("code_challenge")!, link_user: q.get("link_user")!, email, name: "Mira" })}`, { redirect: "manual" })
    return land(back.headers.get("location")!)
  }
  it("joins one with another address after the password, and lets it go again", async () => {
    const user = await local.createUser("joins@kalyan.test", { password: PASSWORD, name: "Chosen Name" })
    await signIn(user.email)
    expect(await (await actions()).connectProviderAction({ ok: false }, form({ provider: "google", password: "wrong-pass-1" }))).toMatchObject({ ok: false })
    expect(await connect("private@elsewhere.test")).toBe("/settings/connections?connected=google")
    expect(await (await settings()).loadSignIn()).toMatchObject({ email: user.email, hasPassword: true, removable: true, connected: [{ provider: "google", email: "private@elsewhere.test" }] })
    expect((await local.pg.query<{ display_name: string }>("select display_name from profiles where id = $1", [user.id])).rows[0].display_name).toBe("Chosen Name")
    expect(await (await actions()).disconnectProviderAction("google")).toMatchObject({ ok: true })
    expect((await (await settings()).loadSignIn())!.connected).toEqual([])
    expect(await (await actions()).disconnectProviderAction("github")).toMatchObject({ ok: false })
  })
  it("refuses one that belongs to somebody else", async () => {
    const [one, two] = [await local.createUser("one@kalyan.test", { password: PASSWORD }), await local.createUser("two@kalyan.test", { password: PASSWORD })]
    await signIn(one.email)
    await connect("shared@elsewhere.test")
    await signIn(two.email)
    expect(await connect("shared@elsewhere.test")).toBe("/settings/connections?error=taken")
    expect((await (await settings()).loadSignIn())!.connected).toEqual([])
  })
})

describe("privacy and preferences", () => {
  it("changes only what was touched", async () => {
    const user = await local.createUser("quiet@kalyan.test", { password: PASSWORD, name: "Quiet Person" })
    await signIn(user.email)
    const { savePrivacyAction } = await actions()
    const row = async () => (await local.pg.query<Record<string, unknown>>("select name, audience, privacy, show_metrics, allow_follow from researchers where user_id = $1", [user.id])).rows[0]
    const before = await row()
    expect(await savePrivacyAction({ allowFollow: false })).toMatchObject({ ok: true })
    expect(await savePrivacyAction({ privacy: { skills: "followers" } })).toMatchObject({ ok: true })
    expect(await savePrivacyAction({ privacy: { links: "private" } })).toMatchObject({ ok: true })
    expect(await savePrivacyAction({ audience: "members" })).toMatchObject({ ok: true })
    expect(await row()).toEqual({ ...before, audience: "members", allow_follow: false, privacy: { ...(before.privacy as object), skills: "followers", links: "private" } })
    expect((await savePrivacyAction({ audience: "nobody" } as never)).ok).toBe(false)
    expect((await savePrivacyAction({ name: "Somebody Else" } as never)).ok).toBe(false)
  })
  it("keeps text size and motion with the account", async () => {
    const user = await local.createUser("look@kalyan.test", { password: PASSWORD })
    await signIn(user.email)
    const { updateAccountAction } = await account()
    expect(await updateAccountAction({ textSize: "large" })).toMatchObject({ ok: true })
    expect(await updateAccountAction({ motion: "reduced" })).toMatchObject({ ok: true })
    expect((await updateAccountAction({ textSize: "huge" } as never)).ok).toBe(false)
    expect((await (await import("../account")).getAccount())!.preferences).toMatchObject({ textSize: "large", motion: "reduced" })
  })
})

describe("deleting the account", () => {
  it("needs the password, then takes the account and its rows, and nobody else's", async () => {
    const [user, other] = [await local.createUser("goes@kalyan.test", { password: PASSWORD }), await local.createUser("stays@kalyan.test", { password: PASSWORD })]
    await signIn(user.email)
    const { deleteAccountAction } = await account()
    expect(await deleteAccountAction({ ok: false }, form({ confirm: "DELETE", password: "wrong-pass-1" }))).toMatchObject({ ok: false, fieldErrors: { password: "That password is incorrect." } })
    expect((await deleteAccountAction({ ok: false }, form({ confirm: "no", password: PASSWORD }))).ok).toBe(false)
    await expect(deleteAccountAction({ ok: false }, form({ confirm: "DELETE", password: PASSWORD }))).rejects.toThrow("REDIRECT /")
    expect((await local.pg.query("select id from profiles where id = any($1)", [[user.id, other.id]])).rows).toEqual([{ id: other.id }])
    expect(await sessionsOf(user.id)).toBe(0)
  })
})

describe("the copy of one's data", () => {
  it("holds one's own and nobody else's, and no staff notes", async () => {
    const [me, other] = [await local.createUser("copy@kalyan.test", { password: PASSWORD, name: "Copy Me" }), await local.createUser("other@kalyan.test", { password: PASSWORD, name: "Other Person" })]
    await local.pg.query("insert into numerology_reports (user_id, label, birth_date, method_id, method_version, content_version, report) values ($1, 'Mine', '1990-01-01', 'm', 1, 'c', '{}'), ($2, 'Not mine', '1991-01-01', 'm', 1, 'c', '{}')", [me.id, other.id])
    await local.pg.query("insert into research_follows (follower_id, researcher_id) values ($1, $2)", [other.id, me.id])
    await local.pg.query("insert into connect_credentials (user_id, kind, title, evidence, status, note) values ($1, 'qualification', 'Degree', 'See the register online', 'declined', 'STAFF NOTE')", [me.id])
    await signIn(me.email)
    const reply = await (await import("@/app/api/account/export/route")).GET()
    expect(reply.status).toBe(200)
    expect(reply.headers.get("cache-control")).toContain("no-store")
    const text = await reply.text()
    const data = JSON.parse(text)
    expect(data.account.display_name).toBe("Copy Me")
    expect(data.numerologyReports.map((r: { label: string }) => r.label)).toEqual(["Mine"])
    expect(data.followers).toHaveLength(1)
    expect(data.credentials[0]).toMatchObject({ title: "Degree" })
    expect(text).not.toMatch(/STAFF NOTE|Not mine|1991-01-01/)
    expect(text).not.toContain(other.id)
    jar = new Map()
    expect((await (await import("@/app/api/account/export/route")).GET()).status).toBe(401)
  })
})

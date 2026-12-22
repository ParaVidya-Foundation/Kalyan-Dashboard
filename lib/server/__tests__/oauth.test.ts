import { NextRequest } from "next/server"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { SECRET_KEY, startLocalSupabase, type LocalSupabase } from "@/test/support/local-supabase"

/** Google and Facebook sign-in through the real routes and database; only the provider and Supabase's HTTP layer are imitated. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void (value ? jar.set(name, value) : jar.delete(name)) }),
  headers: async () => new Headers(),
}))
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`) } }))

let local: LocalSupabase
const HOST = "localhost:3000"
const ask = (path: string, host = HOST) => new NextRequest(`http://${host}${path}`, { headers: { host } })
const start = async (provider: string, query = "", host = HOST) => (await (await import("@/app/auth/oauth/[provider]/route")).GET(ask(`/auth/oauth/${provider}${query}`, host), { params: Promise.resolve({ provider }) })).headers.get("location")!
const land = async (url: string) => (await (await import("@/app/auth/callback/route")).GET(ask(url.replace(`http://${HOST}`, "")))).headers.get("location")!.replace(`http://${HOST}`, "")
/** What the person does on the provider's page; answers with the address they are sent back to. */
async function choose(authorize: string, answer: Record<string, string>) {
  const q = new URL(authorize).searchParams
  const back = await fetch(`${local.url}/auth/v1/callback?${new URLSearchParams({ provider: q.get("provider")!, redirect_to: q.get("redirect_to")!, code_challenge: q.get("code_challenge")!, ...answer })}`, { redirect: "manual" })
  return back.headers.get("location")!
}
const signIn = async (provider: string, email: string, { query = "", ...more }: Record<string, string> = {}) => land(await choose(await start(provider, query), { email, name: "Mira Example", ...more }))
const signedIn = () => [...jar.keys()].some((k) => /auth-token(\.\d+)?$/.test(k))
const profile = async (email: string) => (await local.pg.query<any>("select u.id, p.display_name, p.avatar_url, p.username, p.status, p.terms_version, p.terms_accepted_at, (select count(*)::int from user_roles r where r.user_id = u.id) roles, (select audience from researchers r where r.user_id = u.id) audience from auth.users u join profiles p on p.id = u.id where u.email = $1", [email])).rows
const account = async () => (await import("../account")).getAccount()

beforeAll(async () => {
  local = await startLocalSupabase()
  for (const [name, value] of Object.entries(local.env)) vi.stubEnv(name, value)
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await local?.close()
})
beforeEach(() => jar.clear())

describe("starting", () => {
  it("leads to Supabase with PKCE, back to this site, and without any key", async () => {
    const to = new URL(await start("google", "?next=/panchang"))
    expect(to.origin + to.pathname).toBe(`${local.url}/auth/v1/authorize`)
    expect(Object.fromEntries(to.searchParams)).toMatchObject({ provider: "google", redirect_to: `http://${HOST}/auth/callback`, code_challenge_method: "s256", prompt: "select_account" })
    expect(to.toString()).not.toContain(SECRET_KEY)
    expect(to.toString()).not.toMatch(/sb_|apikey/)
    expect([...jar.keys()].some((k) => k.endsWith("code-verifier"))).toBe(true)
  })
  it("knows only its two providers", async () => {
    expect(await start("github")).toBe(`http://${HOST}/login`)
  })
  it("starts again at the site's own address when reached through another one, and only once", async () => {
    expect(await start("google", "?next=/panchang", "other.example")).toBe("http://localhost:3000/auth/oauth/google?next=%2Fpanchang&moved=1")
    expect(await start("google", "?moved=1", "other.example")).toContain("/auth/v1/authorize")
  })
  it("says so when a provider is switched off", async () => {
    vi.resetModules()
    local.providers.delete("facebook")
    expect(await start("facebook", "?from=signup")).toBe(`http://${HOST}/signup?error=unavailable&next=%2F`)
    expect(await (await (await import("@/app/api/auth/providers/route")).GET()).json()).toEqual({ providers: ["google"] })
    local.providers.add("facebook")
    vi.resetModules()
  })
})

describe("a new person", () => {
  it("gets an account, a profile with name and picture, a username, the user role and a record of the terms", async () => {
    expect(await signIn("google", "new@kalyan.test")).toBe("/welcome")
    expect(signedIn()).toBe(true)
    const [row, ...others] = await profile("new@kalyan.test")
    expect(others).toEqual([])
    expect(row).toMatchObject({ display_name: "Mira Example", avatar_url: "https://pictures.example/mira.png", status: "active", roles: 1, audience: "public" })
    expect(row.username).toBeTruthy()
    expect(row.terms_version).toMatch(/^\d{4}-/)
    expect(row.terms_accepted_at).toBeTruthy()
    expect((await account())?.signInMethods).toEqual(["google"])
    expect(jar.has("kalyan-oauth")).toBe(false)
  })
  it("keeps one account with both providers and goes on to where they were heading", async () => {
    const [before] = await profile("new@kalyan.test")
    await local.pg.query("insert into profile_details (user_id, onboarded_at) values ($1, now()) on conflict (user_id) do update set onboarded_at = now()", [before.id])
    expect(await signIn("facebook", "new@kalyan.test", { query: "?next=/panchang" })).toBe("/panchang")
    expect((await profile("new@kalyan.test")).map((r) => r.id)).toEqual([before.id])
    expect((await account())?.signInMethods).toEqual(["google", "facebook"])
  })
})

describe("somebody with a password", () => {
  it("keeps the account, name, password and data, and can use either way", async () => {
    const user = await local.createUser("asha@kalyan.test", { password: "made-up-pass-1", name: "Asha Chosen" })
    expect(await signIn("google", "asha@kalyan.test", { name: "Other Name" })).toBe("/welcome")
    const rows = await profile("asha@kalyan.test")
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: user.id, display_name: "Asha Chosen" })
    expect((await account())?.signInMethods).toEqual(["email", "google"])
    jar.clear()
    const { createRequestAuthClient } = await import("../supabase")
    const { data } = await (await createRequestAuthClient()).signInWithPassword({ email: user.email, password: user.password })
    expect(data.user?.id).toBe(user.id)
  })
  it("isn't let in while the account is suspended", async () => {
    const user = await local.createUser("held@kalyan.test")
    await local.pg.query("update profiles set status = 'suspended' where id = $1", [user.id])
    expect(await signIn("google", "held@kalyan.test")).toBe("/login?error=account&next=%2F")
    expect(signedIn()).toBe(false)
  })
})

describe("when it doesn't work out", () => {
  it("returns to the page they began on, with the reason and their destination", async () => {
    expect(await land(await choose(await start("google", "?next=/panchang&from=signup"), { error: "access_denied" }))).toBe("/signup?error=cancelled&next=%2Fpanchang")
    expect(await signIn("facebook", "")).toBe("/login?error=email&next=%2F")
    expect(await land("/auth/callback?error=server_error&error_code=bad_oauth_state")).toBe("/login?error=provider&next=%2F")
    expect(await land("/auth/callback")).toBe("/login?error=expired&next=%2F")
    expect(signedIn()).toBe(false)
  })
  it("can't be finished in another browser, nor twice", async () => {
    const back = await choose(await start("google"), { email: "thief@kalyan.test", name: "T" })
    const verifier = new Map(jar)
    jar.clear()
    expect(await land(back)).toBe("/login?error=expired&next=%2F")
    expect(signedIn()).toBe(false)
    for (const [k, v] of verifier) jar.set(k, v)
    expect(await land(back)).toBe("/welcome")
    jar.clear()
    for (const [k, v] of verifier) jar.set(k, v)
    expect(await land(back)).toBe("/login?error=expired&next=%2F")
  })
  it("never leads to another site", async () => {
    for (const evil of ["https://evil.test", "//evil.test", "/\\evil.test"]) expect(await signIn("google", "new@kalyan.test", { query: `?next=${encodeURIComponent(evil)}` })).toBe("/")
    await start("google")
    jar.set("kalyan-oauth", JSON.stringify({ provider: "google", next: "//evil.test" }))
    expect(await land("/auth/callback")).toBe("/login?error=expired&next=%2F")
  })
  it("ends on the page that closes itself when it ran in a window of its own", async () => {
    expect(await signIn("google", "new@kalyan.test", { query: "?popup=1" })).toBe("/auth/done")
    expect(await land(await choose(await start("google", "?popup=1"), { error: "access_denied" }))).toBe("/auth/done?error=cancelled")
  })
})

describe("the account's own settings", () => {
  it("can be saved by the person, and nobody can write their own terms or status", async () => {
    await signIn("google", "new@kalyan.test")
    const { updateAccountAction } = await import("@/lib/account/actions")
    expect(await updateAccountAction({ name: "Mira Renamed" })).toMatchObject({ ok: true })
    expect((await signIn("google", "new@kalyan.test"))).toBe("/")
    expect((await profile("new@kalyan.test"))[0].display_name).toBe("Mira Renamed")
    const db = await (await import("../supabase")).createSupabaseServerClient()
    const { error } = await db.from("profiles").update({ terms_version: "2000-01-01" }).neq("status", "suspended")
    expect(error?.code).toBe("42501")
  })
})

describe("deleting an account without a password", () => {
  const remove = async (fields: Record<string, string>) => {
    const form = new FormData()
    for (const [k, v] of Object.entries(fields)) form.set(k, v)
    return (await import("@/lib/account/actions")).deleteAccountAction({ ok: false }, form)
  }
  it("asks people who have a password for it", async () => {
    await signIn("google", "asha@kalyan.test")
    expect((await remove({ confirm: "DELETE" })).fieldErrors?.password).toBe("Enter your password.")
    expect(await profile("asha@kalyan.test")).toHaveLength(1)
  })
  it("needs a sign-in from the last ten minutes, counted for this session", async () => {
    const { signedInJustNow } = await import("@/lib/auth/recent")
    const now = 1_800_000_000_000
    expect([599, 601].map((s) => signedInJustNow([{ method: "oauth", timestamp: now / 1000 - s }], now))).toEqual([true, false])
    expect(signedInJustNow([{ method: "password", timestamp: now / 1000 }], now)).toBe(false)
    expect(signedInJustNow(undefined, now)).toBe(false)
  })
})

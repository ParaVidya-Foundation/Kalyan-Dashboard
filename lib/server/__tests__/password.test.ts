import { NextRequest } from "next/server"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { MSG } from "@/lib/auth/messages"
import { startLocalSupabase, type LocalSupabase } from "@/test/support/local-supabase"

/** Signing up, forgetting a password and changing it: the real actions, routes and migrations; only Supabase's HTTP layer is imitated. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })
const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void (value ? jar.set(name, value) : jar.delete(name)) }),
  // What a browser sends: Supabase refuses the secret key together with a browser's own name.
  headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36", "x-forwarded-for": "203.0.113.7" }),
}))
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`) } }))

let local: LocalSupabase
const OLD = "Harbour-Lantern-1", NEW = "Harbour-Lantern-2"
const act = async (name: "signUpAction" | "signInHereAction" | "requestPasswordResetAction" | "resetPasswordAction" | "updatePasswordAction" | "resendVerificationAction", fields: Record<string, string>, prev: object = {}) => {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.set(k, v)
  return (await import("@/lib/auth/actions"))[name]({ ok: false, ...prev }, form)
}
const open = async (query: string) => (await (await import("@/app/auth/confirm/route")).GET(new NextRequest(`http://localhost:3000/auth/confirm?${query}`))).headers.get("location")!.replace("http://localhost:3000", "")
const mail = (to: string) => local.mails.findLast((m) => m.to === to)!
const signedIn = () => [...jar.keys()].some((k) => /auth-token(\.\d+)?$/.test(k))
const signUp = (over: Record<string, string> = {}) => act("signUpAction", { firstName: "Mira", lastName: "Lotus", username: "mira-lotus", email: "mira@kalyan.test", password: OLD, acceptTerms: "on", ...over })
const sessions = async (email: string) => (await local.pg.query<{ n: number }>("select count(*)::int n from auth.sessions s join auth.users u on u.id = s.user_id where u.email = $1", [email])).rows[0].n
/** The minute between two e-mails, without waiting for it. */
const minuteLater = () => vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000)

beforeAll(async () => {
  local = await startLocalSupabase()
  for (const [name, value] of Object.entries(local.env)) vi.stubEnv(name, value)
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await local?.close()
})
beforeEach(() => {
  vi.restoreAllMocks()
  jar.clear()
})

describe("signing up", () => {
  it("asks for a real first and last name and a username", async () => {
    expect((await signUp({ firstName: "", lastName: "", username: "" })).fieldErrors).toMatchObject({ firstName: "Enter your first name.", lastName: "Enter your last name.", username: "Choose a username." })
    for (const firstName of ["M1ra", "http://mira", "Miiira", "Admin", "M\u0456ra"]) expect((await signUp({ firstName })).fieldErrors?.firstName, firstName).toBeTruthy()
    for (const username of ["store", "admin", "mira1"]) expect((await signUp({ username })).fieldErrors?.username, username).toBeTruthy()
    expect(local.mails).toHaveLength(0)
  })
  it("gives the chosen username once the link in the e-mail is opened", async () => {
    expect(await signUp()).toMatchObject({ ok: true, message: MSG.checkInbox, signedIn: false })
    expect((await act("signInHereAction", { email: "mira@kalyan.test", password: OLD })).canResend).toBe(true)
    expect(await open(`token_hash=${mail("mira@kalyan.test").token_hash}&type=signup&next=%2F`)).toBe("/welcome")
    const { rows } = await local.pg.query("select username, display_name from profiles where username = 'mira-lotus'")
    expect(rows).toEqual([{ username: "mira-lotus", display_name: "Mira Lotus" }])
    expect((await signUp({ email: "other@kalyan.test" })).fieldErrors).toEqual({ username: "That username is taken." })
  })
  it("answers the same for an address that has an account", async () => {
    expect(await signUp({ username: "mira-other" })).toEqual({ ok: true, message: MSG.checkInbox, signedIn: false })
  })
})

describe("a forgotten password", () => {
  const ask = (email: string) => act("requestPasswordResetAction", { email })
  const reset = (token: string, password = NEW, over: Record<string, string> = {}, prev = {}) => act("resetPasswordAction", { token, password, confirmPassword: password, ...over }, prev)

  it("says so, and leaves a note, when Supabase refuses the request itself", async () => {
    const noted = vi.spyOn(console, "error").mockImplementation(() => {})
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_wrong_key_for_this_test")
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ message: "Invalid API key" }, { status: 401 }))
    for (const email of ["mira@kalyan.test", "nobody@kalyan.test"]) expect(await ask(email)).toEqual({ ok: false, message: MSG.emailUnavailable })
    expect((await act("signInHereAction", { email: "mira@kalyan.test", password: OLD })).message).toBe(MSG.generic)
    vi.stubEnv("SUPABASE_SECRET_KEY", local.env.SUPABASE_SECRET_KEY)
    expect(noted).toHaveBeenCalledTimes(3)
    expect(JSON.stringify(noted.mock.calls)).not.toContain("@")
  })
  it("answers the same, and as slowly, with and without an account, also when asked twice", async () => {
    const answers = [], times: number[] = []
    for (const email of ["mira@kalyan.test", "mira@kalyan.test", "nobody@kalyan.test", "nobody@kalyan.test"]) {
      const start = performance.now()
      answers.push(await ask(email))
      times.push(performance.now() - start)
    }
    expect(new Set(answers.map((a) => JSON.stringify(a))).size).toBe(1)
    expect(Math.min(...times)).toBeGreaterThan(1900)
    expect(local.mails.filter((m) => m.type === "recovery").map((m) => m.to)).toEqual(["mira@kalyan.test"])
  })
  it("opening the link changes nothing and signs nobody in; the form uses it up, once", async () => {
    const token = mail("mira@kalyan.test").token_hash
    for (let i = 0; i < 2; i++) expect(await open(`token_hash=${token}&type=recovery&next=%2Faccount%2Fupdate-password`)).toBe(`/reset-password?token=${token}`)
    expect(signedIn()).toBe(false)
    // Mistakes in the form don't cost the link.
    expect((await reset(token, "short")).fieldErrors?.password).toBeTruthy()
    expect((await reset(token, NEW, { confirmPassword: "Different-1" })).fieldErrors?.confirmPassword).toBeTruthy()
    // Somebody else is signed in to the account on another device.
    await act("signInHereAction", { email: "mira@kalyan.test", password: OLD })
    jar.clear()
    await expect(reset(token)).rejects.toThrow("REDIRECT /reset-password?done=1")
    expect(signedIn()).toBe(true)
    expect(await sessions("mira@kalyan.test")).toBe(1)
    jar.clear()
    expect(await reset(token)).toMatchObject({ ok: false, expired: true, message: MSG.resetLinkInvalid })
    expect((await act("signInHereAction", { email: "mira@kalyan.test", password: OLD })).message).toBe(MSG.invalidCredentials)
    expect((await act("signInHereAction", { email: "mira@kalyan.test", password: NEW })).ok).toBe(true)
  })
  it("a refused password keeps the opened link", async () => {
    minuteLater()
    await ask("mira@kalyan.test")
    vi.restoreAllMocks()
    const first = await reset(mail("mira@kalyan.test").token_hash, NEW)
    expect(first).toMatchObject({ ok: false, opened: true, fieldErrors: { password: MSG.samePassword } })
    await expect(reset("", "Harbour-Lantern-3", {}, first)).rejects.toThrow("REDIRECT /reset-password?done=1")
  })
  it("pretending the link was opened doesn't help", async () => {
    expect((await reset("", NEW, {}, { opened: true })).message).toBe(MSG.sessionExpired)
    await act("signInHereAction", { email: "mira@kalyan.test", password: "Harbour-Lantern-3" })
    expect((await reset("", NEW, {}, { opened: true })).fieldErrors).toEqual({ currentPassword: "Enter your current password." })
  })
  it("links that are over lead to asking for a new one", async () => {
    expect(await open("error=access_denied&error_code=otp_expired&next=%2Faccount%2Fupdate-password")).toBe("/reset-password")
    expect(await open("code=unknown&next=%2Faccount%2Fupdate-password")).toBe("/reset-password")
    expect(await reset("made-up")).toMatchObject({ expired: true })
  })
  it("refuses a suspended account", async () => {
    await signUp({ firstName: "Sol", username: "sol-lotus", email: "sol@kalyan.test" })
    await open(`token_hash=${mail("sol@kalyan.test").token_hash}&type=signup`)
    jar.clear()
    await local.pg.query("update profiles set status = 'suspended' where username = 'sol-lotus'")
    minuteLater()
    await ask("sol@kalyan.test")
    vi.restoreAllMocks()
    expect((await reset(mail("sol@kalyan.test").token_hash)).message).toBe(MSG.accountUnavailable)
    expect(signedIn()).toBe(false)
  })
})

describe("changing a known password", () => {
  it("needs the current one", async () => {
    await act("signInHereAction", { email: "mira@kalyan.test", password: "Harbour-Lantern-3" })
    const update = (currentPassword?: string) => act("updatePasswordAction", { password: NEW, confirmPassword: NEW, ...(currentPassword && { currentPassword }) })
    expect((await update()).fieldErrors).toEqual({ currentPassword: "Enter your current password." })
    expect((await update("Wrong-One-1")).fieldErrors).toEqual({ currentPassword: "That password is incorrect." })
    await expect(update("Harbour-Lantern-3")).rejects.toThrow("REDIRECT /reset-password?done=1")
    jar.clear()
    expect((await act("signInHereAction", { email: "mira@kalyan.test", password: NEW })).ok).toBe(true)
  })
})

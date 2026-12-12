/**
 * Phase 2 integration tests: email/password auth against the hosted Supabase project, through
 * our own auth client (lib/server/auth-client.ts) with an in-memory cookie jar standing in for
 * the browser. Run with `pnpm test:db`.
 *
 * No email is sent: links are produced with the admin `generateLink` API, which returns the same
 * token hash an email would carry. Throwaway users are deleted in afterAll.
 */
import { existsSync } from "node:fs"
import { randomUUID } from "node:crypto"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { CookieOptions } from "@supabase/ssr"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { readSupabaseEnv } from "@/lib/server/env"

if (existsSync(".env.local")) process.loadEnvFile(".env.local")
const env = readSupabaseEnv()
const ready = env.ok && !!env.env.secretKey

/** A browser's cookie jar, as seen by the server. */
class Jar {
  store = new Map<string, { value: string; options: CookieOptions }>()
  adapter = {
    getAll: () => [...this.store].map(([name, c]) => ({ name, value: c.value })),
    setAll: (cookies: { name: string; value: string; options: CookieOptions }[]) => {
      for (const { name, value, options } of cookies) {
        if (!value || options.maxAge === 0) this.store.delete(name)
        else this.store.set(name, { value, options })
      }
    },
  }
  sessionCookies() {
    return [...this.store.entries()].filter(([n]) => n.includes("-auth-token") && !n.endsWith("code-verifier"))
  }
}

describe.skipIf(!ready)("Phase 2 auth flows on hosted Supabase", () => {
  let admin: SupabaseClient
  let createAuthClient: typeof import("@/lib/server/auth-client").createAuthClient
  let getAccountStatus: typeof import("@/lib/server/accounts").getAccountStatus
  const run = randomUUID().slice(0, 8)
  const created: string[] = []
  const email = (n: string) => `${n}-${run}@kalyan-auth-test.invalid`
  const pw = `Pw-${randomUUID()}-1a`
  const ip = "203.0.113.42" // TEST-NET-3, never a real visitor

  beforeAll(async () => {
    if (!env.ok || !env.env.secretKey) return
    admin = createClient(env.env.url, env.env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } })
    ;({ createAuthClient } = await import("@/lib/server/auth-client"))
    ;({ getAccountStatus } = await import("@/lib/server/accounts"))
  })

  afterAll(async () => {
    if (!admin || !created.length) return
    await admin.from("audit_logs").delete().in("target_id", created)
    for (const id of created) await admin.auth.admin.deleteUser(id)
  })

  async function signupViaLink(name: string) {
    const { data, error } = await admin.auth.admin.generateLink({
      type: "signup",
      email: email(name),
      password: pw,
      options: { data: { full_name: `Test ${name}`, terms_version: "2025-11-18" } },
    })
    if (error) throw error
    created.push(data.user.id)
    return data
  }

  it("signup link → confirm → session in httpOnly cookies; profile records name and terms", async () => {
    const link = await signupViaLink("signup")
    const jar = new Jar()
    const auth = createAuthClient(jar.adapter, ip)
    const { error } = await auth.verifyOtp({ type: "signup", token_hash: link.properties.hashed_token })
    expect(error).toBeNull()

    const cookies = jar.sessionCookies()
    expect(cookies.length).toBeGreaterThan(0)
    for (const [, c] of cookies) expect(c.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" })

    const { data: claims } = await createAuthClient(jar.adapter, ip).getClaims()
    expect(claims?.claims.sub).toBe(link.user.id)

    const { data: profile } = await admin.from("profiles").select("display_name, terms_version, terms_accepted_at").eq("id", link.user.id).single()
    expect(profile).toMatchObject({ display_name: "Test signup", terms_version: "2025-11-18" })
    expect(profile?.terms_accepted_at).toBeTruthy()
  })

  it("a confirmation link works only once", async () => {
    const link = await signupViaLink("once")
    const a = createAuthClient(new Jar().adapter, ip)
    expect((await a.verifyOtp({ type: "signup", token_hash: link.properties.hashed_token })).error).toBeNull()
    const b = createAuthClient(new Jar().adapter, ip)
    expect((await b.verifyOtp({ type: "signup", token_hash: link.properties.hashed_token })).error).not.toBeNull()
  })

  it("sign-in: right password works (IP forwarded with the secret key); wrong and unknown look identical", async () => {
    const { data } = await admin.auth.admin.createUser({ email: email("login"), password: pw, email_confirm: true })
    created.push(data.user!.id)

    const jar = new Jar()
    const ok = await createAuthClient(jar.adapter, ip).signInWithPassword({ email: email("login"), password: pw })
    expect(ok.error).toBeNull()
    expect(jar.sessionCookies().length).toBeGreaterThan(0)

    const wrong = await createAuthClient(new Jar().adapter, ip).signInWithPassword({ email: email("login"), password: "Wrong-pass-1" })
    const unknown = await createAuthClient(new Jar().adapter, ip).signInWithPassword({ email: email("nobody"), password: "Wrong-pass-1" })
    expect(wrong.error?.code).toBe("invalid_credentials")
    expect(unknown.error?.code).toBe("invalid_credentials")
    expect(wrong.error?.status).toBe(unknown.error?.status)
  })

  it("sign-in is refused until the email is confirmed", async () => {
    const { data } = await admin.auth.admin.createUser({ email: email("unconfirmed"), password: pw, email_confirm: false })
    created.push(data.user!.id)
    const res = await createAuthClient(new Jar().adapter, ip).signInWithPassword({ email: email("unconfirmed"), password: pw })
    expect(res.error?.code).toBe("email_not_confirmed")
  })

  it("session refresh rotates the refresh token; logout revokes it and clears cookies", async () => {
    const { data } = await admin.auth.admin.createUser({ email: email("session"), password: pw, email_confirm: true })
    created.push(data.user!.id)
    const jar = new Jar()
    const auth = createAuthClient(jar.adapter, ip)
    const signIn = await auth.signInWithPassword({ email: email("session"), password: pw })
    const firstRefresh = signIn.data.session!.refresh_token

    const refreshed = await auth.refreshSession()
    expect(refreshed.error).toBeNull()
    expect(refreshed.data.session!.refresh_token).not.toBe(firstRefresh)

    await createAuthClient(jar.adapter, ip).signOut({ scope: "local" })
    expect(jar.sessionCookies()).toEqual([])

    // The refresh token from before logout is now useless.
    const replay = await createClient(env.ok ? env.env.url : "", env.ok ? env.env.publishableKey : "", { auth: { persistSession: false } }).auth.refreshSession({
      refresh_token: refreshed.data.session!.refresh_token,
    })
    expect(replay.error).not.toBeNull()
  })

  it("password reset: recovery link → session → new password works, old one doesn't, other sessions end", async () => {
    const { data } = await admin.auth.admin.createUser({ email: email("reset"), password: pw, email_confirm: true })
    created.push(data.user!.id)

    // Another device is signed in.
    const otherDevice = new Jar()
    await createAuthClient(otherDevice.adapter, ip).signInWithPassword({ email: email("reset"), password: pw })

    const link = await admin.auth.admin.generateLink({ type: "recovery", email: email("reset") })
    const jar = new Jar()
    const auth = createAuthClient(jar.adapter, ip)
    expect((await auth.verifyOtp({ type: "recovery", token_hash: link.data.properties!.hashed_token })).error).toBeNull()

    const newPw = `New-${randomUUID()}-2b`
    const upd = await auth.updateUser({ password: newPw })
    expect(upd.error).toBeNull()
    expect((await auth.signOut({ scope: "others" })).error).toBeNull()

    expect((await createAuthClient(new Jar().adapter, ip).signInWithPassword({ email: email("reset"), password: pw })).error?.code).toBe("invalid_credentials")
    expect((await createAuthClient(new Jar().adapter, ip).signInWithPassword({ email: email("reset"), password: newPw })).error).toBeNull()

    // The other device's refresh fails now.
    const other = await createAuthClient(otherDevice.adapter, ip).refreshSession()
    expect(other.error).not.toBeNull()
  })

  it("password policy is enforced by Supabase too (not only by our form)", async () => {
    const { data } = await admin.auth.admin.createUser({ email: email("policy"), password: pw, email_confirm: true })
    created.push(data.user!.id)
    const jar = new Jar()
    const auth = createAuthClient(jar.adapter, ip)
    await auth.signInWithPassword({ email: email("policy"), password: pw })
    const weak = await auth.updateUser({ password: "onlyletters" })
    expect(weak.error).not.toBeNull()
  })

  it("account status lookup used to block suspended sign-ins", async () => {
    const { data } = await admin.auth.admin.createUser({ email: email("suspended"), password: pw, email_confirm: true })
    created.push(data.user!.id)
    expect(await getAccountStatus(data.user!.id)).toBe("active")
    await admin.from("profiles").update({ status: "suspended" }).eq("id", data.user!.id)
    expect(await getAccountStatus(data.user!.id)).toBe("suspended")
  })
})

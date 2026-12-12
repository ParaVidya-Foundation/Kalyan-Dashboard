/**
 * Profile saving and account deletion against the hosted Supabase project, as a real signed-in
 * user under Row-Level Security. Run with `pnpm test:db`. Throwaway users are deleted afterwards.
 */
import { existsSync } from "node:fs"
import { randomUUID } from "node:crypto"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { readSupabaseEnv } from "@/lib/server/env"

if (existsSync(".env.local")) process.loadEnvFile(".env.local")
const env = readSupabaseEnv()
const ready = env.ok && !!env.env.secretKey

/** The request's cookies, as `next/headers` would give them. */
const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, o?: { maxAge?: number }) => (value && o?.maxAge !== 0 ? jar.set(name, value) : jar.delete(name)),
  }),
  headers: async () => new Headers({ "x-real-ip": "203.0.113.43" }),
}))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))

describe.skipIf(!ready)("account actions on hosted Supabase", () => {
  let admin: SupabaseClient
  const ids: string[] = []
  const pw = `Pw-${randomUUID()}-1a`
  const email = (n: string) => `${n}-${randomUUID().slice(0, 8)}@kalyan-auth-test.invalid`
  const form = (o: Record<string, string>) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(o)) f.set(k, v)
    return f
  }
  let mine = ""

  beforeAll(async () => {
    if (!env.ok || !env.env.secretKey) return
    admin = createClient(env.env.url, env.env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } })
    for (const n of ["me", "other"]) {
      const { data, error } = await admin.auth.admin.createUser({ email: email(n), password: pw, email_confirm: true, user_metadata: { full_name: n } })
      if (error) throw error
      ids.push(data.user.id)
      if (n === "me") mine = data.user.email!
    }
  })
  afterAll(async () => {
    for (const id of ids) await admin?.auth.admin.deleteUser(id)
  })

  it("guests can't read or change an account", async () => {
    const { getAccount } = await import("@/lib/server/account")
    const { updateAccountAction, signOutOthersAction, deleteAccountAction } = await import("@/lib/account/actions")
    expect(await getAccount()).toBeNull()
    expect((await updateAccountAction({ name: "X" })).ok).toBe(false)
    expect((await signOutOthersAction()).ok).toBe(false)
    expect((await deleteAccountAction({ ok: false }, form({ password: pw, confirm: "DELETE" }))).ok).toBe(false)
  })

  it("saves changes to the user's own row only, and keeps earlier preferences", async () => {
    const { createRequestAuthClient } = await import("@/lib/server/supabase")
    const { getAccount } = await import("@/lib/server/account")
    const { updateAccountAction } = await import("@/lib/account/actions")
    const { error } = await (await createRequestAuthClient()).signInWithPassword({ email: mine, password: pw })
    expect(error).toBeNull()

    expect(await updateAccountAction({ name: "Asha", location: "Narnaul", timezone: "Europe/London" })).toMatchObject({ ok: true })
    expect(await updateAccountAction({ chartStyle: "south", locale: "hi" })).toMatchObject({ ok: true })
    const account = await getAccount()
    expect(account).toMatchObject({ id: ids[0], email: mine, name: "Asha", roles: ["user"], preferences: { location: "Narnaul", timezone: "Europe/London", chartStyle: "south", locale: "hi" } })

    expect((await updateAccountAction({ status: "suspended" } as never)).ok).toBe(false)
    const { data } = await admin.from("profiles").select("display_name, status").in("id", ids)
    expect(data?.map((r) => r.display_name).sort()).toEqual(["Asha", "other"])
    expect(data?.every((r) => r.status === "active")).toBe(true)
  })

  it("signs out other devices but not this one", async () => {
    const { createAuthClient } = await import("@/lib/server/auth-client")
    const { createRequestAuthClient } = await import("@/lib/server/supabase")
    const { signOutOthersAction } = await import("@/lib/account/actions")
    const otherJar = new Map<string, string>()
    const other = createAuthClient({ getAll: () => [...otherJar].map(([name, value]) => ({ name, value })), setAll: (cs) => cs.forEach((c) => otherJar.set(c.name, c.value)) }, null)
    await other.signInWithPassword({ email: mine, password: pw })
    expect((await signOutOthersAction()).ok).toBe(true)
    expect((await other.getUser()).data.user).toBeNull()
    expect((await (await createRequestAuthClient()).getUser()).data.user?.id).toBe(ids[0])
  })

  it("deletes only after the right password and confirmation", async () => {
    const { deleteAccountAction } = await import("@/lib/account/actions")
    const start = { ok: false }
    expect((await deleteAccountAction(start, form({ password: pw, confirm: "yes" }))).fieldErrors?.confirm).toBeTruthy()
    expect((await deleteAccountAction(start, form({ password: "wrong-pass-1", confirm: "DELETE" }))).fieldErrors?.password).toMatch(/incorrect/)
    expect((await admin.auth.admin.getUserById(ids[0])).data.user?.id).toBe(ids[0])

    await expect(deleteAccountAction(start, form({ password: pw, confirm: "DELETE" }))).rejects.toThrow("REDIRECT /")
    expect((await admin.auth.admin.getUserById(ids[0])).data.user).toBeNull()
    const { data } = await admin.from("profiles").select("id").in("id", ids)
    expect(data).toEqual([{ id: ids[1] }])
    expect([...jar.keys()].filter((k) => k.includes("-auth-token"))).toEqual([])
  })
})

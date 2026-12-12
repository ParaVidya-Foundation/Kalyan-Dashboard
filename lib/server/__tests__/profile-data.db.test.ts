/**
 * Private details, birth charts and photos against the hosted Supabase project, as real
 * signed-in users under Row-Level Security. Run with `pnpm test:db`. Users are deleted afterwards.
 */
import { existsSync } from "node:fs"
import { randomUUID } from "node:crypto"
import sharp from "sharp"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { computeBirthChart } from "@/lib/astro/chart"
import type { BirthInput } from "@/lib/astro/types"
import { readSupabaseEnv } from "@/lib/server/env"

if (existsSync(".env.local")) process.loadEnvFile(".env.local")
const env = readSupabaseEnv()
const ready = env.ok && !!env.env.secretKey

let jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, o?: { maxAge?: number }) => (value && o?.maxAge !== 0 ? jar.set(name, value) : jar.delete(name)),
  }),
  headers: async () => new Headers({ "x-real-ip": "203.0.113.44" }),
}))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))

describe.skipIf(!ready)("private profile data on hosted Supabase", () => {
  let admin: SupabaseClient
  const pw = `Pw-${randomUUID()}-1a`
  const users: { id: string; email: string; jar: Map<string, string>; db: SupabaseClient }[] = []
  const input: BirthInput = { name: "Asha", gender: "other", date: "1990-06-15", time: "05:45", place: { name: "Mumbai", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" } }
  const anon = () => createClient(env.ok ? env.env.url : "", env.ok ? env.env.publishableKey : "", { auth: { persistSession: false, autoRefreshToken: false } })
  const be = (i: number) => (jar = users[i].jar)

  beforeAll(async () => {
    if (!env.ok || !env.env.secretKey) return
    admin = createClient(env.env.url, env.env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { createRequestAuthClient } = await import("@/lib/server/supabase")
    for (const n of ["one", "two"]) {
      const email = `${n}-${randomUUID().slice(0, 8)}@kalyan-auth-test.invalid`
      const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { full_name: n } })
      if (error) throw error
      const db = anon()
      await db.auth.signInWithPassword({ email, password: pw })
      users.push({ id: data.user.id, email, jar: new Map(), db })
      be(users.length - 1)
      expect((await (await createRequestAuthClient()).signInWithPassword({ email, password: pw })).error).toBeNull()
    }
    // The second user is a super admin, who must still see none of the first user's private data.
    await admin.from("user_roles").insert({ user_id: users[1].id, role: "super_admin" })
  })
  afterAll(async () => {
    for (const u of users) {
      const { data } = await admin.storage.from("avatars").list(u.id)
      if (data?.length) await admin.storage.from("avatars").remove(data.map((f) => `${u.id}/${f.name}`))
      await admin.auth.admin.deleteUser(u.id)
    }
  })

  it("guests can't save or read anything", async () => {
    jar = new Map()
    const { saveDetailsAction, saveOwnBirthAction, finishOnboardingAction } = await import("@/lib/account/profile-actions")
    const { listAccountCharts, readPhoto } = await import("@/lib/server/profile-data")
    expect((await saveDetailsAction({ persona: "student" })).ok).toBe(false)
    expect((await saveOwnBirthAction({ input, options: {} }, true)).ok).toBe(false)
    expect((await finishOnboardingAction()).ok).toBe(false)
    expect(await listAccountCharts()).toBeNull()
    expect(await readPhoto()).toBeNull()
    for (const table of ["profile_details", "birth_charts"]) {
      const { data, error } = await anon().from(table).select("*")
      expect(error ?? data).not.toEqual(expect.arrayContaining([expect.anything()]))
    }
  })

  it("onboarding answers persist, and the calculated chart is the engine's", async () => {
    be(0)
    const { saveDetailsAction, saveOwnBirthAction, finishOnboardingAction } = await import("@/lib/account/profile-actions")
    const { getAccount } = await import("@/lib/server/account")
    const { getSessionUser } = await import("@/lib/server/session")
    expect((await getSessionUser())?.onboarded).toBe(false)

    expect(await saveDetailsAction({ persona: "student", phone: "+91 98765 43210", interests: ["career", "career", "yogas"], experience: "learning" })).toMatchObject({ ok: true })
    expect((await saveOwnBirthAction({ input, options: {} }, false)).fieldErrors?.consent).toBeTruthy()
    const saved = await saveOwnBirthAction({ input, options: { ayanamsa: "raman" } }, true)
    const expected = computeBirthChart(input, { ayanamsa: "raman" })
    expect(saved.ok).toBe(true)
    expect(saved.chart?.planets).toEqual(expected.planets)
    expect((await finishOnboardingAction()).ok).toBe(true)

    const account = await getAccount()
    expect(account?.details).toMatchObject({ persona: "student", phone: "+919876543210", interests: ["career", "yogas"], experience: "learning" })
    expect(account?.details?.birthConsentAt).toBeTruthy()
    expect(account?.charts).toHaveLength(1)
    expect(account?.charts?.[0]).toMatchObject({ isSelf: true, input, options: { ayanamsa: "raman" }, summary: { lagna: expected.ascendant.signName, moonSign: expected.planets.find((p) => p.id === "Moon")!.signName } })
    expect((await getSessionUser())?.onboarded).toBe(true)
  })

  it("editing the own chart replaces it; other people's charts are added once", async () => {
    be(0)
    const { saveOwnBirthAction, saveChartAction } = await import("@/lib/account/profile-actions")
    const { listAccountCharts } = await import("@/lib/server/profile-data")
    expect((await saveOwnBirthAction({ input: { ...input, time: "9:05" }, options: {} }, true)).ok).toBe(true)
    expect((await saveChartAction({ input: { ...input, name: "Ravi" }, options: {} }, true)).message).toBe("Saved to your account.")
    expect((await saveChartAction({ input: { ...input, name: "Ravi" }, options: {} }, true)).message).toBe("Already in your account.")
    expect((await listAccountCharts())?.map((c) => [c.input.name, c.input.time, c.isSelf])).toEqual([["Asha", "09:05", true], ["Ravi", "05:45", false]])
  })

  it("another user, even a super admin, can't read, change or delete them", async () => {
    const other = users[1].db
    // Not a vacuous check: the rows exist and their owner can read them.
    expect((await users[0].db.from("birth_charts").select("id")).data).toHaveLength(2)
    expect((await other.from("birth_charts").select("*")).data).toEqual([])
    expect((await other.from("profile_details").select("*").eq("user_id", users[0].id)).data).toEqual([])
    expect((await other.from("birth_charts").delete().eq("user_id", users[0].id).select("id")).data).toEqual([])
    expect((await other.from("profile_details").update({ persona: "other" }).eq("user_id", users[0].id).select("user_id")).data).toEqual([])
    expect((await users[0].db.from("profile_details").update({ birth_consent_at: "2000-01-01" }).eq("user_id", users[0].id)).error).toBeTruthy()
    expect((await users[0].db.from("birth_charts").select("id")).data).toHaveLength(2)
    expect((await users[0].db.from("profile_details").select("persona")).data).toEqual([{ persona: "student" }])
    // Not even the server's secret key can read private details.
    expect((await admin.from("birth_charts").select("id")).error?.code).toBe("42501")
    expect((await admin.from("profile_details").select("user_id")).error?.code).toBe("42501")
  })

  it("sign-in sends people to the welcome steps until they have finished or skipped them", async () => {
    const { signInAction } = await import("@/lib/auth/actions")
    const signIn = (i: number, next = "/") => {
      jar = new Map()
      const form = new FormData()
      for (const [k, v] of Object.entries({ email: users[i].email, password: pw, next })) form.set(k, v)
      return signInAction({ ok: false }, form)
    }
    await expect(signIn(1)).rejects.toThrow(/^REDIRECT \/welcome$/)
    await expect(signIn(1, "/dashboard")).rejects.toThrow("REDIRECT /welcome?next=%2Fdashboard")
    await expect(signIn(0, "/dashboard")).rejects.toThrow(/^REDIRECT \/dashboard$/)
  })

  it("photos are re-encoded, private to their owner, and replaced cleanly", async () => {
    be(0)
    const { normalisePhoto, savePhoto, readPhoto, deletePhotos } = await import("@/lib/server/profile-data")
    const { getSessionUser } = await import("@/lib/server/session")
    const jpeg = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#c33" } }).jpeg().toBuffer()
    const webp = (await normalisePhoto(jpeg))!
    expect(await savePhoto(webp)).toBe(true)
    const first = (await getSessionUser())?.avatarUrl
    expect(first).toMatch(/^\/api\/account\/photo\?v=/)
    expect((await readPhoto())?.size).toBe(webp.length)

    const { data: files } = await admin.storage.from("avatars").list(users[0].id)
    const path = `${users[0].id}/${files![0].name}`
    expect((await users[1].db.storage.from("avatars").download(path)).error).toBeTruthy()
    expect((await users[1].db.storage.from("avatars").list(users[0].id)).data).toEqual([])
    await users[1].db.storage.from("avatars").remove([path])
    expect((await users[1].db.storage.from("avatars").upload(`${users[0].id}/${randomUUID()}.webp`, webp, { contentType: "image/webp" })).error).toBeTruthy()
    expect((await users[0].db.storage.from("avatars").upload(`${users[0].id}/${randomUUID()}.html`, "<script>", { contentType: "text/html" })).error).toBeTruthy()
    const publicUrl = admin.storage.from("avatars").getPublicUrl(path).data.publicUrl
    expect((await fetch(publicUrl)).ok).toBe(false)

    expect(await savePhoto(webp)).toBe(true)
    expect((await getSessionUser())?.avatarUrl).not.toBe(first)
    expect((await admin.storage.from("avatars").list(users[0].id)).data).toHaveLength(1)
    expect(await deletePhotos()).toBe(true)
    expect(await readPhoto()).toBeNull()
    expect((await admin.storage.from("avatars").list(users[0].id)).data).toEqual([])
    expect(await savePhoto(webp)).toBe(true)
  })

  it("withdrawing consent deletes the charts, and no more can be stored", async () => {
    be(0)
    const { deleteBirthDataAction } = await import("@/lib/account/profile-actions")
    const { getAccount } = await import("@/lib/server/account")
    const { saveAccountChart } = await import("@/lib/server/profile-data")
    expect((await deleteBirthDataAction()).ok).toBe(true)
    const account = await getAccount()
    expect(account?.charts).toEqual([])
    expect(account?.details?.birthConsentAt).toBeNull()
    expect(account?.details?.persona).toBe("student")
    expect(await saveAccountChart({ input, options: {} }, computeBirthChart(input, {}), true)).toBe("failed")
  })

  it("deleting the account removes the details and the photo", async () => {
    be(0)
    const { deleteAccountAction } = await import("@/lib/account/actions")
    expect((await users[0].db.from("profile_details").select("user_id")).data).toHaveLength(1)
    const form = new FormData()
    form.set("password", pw)
    form.set("confirm", "DELETE")
    await expect(deleteAccountAction({ ok: false }, form)).rejects.toThrow("REDIRECT /")
    expect((await users[0].db.from("profile_details").select("user_id")).data).toEqual([])
    expect((await admin.storage.from("avatars").list(users[0].id)).data).toEqual([])
  })
})

import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { startLocalSupabase, totp } from "@/test/support/local-supabase"

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })
const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void (value ? jar.set(name, value) : jar.delete(name)) }),
  headers: async () => new Headers(),
}))

let local: Awaited<ReturnType<typeof startLocalSupabase>>
beforeAll(async () => {
  local = await startLocalSupabase()
  for (const [name, value] of Object.entries(local.env)) vi.stubEnv(name, value)
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await local?.close()
})
const fromBase32 = (s: string) => Buffer.from([...s].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("").match(/.{8}/g)!.map((b) => parseInt(b, 2)))

it("the editorial desk opens only after a right code from the app", async () => {
  const { createSupabaseServerClient } = await import("@/lib/server/supabase")
  const { asUser } = await import("@/lib/server/research/db")
  const { confirmMfa, removeMfa, startMfa } = await import("../mfa-actions")
  const editor = await local.createUser("editor@kalyan.test", { role: "editor" })
  await (await createSupabaseServerClient()).auth.signInWithPassword({ email: editor.email, password: editor.password })
  const desk = () => asUser("research_desk", { p: { status: "open" } })
  await expect(desk()).rejects.toMatchObject({ needs: "two-step", status: 403 })

  const started = await startMfa()
  if (!started.ok || !started.enrol) throw new Error("not started")
  const { id, secret } = started.enrol
  expect(await confirmMfa(id, "12345")).toMatchObject({ ok: false, message: expect.stringMatching(/six digits/) })
  const right = totp(fromBase32(secret))
  expect(await confirmMfa(id, right === "000000" ? "111111" : "000000")).toMatchObject({ ok: false, message: expect.stringMatching(/isn't right/) })
  await expect(desk()).rejects.toMatchObject({ needs: "two-step" })
  expect(await confirmMfa(id, `${right.slice(0, 3)} ${right.slice(3)}`)).toEqual({ ok: true })
  expect(await desk()).toMatchObject({ total: 0 })

  // A new session with the password alone starts at the bottom again, and can't remove the app.
  jar.clear()
  await (await createSupabaseServerClient()).auth.signInWithPassword({ email: editor.email, password: editor.password })
  await expect(desk()).rejects.toMatchObject({ needs: "two-step" })
  expect(await removeMfa(id)).toMatchObject({ ok: false, message: "Please confirm a code first." })
})

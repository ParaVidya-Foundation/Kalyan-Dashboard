import sharp from "sharp"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { EMPTY_DETAILS, afterSignIn, cleanText, detailsUpdateSchema, ownBirthSchema, profileCompletion } from "../details"

vi.mock("server-only", () => ({}))

describe("profile details validation", () => {
  it("normalises phone numbers and rejects bad ones", () => {
    expect(detailsUpdateSchema.parse({ phone: "+91 (987) 654-3210" })).toEqual({ phone: "+919876543210" })
    expect(detailsUpdateSchema.parse({ phone: "  " })).toEqual({ phone: "" })
    for (const phone of ["123", "call me", "+12345678901234567", "98765<script>"]) expect(detailsUpdateSchema.safeParse({ phone }).success).toBe(false)
  })
  it("rejects unknown choices and fields the user may not set", () => {
    for (const bad of [{ persona: "admin" }, { interests: ["hacking"] }, { avatar_path: "x" }, { onboarded_at: "now" }, { profession: "x".repeat(81) }]) {
      expect(detailsUpdateSchema.safeParse(bad).success).toBe(false)
    }
  })
  it("strips control and text-direction characters but keeps line breaks and Hindi", () => {
    expect(cleanText(" a‮b\u0000c\nd ")).toBe("abc\nd")
    expect(cleanText("ज्योतिष")).toBe("ज्योतिष")
  })
  it("own birth details need a real, past date", () => {
    const place = { name: "Pune", latitude: 18.5, longitude: 73.8, timezone: "Asia/Kolkata" }
    const ok = (date: string, time = "05:45") => ownBirthSchema.safeParse({ name: "A", gender: "other", date, time, place }).success
    expect(ok("1990-06-15")).toBe(true)
    for (const date of ["1899-12-31", "2999-01-01", "1990-02-30", ""]) expect(ok(date)).toBe(false)
    expect(ok("1990-06-15", "25:00")).toBe(false)
  })
})

describe("profile completion", () => {
  it("runs from 0 to 100 and never asks for a phone number", () => {
    const empty = profileCompletion({ name: null, avatarUrl: null, bio: "", details: EMPTY_DETAILS, hasBirth: false })
    expect(empty.percent).toBe(0)
    expect(empty.items.some((i) => /phone/i.test(i.label))).toBe(false)
    expect(profileCompletion({ name: "A", avatarUrl: "/p", bio: "b", details: { ...EMPTY_DETAILS, persona: "other", experience: "new", interests: ["self"] }, hasBirth: true }).percent).toBe(100)
  })
})

describe("where sign-in leads", () => {
  it("sends new users to the welcome steps once, without losing their destination", () => {
    expect(afterSignIn("/", false)).toBe("/welcome")
    expect(afterSignIn("/charts/d9?x=1", false)).toBe("/welcome?next=%2Fcharts%2Fd9%3Fx%3D1")
    expect(afterSignIn("/dashboard", true)).toBe("/dashboard")
  })
  it("never interrupts a password reset", () => expect(afterSignIn("/account/update-password", false)).toBe("/account/update-password"))
})

describe("photo clean-up", () => {
  it("re-encodes to a square WebP without metadata, and refuses anything that isn't a photo", async () => {
    const { normalisePhoto } = await import("@/lib/server/profile-data")
    const source = await sharp({ create: { width: 800, height: 400, channels: 3, background: "#369" } })
      .withExif({ IFD0: { Copyright: "secret-note" } })
      .jpeg()
      .toBuffer()
    expect(source.includes("secret-note")).toBe(true)
    const out = (await normalisePhoto(source))!
    expect(await sharp(out).metadata()).toMatchObject({ format: "webp", width: 512, height: 512 })
    expect((await sharp(out).metadata()).exif).toBeUndefined()
    expect(out.includes("secret-note")).toBe(false)
    expect(out.length).toBeLessThan(1_048_576)

    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>1</script></svg>')
    for (const bad of [svg, Buffer.from("<html>"), Buffer.alloc(0), source.subarray(0, 200)]) expect(await normalisePhoto(bad)).toBeNull()
  })
})

describe("charts opened from an account", () => {
  beforeEach(() => vi.resetModules())
  it("leave the browser at sign-out, while the browser's own kundlis stay", async () => {
    const data = new Map<string, string>()
    vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) })
    const { useKundliStore, forgetAccountCharts } = await import("@/lib/store")
    const { computeBirthChart } = await import("@/lib/astro/chart")
    const make = (name: string) => computeBirthChart({ name, gender: "other", date: "1990-06-15", time: "05:45", place: { name: "Pune", latitude: 18.5, longitude: 73.8, timezone: "Asia/Kolkata" } })
    await useKundliStore.persist.rehydrate()
    const s = () => useKundliStore.getState()
    s().setCurrentKundli(make("Local"))
    s().openAccountChart(make("Mine"), "user-1")
    // Opening an account chart that was already here must not mark the browser's copy for removal.
    s().openAccountChart(make("Local"), "user-1")
    s().openAccountChart(make("Mine"), "user-1")
    await forgetAccountCharts("user-1")
    expect(s().savedCharts).toHaveLength(2)
    await forgetAccountCharts(null)
    expect(s().savedCharts.map((c) => c.chart.input.name)).toEqual(["Local"])
    expect(s().currentKundli).toBeNull()
    expect(data.get("kalyan-kundli")).not.toContain("Mine")
    vi.unstubAllGlobals()
  })
})

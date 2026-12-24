import { beforeEach, describe, expect, it, vi } from "vitest"
import { RESUME_PATH, isResumeUrl, keepDraft, takeDraft } from "../kundli-draft"
import { safeNextPath } from "../auth/redirect"

const request = { name: "Asha", gender: "female" as const, date: "1991-03-17", time: "06:20", place: { name: "Pune", latitude: 18.52, longitude: 73.86, timezone: "Asia/Kolkata" }, options: { ayanamsa: "raman" as const } }
const store = new Map<string, string>()

beforeEach(() => {
  store.clear()
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
})

describe("kundli draft", () => {
  it("gives the request back once, unchanged", async () => {
    keepDraft(request)
    expect(await takeDraft()).toEqual(request)
    expect(await takeDraft()).toBeNull()
  })
  it("ignores and removes old, damaged or invalid drafts", async () => {
    keepDraft(request, 0)
    expect(await takeDraft(60 * 60 * 1000 + 1)).toBeNull()
    expect(store.size).toBe(0)
    store.set("kalyan-kundli-draft", "{oops")
    expect(await takeDraft()).toBeNull()
    expect(store.size).toBe(0)
    store.set("kalyan-kundli-draft", JSON.stringify({ request: { ...request, date: "17 March" }, at: Date.now() }))
    expect(await takeDraft()).toBeNull()
  })
  it("comes back through the email link's redirect", () => {
    expect(safeNextPath(RESUME_PATH)).toBe(RESUME_PATH)
    expect(isResumeUrl(new URL(RESUME_PATH, "http://x").search)).toBe(true)
    expect(isResumeUrl("")).toBe(false)
  })
})

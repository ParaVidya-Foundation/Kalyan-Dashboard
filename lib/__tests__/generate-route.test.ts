import { beforeEach, describe, expect, it, vi } from "vitest"

const getSessionUser = vi.fn()
vi.mock("@/lib/server/session", () => ({ getSessionUser }))
const body = { name: "Asha", gender: "female", date: "1991-03-17", time: "06:20", place: { name: "Pune", latitude: 18.52, longitude: 73.86, timezone: "Asia/Kolkata" } }
const post = async () => (await import("@/app/api/kundli/generate/route")).POST(new Request("http://x/api/kundli/generate", { method: "POST", body: JSON.stringify(body) }))

describe("POST /api/kundli/generate", () => {
  beforeEach(() => getSessionUser.mockReset())
  it("refuses guests, suspended accounts and unreadable sessions", async () => {
    getSessionUser.mockResolvedValueOnce(null)
    expect((await post()).status).toBe(401)
    getSessionUser.mockResolvedValueOnce({ status: "suspended" })
    expect((await post()).status).toBe(401)
    getSessionUser.mockRejectedValueOnce(new Error("down"))
    expect((await post()).status).toBe(401)
  })
  it("calculates for a signed-in user", async () => {
    getSessionUser.mockResolvedValueOnce({ status: "active" })
    const res = await post()
    expect(res.status).toBe(200)
    expect((await res.json()).planets).toHaveLength(9)
  })
})

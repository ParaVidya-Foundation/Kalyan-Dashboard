import { describe, expect, it } from "vitest"
import { LIMITS, RateLimiter, tooMany } from "../rate-limit"

describe("RateLimiter", () => {
  it("allows up to the limit, then asks to wait, then recovers", () => {
    let t = 0
    const r = new RateLimiter(3, 1000, 100, () => t)
    expect([r.hit("a"), r.hit("a"), r.hit("a")]).toEqual([0, 0, 0])
    expect(r.hit("a")).toBe(1)
    expect(r.hit("b")).toBe(0)
    t = 2500
    expect(r.hit("a")).toBe(0)
  })

  it("doesn't allow a double burst across a window edge", () => {
    let t = 0
    const r = new RateLimiter(10, 1000, 100, () => t)
    r.hit("a")
    t = 990
    for (let i = 0; i < 9; i++) expect(r.hit("a")).toBe(0)
    t = 1010
    expect(r.hit("a")).toBeGreaterThan(0)
    t = 1600
    expect(r.hit("a")).toBe(0)
  })

  it("keeps a bounded number of visitors", () => {
    const r = new RateLimiter(1, 1000, 2, () => 0)
    r.hit("a")
    r.hit("b")
    r.hit("c") // drops "a"
    expect(r.hit("a")).toBe(0)
    expect(r.hit("c")).toBeGreaterThan(0)
  })
})

describe("tooMany", () => {
  const from = (ip?: string) => new Request("http://localhost/api/match", { headers: ip ? { "x-real-ip": ip } : {} })

  it("answers 429 with Retry-After, per address", async () => {
    for (let i = 0; i < LIMITS.calculation.limit; i++) expect(tooMany(from("203.0.113.7"), "calculation")).toBeNull()
    const res = tooMany(from("203.0.113.7"), "calculation")!
    expect(res.status).toBe(429)
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0)
    expect((await res.json()).error).toMatch(/wait/)
    expect(tooMany(from("203.0.113.8"), "calculation")).toBeNull()
    // A signed-in person is counted as themself, not with everyone behind the same address.
    expect(tooMany(from("203.0.113.7"), "calculation", "user-1")).toBeNull()
  })

  it("doesn't limit requests without a known address", () => {
    for (let i = 0; i < LIMITS.calculation.limit + 5; i++) expect(tooMany(from(), "calculation")).toBeNull()
  })
})

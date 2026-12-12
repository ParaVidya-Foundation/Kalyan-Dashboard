import { describe, expect, it, vi } from "vitest"
import { RequestCache } from "../../services/cache"
import { isToolPath } from "../../tool-sections"

describe("RequestCache", () => {
  it("reuses a fresh entry and shares in-flight requests", async () => {
    const c = new RequestCache()
    const load = vi.fn(() => Promise.resolve(42))
    const [a, b] = await Promise.all([c.get("k", 1000, load), c.get("k", 1000, load)])
    expect([a, b]).toEqual([42, 42])
    expect(await c.get("k", 1000, load)).toBe(42)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it("reloads after the TTL expires", async () => {
    let t = 0
    const c = new RequestCache(10, () => t)
    const load = vi.fn(() => Promise.resolve(t))
    await c.get("k", 100, load)
    t = 99
    await c.get("k", 100, load)
    expect(load).toHaveBeenCalledTimes(1)
    t = 100
    expect(await c.get("k", 100, load)).toBe(100)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it("evicts failed requests so the next call retries", async () => {
    const c = new RequestCache()
    const fail = vi.fn(() => Promise.reject(new Error("boom")))
    await expect(c.get("k", 1000, fail)).rejects.toThrow("boom")
    await Promise.resolve()
    const ok = vi.fn(() => Promise.resolve("ok"))
    expect(await c.get("k", 1000, ok)).toBe("ok")
    expect(ok).toHaveBeenCalledTimes(1)
  })

  it("evicts the least recently used entry beyond the limit", async () => {
    const c = new RequestCache(2)
    await c.get("a", 1e9, () => Promise.resolve(1))
    await c.get("b", 1e9, () => Promise.resolve(2))
    await c.get("a", 1e9, () => Promise.resolve(0)) // touch a
    await c.get("c", 1e9, () => Promise.resolve(3)) // evicts b
    const reload = vi.fn(() => Promise.resolve(9))
    await c.get("a", 1e9, reload)
    expect(reload).not.toHaveBeenCalled()
    expect(await c.get("b", 1e9, reload)).toBe(9)
  })
})

describe("isToolPath", () => {
  it("matches tool sections and nothing else", () => {
    for (const p of ["/dashboard", "/charts/d9", "/dasha", "/dasha/vimshottari", "/calculations/shadbala", "/ai/pdf", "/advanced/cosmic-dna"])
      expect(isToolPath(p)).toBe(true)
    for (const p of ["/", "/research", "/store/accessories", "/education", "/aim", "/chartsx", "/match-making"])
      expect(isToolPath(p)).toBe(false)
  })
})

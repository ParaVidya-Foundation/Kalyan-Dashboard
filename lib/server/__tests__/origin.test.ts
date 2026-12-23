import { describe, expect, it } from "vitest"
import { fromThisSite } from "@/lib/server/origin"

/**
 * Route Handlers don't get the Origin check that Server Actions have, so every mutating route
 * calls fromThisSite to refuse another site's forged request (CSRF). This locks that logic.
 */
const req = (headers: Record<string, string>) => new Request("https://kalyan.example/api/x", { method: "POST", headers })

describe("fromThisSite", () => {
  it("accepts a request whose Origin matches the host", () => {
    expect(fromThisSite(req({ origin: "https://kalyan.example", host: "kalyan.example" }))).toBe(true)
  })

  it("accepts it behind a proxy, matching x-forwarded-host over host", () => {
    expect(fromThisSite(req({ origin: "https://kalyan.example", host: "0.0.0.0:3000", "x-forwarded-host": "kalyan.example" }))).toBe(true)
  })

  it("refuses another site's Origin", () => {
    expect(fromThisSite(req({ origin: "https://evil.test", host: "kalyan.example" }))).toBe(false)
  })

  it("refuses a request with no Origin at all (a forged cross-site POST sends none)", () => {
    expect(fromThisSite(req({ host: "kalyan.example" }))).toBe(false)
  })

  it("refuses a malformed Origin and a port/scheme mismatch", () => {
    expect(fromThisSite(req({ origin: "not a url", host: "kalyan.example" }))).toBe(false)
    expect(fromThisSite(req({ origin: "https://kalyan.example:8443", host: "kalyan.example" }))).toBe(false)
  })
})

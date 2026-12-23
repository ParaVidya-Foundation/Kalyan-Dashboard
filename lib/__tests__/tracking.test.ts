import { describe, expect, it } from "vitest"
import { consentValue, parseConsent, reportable } from "../tracking"

const at = (path: string) => reportable(`https://kalyan.test${path}`)
describe("what may be reported", () => {
  it("nothing on private pages or pages with a secret link", () => {
    for (const p of ["/reset-password?token=secret", "/auth/confirm?token_hash=x", "/dashboard", "/settings/security", "/account/professional", "/welcome", "/research/my/posts", "/admin"]) expect(at(p), p).toBeNull()
  })
  it("public pages with campaign words only", () => {
    expect(at("/blogs?utm_source=x&q=private+words")).toEqual({ url: "https://kalyan.test/blogs?utm_source=x", plain: false })
    expect(at("/login?next=/settings")).toEqual({ url: "https://kalyan.test/login", plain: false })
    expect(at("/panchang?fbclid=1")).toEqual({ url: "https://kalyan.test/panchang?fbclid=1", plain: true })
  })
  it("no username", () => {
    expect(at("/asha-example")).toEqual({ url: "https://kalyan.test/member-profile", plain: false })
    expect(at("/asha-example/network")?.url).toBe("https://kalyan.test/member-profile")
    expect(at("/numerology/lo-shu-grid")?.plain).toBe(true)
  })
  it("consent: anything unknown counts as not asked", () => {
    expect(parseConsent(consentValue({ analytics: true, marketing: false }))).toEqual({ analytics: true, marketing: false })
    for (const bad of [undefined, "", "1.1", "2.1.1", "1.1.1.1", "yes"]) expect(parseConsent(bad)).toBeNull()
  })
})

import { describe, expect, it } from "vitest"
import { clientIpFrom, isIpAddress } from "../client-ip"
import { MSG, messageForAuthError } from "../messages"
import { matchesRoute, PROTECTED_ROUTES, safeNextPath } from "../redirect"
import { fieldErrorsOf, signInSchema, signUpSchema, updatePasswordSchema } from "../schemas"
import { hasSessionCookie } from "@/lib/server/session-cookies"

describe("safeNextPath (open-redirect protection)", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/dasha/vimshottari?x=1#top", "/dasha/vimshottari?x=1#top"],
    ["  /charts  ", "/charts"],
    ["/a/../b", "/b"],
  ])("accepts same-origin path %j", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected)
  })

  it.each([
    "//evil.com",
    "///evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "https://evil.com",
    "http:evil.com",
    "javascript:alert(1)",
    "evil.com",
    "/%0d%0aSet-Cookie:x",
    "/ok\r\nLocation: https://evil.com",
    "/\u0000",
    "",
    "/" + "a".repeat(3000),
  ])("rejects %j", (input) => {
    expect(safeNextPath(input)).toBe("/")
  })

  it("rejects non-strings and uses the fallback", () => {
    expect(safeNextPath(undefined)).toBe("/")
    expect(safeNextPath(null, "/x")).toBe("/x")
    expect(safeNextPath(["/a"])).toBe("/")
  })

  it("never redirects back into the auth pages", () => {
    expect(safeNextPath("/login")).toBe("/")
    expect(safeNextPath("/signup?next=/x")).toBe("/")
    expect(safeNextPath("/auth/confirm")).toBe("/")
    expect(safeNextPath("/loginx")).toBe("/loginx")
  })

  it("rejects percent-encoded slash, backslash and malformed escapes", () => {
    expect(safeNextPath("/%2F%2Fevil.com")).toBe("/")
    expect(safeNextPath("/%5Cevil.com")).toBe("/")
    expect(safeNextPath("/%E0%A4%A")).toBe("/")
    expect(safeNextPath("/search?q=%E0%A4%95")).toBe("/search?q=%E0%A4%95")
  })
})

describe("route matching", () => {
  it("matches a route and its children, not look-alikes", () => {
    expect(matchesRoute("/account", PROTECTED_ROUTES)).toBe(true)
    expect(matchesRoute("/account/update-password", PROTECTED_ROUTES)).toBe(true)
    expect(matchesRoute("/accounts", PROTECTED_ROUTES)).toBe(false)
  })
})

describe("form schemas", () => {
  const valid = { firstName: " Asha ", lastName: "Example", username: " Asha-Example ", email: " Asha@Example.COM ", password: "secret123", acceptTerms: "on" }

  it("normalises sign-up input", () => {
    const r = signUpSchema.parse(valid)
    expect(r).toMatchObject({ firstName: "Asha", lastName: "Example", username: "asha-example", email: "asha@example.com" })
  })

  it.each([
    [{ password: "short1" }, "password"],
    [{ password: "lettersonly" }, "password"],
    [{ password: "12345678" }, "password"],
    [{ password: "é".repeat(37) + "1" }, "password"], // > 72 bytes in UTF-8
    [{ email: "not-an-email" }, "email"],
    [{ firstName: "   " }, "firstName"],
    [{ lastName: "xy".repeat(21) }, "lastName"],
    [{ acceptTerms: undefined }, "acceptTerms"],
  ])("rejects bad sign-up field %j", (patch, field) => {
    const r = signUpSchema.safeParse({ ...valid, ...patch })
    expect(r.success).toBe(false)
    if (!r.success) expect(fieldErrorsOf(r.error)[field]).toBeTruthy()
  })

  it("accepts non-ASCII letters and digits in passwords", () => {
    expect(signUpSchema.safeParse({ ...valid, password: "नमस्ते२०२६abc" }).success).toBe(true)
  })

  it("sign-in only checks presence, so older passwords still work", () => {
    expect(signInSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true)
    expect(signInSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false)
  })

  it("update-password requires matching confirmation", () => {
    expect(updatePasswordSchema.safeParse({ password: "newpass123", confirmPassword: "newpass123" }).success).toBe(true)
    const r = updatePasswordSchema.safeParse({ password: "newpass123", confirmPassword: "newpass124" })
    expect(r.success).toBe(false)
    if (!r.success) expect(fieldErrorsOf(r.error).confirmPassword).toMatch(/match/)
  })
})

describe("client IP for rate limiting", () => {
  const h = (values: Record<string, string>) => ({ get: (n: string) => values[n] ?? null })

  it("prefers x-real-ip, then the first x-forwarded-for entry", () => {
    expect(clientIpFrom(h({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1" }))).toBe("203.0.113.7")
    expect(clientIpFrom(h({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }))).toBe("198.51.100.1")
    expect(clientIpFrom(h({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1")
  })

  it("ignores garbage instead of forwarding it", () => {
    expect(clientIpFrom(h({ "x-real-ip": "evil\r\nX: y" }))).toBeNull()
    expect(clientIpFrom(h({ "x-forwarded-for": "not-an-ip" }))).toBeNull()
    expect(clientIpFrom(h({}))).toBeNull()
  })

  it.each(["0.0.0.0", "255.255.255.255", "::1", "::ffff:192.0.2.1", "fe80::1"])("valid: %s", (ip) => expect(isIpAddress(ip)).toBe(true))
  it.each(["256.1.1.1", "1.2.3", "1::2::3", "abc", "", "1.2.3.4.5"])("invalid: %s", (ip) => expect(isIpAddress(ip)).toBe(false))
})

describe("auth error messages (no enumeration, no raw errors)", () => {
  it("maps known codes", () => {
    expect(messageForAuthError({ code: "invalid_credentials" })).toBe(MSG.invalidCredentials)
    expect(messageForAuthError({ code: "over_email_send_rate_limit" })).toBe(MSG.rateLimited)
    expect(messageForAuthError({ status: 429 })).toBe(MSG.rateLimited)
    expect(messageForAuthError({ code: "otp_expired" })).toBe(MSG.linkInvalid)
  })

  it("never echoes unknown server messages", () => {
    expect(messageForAuthError({ code: "something_new", message: "User with this email already exists" })).toBe(MSG.generic)
    expect(messageForAuthError({ message: "db down" }, MSG.invalidCredentials)).toBe(MSG.invalidCredentials)
  })
})

describe("session cookie detection (middleware fast path)", () => {
  it("detects Supabase auth cookies, including chunked ones", () => {
    expect(hasSessionCookie(["sb-abc-auth-token"])).toBe(true)
    expect(hasSessionCookie(["theme", "sb-abc-auth-token.0"])).toBe(true)
    expect(hasSessionCookie(["theme", "kalyan-kundli"])).toBe(false)
  })
})

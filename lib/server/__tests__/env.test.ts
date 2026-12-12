import { describe, expect, it } from "vitest"
import { ConfigError, getSupabaseEnv, getSupabaseSecretKey, isSupabaseConfigured, legacyKeyRole, readSupabaseEnv } from "../env"

// Fake keys in the real formats (no real credentials).
const PUB = "sb_publishable_TESTONLYabcdefghijklmnop"
const SECRET = "sb_secret_TESTONLYabcdefghijklmnopqrs"
const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role, iss: "supabase" })).toString("base64url")}.c2lnbmF0dXJlLXRlc3Q`
const URL_OK = "https://abcdefgh.supabase.co"

describe("readSupabaseEnv", () => {
  it("reports 'not configured' (not an error state) when nothing is set", () => {
    const r = readSupabaseEnv({})
    expect(r).toMatchObject({ ok: false, configured: false })
    expect(isSupabaseConfigured({})).toBe(false)
  })

  it("accepts a valid configuration and normalises the URL", () => {
    const r = readSupabaseEnv({ SUPABASE_URL: URL_OK + "/", SUPABASE_PUBLISHABLE_KEY: PUB, SUPABASE_SECRET_KEY: SECRET })
    expect(r).toEqual({ ok: true, env: { url: URL_OK, publishableKey: PUB, secretKey: SECRET } })
  })

  it("works without the secret key (only the admin client needs it)", () => {
    const env = getSupabaseEnv({ SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: PUB })
    expect(env.secretKey).toBeUndefined()
    expect(() => getSupabaseSecretKey({ SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: PUB })).toThrow(ConfigError)
  })

  it("accepts the legacy anon/service_role variable names and JWT keys", () => {
    const env = getSupabaseEnv({ SUPABASE_URL: URL_OK, SUPABASE_ANON_KEY: jwt("anon"), SUPABASE_SERVICE_ROLE_KEY: jwt("service_role") })
    expect(env.publishableKey).toBe(jwt("anon"))
    expect(env.secretKey).toBe(jwt("service_role"))
  })

  it("requires https except on localhost", () => {
    expect(readSupabaseEnv({ SUPABASE_URL: "http://abc.supabase.co", SUPABASE_PUBLISHABLE_KEY: PUB }).ok).toBe(false)
    expect(readSupabaseEnv({ SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY: PUB }).ok).toBe(true)
    expect(readSupabaseEnv({ SUPABASE_URL: "http://localhost:54321", SUPABASE_PUBLISHABLE_KEY: PUB }).ok).toBe(true)
    expect(readSupabaseEnv({ SUPABASE_URL: "not a url", SUPABASE_PUBLISHABLE_KEY: PUB }).ok).toBe(false)
  })

  it("flags partial configuration", () => {
    const r = readSupabaseEnv({ SUPABASE_URL: URL_OK })
    expect(r).toMatchObject({ ok: false, configured: true })
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/SUPABASE_PUBLISHABLE_KEY is missing/)
  })

  it("rejects a privileged key in the publishable slot", () => {
    for (const key of [SECRET, jwt("service_role")]) {
      const r = readSupabaseEnv({ SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: key })
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.errors.join(" ")).toMatch(/secret\/service-role key/)
    }
  })

  it("rejects a low-privilege key in the secret slot, and identical keys", () => {
    expect(readSupabaseEnv({ SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: PUB, SUPABASE_SECRET_KEY: jwt("anon") }).ok).toBe(false)
    expect(readSupabaseEnv({ SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: PUB, SUPABASE_SECRET_KEY: "sb_publishable_OTHERabcdefghijklmn" }).ok).toBe(false)
    const same = "custom-key-0123456789abcdefghij"
    expect(readSupabaseEnv({ SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: same, SUPABASE_SECRET_KEY: same }).ok).toBe(false)
  })

  it("refuses privileged keys exposed through NEXT_PUBLIC_ variables", () => {
    for (const name of ["NEXT_PUBLIC_SUPABASE_SECRET_KEY", "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY"]) {
      const r = readSupabaseEnv({ SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: PUB, [name]: SECRET })
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.errors.join(" ")).toMatch(/expose a privileged key/)
    }
  })

  it("getSupabaseEnv throws one ConfigError listing every problem", () => {
    expect(() => getSupabaseEnv({ SUPABASE_URL: "http://evil.example" })).toThrow(/must use https.*SUPABASE_PUBLISHABLE_KEY is missing/)
  })

  it("never puts key values in error messages", () => {
    const r = readSupabaseEnv({ SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: SECRET, SUPABASE_SECRET_KEY: PUB })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.join(" ")).not.toMatch(/TESTONLY/)
  })
})

describe("legacyKeyRole", () => {
  it("reads the role claim of JWT keys and ignores other formats", () => {
    expect(legacyKeyRole(jwt("anon"))).toBe("anon")
    expect(legacyKeyRole(jwt("service_role"))).toBe("service_role")
    expect(legacyKeyRole(PUB)).toBeNull()
    expect(legacyKeyRole("eyJ.not-base64.x")).toBeNull()
  })
})

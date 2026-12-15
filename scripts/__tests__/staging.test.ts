import { expect, it } from "vitest"
import { stagingEnv } from "../staging"

const live = { SUPABASE_URL: "https://live.supabase.co", SUPABASE_SECRET_KEY: "live-secret", QWEN_API_KEY: "live-qwen", ANTHROPIC_API_KEY: "live-claude" }

it("uses the local staging database and blanks every live setting", () => {
  const env = stagingEnv(live, { BOOK_LLM_PROVIDER: "qwen", SUPABASE_URL: "" })
  expect(env.SUPABASE_URL).toBe("http://127.0.0.1:54399")
  expect(env.ANTHROPIC_API_KEY).toBe("")
  expect(JSON.stringify(env)).not.toContain("live")
})

it("refuses a live credential, under whatever name", () => {
  expect(() => stagingEnv(live, { SUPABASE_SECRET_KEY: "live-secret" })).toThrow(/same as SUPABASE_SECRET_KEY/)
  expect(() => stagingEnv(live, { QWEN_API_KEY: "live-claude" })).toThrow(/same as ANTHROPIC_API_KEY/)
  expect(() => stagingEnv(live, { SUPABASE_URL: "https://live.supabase.co" })).toThrow(/SUPABASE_URL/)
})

it("does not mix a hosted staging project with the local one", () => {
  expect(() => stagingEnv(live, { SUPABASE_URL: "https://staging.supabase.co" })).toThrow(/all three/)
})

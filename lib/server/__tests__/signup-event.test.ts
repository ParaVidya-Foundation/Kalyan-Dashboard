import { afterEach, beforeEach, expect, it, vi } from "vitest"

const later: (() => Promise<void>)[] = []
vi.mock("next/server", async (real) => ({ ...(await real<typeof import("next/server")>()), after: (f: () => Promise<void>) => void later.push(f) }))
const sent = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"))

beforeEach(() => {
  vi.resetModules()
  vi.stubGlobal("fetch", sent)
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "1234567890123")
  vi.stubEnv("META_CAPI_TOKEN", "made-up-token")
})
afterEach(() => (vi.unstubAllEnvs(), vi.unstubAllGlobals(), sent.mockClear(), void (later.length = 0)))

async function signUp(consent?: string) {
  const { NextRequest, NextResponse } = await import("next/server")
  const { reportNewAccount } = await import("../signup-event")
  const request = new NextRequest("https://kalyan.test/auth/confirm?token_hash=secret&email=asha@kalyan.test", { headers: { cookie: `${consent ? `kalyan-consent=${consent}; ` : ""}_fbp=fb.1.2.3`, "x-real-ip": "203.0.113.7", "user-agent": "Test" } })
  const response = NextResponse.redirect("https://kalyan.test/welcome")
  reportNewAccount(request, response, "email")
  await Promise.all(later.map((f) => f()))
  return response.cookies.get("kalyan-signup")?.value
}

it("without consent nothing is kept or sent", async () => {
  for (const c of [undefined, "1.0.0", "nonsense"]) expect(await signUp(c)).toBeUndefined()
  expect(sent).not.toHaveBeenCalled()
})
it("statistics alone: only the short cookie", async () => {
  expect(await signUp("1.1.0")).toMatch(/^email\.[0-9a-f-]{36}$/)
  expect(sent).not.toHaveBeenCalled()
})
it("advertising: one event, with the id the page will use, no address, no secret link, and the token not in the address", async () => {
  const id = (await signUp("1.0.1"))!.split(".")[1]
  expect(sent).toHaveBeenCalledTimes(1)
  const [url, init] = sent.mock.calls[0]
  expect(url).not.toContain("made-up-token")
  expect(JSON.parse(init.body as string).data[0]).toMatchObject({ event_name: "CompleteRegistration", event_id: id, user_data: { client_ip_address: "203.0.113.7", client_user_agent: "Test", fbp: "fb.1.2.3" } })
  expect(init.body).not.toMatch(/secret|asha/)
})

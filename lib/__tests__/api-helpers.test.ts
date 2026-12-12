import { describe, expect, it } from "vitest"
import { z } from "zod"
import { parseJson } from "@/lib/api-helpers"

const schema = z.object({ a: z.string() })
const post = (body: BodyInit, headers?: HeadersInit) =>
  new Request("http://kalyan.test/api", { method: "POST", body, headers, duplex: "half" } as RequestInit)
const statusOf = async (r: Request) => {
  const out = await parseJson(r, schema)
  return "response" in out ? out.response.status : 200
}

describe("parseJson", () => {
  it("accepts a valid body", async () => {
    expect(await parseJson(post('{"a":"नमस्ते"}'), schema)).toEqual({ data: { a: "नमस्ते" } })
  })
  it("rejects malformed JSON, an empty body and schema mismatches", async () => {
    expect(await statusOf(post("{"))).toBe(400)
    expect(await statusOf(post(""))).toBe(400)
    expect(await statusOf(post('{"a":1}'))).toBe(400)
  })
  it("enforces the size limit on a streamed body with no Content-Length", async () => {
    const chunk = new TextEncoder().encode("x".repeat(16 * 1024))
    let sent = 0
    const stream = new ReadableStream({ pull(c) { if (sent++ < 100) c.enqueue(chunk); else c.close() } })
    const req = post(stream)
    expect(req.headers.get("content-length")).toBeNull()
    expect(await statusOf(req)).toBe(413)
    expect(sent).toBeLessThan(10)
  })
})

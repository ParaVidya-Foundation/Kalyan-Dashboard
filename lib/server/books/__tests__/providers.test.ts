import { afterEach, describe, expect, it, vi } from "vitest"
import { bookConfig } from "../config"
import { createBookModel } from "../llm"
import { kindOf } from "../providers/http"
import { ollamaModel } from "../providers/ollama"
import { qwenEmbedder, qwenModel } from "../providers/qwen"

const key = "test-key-that-is-long-enough"
const account = { apiKey: key, baseUrl: "https://ws-1.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1" }
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const stub = (...responses: Response[]) => {
  const fetcher = vi.fn<typeof fetch>(async () => responses.shift()!)
  vi.stubGlobal("fetch", fetcher)
  return { fetcher, body: () => JSON.parse(String(fetcher.mock.calls.at(-1)![1]!.body)) }
}
afterEach(() => void vi.unstubAllGlobals())

describe("bookConfig", () => {
  it("chooses the two providers independently", () => {
    const mixed = bookConfig({ BOOK_LLM_PROVIDER: "anthropic", BOOK_EMBED_PROVIDER: "qwen", QWEN_API_KEY: key, QWEN_BASE_URL: `${account.baseUrl}/` })
    expect(mixed.llm).toEqual({ provider: "anthropic", model: "claude-opus-5-5" })
    expect(mixed.embed).toEqual({ provider: "qwen", model: "text-embedding-v4" })
    expect(mixed.qwen).toEqual(account)
  })
  it("treats a wrong value as an error, never as the default", () => {
    expect(() => bookConfig({ BOOK_LLM_PROVIDER: "qwenn" })).toThrow(/BOOK_LLM_PROVIDER/)
    expect(() => bookConfig({ BOOK_AI_TOKEN_BUDGET: "1M" })).toThrow(/BOOK_AI_TOKEN_BUDGET/)
    expect(() => bookConfig({ BOOK_CHAT_PER_DAY: "-1" })).toThrow(/BOOK_CHAT_PER_DAY/)
  })
  it("sends the key only to Alibaba Cloud, and book text over plain http only to this computer", () => {
    for (const bad of ["http://x.aliyuncs.com/v1", "https://aliyuncs.com.evil.example/v1", "https://evil.example/v1"]) expect(() => bookConfig({ QWEN_BASE_URL: bad }), bad).toThrow(/QWEN_BASE_URL/)
    expect(() => bookConfig({ OLLAMA_BASE_URL: "http://192.168.1.5:11434" })).toThrow(/OLLAMA_BASE_URL/)
  })
})

describe("qwen", () => {
  it("asks for schema-checked JSON without paid thinking", async () => {
    const { fetcher, body } = stub(reply({ choices: [{ message: { content: '{"question":"What is Lagna?","keywords":"ascendant"}' } }], usage: { prompt_tokens: 7, completion_tokens: 3 } }))
    const model = createBookModel(qwenModel(account, "qwen3.8-flash"))!
    expect(model.id).toBe("qwen/qwen3.8-flash")
    expect(await model.plan("लग्न क्या है?", [], null)).toEqual({ plan: { question: "What is Lagna?", keywords: "ascendant" }, usage: { input: 7, output: 3 } })
    expect(fetcher.mock.calls[0][0]).toBe(`${account.baseUrl}/chat/completions`)
    expect(fetcher.mock.calls[0][1]).toMatchObject({ redirect: "error", headers: { Authorization: `Bearer ${key}` } })
    expect(body()).toMatchObject({ enable_thinking: false, response_format: { type: "json_schema", json_schema: { strict: true, schema: { type: "object", additionalProperties: false, required: ["question", "keywords"] } } } })
  })
  it("returns vectors in the order of the texts", async () => {
    const { body } = stub(reply({ data: [{ index: 1, embedding: [2] }, { index: 0, embedding: [1] }], usage: { total_tokens: 9 } }))
    expect(await qwenEmbedder(account, "text-embedding-v4").embed(["a", "b"], AbortSignal.timeout(1000))).toEqual({ vectors: [[1], [2]], usage: { input: 9, output: 0 } })
    expect(body()).toMatchObject({ input: ["a", "b"], dimensions: 1024 })
  })
  it("recognises a used-up free quota, and never shows the key", async () => {
    stub(reply({ error: { code: "AllocationQuota.FreeTierOnly", message: "The free tier of the model has been exhausted." } }, 403))
    const failed = await qwenModel(account, "m").json({ system: "", user: "", schema: {}, maxTokens: 1, signal: AbortSignal.timeout(1000) }).catch((e) => e)
    expect(failed).toMatchObject({ kind: "quota", retryable: false })
    expect(String(failed)).not.toContain(key)
  })
  it("rejects replies that are not the JSON we asked for", async () => {
    stub(reply({ choices: [{ message: { content: "Sure! Here is" } }] }))
    await expect(createBookModel(qwenModel(account, "m"))!.plan("q", [], null)).rejects.toMatchObject({ kind: "down" })
    stub(reply({ choices: [{ message: { content: '{"other":1}' } }] }))
    await expect(createBookModel(qwenModel(account, "m"))!.plan("q", [], null)).rejects.toMatchObject({ kind: "down" })
  })
})

it("ollama gets a context large enough for the passages", async () => {
  const { body } = stub(reply({ message: { content: '```json\n{"question":"q","keywords":""}\n```' }, prompt_eval_count: 5, eval_count: 2 }))
  expect((await createBookModel(ollamaModel("http://127.0.0.1:11434", "qwen3:4b"))!.plan("q", [], null)).usage).toEqual({ input: 5, output: 2 })
  expect(body()).toMatchObject({ stream: false, think: false, options: { num_ctx: 8192 } })
})

it("sorts provider errors by what can be done about them", () => {
  expect(kindOf(429, "Throttling.RateQuota", "")).toBe("busy")
  expect(kindOf(429, "Throttling.AllocationQuota", "")).toBe("quota")
  expect(kindOf(403, "Arrearage", "")).toBe("quota")
  expect(kindOf(400, "data_inspection_failed", "")).toBe("declined")
  expect(kindOf(401, "invalid_api_key", "")).toBe("setup")
  expect(kindOf(503, "", "")).toBe("down")
})

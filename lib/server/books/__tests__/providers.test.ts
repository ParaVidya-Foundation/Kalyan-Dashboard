import { afterEach, describe, expect, it, vi } from "vitest"
import { bookConfig } from "../config"
import { createBookModel } from "../llm"
import { kindOf } from "../providers/http"
import { cloudflareEmbedder, cloudflareModel, cloudflareReranker } from "../providers/cloudflare"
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

describe("cloudflare", () => {
  const cf = { accountId: "0".repeat(32), token: key }
  const signal = () => AbortSignal.timeout(1000)
  it("needs both values before it is used, and a real account id", () => {
    expect(bookConfig({ BOOK_EMBED_PROVIDER: "cloudflare", CLOUDFLARE_AI_TOKEN: key }).cloudflare).toBeNull()
    expect(bookConfig({ BOOK_EMBED_PROVIDER: "cloudflare", CLOUDFLARE_AI_TOKEN: key, CLOUDFLARE_ACCOUNT_ID: cf.accountId })).toMatchObject({ cloudflare: cf, embed: { model: "@cf/baai/bge-m3" }, dailyNeurons: 9500 })
    expect(() => bookConfig({ CLOUDFLARE_ACCOUNT_ID: "../../evil" })).toThrow(/CLOUDFLARE_ACCOUNT_ID/)
  })
  it("embeds texts and keeps their order", async () => {
    const { fetcher, body } = stub(reply({ data: [{ index: 1, embedding: [2] }, { index: 0, embedding: [1] }], usage: { total_tokens: 9 } }))
    expect(await cloudflareEmbedder(cf, "@cf/baai/bge-m3").embed(["a", "b"], signal())).toEqual({ vectors: [[1], [2]], usage: { input: 9, output: 0 } })
    expect(fetcher.mock.calls[0][0]).toBe(`https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/ai/v1/embeddings`)
    expect(body()).toEqual({ model: "@cf/baai/bge-m3", input: ["a", "b"] })
  })
  it("reads the order of reranked passages, and ignores positions that do not exist", async () => {
    const { body } = stub(reply({ result: { response: [{ id: 0, score: 0.1 }, { id: 2, score: 0.9 }, { id: 7, score: 1 }] }, success: true }))
    expect((await cloudflareReranker(cf, "@cf/baai/bge-reranker-base").rank("q", ["a", "b", "c"], signal())).order).toEqual([2, 0])
    expect(body()).toMatchObject({ query: "q", contexts: [{ text: "a" }, { text: "b" }, { text: "c" }] })
  })
  it("finds the JSON of a model that thinks aloud", async () => {
    stub(reply({ choices: [{ message: { content: '<think>{maybe}</think>Here you are:\n```json\n{"question":"q","keywords":"k"}\n```' } }], usage: { prompt_tokens: 4, completion_tokens: 2 } }))
    expect((await createBookModel(cloudflareModel(cf, "m"))!.plan("q", [], null)).plan).toEqual({ question: "q", keywords: "k" })
  })
  it("knows a used-up daily allowance from a busy moment, and never shows the key", async () => {
    const fail = async (code: number, message: string, status: number) => {
      stub(reply({ errors: [{ code, message }], success: false }, status))
      return cloudflareEmbedder(cf, "m").embed(["a"], signal()).catch((e) => e)
    }
    const used = await fail(3036, "You have used up your daily free allocation of 10,000 neurons", 429)
    expect(used).toMatchObject({ kind: "quota", retryable: false })
    expect(String(used)).not.toContain(key)
    expect(await fail(3040, "Capacity temporarily exceeded", 429)).toMatchObject({ kind: "busy", retryable: true })
    expect(await fail(10000, "Authentication error", 401)).toMatchObject({ kind: "setup" })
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

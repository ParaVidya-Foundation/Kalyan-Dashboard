import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { docx, LANTERN_BOOK, scannedPdf, textPdf } from "@/test/support/book-files"
import { fakeModel, startFakeOllama } from "@/test/support/book-fakes"
import { startLocalSupabase } from "@/test/support/local-supabase"
import type { BookAnswer } from "@/lib/books/types"
import type { BookModel } from "../llm"

/**
 * The whole feature against a real Postgres with the real migrations: upload, background job,
 * OCR, search, answers, isolation and limits, through the real route handlers. Only the two AI
 * models are replaced (see test/support/book-fakes.ts).
 */

const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void jar.set(name, value) }),
  headers: async () => new Headers(),
}))
let model: (BookModel & { calls?: unknown }) | null = null
vi.mock("../llm", async (original) => ({ ...(await original<typeof import("../llm")>()), createBookModel: () => model }))

type Local = Awaited<ReturnType<typeof startLocalSupabase>>
type User = Awaited<ReturnType<Local["createUser"]>>
// Real Postgres, PDFs and OCR: slow when the computer is busy.
vi.setConfig({ testTimeout: 60_000 })

let local: Local
let ollama: Awaited<ReturnType<typeof startFakeOllama>>
let reader: User, other: User, editor: User

async function signIn(user: User | null) {
  jar.clear()
  if (!user) return
  const { createSupabaseServerClient } = await import("../../supabase")
  const { error } = await (await createSupabaseServerClient()).auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw error
}

const json = (body: unknown) => new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost" }, body: JSON.stringify(body) })
const at = (id: string) => ({ params: Promise.resolve({ id }) })
async function ask(body: object): Promise<{ status: number; body: BookAnswer & { error?: string }; retryAfter: string | null }> {
  const { POST } = await import("@/app/api/books/chat/route")
  const response = await POST(json(body))
  return { status: response.status, body: await response.json(), retryAfter: response.headers.get("retry-after") }
}

/** Upload, process and publish a book the way an editor does, through the admin API. */
async function publish(slug: string, title: string, file: Uint8Array, fileKind: "pdf" | "docx") {
  await signIn(editor)
  const books = await import("@/app/api/admin/books/route")
  const one = await import("@/app/api/admin/books/[id]/route")
  const { runNextJob } = await import("../ingest/worker")
  const created = await books.POST(json({ slug, title, author: "Test Author", rights: "written for tests", fileKind, fileSize: file.length }))
  expect(created.status).toBe(201)
  const { bookId, ingestionId, uploadUrl, contentType } = await created.json()
  // Nothing to process until the file is there.
  expect((await one.POST(json({ action: "process", ingestionId }), at(bookId))).status).toBe(409)
  expect((await fetch(uploadUrl, { method: "PUT", headers: { "content-type": contentType }, body: new Uint8Array(file) })).status).toBe(200)
  expect((await one.POST(json({ action: "process", ingestionId }), at(bookId))).status).toBe(202)
  const result = await runNextJob()
  if (!result?.ok) throw new Error(result?.message)
  expect((await one.POST(json({ action: "publish" }), at(bookId))).status).toBe(200)
  // New books are for administrators only until somebody clears them.
  expect((await one.POST(json({ action: "details", title, author: "Test Author", rights: "written for tests", subjects: [], visibility: "public" }), at(bookId))).status).toBe(200)
  return bookId as string
}

let lantern = ""
beforeAll(async () => {
  local = await startLocalSupabase()
  ollama = await startFakeOllama()
  for (const [name, value] of Object.entries({ ...local.env, BOOK_EMBED_PROVIDER: "ollama", OLLAMA_BASE_URL: ollama.url })) vi.stubEnv(name, value)
  ;[reader, other] = [await local.createUser("reader@kalyan.test"), await local.createUser("other@kalyan.test")]
  editor = await local.createUser("editor@kalyan.test", { role: "admin" })
  await local.pg.exec("update public.research_settings set require_staff_mfa = false")
  lantern = await publish("lantern-primer", "The Lantern Primer", textPdf(LANTERN_BOOK), "pdf")
}, 120_000)
afterAll(async () => {
  vi.unstubAllEnvs()
  ollama?.close()
  await local?.close()
})
beforeEach(async () => {
  await local.pg.exec("delete from public.book_chat_usage; delete from public.book_answer_cache;")
  model = fakeModel((q) => (/lantern/i.test(q) ? "The blue lantern must" : /bell/i.test(q) ? "The copper bell is" : ""))
  for (const name of ["BOOK_CHAT_PER_MINUTE", "BOOK_CHAT_PER_DAY", "BOOK_CHAT_SITE_PER_DAY"]) vi.stubEnv(name, "1000")
})

describe("answers", () => {
  it("cites the book, chapter and printed page", async () => {
    await signIn(reader)
    const { status, body } = await ask({ question: "When must the blue lantern be lit?" })
    expect(status).toBe(200)
    expect(body.status).toBe("answered")
    expect(body.sources).toEqual([expect.objectContaining({ slug: "lantern-primer", title: "The Lantern Primer", chapter: "CHAPTER I: The Blue Lantern" })])
    // Printed page 2 is page 3 of the file.
    expect(body.sources[0].page).toBe("p. 2")
    expect(body.sources[0].excerpt).toContain("third evening")
  })
  it("says so when the books have no answer, without inventing one", async () => {
    await signIn(reader)
    const { body } = await ask({ question: "What is the capital of France?" })
    expect(body).toMatchObject({ status: "not_in_books", sources: [] })
    expect(body.answer).toMatch(/couldn't find/)
  })
  it("drops an invented answer even when the AI insists", async () => {
    model = { ...fakeModel(() => ""), answer: async () => ({ draft: { found: true, paragraphs: [{ text: "Light it at dawn.", sources: [{ passage: 1, quote: "the lantern is always lit at dawn by the king" }] }], missing: "", followUps: [] }, usage: { input: 1, output: 1 } }) }
    await signIn(reader)
    const { body } = await ask({ question: "When must the blue lantern be lit?" })
    expect(body.status).toBe("not_in_books")
    expect(body.answer).not.toContain("dawn")
  })
  it("says a book is not loaded instead of answering from another one", async () => {
    await signIn(reader)
    const { body } = await ask({ question: "When must the blue lantern be lit?", book: "elements-of-vedic-astrology" })
    expect(body.status).toBe("not_available")
    expect((model as ReturnType<typeof fakeModel>).calls.answers).toHaveLength(0)
  })
  it("searches only the chosen book", async () => {
    const id = await publish("bell-notes", "Bell Notes", docx([{ text: "Copper bells", style: "Heading1" }, { text: "The copper bell is polished with sand each winter by the youngest student of the house." }]), "docx")
    await signIn(reader)
    const one = await ask({ question: "What is said about the copper bell?", book: "bell-notes" })
    expect(one.body.sources.map((s) => s.slug)).toEqual(["bell-notes"])
    // A Word file has no pages, so none is claimed.
    expect(one.body.sources[0]).toMatchObject({ page: null, chapter: "Copper bells" })
    const two = await ask({ question: "What is said about the copper bell?", book: "lantern-primer" })
    expect(two.body.sources.map((s) => s.slug)).toEqual(["lantern-primer"])
    const { removeBook } = await import("../library")
    expect(await removeBook(id)).toBe(true)
    expect([...local.files.keys()].filter((k) => k.includes(id))).toEqual([])
  })
  it("understands a follow-up from its conversation", async () => {
    model = fakeModel((q) => (/lantern/i.test(q) ? "The blue lantern must" : ""), (q) => (/^how long/i.test(q) ? "How long does the blue lantern burn?" : q))
    await signIn(reader)
    const first = await ask({ question: "When must the blue lantern be lit?" })
    const next = await ask({ question: "How long does it burn?", conversationId: first.body.conversationId })
    expect(next.body).toMatchObject({ status: "answered", conversationId: first.body.conversationId })
    const { answers } = (model as ReturnType<typeof fakeModel>).calls
    expect(answers.at(-1)).toMatchObject({ standalone: "How long does the blue lantern burn?", history: 2 })
  })
  it("answers a repeated first question from the cache, until the book changes", async () => {
    await signIn(reader)
    await ask({ question: "When must the blue lantern be lit?" })
    await signIn(other)
    const again = await ask({ question: " when must the BLUE lantern be lit " })
    expect(again.body.status).toBe("answered")
    const { calls } = model as ReturnType<typeof fakeModel>
    expect(calls.answers).toHaveLength(1)
    await publish("lantern-primer", "The Lantern Primer", textPdf(LANTERN_BOOK), "pdf")
    await signIn(reader)
    await ask({ question: "When must the blue lantern be lit?" })
    expect(calls.answers).toHaveLength(2)
  })
  it("does not answer when the AI is down or not set up", async () => {
    const { ProviderError } = await import("../providers")
    await signIn(reader)
    model = { ...fakeModel(() => ""), plan: async () => Promise.reject(new ProviderError("down", "x")), answer: async () => Promise.reject(new ProviderError("down", "x")) }
    expect((await ask({ question: "When must the blue lantern be lit?" })).status).toBe(502)
    model = null
    expect((await ask({ question: "When must the blue lantern be lit?" })).status).toBe(503)
  })
})

describe("isolation", () => {
  it("needs a signed-in, active user and a sensible question", async () => {
    await signIn(null)
    expect((await ask({ question: "When must the blue lantern be lit?" })).status).toBe(401)
    await signIn(reader)
    expect((await ask({ question: "x".repeat(501) })).status).toBe(400)
    expect((await ask({ question: "Hello there", book: "../etc" })).status).toBe(400)
    await local.pg.query("update public.profiles set status = 'suspended' where id = $1", [reader.id])
    expect((await ask({ question: "When must the blue lantern be lit?" })).status).toBe(401)
    await local.pg.query("update public.profiles set status = 'active' where id = $1", [reader.id])
  })
  it("keeps conversations to their owner", async () => {
    const route = await import("@/app/api/books/conversations/[id]/route")
    const request = new Request("http://localhost/api", { headers: { origin: "http://localhost", host: "localhost" } })
    await signIn(reader)
    const id = (await ask({ question: "When must the blue lantern be lit?" })).body.conversationId!
    expect(await (await route.GET(request, at(id))).json()).toMatchObject({ messages: [{ role: "user" }, { role: "assistant", sources: [{ n: 1 }] }] })
    // Not even an administrator can read, continue or delete it.
    for (const user of [other, editor]) {
      await signIn(user)
      expect((await route.GET(request, at(id))).status).toBe(404)
      expect((await route.DELETE(request, at(id))).status).toBe(404)
      expect((await ask({ question: "And then?", conversationId: id })).status).toBe(404)
    }
    await signIn(reader)
    expect((await route.DELETE(request, at(id))).status).toBe(200)
    expect((await route.GET(request, at(id))).status).toBe(404)
  })
  it("never lets a user reach book text, files, limits or the server functions directly", async () => {
    const call = (path: string, token: string | null, init: RequestInit = {}) =>
      fetch(`${local.url}${path}`, { ...init, headers: { apikey: local.env.SUPABASE_PUBLISHABLE_KEY, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) } })
    for (const token of [null, reader.token, editor.token]) {
      for (const table of ["books", "book_pages", "book_chunks", "book_ingestions", "book_chat_usage", "book_answer_cache", "book_ai_usage"]) expect((await call(`/rest/v1/${table}?select=*`, token)).status, table).toBe(403)
      expect((await call("/rest/v1/rpc/book_search", token, { method: "POST", body: JSON.stringify({ p_embedding: "", p_embedding_model: "", p_keywords: "lantern" }) })).status).toBe(403)
      expect((await call("/rest/v1/rpc/book_chat_save", token, { method: "POST", body: JSON.stringify({ p_user: other.id, p_conversation: null, p_book: null, p_question: "q", p_answer: "forged", p_details: {} }) })).status).toBe(403)
      expect((await call("/rest/v1/book_messages", token, { method: "POST", body: JSON.stringify({ role: "assistant", content: "forged" }) })).status).toBe(403)
    }
  })
  it("hides the admin API from everyone without the permission", async () => {
    const books = await import("@/app/api/admin/books/route")
    const one = await import("@/app/api/admin/books/[id]/route")
    for (const user of [null, reader]) {
      await signIn(user)
      expect((await books.GET()).status).toBe(404)
      expect((await books.POST(json({}))).status).toBe(404)
      expect((await one.POST(json({ action: "unpublish" }), at(lantern))).status).toBe(404)
      expect((await one.DELETE(json({}), at(lantern))).status).toBe(404)
    }
    await signIn(editor)
    expect((await (await books.GET()).json()).books[0]).toMatchObject({ slug: "lantern-primer", status: "published", page_count: 10 })
  })
  it("asks administrators for two-step sign-in while the site requires it", async () => {
    const books = await import("@/app/api/admin/books/route")
    await local.pg.exec("update public.research_settings set require_staff_mfa = true")
    await signIn(editor)
    expect((await books.GET()).status).toBe(404)
    await local.pg.exec("update public.research_settings set require_staff_mfa = false")
    expect((await books.GET()).status).toBe(200)
  })
  it("keeps a book that is not cleared to administrators, everywhere", async () => {
    const one = await import("@/app/api/admin/books/[id]/route")
    const search = await import("@/app/api/admin/books/search/route")
    const details = (visibility: string) => json({ action: "details", title: "The Lantern Primer", author: "Test Author", rights: "written for tests", subjects: ["remedies"], visibility })
    await signIn(editor)
    expect((await one.POST(details("staff"), at(lantern))).status).toBe(200)
    expect((await ask({ question: "When must the blue lantern be lit?" })).body.status).toBe("answered")
    const found = await (await search.POST(json({ question: "When must the blue lantern be lit?", subject: "remedies" }))).json()
    expect(found.passages[0]).toMatchObject({ title: "The Lantern Primer", chapter: "CHAPTER I: The Blue Lantern", page: expect.stringMatching(/^p\. /) })
    expect((await (await search.POST(json({ question: "When must the blue lantern be lit?", subject: "vastu" }))).json()).passages).toEqual([])
    await signIn(reader)
    // Also not from the cache an administrator has filled.
    for (const book of [undefined, "lantern-primer"]) expect((await ask({ question: "When must the blue lantern be lit?", book })).body).toMatchObject({ status: "not_available", sources: [] })
    expect((await search.POST(json({ question: "When must the blue lantern be lit?" }))).status).toBe(404)
    const { GET } = await import("@/app/api/books/route")
    expect(await (await GET()).json()).toEqual({ books: [] })
    await signIn(editor)
    await one.POST(details("public"), at(lantern))
    await signIn(reader)
    expect((await ask({ question: "When must the blue lantern be lit?", subject: "remedies" })).body.status).toBe("answered")
    const none = (await ask({ question: "When must the blue lantern be lit?", subject: "gemstones" })).body
    expect(none).toMatchObject({ status: "not_available", sources: [] })
    expect(none.answer).toMatch(/no books on gemstones/)
  })
  it("lists only published books, and no text, to the public", async () => {
    const { GET } = await import("@/app/api/books/route")
    // Without a language model there is no chat, so no book can be asked.
    expect(await (await GET()).json()).toEqual({ books: [] })
    vi.stubEnv("BOOK_LLM_PROVIDER", "ollama")
    expect(await (await GET()).json()).toEqual({ books: [{ slug: "lantern-primer", title: "The Lantern Primer", author: "Test Author", pages: 10, subjects: ["remedies"] }] })
    vi.stubEnv("BOOK_LLM_PROVIDER", "")
  })
})

describe("limits", () => {
  it.each([
    ["BOOK_CHAT_PER_MINUTE", /quickly/],
    ["BOOK_CHAT_PER_DAY", /today's question limit/],
    ["BOOK_CHAT_SITE_PER_DAY", /daily limit for everyone/],
  ])("stops at %s before any AI call", async (name, message) => {
    vi.stubEnv(name, "2")
    await signIn(reader)
    for (let i = 0; i < 2; i++) expect((await ask({ question: `Blue lantern question ${i}` })).status).toBe(200)
    const before = (model as ReturnType<typeof fakeModel>).calls.answers.length
    const stopped = await ask({ question: "Blue lantern question 3" })
    expect(stopped.status).toBe(429)
    expect(stopped.body.error).toMatch(message)
    expect(Number(stopped.retryAfter)).toBeGreaterThan(0)
    expect((model as ReturnType<typeof fakeModel>).calls.answers).toHaveLength(before)
    // Personal limits do not affect others; the site limit does.
    await signIn(other)
    expect((await ask({ question: "Blue lantern question" })).status).toBe(name === "BOOK_CHAT_SITE_PER_DAY" ? 429 : 200)
  })
  it("lets exactly the allowed number through when asked all at once", async () => {
    vi.stubEnv("BOOK_CHAT_PER_MINUTE", "3")
    await signIn(reader)
    const all = await Promise.all(Array.from({ length: 8 }, (_, i) => ask({ question: `Blue lantern question ${i}` })))
    expect(all.filter((r) => r.status === 200)).toHaveLength(3)
  })
})

describe("AI usage", () => {
  it("logs tokens and time of each call, and no text", async () => {
    await local.pg.exec("delete from public.book_ai_usage")
    await signIn(reader)
    await ask({ question: "Is the blue lantern ever lit in the usage test?" })
    const { rows } = await local.pg.query<Record<string, unknown>>("select * from public.book_ai_usage")
    expect(rows).toEqual([expect.objectContaining({ provider: "ollama", model: "bge-m3", purpose: "embed", input_tokens: 10, outcome: "ok" })])
    expect(JSON.stringify(rows)).not.toContain("lantern")
  })
  it("stops calling a model when its token budget is used up, and still finds books by keywords", async () => {
    vi.stubEnv("BOOK_AI_TOKEN_BUDGET", "5")
    const before = ollama.seen.texts
    await signIn(reader)
    expect((await ask({ question: "Is the blue lantern lit in the budget test?" })).body.status).toBe("answered")
    expect(ollama.seen.texts).toBe(before)
    vi.stubEnv("BOOK_AI_TOKEN_BUDGET", "0")
  })
  it("never compares vectors made by different models", async () => {
    vi.stubEnv("BOOK_EMBED_MODEL", "another-model")
    const { createBookStore } = await import("../store")
    const { fakeEmbedding } = await import("@/test/support/book-fakes")
    const search = (model: string) => createBookStore(model).search({ embedding: JSON.stringify(fakeEmbedding("blue lantern")), keywords: "lantern", bookId: null, limit: 5 })
    expect((await search("ollama/bge-m3"))[0].similarity).toBeGreaterThan(0)
    expect((await search("ollama/another-model")).map((h) => h.similarity)).toEqual(expect.arrayContaining([0]))
    vi.stubEnv("BOOK_EMBED_MODEL", "")
  })
})

describe("Cloudflare's free allowance", () => {
  const settings = () => {
    for (const [name, value] of Object.entries({ BOOK_EMBED_PROVIDER: "cloudflare", BOOK_RERANK_PROVIDER: "cloudflare", CLOUDFLARE_ACCOUNT_ID: "0".repeat(32), CLOUDFLARE_AI_TOKEN: "test-token-that-is-long" })) vi.stubEnv(name, value)
  }
  const reset = () => {
    for (const name of ["BOOK_RERANK_PROVIDER", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_AI_TOKEN"]) vi.stubEnv(name, "")
    vi.stubEnv("BOOK_EMBED_PROVIDER", "ollama")
  }
  /** Answers for Cloudflare, everything else goes to the local servers. */
  const cloudflare = (answer: (url: string, body: { input?: string[]; contexts?: unknown[] }) => Response) => {
    const real = globalThis.fetch
    const calls: string[] = []
    vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
      if (!String(url).startsWith("https://api.cloudflare.com/")) return real(url, init)
      calls.push(String(url))
      return answer(String(url), JSON.parse(String(init?.body)))
    })
    return { calls, restore: () => vi.stubGlobal("fetch", real) }
  }

  it("is never exceeded: the app stops by itself, before a call that could cost money", async () => {
    settings()
    const { calls, restore } = cloudflare(() => Response.json({}))
    const { selectEmbedder } = await import("../providers")
    await local.pg.query("insert into public.book_ai_usage (provider, model, purpose, input_tokens, output_tokens, duration_ms, outcome) values ('cloudflare', '@cf/baai/bge-m3', 'embed', 9000000, 0, 1, 'ok')")
    await expect(selectEmbedder()!.embed(["a"], AbortSignal.timeout(5000))).rejects.toMatchObject({ kind: "quota" })
    expect(calls).toEqual([])
    // Yesterday's use does not count.
    await local.pg.query("update public.book_ai_usage set created_at = now() - interval '25 hours' where provider = 'cloudflare'")
    await expect(selectEmbedder()!.embed(["a"], AbortSignal.timeout(5000))).rejects.not.toMatchObject({ kind: "quota" })
    expect(calls.length).toBeGreaterThan(0)
    await local.pg.query("delete from public.book_ai_usage where provider = 'cloudflare'")
    restore()
    reset()
  })
  it("puts a book aside until the next day when it runs out, and then goes on where it stopped", async () => {
    const { nextRun, runNextJob } = await import("../ingest/worker")
    const { queueIngestion, removeBook, startUpload } = await import("../library")
    const { fakeEmbedding } = await import("@/test/support/book-fakes")
    settings()
    const file = textPdf(LANTERN_BOOK)
    const job = await startUpload({ slug: "patient", title: "Patient", author: "T", rights: "written for tests", fileKind: "pdf", fileSize: file.length }, null)
    local.files.set(`book-files/${job.storagePath}`, file)
    await queueIngestion(job.bookId, job.ingestionId)
    let empty = true
    const { restore } = cloudflare((_, body) => (empty ? Response.json({ errors: [{ code: 3036, message: "used up your daily free allocation" }] }, { status: 429 }) : Response.json({ data: body.input!.map((t, index) => ({ index, embedding: fakeEmbedding(t) })) })))
    expect(await runNextJob()).toMatchObject({ ok: false })
    const state = async () => (await local.pg.query<{ status: string; attempts: number; pages_done: number }>("select status, attempts, pages_done from public.book_ingestions where id = $1", [job.ingestionId])).rows[0]
    expect(await state()).toEqual({ status: "queued", attempts: 0, pages_done: 10 })
    expect((await nextRun())!.getTime()).toBeGreaterThan(Date.now())
    expect(await runNextJob()).toBeNull()
    empty = false
    await local.pg.query("update public.book_ingestions set run_after = now() - interval '1 second' where id = $1", [job.ingestionId])
    expect(await runNextJob()).toMatchObject({ ok: true })
    expect(await state()).toMatchObject({ status: "done" })
    await removeBook(job.bookId)
    restore()
    reset()
  })
  it("asks the reranker, and keeps the search order when it fails", async () => {
    const { searchBooks } = await import("../knowledge")
    const { fakeEmbedding } = await import("@/test/support/book-fakes")
    settings()
    let broken = false
    let asked = 0
    const { restore } = cloudflare((url, body) =>
      url.includes("reranker") ? (asked++, broken ? Response.json({ errors: [{ code: 5007, message: "No such model" }] }, { status: 400 }) : Response.json({ result: { response: body.contexts!.map((_, id) => ({ id, score: id })) } })) : Response.json({ data: body.input!.map((t, index) => ({ index, embedding: fakeEmbedding(t) })) }),
    )
    const ask = async () => (await searchBooks({ question: "blue lantern copper bell", limit: 24 })).map((p) => p.text)
    const mixed = await ask()
    expect(asked).toBe(1)
    broken = true
    const plain = await ask()
    expect(plain.length).toBeGreaterThan(1)
    // How the two orders are mixed is tested in ranking.test.ts.
    expect(mixed.toSorted()).toEqual(plain.toSorted())
    restore()
    reset()
  })
})

describe("background jobs", () => {
  const add = async (slug: string, file: Uint8Array, fileKind: "pdf" | "docx" = "pdf") => {
    const { queueIngestion, startUpload } = await import("../library")
    const job = await startUpload({ slug, title: slug, author: "T", rights: "written for tests", fileKind, fileSize: file.length }, null)
    local.files.set(`book-files/${job.storagePath}`, Buffer.from(file))
    expect(await queueIngestion(job.bookId, job.ingestionId)).toBe(true)
    return job
  }
  const clean = async (bookId: string) => void (await (await import("../library")).removeBook(bookId))

  it("reads a scanned open book by OCR, with the right printed pages", async () => {
    const { runNextJob } = await import("../ingest/worker")
    const { bookId, ingestionId } = await add("scan", scannedPdf(LANTERN_BOOK.slice(1, 9), true))
    const result = await runNextJob()
    expect(result, result?.message).toMatchObject({ ok: true })
    const { rows } = await local.pg.query<{ method: string }>("select method from public.book_pages where ingestion_id = $1", [ingestionId])
    expect(rows.map((r) => r.method)).toEqual(["ocr", "ocr", "ocr", "ocr"])
    const found = await local.pg.query<{ label_start: string; label_end: string; page_start: number }>("select label_start, label_end, page_start from public.book_chunks where ingestion_id = $1 and content like '%copper bell is rung seven times%'", [ingestionId])
    expect(found.rows.length).toBeGreaterThan(0)
    for (const row of found.rows) {
      expect(Number(row.label_start)).toBeLessThanOrEqual(7)
      expect(Number(row.label_end)).toBeGreaterThanOrEqual(7)
    }
    await clean(bookId)
  }, 120_000)

  it("continues after a worker dies, without reading finished pages again", async () => {
    const { runNextJob } = await import("../ingest/worker")
    const { bookId, ingestionId } = await add("resumed", textPdf(LANTERN_BOOK))
    await local.pg.query("update public.book_ingestions set status = 'running', worker = 'dead', attempts = 1, locked_until = now() + interval '5 minutes' where id = $1", [ingestionId])
    await local.pg.query("insert into public.book_pages (ingestion_id, page_no, text, method) values ($1, 3, 'This page was saved by the first worker before it stopped working.', 'text')", [ingestionId])
    // Still leased: nobody else may take it.
    expect(await runNextJob()).toBeNull()
    await local.pg.query("update public.book_ingestions set locked_until = now() - interval '1 second' where id = $1", [ingestionId])
    expect(await runNextJob()).toMatchObject({ ok: true })
    const { rows } = await local.pg.query("select 1 from public.book_chunks where ingestion_id = $1 and content like '%saved by the first worker%'", [ingestionId])
    expect(rows.length).toBeGreaterThan(0)
    await clean(bookId)
  })

  it("does not pay twice for passages an earlier attempt has embedded", async () => {
    const { runNextJob } = await import("../ingest/worker")
    const { bookId, ingestionId } = await add("half-done", textPdf(LANTERN_BOOK))
    const start = ollama.seen.texts
    expect(await runNextJob()).toMatchObject({ ok: true })
    const all = ollama.seen.texts - start
    await local.pg.query("delete from public.book_chunks where ingestion_id = $1 and ordinal > 0", [ingestionId])
    await local.pg.query("update public.book_ingestions set status = 'queued' where id = $1", [ingestionId])
    expect(await runNextJob()).toMatchObject({ ok: true })
    expect(ollama.seen.texts - start).toBe(all + all - 1)
    await clean(bookId)
  })

  it("indexes by words only when embeddings are switched off, and fails when they are half set up", async () => {
    const { runNextJob } = await import("../ingest/worker")
    vi.stubEnv("BOOK_EMBED_PROVIDER", "qwen")
    const half = await add("half-set-up", textPdf(LANTERN_BOOK))
    expect(await runNextJob()).toMatchObject({ ok: false })
    await clean(half.bookId)
    vi.stubEnv("BOOK_EMBED_PROVIDER", "none")
    const { bookId, ingestionId } = await add("words-only", textPdf(LANTERN_BOOK))
    expect(await runNextJob()).toMatchObject({ ok: true })
    const { rows } = await local.pg.query("select count(*)::int as passages, count(embedding)::int as vectors from public.book_chunks where ingestion_id = $1", [ingestionId])
    expect(rows).toEqual([{ passages: expect.any(Number), vectors: 0 }])
    vi.stubEnv("BOOK_EMBED_PROVIDER", "ollama")
    await clean(bookId)
  })

  it("gives each job to one worker only", async () => {
    const { runNextJob } = await import("../ingest/worker")
    const { bookId } = await add("once", textPdf(LANTERN_BOOK))
    const results = await Promise.all([runNextJob(), runNextJob(), runNextJob()])
    expect(results.filter(Boolean)).toHaveLength(1)
    await clean(bookId)
  })

  it("fails a broken file at once, keeps the book's current text, and can be queued again", async () => {
    const { runNextJob } = await import("../ingest/worker")
    const { ingestionId, bookId } = await add("lantern-primer", Buffer.from("%PDF-1.7 not really"))
    expect(await runNextJob()).toMatchObject({ ok: false })
    const { rows } = await local.pg.query<{ status: string; error: string }>("select status, error from public.book_ingestions where id = $1", [ingestionId])
    expect(rows[0].status).toBe("failed")
    expect(rows[0].error).toMatch(/cannot be opened/)
    await signIn(reader)
    expect((await ask({ question: "When must the blue lantern be lit?" })).body.status).toBe("answered")
    expect(await (await import("../library")).queueIngestion(bookId, ingestionId)).toBe(true)
    expect(await runNextJob()).toMatchObject({ ok: false })
  })
})

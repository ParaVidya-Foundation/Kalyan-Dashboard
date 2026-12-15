/**
 * Manage the book library from a terminal: `pnpm books <command>`. Reads .env.local.
 *
 *   add <file> --slug s --title t --author a --rights r   upload a file and queue it
 *   work                                                  process the queue, then exit
 *   list                                                  books and their jobs
 *   publish <slug> | unpublish <slug> | remove <slug>
 *   search <question> [--book slug]                       show what retrieval finds (no language model)
 *   ask <question> [--book slug]                          answer one question
 *   eval <questions.json> [--answers]                     measure search, and answers if asked
 *   check                                                 settings in use, and one call to each model
 *   usage                                                 tokens used per model
 */
import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { parseArgs } from "node:util"
import { toKeywords } from "@/lib/books/text"
import { bookUploadSchema } from "@/lib/books/types"
import { createSupabaseAdminClient } from "@/lib/server/admin"
import { askBooks, KEYWORD_LEVELS, type ChatDeps } from "@/lib/server/books/chat"
import { BOOK_BUCKET, bookConfig } from "@/lib/server/books/config"
import { questionEmbedder } from "@/lib/server/books/embed"
import { runNextJob } from "@/lib/server/books/ingest/worker"
import { listLibrary, queueIngestion, removeBook, setBookStatus, startUpload } from "@/lib/server/books/library"
import { createBookModel } from "@/lib/server/books/llm"
import { embedderId, selectEmbedder } from "@/lib/server/books/providers"
import { createBookStore } from "@/lib/server/books/store"

// Variables that are already set win over the file.
if (existsSync(".env.local")) process.loadEnvFile(".env.local")

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { slug: { type: "string" }, title: { type: "string" }, author: { type: "string" }, rights: { type: "string" }, answers: { type: "boolean" }, book: { type: "string" } },
})
const [command, target] = positionals

async function find(slug: string | undefined) {
  const book = (await listLibrary()).find((b) => b.slug === slug)
  if (!book) throw new Error(`There is no book "${slug ?? ""}". Run: pnpm books list`)
  return book
}

async function main() {
  switch (command) {
    case "add": {
      if (!target) throw new Error("Name a file: pnpm books add book.pdf --slug ... --title ... --author ... --rights ...")
      const file = await readFile(target)
      const { slug, title, author, rights } = values
      const parsed = bookUploadSchema.safeParse({ slug, title, author, rights, fileKind: path.extname(target).slice(1).toLowerCase(), fileSize: file.length })
      if (!parsed.success) throw new Error(parsed.error.issues.map((i) => `--${i.path.join(".")}: ${i.message}`).join("\n"))
      const { bookId, ingestionId, storagePath, contentType } = await startUpload(parsed.data, null)
      const uploaded = await createSupabaseAdminClient().storage.from(BOOK_BUCKET).upload(storagePath, file, { contentType })
      if (uploaded.error) throw uploaded.error
      if (!(await queueIngestion(bookId, ingestionId))) throw new Error("The file was uploaded but could not be queued.")
      console.info(`Queued "${title}". Process it with: pnpm books work`)
      return
    }
    case "work": {
      let failed = 0
      for (let result = await runNextJob(console.info); result; result = await runNextJob(console.info)) {
        console.info(`${result.title}: ${result.ok ? "done" : "FAILED"} (${result.message})`)
        if (!result.ok) failed++
      }
      console.info("The queue is empty.")
      if (failed) process.exitCode = 1
      return
    }
    case "list":
      for (const b of await listLibrary()) {
        console.info(`${b.slug}  [${b.status}]  ${b.title}, ${b.author}  ${b.page_count} pages, ${b.chunk_count} passages`)
        for (const j of b.ingestions) console.info(`    ${j.created_at}  ${j.status}  ${j.pages_done}/${j.pages_total ?? "?"} pages${j.error ? `  ${j.error}` : ""}`)
      }
      return
    case "publish":
    case "unpublish": {
      const book = await find(target)
      if (!(await setBookStatus(book.id, command === "publish" ? "published" : "archived"))) throw new Error("This book has no processed text yet. Run: pnpm books work")
      console.info(`${book.title}: ${command}ed`)
      return
    }
    case "remove": {
      const book = await find(target)
      await removeBook(book.id)
      console.info(`${book.title}: removed`)
      return
    }
    case "search": {
      const question = target ?? ""
      const bookId = values.book ? (await find(values.book)).id : null
      const { store, embed } = chatDeps()
      for (const h of await store.search({ embedding: await embed(question), keywords: toKeywords(question), bookId, limit: 10 })) {
        console.info(`${h.similarity.toFixed(3)} / ${h.keywordRank.toFixed(3)}  ${h.title}, ${h.chapter ?? "no chapter"}, page ${h.labelStart ?? h.pageStart ?? "unknown"}\n    ${h.content.slice(0, 160).replace(/\s+/g, " ")}`)
      }
      return
    }
    case "ask":
      console.info(JSON.stringify(await askBooks({ userId: "", question: target ?? "", book: values.book ?? null, conversationId: null }, dryRun()), null, 2))
      return
    case "eval":
      return evaluate(JSON.parse(await readFile(target ?? "", "utf8")) as Question[])
    case "check": {
      const { llm, embed, tokenBudget, limits } = bookConfig()
      console.info(`Database: ${new URL(process.env.SUPABASE_URL ?? "http://not-set").host}\nLanguage model: ${llm.provider}/${llm.model}\nEmbeddings: ${embed.provider}/${embed.model}\nToken budget per model: ${tokenBudget || "none"}\nLimits: ${JSON.stringify(limits)}`)
      const embedder = selectEmbedder()
      console.info(embedder ? `Embedding call: ok, ${(await embedder.embed(["lagna"], AbortSignal.timeout(120_000))).vectors[0].length} numbers` : "Embedding call: not set up")
      const model = createBookModel()
      console.info(model ? `Language model call: ok, ${JSON.stringify((await model.plan("लग्न क्या है?", [], null)).plan)}` : "Language model call: not set up")
      return
    }
    case "usage": {
      const { data, error } = await createSupabaseAdminClient().from("book_ai_usage").select("provider, model, purpose, input_tokens, output_tokens, outcome").order("id", { ascending: false }).limit(1000)
      if (error) throw new Error(error.message)
      const totals = new Map<string, { calls: number; failed: number; input: number; output: number }>()
      for (const u of data) {
        const t = totals.get(`${u.provider}/${u.model}`) ?? { calls: 0, failed: 0, input: 0, output: 0 }
        totals.set(`${u.provider}/${u.model}`, { calls: t.calls + 1, failed: t.failed + (u.outcome === "ok" ? 0 : 1), input: t.input + u.input_tokens, output: t.output + u.output_tokens })
      }
      console.table(Object.fromEntries(totals))
      return
    }
    default:
      throw new Error("Commands: add, work, list, publish, unpublish, remove, search, ask, eval, check, usage")
  }
}

/** The same parts the chat API uses. */
function chatDeps() {
  const embedder = selectEmbedder()
  return { store: createBookStore(embedder && embedderId(embedder)), embed: questionEmbedder(embedder), levels: embedder?.levels ?? KEYWORD_LEVELS }
}

/** The real pipeline without user limits, cache or saved conversations. */
function dryRun(): ChatDeps {
  const model = createBookModel()
  if (!model) throw new Error("No language model is set up. See .env.example.")
  const { store, ...rest } = chatDeps()
  return { ...rest, model, store: { ...store, take: async () => null, cached: async () => null, remember: async () => {}, save: async () => "" } }
}

/** `pages`: file pages that hold the answer. Left out: the books cannot answer this. */
type Question = { question: string; book?: string; pages?: number[]; mustSay?: string }

/** How often search finds the right page, how scores separate, and whether answers are right. */
async function evaluate(questions: Question[]) {
  const { store, embed } = chatDeps()
  const library = await listLibrary()
  const scores = { answerable: [] as number[], unanswerable: [] as number[] }
  let [first, top10, answerable, right, checked] = [0, 0, 0, 0, 0]
  for (const q of questions) {
    const bookId = q.book ? (library.find((b) => b.slug === q.book)?.id ?? null) : null
    const hits = await store.search({ embedding: await embed(q.question), keywords: toKeywords(q.question), bookId, limit: 10 })
    const best = Math.max(0, ...hits.map((h) => h.similarity))
    scores[q.pages ? "answerable" : "unanswerable"].push(best)
    const place = q.pages ? hits.findIndex((h) => q.pages!.some((p) => (h.pageStart ?? 0) <= p && p <= (h.pageEnd ?? 0))) + 1 : 0
    if (q.pages) {
      answerable++
      if (place === 1) first++
      if (place) top10++
    }
    let verdict = q.pages ? (place ? `found at ${place}` : "NOT FOUND") : "no answer expected"
    if (values.answers) {
      checked++
      const a = await askBooks({ userId: "", question: q.question, book: q.book ?? null, conversationId: null }, dryRun())
      const ok = q.pages ? a.status === "answered" && (!q.mustSay || a.answer.toLowerCase().includes(q.mustSay.toLowerCase())) : a.status === "not_in_books"
      if (ok) right++
      verdict += ` | ${ok ? "ok" : "WRONG"}: ${a.status} ${a.sources.map((s) => s.page).join(", ")} | ${a.answer.slice(0, 160).replace(/\s+/g, " ")}`
    }
    console.info(`${best.toFixed(3)}  ${q.question}  ->  ${verdict}`)
  }
  const range = (list: number[]) => (list.length ? `${Math.min(...list).toFixed(3)} to ${Math.max(...list).toFixed(3)}` : "none")
  console.info(`\nRight page first: ${first}/${answerable}. In the 10 passages the model sees: ${top10}/${answerable}.`)
  console.info(`Best similarity: answerable ${range(scores.answerable)}, unanswerable ${range(scores.unanswerable)}.`)
  if (checked) console.info(`Answers right (including refusals): ${right}/${checked}.`)
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  },
)

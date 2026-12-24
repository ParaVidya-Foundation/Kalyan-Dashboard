/**
 * Manage the book library from a terminal: `pnpm books <command>`. Reads .env.local.
 *
 *   add <file> --slug s --title t --author a --rights r   upload a file and queue it
 *   sync [--dry-run] [--retry] [--prune] [--work]          queue new and changed files of library/; --work processes them too
 *   work [--watch]                                        process the queue, then exit (--watch: sync and process until stopped)
 *   reprocess <slug|all> [--reread]                       rebuild the search index, or read the file again as well
 *   list                                                  books and their jobs
 *   publish <slug> | unpublish <slug> | remove <slug>
 *   search <question> [--book slug]                       show what retrieval finds (no language model)
 *   ask <question> [--book slug]                          answer one question
 *   eval <questions.json> [--answers] [--book slug]              measure search, and answers if asked
 *   check                                                 settings in use, and one call to each model
 *   stats                                                 sizes, jobs and today's use
 *   usage                                                 tokens used per model
 */
import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import { parseArgs } from "node:util"
import { toKeywords } from "@/lib/books/text"
import { bookUploadSchema } from "@/lib/books/types"
import { createSupabaseAdminClient } from "@/lib/server/admin"
import { askBooks, CANDIDATES, type ChatDeps } from "@/lib/server/books/chat"
import { BOOK_BUCKET, bookConfig } from "@/lib/server/books/config"
import { syncLibrary } from "@/lib/server/books/ingest/sync"
import { nextRun, runNextJob } from "@/lib/server/books/ingest/worker"
import { libraryDeps } from "@/lib/server/books/knowledge"
import { libraryStats, listLibrary, queueIngestion, removeBook, reprocessBook, setBookStatus, startUpload } from "@/lib/server/books/library"
import { createBookModel } from "@/lib/server/books/llm"
import { selectEmbedder, selectReranker } from "@/lib/server/books/providers"

// Variables that are already set win over the file.
if (existsSync(".env.local")) process.loadEnvFile(".env.local")

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { slug: { type: "string" }, title: { type: "string" }, author: { type: "string" }, rights: { type: "string" }, answers: { type: "boolean" }, "dry-run": { type: "boolean" }, retry: { type: "boolean" }, prune: { type: "boolean" }, work: { type: "boolean" }, watch: { type: "boolean" }, reread: { type: "boolean" }, book: { type: "string" } },
})
const [command, target] = positionals

async function find(slug: string | undefined) {
  const book = (await listLibrary()).find((b) => b.slug === slug)
  if (!book) throw new Error(`There is no book "${slug ?? ""}". Run: pnpm books list`)
  return book
}

/** Say what happened to every file. True when nothing needs attention. */
async function sync(): Promise<boolean> {
  const lines = await syncLibrary({ dryRun: values["dry-run"], retry: values.retry, prune: values.prune })
  for (const { file, outcome, note } of lines) console.info(`${outcome.padEnd(11)} ${file}${note ? `  (${note})` : ""}`)
  const totals = Object.entries(Object.groupBy(lines, (l) => l.outcome)).map(([outcome, list]) => `${list!.length} ${outcome}`)
  console.info(`${values["dry-run"] ? "Would be: " : ""}${totals.join(", ") || "The folder is empty."}`)
  return !lines.some((l) => l.outcome === "failed")
}

/** Process everything that may run now. Returns how many jobs failed. */
async function work(): Promise<number> {
  let failed = 0
  for (let result = await runNextJob(console.info); result; result = await runNextJob(console.info)) {
    console.info(`${result.title}: ${result.ok ? "done" : "FAILED"} (${result.message})`)
    if (!result.ok) failed++
  }
  const next = await nextRun()
  console.info(next ? `Some books wait until ${next.toISOString()}. Run "work" again then; finished pages and passages are kept.` : "The queue is empty.")
  return failed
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
      if (values.watch) {
        for (;;) {
          await sync().catch((error) => console.error(error instanceof Error ? error.message : error))
          await work()
          await wait(5 * 60_000)
        }
      }
      if (await work()) process.exitCode = 1
      return
    }
    case "sync": {
      const ok = await sync()
      if ((values.work && !values["dry-run"] && (await work())) || !ok) process.exitCode = 1
      return
    }
    case "reprocess": {
      const books = target === "all" ? await listLibrary() : [await find(target)]
      for (const b of books) console.info(`${b.title}: ${(await reprocessBook(b.id, values.reread ?? false, null)) ? "queued" : "skipped (already waiting, or nothing to work from)"}`)
      return
    }
    case "stats":
      console.info(JSON.stringify(await libraryStats(), null, 2))
      return
    case "list":
      for (const b of await listLibrary()) {
        console.info(`${b.slug}  [${b.status}, ${b.visibility === "public" ? "public" : "administrators only"}]  ${b.title}, ${b.author}  ${b.page_count} pages, ${b.chunk_count} passages`)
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
      for (const h of await find10(question, bookId)) {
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
      const { llm, embed, rerank, tokenBudget, limits } = bookConfig()
      console.info(`Database: ${new URL(process.env.SUPABASE_URL ?? "http://not-set").host}\nLanguage model: ${llm.provider}/${llm.model}\nEmbeddings: ${embed.provider}/${embed.model}\nReranker: ${rerank.provider}/${rerank.model}\nToken budget per model: ${tokenBudget || "none"}\nLimits: ${JSON.stringify(limits)}`)
      const embedder = selectEmbedder()
      console.info(embedder ? `Embedding call: ok, ${(await embedder.embed(["lagna"], AbortSignal.timeout(120_000))).vectors[0].length} numbers` : "Embedding call: not set up")
      const reranker = selectReranker()
      const ranked = await reranker?.rank("What does Saturn show?", ["Recipes for bread.", "Saturn shows longevity and sorrow."], AbortSignal.timeout(30_000))
      console.info(ranked ? `Reranker call: ${ranked.order[0] === 1 ? "ok" : "WRONG ORDER"}` : "Reranker call: not set up")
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
      throw new Error("Commands: add, sync, work, reprocess, list, publish, unpublish, remove, search, ask, eval, check, stats, usage")
  }
}

/** The ten passages the answer model would see for this question. The terminal may use every book. */
async function find10(question: string, bookId: string | null) {
  const { store, embed, rerank } = libraryDeps(true)
  const hits = await store.search({ embedding: await embed(question), keywords: toKeywords(question), bookId, limit: rerank ? CANDIDATES : 10 })
  return (rerank ? await rerank(question, hits) : hits).slice(0, 10)
}

/** The real pipeline without user limits, cache or saved conversations. */
function dryRun(): ChatDeps {
  const model = createBookModel()
  if (!model) throw new Error("No language model is set up. See .env.example.")
  const { store, ...rest } = libraryDeps(true)
  return { ...rest, model, store: { ...store, take: async () => null, cached: async () => null, remember: async () => {}, save: async () => "" } }
}

/** `pages`: file pages that hold the answer. Left out: the books cannot answer this. */
type Question = { question: string; book?: string; pages?: number[]; mustSay?: string }

/** How often search finds the right page, how scores separate, and whether answers are right. */
async function evaluate(questions: Question[]) {
  const library = await listLibrary()
  const scores = { answerable: [] as number[], unanswerable: [] as number[] }
  let [first, top10, answerable, right, checked] = [0, 0, 0, 0, 0]
  for (const q of questions) {
    const book = q.book ?? values.book ?? null
    const bookId = book ? (library.find((b) => b.slug === book)?.id ?? null) : null
    const hits = await find10(q.question, bookId)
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
      const a = await askBooks({ userId: "", question: q.question, book, conversationId: null }, dryRun())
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

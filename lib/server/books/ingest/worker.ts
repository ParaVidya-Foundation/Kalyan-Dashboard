import "server-only"
import { createHash, randomUUID } from "node:crypto"
import { hostname } from "node:os"
import { chunkPages, cleanPages, looksReadable, searchableText, searchForm, type Chunk } from "@/lib/books/text"
import { createSupabaseAdminClient } from "../../admin"
import type { BookIngestionRow, Json } from "../../database.types"
import { BOOK_BUCKET, bookConfig } from "../config"
import { embedPassages } from "../embed"
import { embedderId, ProviderError, selectEmbedder } from "../providers"
import { BookStoreError } from "../store"
import { openBook, UnreadableBookError } from "./document"
import { OCR_WORKERS, startOcr, type Ocr } from "./ocr"

/**
 * The background worker. It takes one job at a time from the queue, and any number of workers can
 * run at once. Pages are saved as they are read, so a job that stops half way continues where it
 * was, and the book's current text stays live until the new text is complete.
 */

const LEASE_SECONDS = 300
const SAVE_BATCH = 20

export type JobResult = { ingestionId: string; title: string; ok: boolean; message: string }
type Log = (message: string) => void

/** Process the next job, or return null when the queue is empty. */
export async function runNextJob(log: Log = () => {}): Promise<JobResult | null> {
  const db = createSupabaseAdminClient()
  const worker = `${hostname().slice(0, 40)}-${randomUUID().slice(0, 8)}`
  const claimed = await db.rpc("book_ingestion_claim", { p_worker: worker, p_lease_seconds: LEASE_SECONDS })
  if (claimed.error) throw new BookStoreError("claim", claimed.error)
  const job = claimed.data[0]
  if (!job) return null
  const { data: book } = await db.from("books").select("title").eq("id", job.book_id).single()
  const title = book?.title ?? "Unknown book"
  log(`${title}: started (attempt ${job.attempts})`)

  // Renew the lease while working. If another worker has taken over, stop.
  const lost = new AbortController()
  const renew = setInterval(async () => {
    const until = new Date(Date.now() + LEASE_SECONDS * 1000).toISOString()
    const { data, error } = await db.from("book_ingestions").update({ locked_until: until }).eq("id", job.id).eq("worker", worker).eq("status", "running").select("id")
    if (!error && !data.length) lost.abort(new Error("Another worker took over this job."))
  }, (LEASE_SECONDS * 1000) / 4)

  try {
    const message = await processJob(job, title, lost.signal, log)
    return { ingestionId: job.id, title, ok: true, message }
  } catch (error) {
    const message = (error instanceof Error ? error.message : "Unknown error").slice(0, 900)
    if (!lost.signal.aborted) {
      const final = error instanceof UnreadableBookError || (error instanceof ProviderError && !error.retryable)
      const retry = !final && job.attempts < 3
      await db.from("book_ingestions").update({ status: retry ? "queued" : "failed", locked_until: null, error: message }).eq("id", job.id).eq("worker", worker)
    }
    return { ingestionId: job.id, title, ok: false, message }
  } finally {
    clearInterval(renew)
  }
}

async function processJob(job: BookIngestionRow, title: string, signal: AbortSignal, log: Log): Promise<string> {
  const db = createSupabaseAdminClient()
  const started = Date.now()
  const embedder = selectEmbedder()
  const { provider } = bookConfig().embed
  if (!embedder && provider !== "none") throw new ProviderError("setup", `BOOK_EMBED_PROVIDER is ${provider}, but its key or address is missing.`)
  // With BOOK_EMBED_PROVIDER=none the book is found by its words only.
  const embeddingModel = embedder ? embedderId(embedder) : "none"
  const file = await db.storage.from(BOOK_BUCKET).download(job.storage_path)
  if (file.error) throw new BookStoreError("download", { message: file.error.message })
  const bytes = new Uint8Array(await file.data.arrayBuffer())
  const sha256 = createHash("sha256").update(bytes).digest("hex")

  const document = await openBook(bytes, job.file_kind)
  let ocr: Promise<Ocr> | undefined
  const getOcr = () => (ocr ??= startOcr())
  try {
    const saved = new Set((await readPages(job.id)).map((p) => p.page_no))
    await db.from("book_ingestions").update({ file_sha256: sha256, pages_total: document.pageCount, pages_done: saved.size }).eq("id", job.id)
    const todo = Array.from({ length: document.pageCount }, (_, i) => i + 1).filter((n) => !saved.has(n))
    log(`${title}: ${document.pageCount} pages, ${todo.length} to read`)

    const readPage = async (n: number) => {
      const page = await document.page(n)
      const row = { ingestion_id: job.id, page_no: n, text: withoutNul(page.text), method: "text" as "text" | "ocr", confidence: null as number | null, heading: page.heading }
      // A page with little or scrambled text is a scan (or blank, which OCR shows too).
      if (page.images && !looksReadable(page.text)) {
        const engine = await getOcr()
        const leaves = await Promise.all((await page.images()).map((image) => engine.read(image)))
        // A form feed separates the two pages of an open book.
        const result = { text: leaves.map((l) => l.text).join("\f"), confidence: leaves.reduce((n, l) => n + l.confidence, 0) / leaves.length }
        if (looksReadable(result.text) || result.text.trim().length > row.text.trim().length) Object.assign(row, { text: withoutNul(result.text), method: "ocr", confidence: result.confidence })
      }
      const { error } = await db.from("book_pages").insert(row)
      if (error && error.code !== "23505") throw new BookStoreError("save page", error)
      saved.add(n)
      if (saved.size % 25 === 0 || saved.size === document.pageCount) {
        await db.from("book_ingestions").update({ pages_done: saved.size }).eq("id", job.id)
        log(`${title}: read ${saved.size} of ${document.pageCount} pages`)
      }
    }
    await Promise.all(
      Array.from({ length: OCR_WORKERS + 1 }, async () => {
        for (let n = todo.shift(); n !== undefined; n = todo.shift()) {
          signal.throwIfAborted()
          await readPage(n)
        }
      }),
    )
  } finally {
    await document.close()
    if (ocr) await ocr.then((o) => o.close(), () => {})
  }

  const rows = await readPages(job.id)
  const chunks = chunkPages(cleanPages(rows.map((p) => ({ no: p.page_no, text: p.text, heading: p.heading }))))
  if (!chunks.length) throw new UnreadableBookError("No readable text was found in this file.")
  // Page positions mean nothing in files without pages.
  if (!document.paged) for (const c of chunks) Object.assign(c, { pageStart: null, pageEnd: null, labelStart: null, labelEnd: null, pages: [] })

  // Embedding may cost quota, so passages from an earlier attempt with the same model are kept.
  if (job.embedding_model !== embeddingModel) {
    const cleared = await db.from("book_chunks").delete().eq("ingestion_id", job.id)
    const labelled = await db.from("book_ingestions").update({ embedding_model: embeddingModel }).eq("id", job.id)
    if (cleared.error || labelled.error) throw new BookStoreError("prepare", cleared.error ?? labelled.error)
  }
  const indexed = new Set(await readOrdinals(job.id))
  const missing = chunks.filter((c) => !indexed.has(c.ordinal))
  for (let i = 0; i < missing.length; i += SAVE_BATCH) {
    signal.throwIfAborted()
    const batch = missing.slice(i, i + SAVE_BATCH)
    const vectors = embedder ? await embedPassages(embedder, batch.map((c) => searchableText(c, title))) : []
    const { data, error } = await db.rpc("book_chunks_add", { p_ingestion: job.id, p_chunks: batch.map((c, j) => toRow(c, vectors[j] ?? null)) })
    if (error || data !== batch.length) throw new BookStoreError("save passages", error)
    if ((i / SAVE_BATCH) % 5 === 4) log(`${title}: indexed ${indexed.size + i + batch.length} of ${chunks.length} passages`)
  }

  const scanned = rows.filter((p) => p.method === "ocr")
  const stats = {
    pages: rows.length,
    ocrPages: scanned.length,
    ocrConfidence: scanned.length ? Math.round(scanned.reduce((n, p) => n + (p.confidence ?? 0), 0) / scanned.length) : null,
    passages: chunks.length,
    withChapter: chunks.filter((c) => c.chapter).length,
    withPrintedPage: chunks.filter((c) => c.labelStart).length,
    embeddingModel,
    seconds: Math.round((Date.now() - started) / 1000),
  }
  const done = await db.rpc("book_ingestion_activate", { p_ingestion: job.id, p_stats: stats })
  if (done.error) throw new BookStoreError("finish", done.error)
  return Object.entries(stats).map(([k, v]) => `${k} ${v}`).join(", ")
}

/** Passages an earlier attempt has already indexed. */
async function readOrdinals(ingestionId: string): Promise<number[]> {
  const all: number[] = []
  for (;;) {
    const { data, error } = await createSupabaseAdminClient().from("book_chunks").select("ordinal").eq("ingestion_id", ingestionId).order("ordinal").range(all.length, all.length + 499)
    if (error) throw new BookStoreError("read passages", error)
    all.push(...data.map((c) => c.ordinal))
    if (data.length < 500) return all
  }
}

/** Every saved page of a job. The Data API returns at most 1000 rows per request. */
async function readPages(ingestionId: string) {
  const db = createSupabaseAdminClient()
  const read = async (from: number) => {
    const { data, error } = await db.from("book_pages").select("page_no, text, method, confidence, heading").eq("ingestion_id", ingestionId).order("page_no").range(from, from + 499)
    if (error) throw new BookStoreError("read pages", error)
    return data
  }
  const all = await read(0)
  for (let last = all.length; last === 500; ) {
    const more = await read(all.length)
    all.push(...more)
    last = more.length
  }
  return all
}

/** Postgres text cannot hold a NUL character. */
const withoutNul = (text: string) => text.replaceAll("\u0000", "")

const toRow = (c: Chunk, embedding: string | null): Json => ({
  ordinal: c.ordinal, chapter: c.chapter, page_start: c.pageStart, page_end: c.pageEnd, label_start: c.labelStart, label_end: c.labelEnd, pages: c.pages,
  content: c.content, search: searchForm(c.content), search_chapter: searchForm(c.chapter ?? ""), embedding,
})

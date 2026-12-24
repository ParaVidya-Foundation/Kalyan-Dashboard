import "server-only"
import { hostname } from "node:os"
import path from "node:path"
import { createSupabaseAdminClient } from "../../admin"
import type { Database, BookFileKind, BookIngestionStatus, BookOcrLanguage, BookStatus, Json } from "../../database.types"
import { removeBook } from "../library"
import { BookStoreError } from "../store"
import { libraryDir, readSettings, scanLibrary, toStoragePath, type FileSettings, type FoundFile } from "./files"

/**
 * Keeps the index in step with the library folder. Only new and changed files are queued; files are
 * recognised by their content, so a copy is not indexed twice and a renamed file is not read again.
 * Every file gets a line in the report, also those that were skipped, and why.
 */

export type SyncOutcome = "new" | "changed" | "moved" | "settings" | "unchanged" | "waiting" | "failed" | "retried" | "duplicate" | "unsupported" | "missing" | "returned" | "removed"
export type SyncLine = { file: string; outcome: SyncOutcome; note?: string }
type Options = { /** Only say what would happen. */ dryRun?: boolean; /** Queue failed files again. */ retry?: boolean; /** Delete books whose file is gone, instead of hiding them. */ prune?: boolean }

const KINDS: Record<string, BookFileKind> = { ".pdf": "pdf", ".epub": "epub", ".docx": "docx", ".txt": "txt" }
type BookRow = { id: string; slug: string; title: string; source_path: string | null; missing_since: string | null; status: BookStatus; ocr_language: BookOcrLanguage; force_ocr: boolean; outline: { page: number; title: string }[]; active_ingestion_id: string | null }
type JobRow = { id: string; book_id: string; status: BookIngestionStatus; file_sha256: string | null; error: string | null; created_at: string }

export async function syncLibrary({ dryRun = false, retry = false, prune = false }: Options = {}): Promise<SyncLine[]> {
  const db = createSupabaseAdminClient()
  const settings = await readSettings()
  const files = await scanLibrary().catch((error: NodeJS.ErrnoException) => {
    throw error.code === "ENOENT" ? new Error(`The library folder ${libraryDir()} does not exist.`) : error
  })
  const books = await readAll<BookRow>((from) => db.from("books").select("id, slug, title, source_path, missing_since, status, ocr_language, force_ocr, outline, active_ingestion_id").order("id").range(from, from + PAGE - 1))
  const jobs = await readAll<JobRow>((from) => db.from("book_ingestions").select("id, book_id, status, file_sha256, error, created_at").order("created_at", { ascending: false }).order("id").range(from, from + PAGE - 1))
  const latest = new Map<string, JobRow>()
  for (const job of jobs) if (job.status !== "uploading" && !latest.has(job.book_id)) latest.set(job.book_id, job)

  const byPath = new Map(books.flatMap((b) => (b.source_path ? [[b.source_path, b] as const] : [])))
  const supported = files.filter((f) => KINDS[path.extname(f.file).toLowerCase()])
  // An unplugged drive or a wrong folder must not take the whole library offline.
  if (byPath.size && !supported.length) throw new Error(`${libraryDir()} holds no books, but the library has ${byPath.size} from it. Nothing was changed.`)
  for (const name of Object.keys(settings)) if (!files.some((f) => f.file === name)) console.warn(`[books] library/books.json names "${name}", which is not in the folder`)

  let run: number | null = null
  if (!dryRun) {
    const started = await db.from("book_sync_runs").insert({ host: hostname().slice(0, 100) }).select("id").single()
    if (started.error) throw new BookStoreError("start sync", started.error)
    run = started.data.id
  }

  const present = new Set(supported.map((f) => f.file))
  const slugs = new Set(books.map((b) => b.slug))
  /** Content already in the library, and who has it. */
  const owners = new Map<string, { bookId: string; name: string }>()
  for (const book of books) {
    const sha = latest.get(book.id)?.file_sha256
    if (sha && (!book.source_path || present.has(book.source_path))) owners.set(sha, { bookId: book.id, name: book.source_path ?? `"${book.title}"` })
  }
  // Files that kept their content own it, whatever their name; a copy is then the duplicate.
  const gone = books.filter((b) => b.source_path && !present.has(b.source_path))
  const lines: SyncLine[] = []

  const handle = async (found: FoundFile): Promise<Omit<SyncLine, "file">> => {
    const kind = KINDS[path.extname(found.file).toLowerCase()]
    if (!kind) return { outcome: "unsupported", note: `${path.extname(found.file) || "This"} files hold no text to index.` }
    if (!found.size) return { outcome: "unsupported", note: "The file is empty." }
    const wanted = settings[found.file] ?? {}
    let book = byPath.get(found.file)
    const owner = owners.get(found.sha256)
    if (owner && owner.bookId !== book?.id) return { outcome: "duplicate", note: `Same content as ${owner.name}.` }

    if (!book) {
      const moved = gone.find((b) => latest.get(b.id)?.file_sha256 === found.sha256)
      if (moved) {
        gone.splice(gone.indexOf(moved), 1)
        const from = moved.source_path
        if (!dryRun) {
          await update(moved.id, { source_path: found.file, missing_since: null })
          const paths = await db.from("book_ingestions").update({ storage_path: toStoragePath(found.file) }).eq("book_id", moved.id)
          if (paths.error) throw new BookStoreError("move", paths.error)
        }
        owners.set(found.sha256, { bookId: moved.id, name: found.file })
        return { outcome: "moved", note: `Was ${from}.` }
      }
      if (!dryRun) book = await create(found.file, wanted, slugs)
      if (book) await queue(book.id, found, kind)
      owners.set(found.sha256, { bookId: book?.id ?? found.file, name: found.file })
      return { outcome: "new" }
    }

    const job = latest.get(book.id)
    const back = !!book.missing_since
    if (back && !dryRun) await update(book.id, { missing_since: null })
    if (!job || job.file_sha256 !== found.sha256) {
      if (!dryRun) await queue(book.id, found, kind)
      owners.set(found.sha256, { bookId: book.id, name: found.file })
      return { outcome: "changed", note: "The current text stays in use until the new file is processed." }
    }
    if (job.status === "queued" || job.status === "running") return { outcome: "waiting", ...(job.error ? { note: job.error } : {}) }
    if (job.status === "failed") {
      if (!retry) return { outcome: "failed", note: job.error ?? undefined }
      if (!dryRun) {
        const again = await db.from("book_ingestions").update({ status: "queued", attempts: 0, error: null, run_after: null }).eq("id", job.id).eq("status", "failed")
        if (again.error) throw new BookStoreError("retry", again.error)
      }
      return { outcome: "retried" }
    }

    // How a file is read is set in books.json only; a change there means processing it again.
    const reread = (wanted.language !== undefined && wanted.language !== book.ocr_language) || (wanted.forceOcr !== undefined && wanted.forceOcr !== book.force_ocr)
    const rechapter = wanted.outline !== undefined && JSON.stringify(wanted.outline) !== JSON.stringify(book.outline.map(({ page, title }) => ({ page, title })))
    if (reread || rechapter) {
      if (!dryRun) {
        await update(book.id, reading(wanted))
        const { error } = await db.rpc("book_reprocess", { p_book: book.id, p_reread: reread })
        if (error) throw new BookStoreError("reprocess", error)
      }
      return { outcome: "settings", note: reread ? "Reading the file again with new settings." : "New chapter list." }
    }
    return { outcome: back ? "returned" : "unchanged" }
  }

  const update = async (id: string, change: Database["public"]["Tables"]["books"]["Update"]) => {
    const { error } = await db.from("books").update(change).eq("id", id)
    if (error) throw new BookStoreError("update", error)
  }
  const queue = async (bookId: string, found: FoundFile, kind: BookFileKind) => {
    if (dryRun) return
    // A waiting job for the older content would only do work that is thrown away.
    const replaced = await db.from("book_ingestions").update({ status: "failed", error: "Replaced by a newer file." }).eq("book_id", bookId).eq("status", "queued")
    const { error } = await db.from("book_ingestions").insert({ book_id: bookId, storage_path: toStoragePath(found.file), file_kind: kind, file_sha256: found.sha256, file_size: found.size, status: "queued" })
    if (error || replaced.error) throw new BookStoreError("queue", error ?? replaced.error)
  }
  const create = async (file: string, wanted: FileSettings, taken: Set<string>): Promise<BookRow> => {
    const name = path.basename(file, path.extname(file)).replace(/[_\s]+/g, " ").trim()
    const start = wanted.slug ?? (name.normalize("NFD").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-+|-+$/g, "") || "book")
    let slug = start
    for (let n = 2; taken.has(slug); n++) slug = `${start}-${n}`
    taken.add(slug)
    const { data, error } = await db
      .from("books")
      .insert({
        slug, title: wanted.title ?? name, author: wanted.author ?? "Unknown author", rights: wanted.rights ?? "Not checked yet: administrators only",
        source_path: file, status: "published", visibility: wanted.visibility ?? "staff", subjects: wanted.subjects ?? [], ...reading(wanted),
      })
      .select("id, slug, title, source_path, missing_since, status, ocr_language, force_ocr, outline, active_ingestion_id")
      .single()
    if (error) throw new BookStoreError("create", error)
    return data
  }

  // Known files first, so that a new copy of one is reported as the copy.
  for (const found of [...files].sort((a, b) => Number(byPath.has(b.file)) - Number(byPath.has(a.file)))) {
    try {
      lines.push({ file: found.file, ...(await handle(found)) })
    } catch (error) {
      // One bad file must not stop the others.
      lines.push({ file: found.file, outcome: "failed", note: error instanceof Error ? error.message : "Unknown error" })
    }
  }
  for (const book of gone) {
    if (!dryRun && prune) await removeBook(book.id)
    else if (!dryRun && !book.missing_since) await update(book.id, { missing_since: new Date().toISOString() })
    lines.push(prune ? { file: book.source_path!, outcome: "removed", note: "The file is gone; the book was deleted." } : { file: book.source_path!, outcome: "missing", note: "The file is gone. The book is hidden until it is back; sync --prune deletes it." })
  }

  lines.sort((a, b) => (a.file < b.file ? -1 : 1))
  if (run !== null) {
    const done = await db.from("book_sync_runs").update({ finished_at: new Date().toISOString(), report: lines as Json }).eq("id", run)
    if (done.error) throw new BookStoreError("finish sync", done.error)
    await db.from("book_sync_runs").delete().lt("id", run - 50)
  }
  return lines
}

const reading = (s: FileSettings) => ({
  ...(s.language !== undefined ? { ocr_language: s.language } : {}),
  ...(s.forceOcr !== undefined ? { force_ocr: s.forceOcr } : {}),
  ...(s.outline !== undefined ? { outline: s.outline } : {}),
})

const PAGE = 1000
/** The Data API returns at most 1000 rows per request. */
export async function readAll<T>(read: (from: number) => PromiseLike<{ data: T[] | null; error: { code?: string; message?: string } | null }>): Promise<T[]> {
  const all: T[] = []
  for (;;) {
    const { data, error } = await read(all.length)
    if (error || !data) throw new BookStoreError("read", error)
    all.push(...data)
    if (data.length < PAGE) return all
  }
}

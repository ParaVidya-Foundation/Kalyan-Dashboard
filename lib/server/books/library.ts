import "server-only"
import { randomUUID } from "node:crypto"
import { BOOK_FILE_TYPES, type BookAction, type BookUpload } from "@/lib/books/types"
import { createSupabaseAdminClient } from "../admin"
import type { BookIngestionStatus, BookStatus } from "../database.types"
import { getSessionUser, type SessionUser } from "../session"
import { asUser } from "../research/db"
import { BOOK_BUCKET } from "./config"
import { BookStoreError } from "./store"

/** Managing the library: upload, queue, publish, remove. Used by the admin API and `pnpm books`. */

/** The signed-in user if their role carries `books.manage`, and whether two-step sign-in is still missing. */
export async function getBookAccess(): Promise<{ user: SessionUser; needsMfa: boolean } | null> {
  const user = await getSessionUser()
  // Most people have no role at all, so they cost no question to the database.
  if (user?.status !== "active" || !user.roles.length) return null
  const access = await asUser<{ manage: boolean; needsMfa: boolean }>("book_manager")
  return access.manage ? { user, needsMfa: access.needsMfa } : null
}

/** Somebody who may manage the library right now, else null. */
export async function getBookManager(): Promise<SessionUser | null> {
  const access = await getBookAccess()
  return access && !access.needsMfa ? access.user : null
}

export async function listLibrary() {
  const db = createSupabaseAdminClient()
  const [books, jobs] = await Promise.all([
    db.from("books").select("id, slug, title, author, rights, status, visibility, subjects, source_path, missing_since, ocr_language, force_ocr, page_count, chunk_count, active_ingestion_id, updated_at").order("title"),
    db.from("book_ingestions").select("id, book_id, status, file_kind, file_size, file_sha256, embedding_model, pages_total, pages_done, attempts, run_after, error, stats, created_at, updated_at").order("created_at", { ascending: false }).limit(500),
  ])
  if (books.error || jobs.error) throw new BookStoreError("list", books.error ?? jobs.error)
  return books.data.map((b) => ({ ...b, ingestions: jobs.data.filter((j) => j.book_id === b.id).slice(0, 5) }))
}

/** Register a book (or a new file for an existing one) and a place to upload the file to. */
export async function startUpload(upload: BookUpload, userId: string | null) {
  const db = createSupabaseAdminClient()
  const { slug, title, author, rights, fileKind } = upload
  const existing = await db.from("books").select("id").eq("slug", slug).maybeSingle()
  if (existing.error) throw new BookStoreError("read", existing.error)
  const saved = existing.data
    ? await db.from("books").update({ title, author, rights }).eq("id", existing.data.id).select("id").single()
    : await db.from("books").insert({ slug, title, author, rights, created_by: userId }).select("id").single()
  if (saved.error) throw new BookStoreError("create", saved.error)

  const ingestionId = randomUUID()
  const storagePath = `${saved.data.id}/${ingestionId}.${fileKind}`
  const job = await db.from("book_ingestions").insert({ id: ingestionId, book_id: saved.data.id, storage_path: storagePath, file_kind: fileKind, created_by: userId })
  if (job.error) throw new BookStoreError("create job", job.error)
  return { bookId: saved.data.id, ingestionId, storagePath, contentType: BOOK_FILE_TYPES[fileKind] }
}

/**
 * A one-time URL that accepts this one file, valid for two hours. Files go straight to storage
 * because Vercel limits request bodies to 4.5 MB.
 */
export async function signUpload(storagePath: string): Promise<string> {
  const { data, error } = await createSupabaseAdminClient().storage.from(BOOK_BUCKET).createSignedUploadUrl(storagePath)
  if (error) throw new BookStoreError("sign upload", error)
  return data.signedUrl
}

/** Put an uploaded file in the queue. False when the file or the job isn't there. */
export async function queueIngestion(bookId: string, ingestionId: string): Promise<boolean> {
  const db = createSupabaseAdminClient()
  const { data: job, error } = await db.from("book_ingestions").select("id, storage_path").eq("id", ingestionId).eq("book_id", bookId).in("status", ["uploading", "failed"]).maybeSingle()
  if (error) throw new BookStoreError("read job", error)
  if (!job) return false
  // Files of the library folder are checked by the worker, which runs where the folder is.
  if (!job.storage_path.startsWith("library/") && !(await db.storage.from(BOOK_BUCKET).exists(job.storage_path)).data) return false
  const queued = await db.from("book_ingestions").update({ status: "queued", attempts: 0, error: null, run_after: null }).eq("id", job.id).in("status", ["uploading", "failed"]).select("id")
  if (queued.error) throw new BookStoreError("queue", queued.error)
  return queued.data.length === 1
}

/** Returns false when the book doesn't exist, or has no text to publish. */
export async function setBookStatus(bookId: string, status: BookStatus): Promise<boolean> {
  let query = createSupabaseAdminClient().from("books").update({ status }).eq("id", bookId)
  if (status === "published") query = query.not("active_ingestion_id", "is", null)
  const { data, error } = await query.select("id")
  if (error) throw new BookStoreError("update", error)
  return data.length === 1
}

/** Queue the newest failed file of a book again. False when there is none. */
export async function retryBook(bookId: string): Promise<boolean> {
  const { data, error } = await createSupabaseAdminClient().from("book_ingestions").select("id, status").eq("book_id", bookId).neq("status", "uploading").order("created_at", { ascending: false }).limit(1)
  if (error) throw new BookStoreError("read jobs", error)
  return data[0]?.status === "failed" && queueIngestion(bookId, data[0].id)
}

/** Build a book's index again, from the pages already read or (`reread`) from the file. False when a job is waiting or there is nothing to work from. */
export async function reprocessBook(bookId: string, reread: boolean, userId: string | null): Promise<boolean> {
  const { data, error } = await createSupabaseAdminClient().rpc("book_reprocess", { p_book: bookId, p_reread: reread, p_user: userId })
  if (error) throw new BookStoreError("reprocess", error)
  return data !== null
}

export async function updateBook(bookId: string, { title, author, rights, subjects, visibility }: Omit<Extract<BookAction, { action: "details" }>, "action">): Promise<boolean> {
  const { data, error } = await createSupabaseAdminClient().from("books").update({ title, author, rights, subjects, visibility }).eq("id", bookId).select("id")
  if (error) throw new BookStoreError("update", error)
  return data.length === 1
}

type Usage = { day: string; provider: string; model: string; purpose: string; calls: number; failed: number; input: number; output: number }
export type LibraryStats = {
  databaseBytes: number; libraryBytes: number; pages: number; passages: number; vectors: number; questionsToday: number
  jobs: Partial<Record<BookIngestionStatus, number>>
  lastSync: { at: string; finished: string | null; report: { file: string; outcome: string; note?: string }[] } | null
  usage: Usage[]
}
export async function libraryStats(): Promise<LibraryStats> {
  const { data, error } = await createSupabaseAdminClient().rpc("book_library_stats", {})
  if (error) throw new BookStoreError("figures", error)
  return data as unknown as LibraryStats
}

/** Delete a book with its files, text and search index. Conversations about it stay with their owners. */
export async function removeBook(bookId: string): Promise<boolean> {
  const db = createSupabaseAdminClient()
  const { data: jobs, error } = await db.from("book_ingestions").select("storage_path").eq("book_id", bookId)
  if (error) throw new BookStoreError("read jobs", error)
  // Originals in the library folder are never touched; remove the file there too, or the next sync adds the book again.
  const uploaded = jobs.map((j) => j.storage_path).filter((p) => !p.startsWith("library/"))
  if (uploaded.length) {
    const files = await db.storage.from(BOOK_BUCKET).remove(uploaded)
    if (files.error) throw new BookStoreError("delete files", files.error)
  }
  const deleted = await db.from("books").delete().eq("id", bookId).select("id")
  if (deleted.error) throw new BookStoreError("delete", deleted.error)
  return deleted.data.length === 1
}

export async function auditBook(actorId: string, action: "book.upload" | "book.queue" | "book.publish" | "book.unpublish" | "book.delete" | "book.reprocess" | "book.update", bookId: string) {
  const { error } = await createSupabaseAdminClient().from("audit_logs").insert({ actor_id: actorId, action, target_type: "book", target_id: bookId })
  if (error) console.error("[books] audit entry not written", error.code)
}

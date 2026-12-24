import "server-only"
import type { Passage } from "@/lib/books/grounding"
import type { BookAnswer, BookMessage, BookSource, LibraryBook } from "@/lib/books/types"
import { createSupabaseAdminClient } from "../admin"
import type { BookSearchRow, Json } from "../database.types"
import { createSupabaseServerClient } from "../supabase"
import { bookConfig } from "./config"
import type { Turn } from "./llm"

/**
 * Database access for Book AI Chat. Book text, limits and the cache use the secret key, because
 * users have no access to those tables. Conversations are read as the signed-in user, so
 * Row-Level Security decides what they see; callers pass only a user id they have verified.
 */

export type Book = LibraryBook & { id: string; version: string }
export type Hit = Passage & { similarity: number; keywordRank: number }
export type LimitHit = { scope: "minute" | "day" | "site"; retryAfter: number }
export type CachedAnswer = Pick<BookAnswer, "status" | "answer" | "sources" | "followUps">

export type BookStore = {
  books(): Promise<Book[]>
  search(input: { embedding: string | null; keywords: string; bookId: string | null; subjects?: readonly string[]; limit: number }): Promise<Hit[]>
  take(userId: string): Promise<LimitHit | null>
  /** Recent turns of the user's own conversation, or null if it is not theirs. */
  history(conversationId: string): Promise<{ turns: Turn[]; bookId: string | null } | null>
  save(input: { userId: string; conversationId: string | null; bookId: string | null; question: string; result: CachedAnswer }): Promise<string>
  cached(key: string): Promise<CachedAnswer | null>
  remember(key: string, answer: CachedAnswer): Promise<void>
  count(metric: string, amount?: number): Promise<void>
}

export class BookStoreError extends Error {
  constructor(operation: string, cause?: { code?: string; message?: string } | null) {
    super(`Book database ${operation} failed${cause ? `: ${cause.code ?? ""} ${cause.message ?? ""}` : ""}`)
    this.name = "BookStoreError"
  }
}

const CACHE_DAYS = 30
const HISTORY_TURNS = 6

/**
 * `embeddingModel` names the model that made the question's vector (see `embedderId`). `staff` includes
 * books that only administrators may use; the caller has checked that this is one (`getBookManager`).
 */
export function createBookStore(embeddingModel: string | null = null, staff = false): BookStore {
  const db = createSupabaseAdminClient()
  return {
    async books() {
      let query = db.from("books").select("id, slug, title, author, subjects, page_count, active_ingestion_id").eq("status", "published").is("missing_since", null)
      if (!staff) query = query.eq("visibility", "public")
      const { data, error } = await query.order("title")
      if (error) throw new BookStoreError("list", error)
      return data.flatMap((b) => (b.active_ingestion_id ? [{ id: b.id, slug: b.slug, title: b.title, author: b.author, subjects: b.subjects, pages: b.page_count, version: b.active_ingestion_id }] : []))
    },
    async search({ embedding, keywords, bookId, subjects = [], limit }) {
      const { data, error } = await db.rpc("book_search", { p_embedding: embedding ?? "", p_embedding_model: embeddingModel ?? "", p_keywords: keywords, p_book: bookId, p_limit: limit, p_subjects: [...subjects], p_staff: staff })
      if (error) throw new BookStoreError("search", error)
      return data.map(toHit)
    },
    async take(userId) {
      const { perMinute, perDay, sitePerDay } = bookConfig().limits
      const { data, error } = await db.rpc("book_chat_take", { p_user: userId, p_per_minute: perMinute, p_per_day: perDay, p_site_per_day: sitePerDay })
      if (error) throw new BookStoreError("limit", error)
      return data as LimitHit | null
    },
    async history(conversationId) {
      const mine = await createSupabaseServerClient()
      const { data: conversation, error } = await mine.from("book_conversations").select("id, book_id").eq("id", conversationId).eq("library", "books").maybeSingle()
      if (error) throw new BookStoreError("conversation", error)
      if (!conversation) return null
      const messages = await mine.from("book_messages").select("role, content").eq("conversation_id", conversationId).order("id", { ascending: false }).limit(HISTORY_TURNS)
      if (messages.error) throw new BookStoreError("history", messages.error)
      return { turns: messages.data.reverse(), bookId: conversation.book_id }
    },
    async save({ userId, conversationId, bookId, question, result }) {
      const { status, answer, sources, followUps } = result
      const { data, error } = await db.rpc("book_chat_save", {
        p_user: userId, p_conversation: conversationId, p_book: bookId, p_question: question, p_answer: answer, p_details: { status, sources, followUps },
      })
      if (error) throw new BookStoreError("save", error)
      return data
    },
    async cached(key) {
      const oldest = new Date(Date.now() - CACHE_DAYS * 86_400_000).toISOString()
      const { data } = await db.from("book_answer_cache").select("payload").eq("key", key).gte("created_at", oldest).maybeSingle()
      return data ? (data.payload as unknown as CachedAnswer) : null
    },
    async remember(key, { status, answer, sources, followUps }) {
      const now = new Date()
      await db.from("book_answer_cache").upsert({ key, payload: { status, answer, sources, followUps } as Json, created_at: now.toISOString() })
      await db.from("book_answer_cache").delete().lt("created_at", new Date(now.getTime() - CACHE_DAYS * 86_400_000).toISOString())
    },
    async count(metric, amount = 1) {
      await db.rpc("bump_usage", { p_metric: metric, p_amount: amount })
    },
  }
}

function toHit(r: BookSearchRow): Hit {
  return {
    id: r.id, bookId: r.book_id, slug: r.slug, title: r.title, author: r.author, chapter: r.chapter, content: r.content,
    pageStart: r.page_start, pageEnd: r.page_end, labelStart: r.label_start, labelEnd: r.label_end, pages: r.pages,
    similarity: r.similarity ?? 0, keywordRank: r.keyword_rank,
  }
}

/** The user's own conversation for display, or null. Read through RLS. */
export async function readConversation(id: string): Promise<{ book: string | null; messages: BookMessage[] } | null> {
  const mine = await createSupabaseServerClient()
  const { data: conversation, error } = await mine.from("book_conversations").select("book_id").eq("id", id).eq("library", "books").maybeSingle()
  if (error) throw new BookStoreError("conversation", error)
  if (!conversation) return null
  const { data, error: failed } = await mine.from("book_messages").select("role, content, details").eq("conversation_id", id).order("id", { ascending: false }).limit(100)
  if (failed) throw new BookStoreError("history", failed)
  const book = conversation.book_id ? (await createBookStore().books()).find((b) => b.id === conversation.book_id)?.slug ?? null : null
  const messages = data.reverse().map((m) => {
    const details = m.details as { sources?: BookSource[]; followUps?: string[] }
    return { role: m.role, content: m.content, sources: details.sources ?? [], followUps: details.followUps ?? [] }
  })
  return { book, messages }
}

/** Delete one of the user's own conversations. False when there is none with this id. */
export async function deleteConversation(id: string): Promise<boolean> {
  const mine = await createSupabaseServerClient()
  const { data, error } = await mine.from("book_conversations").delete().eq("id", id).select("id")
  if (error) throw new BookStoreError("delete", error)
  return data.length === 1
}

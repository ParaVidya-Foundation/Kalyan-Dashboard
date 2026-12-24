import "server-only"
import { isSchool } from "@/lib/scripture/catalog"
import type { Chapters } from "@/lib/scripture/refs"
import type { Attribution, ConversationSummary, SavedAnswer, ScriptureAnswer, ScriptureMessage } from "@/lib/scripture/types"
import { createSupabaseAdminClient } from "../admin"
import type { Turn } from "../books/llm"
import { createBookStore, type LimitHit } from "../books/store"
import type { Json, ScriptureHitRow } from "../database.types"
import { createSupabaseServerClient } from "../supabase"

/**
 * Database access for Scripture AI. Texts are read with the secret key, because people have no access to those
 * tables; conversations are read as the signed-in person, so Row-Level Security decides.
 */

export type Hit = { id: number; edition: string; work: string; kind: "text" | "translation" | "commentary"; language: "sa" | "en" | "hi"; school: string | null; chapter: number; address: string; part: number; verses: string[]; page: string | null; content: string; roman: string | null; similarity: number; keywordRank: number; score: number }
export type WorkInfo = { slug: string; title: string; titleSa: string | null; collection: string; gap: string; chapters: Chapters }
export type EditionInfo = Attribution & { work: string; visibility: "staff" | "public"; version: string }
export type Library = { works: WorkInfo[]; editions: EditionInfo[] }
export type Found = { work: string; verses: string[]; address: string; found: number }
export type SearchInput = { embedding: string | null; keywords: string; works: string[]; schools: string[]; languages: string[]; limit: number }

export type ScriptureStore = {
  library(): Promise<Library>
  search(input: SearchInput): Promise<Hit[]>
  at(work: string, verses: string[]): Promise<Hit[]>
  chapter(work: string, chapter: number): Promise<Hit[]>
  find(pieces: string[], works: string[]): Promise<Found[]>
  links(work: string, verses: string[]): Promise<{ verse: string; toWork: string; toVerse: string; basis: string }[]>
  take(userId: string): Promise<LimitHit | null>
  history(conversationId: string): Promise<Turn[] | null>
  save(input: { userId: string; conversationId: string | null; question: string; answer: ScriptureAnswer }): Promise<{ conversationId: string; messageId: number | null }>
  cached(key: string): Promise<ScriptureAnswer | null>
  remember(key: string, answer: ScriptureAnswer): Promise<void>
  count(metric: string, amount?: number): Promise<void>
}

export class ScriptureStoreError extends Error {
  constructor(operation: string, cause?: { code?: string; message?: string } | null) {
    super(`Scripture database ${operation} failed${cause ? `: ${cause.code ?? ""} ${cause.message ?? ""}` : ""}`)
    this.name = "ScriptureStoreError"
  }
}

const toHit = (r: ScriptureHitRow): Hit => ({ id: r.id, edition: r.edition, work: r.work, kind: r.kind, language: r.language, school: r.school, chapter: r.chapter, address: r.address, part: r.part, verses: r.verses, page: r.page, content: r.content, roman: r.roman, similarity: r.similarity ?? 0, keywordRank: r.keyword_rank, score: r.score })
const CACHE_DAYS = 30

export function createScriptureStore(embeddingModel: string | null = null, staff = false): ScriptureStore {
  const db = createSupabaseAdminClient()
  const books = createBookStore(null, staff)
  return {
    async library() {
      const [works, editions, sources] = await Promise.all([db.from("scripture_works").select("*").order("sort"), db.from("scripture_editions").select("*").not("imported_at", "is", null).order("key"), db.from("scripture_sources").select("*")])
      const error = works.error ?? editions.error ?? sources.error
      if (error) throw new ScriptureStoreError("catalogue", error)
      const source = new Map(sources.data!.map((s) => [s.key, s]))
      return {
        works: works.data!.map((w) => ({ slug: w.slug, title: w.title, titleSa: w.title_sa, collection: w.collection, gap: w.gap, chapters: w.chapters as Chapters })),
        editions: editions.data!.flatMap((e) => {
          const from = source.get(e.source)
          if (!from || (!staff && e.visibility !== "public")) return []
          return [{ edition: e.key, work: e.work, title: e.title, kind: e.kind, language: e.language, school: isSchool(e.school) ? e.school : null, author: e.author, translator: e.translator, year: e.year, source: from.name, sourceUrl: from.url, licence: from.licence, visibility: e.visibility, version: e.version ?? "" }]
        }),
      }
    },
    async search({ embedding, keywords, works, schools, languages, limit }) {
      const { data, error } = await db.rpc("scripture_search", { p_embedding: embedding ?? "", p_embedding_model: embeddingModel ?? "", p_keywords: keywords, p_works: works, p_schools: schools, p_languages: languages, p_staff: staff, p_limit: limit })
      if (error) throw new ScriptureStoreError("search", error)
      return data.map(toHit)
    },
    async at(work, verses) {
      const { data, error } = await db.rpc("scripture_at", { p_work: work, p_verses: verses, p_staff: staff })
      if (error) throw new ScriptureStoreError("verse", error)
      return data.map(toHit)
    },
    async chapter(work, chapter) {
      const { data, error } = await db.rpc("scripture_chapter", { p_work: work, p_chapter: chapter, p_staff: staff })
      if (error) throw new ScriptureStoreError("chapter", error)
      return data.map(toHit)
    },
    async find(pieces, works) {
      const { data, error } = await db.rpc("scripture_find", { p_pieces: pieces, p_works: works, p_staff: staff })
      if (error) throw new ScriptureStoreError("find", error)
      return data
    },
    async links(work, verses) {
      if (!verses.length) return []
      const { data, error } = await db.from("scripture_links").select("verse, to_work, to_verse, basis").eq("work", work).in("verse", verses)
      if (error) throw new ScriptureStoreError("links", error)
      return data.map((l) => ({ verse: l.verse, toWork: l.to_work, toVerse: l.to_verse, basis: l.basis }))
    },
    // One allowance for all AI chats: they share the same free quota.
    take: (userId) => books.take(userId),
    async history(conversationId) {
      const mine = await createSupabaseServerClient()
      const { data: conversation, error } = await mine.from("book_conversations").select("id").eq("id", conversationId).eq("library", "scripture").maybeSingle()
      if (error) throw new ScriptureStoreError("conversation", error)
      if (!conversation) return null
      const messages = await mine.from("book_messages").select("role, content").eq("conversation_id", conversationId).order("id", { ascending: false }).limit(6)
      if (messages.error) throw new ScriptureStoreError("history", messages.error)
      return messages.data.reverse()
    },
    async save({ userId, conversationId, question, answer }) {
      const { conversationId: _, messageId: __, ...details } = answer
      const text = (answer.parts.map((p) => p.text).join("\n\n") || answer.message).slice(0, 19_000)
      const { data, error } = await db.rpc("book_chat_save", { p_user: userId, p_conversation: conversationId, p_book: null, p_question: question, p_answer: text, p_details: details as unknown as Json, p_library: "scripture" })
      if (error) throw new ScriptureStoreError("save", error)
      const mine = await createSupabaseServerClient()
      const last = await mine.from("book_messages").select("id").eq("conversation_id", data).eq("role", "assistant").order("id", { ascending: false }).limit(1).maybeSingle()
      return { conversationId: data, messageId: last.data?.id ?? null }
    },
    async cached(key) {
      const oldest = new Date(Date.now() - CACHE_DAYS * 86_400_000).toISOString()
      const { data } = await db.from("book_answer_cache").select("payload").eq("key", key).gte("created_at", oldest).maybeSingle()
      return data ? (data.payload as unknown as ScriptureAnswer) : null
    },
    async remember(key, answer) {
      await db.from("book_answer_cache").upsert({ key, payload: { ...answer, conversationId: null, messageId: null } as unknown as Json, created_at: new Date().toISOString() })
    },
    count: (metric, amount) => books.count(metric, amount),
  }
}

export type CatalogueEdition = EditionInfo & { rights: string; numbering: string; passages: number; verses: number; vectors: number; importedAt: string; error: string | null; warnings: string[] }
export type Catalogue = { works: WorkInfo[]; editions: CatalogueEdition[]; sources: { key: string; name: string; url: string; licence: string; licenceUrl: string | null; credit: string; use: "store" | "link" | "rejected"; note: string; checkedOn: string }[] }

/** Everything for the library page; with `staff` also the editions that wait for a decision, and import problems. */
export async function readCatalogue(staff = false): Promise<Catalogue> {
  const db = createSupabaseAdminClient()
  const [library, stats, sources, rows] = await Promise.all([createScriptureStore(null, staff).library(), db.rpc("scripture_stats"), db.from("scripture_sources").select("*").order("name"), db.from("scripture_editions").select("key, rights, numbering, imported_at, error, warnings")])
  const error = stats.error ?? sources.error ?? rows.error
  if (error) throw new ScriptureStoreError("catalogue", error)
  return {
    works: library.works,
    editions: library.editions.map((e) => {
      const row = rows.data!.find((r) => r.key === e.edition)!
      const s = stats.data!.find((x) => x.edition === e.edition)
      return { ...e, rights: row.rights, numbering: row.numbering, passages: s?.passages ?? 0, verses: s?.verses ?? 0, vectors: s?.vectors ?? 0, importedAt: row.imported_at!, error: staff ? row.error : null, warnings: staff ? (row.warnings as string[]) : [] }
    }),
    sources: sources.data!.map((s) => ({ key: s.key, name: s.name, url: s.url, licence: s.licence, licenceUrl: s.licence_url, credit: s.credit, use: s.use, note: s.note, checkedOn: s.checked_on })),
  }
}

/** Who may see an edition. False when there is none with this name. */
export async function setVisibility(edition: string, visibility: "staff" | "public"): Promise<boolean> {
  const { data, error } = await createSupabaseAdminClient().from("scripture_editions").update({ visibility }).eq("key", edition).select("key")
  if (error) throw new ScriptureStoreError("visibility", error)
  return data.length === 1
}

// ---- The signed-in person's own conversations, always through Row-Level Security.

export async function readScriptureConversation(id: string): Promise<ScriptureMessage[] | null> {
  const mine = await createSupabaseServerClient()
  const { data: conversation, error } = await mine.from("book_conversations").select("id").eq("id", id).eq("library", "scripture").maybeSingle()
  if (error) throw new ScriptureStoreError("conversation", error)
  if (!conversation) return null
  const { data, error: failed } = await mine.from("book_messages").select("id, role, content, details, saved_at").eq("conversation_id", id).order("id", { ascending: false }).limit(60)
  if (failed) throw new ScriptureStoreError("history", failed)
  return data.reverse().map((m) => (m.role === "user" ? { id: m.id, role: "user", text: m.content } : { id: m.id, role: "assistant", saved: !!m.saved_at, answer: { ...(m.details as unknown as ScriptureAnswer), conversationId: id, messageId: m.id } }))
}

export async function listScriptureConversations(): Promise<{ recent: ConversationSummary[]; saved: SavedAnswer[] }> {
  const mine = await createSupabaseServerClient()
  const [recent, saved] = await Promise.all([
    mine.from("book_conversations").select("id, updated_at").eq("library", "scripture").order("updated_at", { ascending: false }).limit(30),
    mine.from("book_messages").select("id, conversation_id, content, saved_at").not("saved_at", "is", null).order("saved_at", { ascending: false }).limit(200),
  ])
  if (recent.error || saved.error) throw new ScriptureStoreError("list", recent.error ?? saved.error)
  const ids = [...new Set([...recent.data.map((c) => c.id), ...saved.data.map((m) => m.conversation_id)])]
  if (!ids.length) return { recent: [], saved: [] }
  const asked = await mine.from("book_messages").select("id, conversation_id, content").in("conversation_id", ids).eq("role", "user").order("id").limit(1000)
  if (asked.error) throw new ScriptureStoreError("list", asked.error)
  return {
    recent: recent.data.map((c) => ({ id: c.id, title: asked.data.find((q) => q.conversation_id === c.id)?.content.slice(0, 120) ?? "…", updatedAt: c.updated_at })),
    saved: saved.data.map((m) => ({ id: m.id, conversationId: m.conversation_id, question: asked.data.findLast((q) => q.conversation_id === m.conversation_id && q.id < m.id)?.content.slice(0, 200) ?? "…", excerpt: m.content.slice(0, 200), savedAt: m.saved_at! })),
  }
}

/** Keep one's own answer, or stop keeping it. False when there is none with this number. */
export async function keepAnswer(id: number, keep: boolean): Promise<boolean> {
  const mine = await createSupabaseServerClient()
  const { data, error } = await mine.rpc("book_answer_keep", { p_message: id, p_keep: keep })
  if (error) throw new ScriptureStoreError("keep", error)
  return data
}

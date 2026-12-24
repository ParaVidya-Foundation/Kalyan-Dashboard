import "server-only"
import { pageLabel } from "@/lib/books/grounding"
import type { Subject } from "@/lib/books/subjects"
import { toKeywords } from "@/lib/books/text"
import type { BookAnswer, BookPassage } from "@/lib/books/types"
import { askBooks, CANDIDATES, KEYWORD_LEVELS, type AskInput, type ChatDeps } from "./chat"
import { bookConfig } from "./config"
import { questionEmbedder } from "./embed"
import { createBookModel } from "./llm"
import { embedderId, ProviderError, selectEmbedder, selectReranker } from "./providers"
import { createBookStore, type Hit } from "./store"

/**
 * The one door to the book library for every module of the app (server only).
 *
 *   searchBooks  the passages that fit a question, with book, chapter and page. No language model,
 *                nothing is generated.
 *   askLibrary   an answer written from those passages, every paragraph backed by checked quotes.
 *
 * Both take subjects, so a numerology page asks numerology books. Pass `staff: true` only after
 * `getBookManager()`: it includes books that the public may not see.
 */

export function libraryDeps(staff = false): Omit<ChatDeps, "model"> {
  const embedder = selectEmbedder()
  return { store: createBookStore(embedder && embedderId(embedder), staff), embed: questionEmbedder(embedder), rerank: passageReranker(), levels: embedder?.levels ?? KEYWORD_LEVELS }
}

/** How long reranking may take before the search order is used. */
const RERANK_TIMEOUT = 8_000

function passageReranker(): ChatDeps["rerank"] {
  return createReranker((h) => `${h.title}${h.chapter ? `, ${h.chapter}` : ""}\n${h.content}`)
}

/**
 * Mixes the reranker's order with the search order. Measured on the Gita questions (2026-12-24): the small
 * reranker alone buried right verses that the search had first (mean reciprocal rank 0.77; search 0.89; both 0.90).
 */
export function fuse<T>(hits: T[], order: number[]): T[] {
  const place = new Map([...new Set(order)].map((hit, i) => [hit, i]))
  const score = hits.map((_, i) => 1 / (10 + i) + 1 / (10 + (place.get(i) ?? hits.length)))
  return hits.map((h, i) => ({ h, i })).sort((a, b) => score[b.i] - score[a.i]).map(({ h }) => h)
}

/** Best first, or the order unchanged when the service cannot help right now. Undefined: none is set up. */
export function createReranker<T>(text: (hit: T) => string): ((question: string, hits: T[]) => Promise<T[]>) | undefined {
  const reranker = selectReranker()
  if (!reranker) return undefined
  return async (question, hits) => {
    if (hits.length < 2) return hits
    try {
      const { order } = await reranker.rank(question, hits.map(text), AbortSignal.timeout(RERANK_TIMEOUT))
      return fuse(hits, order)
    } catch {
      return hits // already logged by the provider layer
    }
  }
}

export type SearchInput = { question: string; subjects?: readonly Subject[]; bookId?: string | null; limit?: number; staff?: boolean }

export async function searchBooks({ question, subjects = [], bookId = null, limit = 10, staff = false }: SearchInput): Promise<BookPassage[]> {
  const { store, embed, rerank } = libraryDeps(staff)
  const hits = await store.search({ embedding: await embed(question), keywords: toKeywords(question), bookId, subjects, limit: rerank ? Math.max(CANDIDATES, limit) : limit })
  return (rerank ? await rerank(question, hits) : hits).slice(0, limit).map(toPassage)
}

const toPassage = (h: Hit): BookPassage => ({ slug: h.slug, title: h.title, author: h.author, chapter: h.chapter, page: pageLabel(h), text: h.content, similarity: h.similarity, keywordRank: h.keywordRank })

/** Throws `ProviderError` ("setup") when no language model is set up, and what `askBooks` throws. */
export async function askLibrary(input: AskInput, staff = false): Promise<BookAnswer> {
  const model = createBookModel()
  if (!model) throw new ProviderError("setup", `No language model is set up (BOOK_LLM_PROVIDER is ${bookConfig().llm.provider}).`)
  return askBooks(input, { ...libraryDeps(staff), model })
}

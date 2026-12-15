import "server-only"
import { createHash } from "node:crypto"
import { ground } from "@/lib/books/grounding"
import { toKeywords } from "@/lib/books/text"
import type { BookAnswer } from "@/lib/books/types"
import { PROMPT_VERSION, type BookModel, type Plan, type Turn } from "./llm"
import type { Usage } from "./providers"
import type { Book, BookStore, CachedAnswer, Hit, LimitHit } from "./store"

/**
 * One question to the books, from limits to saved answer:
 *
 *   limit → conversation → cache → search → (rewrite and search again if weak) → answer → verify quotes → save
 *
 * The answer model runs only when the search found something plausible, and what it writes is shown
 * only where its quotes are really in the books (`ground`).
 */

export type ChatDeps = {
  store: BookStore
  model: BookModel
  embed: (text: string) => Promise<string | null>
  /**
   * Cosine similarity of the best passage, per embedding model. From `strong` the question is not
   * rewritten; below `weak`, with no keyword match either, the books are treated as silent.
   */
  levels: { strong: number; weak: number }
}

/** For search without embeddings, where similarity is always 0. */
export const KEYWORD_LEVELS = { strong: 1, weak: 1 }

export class BookChatError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter?: number,
  ) {
    super(message)
    this.name = "BookChatError"
  }
}

const PASSAGES = 10
export type AskInput = { userId: string; question: string; book: string | null; conversationId: string | null }

export async function askBooks(input: AskInput, deps: ChatDeps): Promise<BookAnswer> {
  const { store, model } = deps
  const limit = await store.take(input.userId)
  if (limit) throw limitError(limit)

  let history: Turn[] = []
  let books: Book[]
  let book: Book | null = null
  if (input.conversationId) {
    const [found, library] = await Promise.all([store.history(input.conversationId), store.books()])
    if (!found) throw new BookChatError("This conversation no longer exists. Please start a new one.", 404)
    history = found.turns
    books = library
  } else books = await store.books()

  if (input.book) {
    book = books.find((b) => b.slug === input.book) ?? null
    // Nothing to search, so say that plainly instead of answering from another book.
    if (!book) return { conversationId: input.conversationId, ...NOT_AVAILABLE }
  }
  if (!books.length) return { conversationId: input.conversationId, ...NOT_AVAILABLE }

  // Only first questions are cached: a follow-up depends on its conversation.
  const key = history.length ? null : cacheKey(input.question, book ? [book] : books, model.id)
  let result = key ? await store.cached(key).catch(() => null) : null
  if (result) background(store.count("books.cache_hit"))
  else {
    result = await answer(input.question, history, book, books, deps)
    // "Not found" is not cached: it may only mean that the embedding service was down.
    if (key && result.status === "answered") await store.remember(key, result).catch((e) => console.error("[books] answer not cached", e))
  }

  // A failed save must not cost the user an answer they waited for.
  const conversationId = await store
    .save({ userId: input.userId, conversationId: input.conversationId, bookId: book?.id ?? null, question: input.question, result })
    .catch((error) => {
      console.error("[books] conversation not saved", error)
      return input.conversationId
    })
  background(store.count("books.question"))
  return { conversationId, ...result }
}

async function answer(question: string, history: Turn[], book: Book | null, books: Book[], deps: ChatDeps): Promise<CachedAnswer> {
  const { model, store } = deps
  const used: Usage = { input: 0, output: 0 }
  const add = (u: Usage) => {
    used.input += u.input
    used.output += u.output
  }
  const rewrite = async () => {
    const { plan, usage } = await model.plan(question, history, book?.title ?? null)
    add(usage)
    return plan
  }

  try {
    // Follow-ups and other scripts need a rewrite first; otherwise only when the search is weak.
    let plan: Plan | null = history.length || /[^\p{Script=Latin}\p{P}\p{N}\p{S}\s]/u.test(question) ? await rewrite() : null
    let hits = await search(plan ?? { question, keywords: "" }, book, deps)
    if (!plan && strength(hits) < deps.levels.strong) {
      plan = await rewrite()
      hits = merge(await search(plan, book, deps), hits)
    }
    if (!hits.some((h) => h.similarity >= deps.levels.weak || h.keywordRank > 0)) return notInBooks(book, books)

    const passages = hits.slice(0, PASSAGES)
    const { draft, usage } = await model.answer({ question, standalone: plan?.question ?? question, history, passages })
    add(usage)
    const grounded = ground(draft, passages)
    if (!grounded) return notInBooks(book, books)
    if (grounded.droppedParagraphs) console.warn(`[books] removed ${grounded.droppedParagraphs} unsupported paragraph(s) from an answer`)
    return {
      status: "answered",
      answer: draft.missing.trim() ? `${grounded.text}\n\n*Not covered: ${draft.missing.trim().replace(/\*/g, "")}*` : grounded.text,
      sources: grounded.sources,
      followUps: draft.followUps.map((q) => q.trim()).filter(Boolean).slice(0, 3),
    }
  } finally {
    if (used.input) background(Promise.all([store.count("books.tokens_in", used.input), store.count("books.tokens_out", used.output)]))
  }
}

async function search(plan: Plan, book: Book | null, { store, embed }: ChatDeps): Promise<Hit[]> {
  return store.search({ embedding: await embed(plan.question), keywords: toKeywords(plan.question, plan.keywords), bookId: book?.id ?? null, limit: PASSAGES + 4 })
}

const strength = (hits: Hit[]) => Math.max(0, ...hits.map((h) => h.similarity))

/** Alternate two ranked lists, best first, without repeats. */
function merge(a: Hit[], b: Hit[]): Hit[] {
  const out = new Map<number, Hit>()
  for (let i = 0; i < Math.max(a.length, b.length); i++) for (const hit of [a[i], b[i]]) if (hit && !out.has(hit.id)) out.set(hit.id, hit)
  return [...out.values()]
}

export function cacheKey(question: string, scope: Pick<Book, "id" | "version">[], model: string): string {
  const normal = question.normalize("NFC").toLowerCase().replace(/[\s?!.]+/g, " ").trim()
  const library = scope.map((b) => `${b.id}:${b.version}`).sort()
  return createHash("sha256").update(JSON.stringify([PROMPT_VERSION, model, library, normal])).digest("hex")
}

const NOT_AVAILABLE: CachedAnswer = {
  status: "not_available",
  answer: "I can't answer from this book yet, because its text hasn't been added to the library.",
  sources: [],
  followUps: [],
}

function notInBooks(book: Book | null, books: Book[]): CachedAnswer {
  const where = book ? `*${book.title}*` : books.length === 1 ? `*${books[0].title}*, the only book in the library so far` : `the ${books.length} books in the library`
  return {
    status: "not_in_books",
    answer: `I couldn't find an answer to this in ${where}, so I won't guess. Try other words, or ask about a topic the ${book || books.length === 1 ? "book covers" : "books cover"}.`,
    sources: [],
    followUps: [],
  }
}

function limitError({ scope, retryAfter }: LimitHit): BookChatError {
  const message =
    scope === "minute" ? `You're asking very quickly. Please wait ${retryAfter} seconds.`
    : scope === "day" ? "You've reached today's question limit. It resets at midnight UTC."
    : "Book chat has reached its daily limit for everyone. It resets at midnight UTC."
  return new BookChatError(message, 429, retryAfter)
}

/** Counters are useful but never worth an error. */
const background = (work: Promise<unknown>) => void work.catch(() => {})
